import type { Server as HttpServer } from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import { Redis } from 'ioredis';

export interface BallWsEvent {
  type: 'ball';
  seq: number;
  matchId: string;
  ball: Record<string, unknown>;
  score: Record<string, unknown>;
  commentary: string;
}

export interface CommentaryWsEvent {
  type: 'commentary';
  seq: number;
  matchId: string;
  commentary: string;
  source: 'ai' | 'fallback';
}

export interface ChatWsEvent {
  type: 'chat';
  matchId: string;
  message: {
    id: number;
    userId: number;
    userName: string;
    text: string;
    createdAt: string;
  };
}

export interface LeaderboardWsEvent {
  type: 'leaderboard';
  matchId: string;
  leaderboard: Array<{
    rank: number;
    userId: number;
    username: string;
    totalPoints: number;
    correctPredictions: number;
    totalPredictions: number;
    accuracy: number;
  }>;
}

export interface SummaryWsEvent {
  type: 'summary';
  matchId: string;
  innings: number;
  summary: string;
  highlights: string[];
}

export interface PollWsEvent {
  type: 'poll';
  matchId: string;
  poll: {
    id: string;
    question: string;
    subtitle: string;
    options: Array<{ id: string; label: string; votes: number }>;
    totalVotes: number;
    updatedAt: string;
  };
}

export type WsBroadcastEvent =
  | BallWsEvent
  | CommentaryWsEvent
  | ChatWsEvent
  | LeaderboardWsEvent
  | SummaryWsEvent
  | PollWsEvent;

interface TrackedClient {
  ws: WebSocket;
  matchId: string;
  lastSentSeq: number;
  isReplaying: boolean;
  buffer: WsBroadcastEvent[];
  isAlive: boolean;
}

type ReplayLoader = (matchId: string, sinceSeq: number) => Promise<BallWsEvent[]>;

const REDIS_CHANNEL = 'krikbuzz:events';

export class MatchWebSocketHub {
  private wss: WebSocketServer | null = null;
  private readonly clientsByMatch = new Map<string, Set<TrackedClient>>();
  private replayLoader: ReplayLoader | null = null;
  private heartbeatTimer: NodeJS.Timeout | null = null;
  private redisPub: Redis | null = null;
  private redisSub: Redis | null = null;
  private readonly instanceId = Math.random().toString(36).slice(2, 10);

  attach(httpServer: HttpServer, replayLoader: ReplayLoader): void {
    if (this.wss) return;
    this.replayLoader = replayLoader;
    this.wss = new WebSocketServer({ server: httpServer, path: '/ws' });

    this.wss.on('connection', (ws, req) => {
      void this.handleConnection(ws, req.url ?? '/ws');
    });

    // Optional Redis pub/sub bridge for multi-instance fan-out (G1)
    const redisUrl = process.env['REDIS_URL'];
    if (redisUrl) {
      this.setupRedisBridge(redisUrl);
    }

    // Periodic heartbeat to cull stale TCP connections
    this.heartbeatTimer = setInterval(() => {
      for (const clients of this.clientsByMatch.values()) {
        for (const client of clients) {
          if (!client.isAlive) {
            clients.delete(client);
            client.ws.terminate();
            continue;
          }
          client.isAlive = false;
          if (client.ws.readyState === WebSocket.OPEN) {
            client.ws.ping();
          }
        }
      }
    }, 30_000);
  }

  private setupRedisBridge(redisUrl: string): void {
    try {
      this.redisPub = new Redis(redisUrl, { maxRetriesPerRequest: 2, lazyConnect: true });
      this.redisSub = new Redis(redisUrl, { maxRetriesPerRequest: 2, lazyConnect: true });

      this.redisPub.on('error', (err) => {
        console.warn('Redis publisher error:', err.message);
      });
      this.redisSub.on('error', (err) => {
        console.warn('Redis subscriber error:', err.message);
      });

      this.redisSub
        .connect()
        .then(() => this.redisSub?.subscribe(REDIS_CHANNEL))
        .catch((err) => console.warn('Redis subscribe skipped:', err instanceof Error ? err.message : err));

      this.redisSub.on('message', (_channel, raw) => {
        try {
          const envelope = JSON.parse(raw) as { origin?: string; event?: WsBroadcastEvent };
          if (envelope.origin === this.instanceId || !envelope.event) return;
          this.deliverLocal(envelope.event);
        } catch {
          // Ignore malformed bus messages
        }
      });
    } catch (error) {
      console.warn('Redis bridge disabled:', error instanceof Error ? error.message : error);
    }
  }

  private async handleConnection(ws: WebSocket, rawUrl: string): Promise<void> {
    const parsedUrl = new URL(rawUrl, 'http://localhost');
    const matchId = parsedUrl.searchParams.get('matchId')?.trim() || 'demo';
    const sinceParam = parsedUrl.searchParams.get('since');
    const parsedSince = sinceParam !== null ? Number.parseInt(sinceParam, 10) : 0;
    const sinceSeq = Number.isFinite(parsedSince) && parsedSince >= 0 ? parsedSince : 0;

    // Step 1: Register socket IMMEDIATELY in buffering mode BEFORE querying DB
    // This eliminates the race condition where a live ball fires during DB replay.
    const client: TrackedClient = {
      ws,
      matchId,
      lastSentSeq: sinceSeq,
      isReplaying: true,
      buffer: [],
      isAlive: true,
    };

    let set = this.clientsByMatch.get(matchId);
    if (!set) {
      set = new Set();
      this.clientsByMatch.set(matchId, set);
    }
    set.add(client);

    ws.on('pong', () => {
      client.isAlive = true;
    });

    ws.on('close', () => {
      this.removeClient(client);
    });

    ws.on('error', () => {
      this.removeClient(client);
    });

    // Send an immediate connected handshake with viewer count
    this.sendRaw(ws, {
      type: 'connected',
      matchId,
      since: sinceSeq,
      viewers: set.size,
    });

    // Step 2: Replay every missed ball from PostgreSQL in strict ascending seq order
    try {
      const replayEvents = this.replayLoader ? await this.replayLoader(matchId, sinceSeq) : [];
      if (ws.readyState !== WebSocket.OPEN) {
        this.removeClient(client);
        return;
      }

      replayEvents.sort((a, b) => a.seq - b.seq);
      for (const evt of replayEvents) {
        if (evt.seq > client.lastSentSeq) {
          this.sendRaw(ws, evt);
          client.lastSentSeq = evt.seq;
        }
      }

      // Step 3: Flush events buffered during DB replay, skipping duplicates (seq <= lastSentSeq)
      const buffered = client.buffer.splice(0, client.buffer.length);
      for (const evt of buffered) {
        if (evt.type === 'ball') {
          if (evt.seq > client.lastSentSeq) {
            this.sendRaw(ws, evt);
            client.lastSentSeq = evt.seq;
          }
        } else {
          this.sendRaw(ws, evt);
        }
      }

      // Step 4: Switch to direct live fan-out
      client.isReplaying = false;
    } catch (error) {
      console.error('WebSocket replay failed:', error);
      // Still flush buffer and switch to live mode so client isn't stranded
      const buffered = client.buffer.splice(0, client.buffer.length);
      for (const evt of buffered) {
        if (evt.type === 'ball') {
          if (evt.seq > client.lastSentSeq) {
            this.sendRaw(ws, evt);
            client.lastSentSeq = evt.seq;
          }
        } else {
          this.sendRaw(ws, evt);
        }
      }
      client.isReplaying = false;
    }
  }

  private removeClient(client: TrackedClient): void {
    const set = this.clientsByMatch.get(client.matchId);
    if (!set) return;
    set.delete(client);
    if (set.size === 0) {
      this.clientsByMatch.delete(client.matchId);
    }
  }

  private sendRaw(ws: WebSocket, payload: unknown): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }

  broadcast(event: WsBroadcastEvent): void {
    this.deliverLocal(event);

    if (this.redisPub && this.redisPub.status === 'ready') {
      void this.redisPub.publish(
        REDIS_CHANNEL,
        JSON.stringify({ origin: this.instanceId, event }),
      );
    }
  }

  private deliverLocal(event: WsBroadcastEvent): void {
    const clients = this.clientsByMatch.get(event.matchId);
    if (!clients || clients.size === 0) return;

    const serialized = JSON.stringify(event);

    for (const client of clients) {
      if (client.ws.readyState !== WebSocket.OPEN) {
        clients.delete(client);
        continue;
      }

      if (client.isReplaying) {
        client.buffer.push(event);
        continue;
      }

      if (event.type === 'ball') {
        if (event.seq <= client.lastSentSeq) {
          continue; // Strict duplicate guard
        }
        client.lastSentSeq = event.seq;
      }

      client.ws.send(serialized);
    }
  }

  getConnectedCount(matchId?: string): number {
    if (matchId) {
      return this.clientsByMatch.get(matchId)?.size ?? 0;
    }
    let total = 0;
    for (const set of this.clientsByMatch.values()) {
      total += set.size;
    }
    return total;
  }

  close(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    this.wss?.close();
    this.redisPub?.disconnect();
    this.redisSub?.disconnect();
  }
}

export const wsHub = new MatchWebSocketHub();
