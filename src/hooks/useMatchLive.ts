import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  BallRecord,
  ChatMessageRecord,
  LeaderboardEntry,
  LivePollRecord,
  MatchSnapshot,
} from '../types/match.ts';

export type ConnectionState = 'connecting' | 'live' | 'reconnecting' | 'offline';

const cacheKeyFor = (id: string) => `krikbuzz_offline_snapshot_${id}`;

interface UseMatchLiveOptions {
  matchId: string;
  wicketAlertsEnabled: boolean;
  onWicket?: (ball: BallRecord) => void;
  onBallPulse?: (ball: BallRecord) => void;
}

export function useMatchLive({
  matchId,
  wicketAlertsEnabled,
  onWicket,
  onBallPulse,
}: UseMatchLiveOptions) {
  const [snapshot, setSnapshot] = useState<MatchSnapshot | null>(null);
  const [balls, setBalls] = useState<BallRecord[]>([]);
  const [chat, setChat] = useState<ChatMessageRecord[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [polls, setPolls] = useState<LivePollRecord[]>([]);
  const [connectionState, setConnectionState] = useState<ConnectionState>('connecting');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [replayedCount, setReplayedCount] = useState(0);

  const lastSeqRef = useRef<number>(0);
  const seenSeqsRef = useRef<Set<number>>(new Set());
  const activeMatchRef = useRef<string>(matchId);
  const wicketCallbackRef = useRef(onWicket);
  const pulseCallbackRef = useRef(onBallPulse);
  const wicketAlertsRef = useRef(wicketAlertsEnabled);
  const snapshotRefreshTimer = useRef<number | null>(null);

  activeMatchRef.current = matchId;
  wicketCallbackRef.current = onWicket;
  pulseCallbackRef.current = onBallPulse;
  wicketAlertsRef.current = wicketAlertsEnabled;

  const fetchSnapshot = useCallback(async () => {
    const requestedMatchId = matchId;
    try {
      const res = await fetch(`/api/matches/${encodeURIComponent(requestedMatchId)}`);
      if (!res.ok) throw new Error('Unable to load live match data.');
      const data = (await res.json()) as MatchSnapshot;
      if (activeMatchRef.current !== requestedMatchId) return null;
      setSnapshot(data);
      setError(null);
      try {
        localStorage.setItem(cacheKeyFor(requestedMatchId), JSON.stringify(data));
      } catch {
        // Ignore storage quota errors
      }
      return data;
    } catch (err) {
      if (activeMatchRef.current !== requestedMatchId) return null;
      // Offline PWA fallback: display last cached scorecard snapshot for this match
      try {
        const cached = localStorage.getItem(cacheKeyFor(requestedMatchId));
        if (cached) {
          const parsed = JSON.parse(cached) as MatchSnapshot;
          setSnapshot(parsed);
        }
      } catch {
        // Ignore invalid cache
      }
      setError(err instanceof Error ? err.message : 'Network error loading match.');
      return null;
    }
  }, [matchId]);

  const scheduleSnapshotRefresh = useCallback(() => {
    if (snapshotRefreshTimer.current !== null) return;
    snapshotRefreshTimer.current = window.setTimeout(() => {
      snapshotRefreshTimer.current = null;
      void fetchSnapshot();
    }, 180);
  }, [fetchSnapshot]);

  const fetchInitialData = useCallback(async () => {
    const requestedMatchId = matchId;
    setLoading(true);
    const [snap, chatRes, lbRes, pollsRes] = await Promise.all([
      fetchSnapshot(),
      fetch(`/api/matches/${encodeURIComponent(requestedMatchId)}/chat`).catch(() => null),
      fetch(`/api/matches/${encodeURIComponent(requestedMatchId)}/leaderboard`).catch(() => null),
      fetch(`/api/matches/${encodeURIComponent(requestedMatchId)}/polls`).catch(() => null),
    ]);

    if (activeMatchRef.current !== requestedMatchId) return;

    if (snap) {
      const initialBalls = snap.recentBalls ?? [];
      setBalls(initialBalls);
      const maxSeq = initialBalls.reduce((max, b) => Math.max(max, b.seq), snap.match.lastSeq);
      lastSeqRef.current = maxSeq;
      seenSeqsRef.current = new Set(initialBalls.map((b) => b.seq));
    }

    if (chatRes && chatRes.ok) {
      const chatData = (await chatRes.json()) as { messages?: ChatMessageRecord[] };
      if (activeMatchRef.current === requestedMatchId) setChat(chatData.messages ?? []);
    }

    if (lbRes && lbRes.ok) {
      const lbData = (await lbRes.json()) as { leaderboard?: LeaderboardEntry[] };
      if (activeMatchRef.current === requestedMatchId) setLeaderboard(lbData.leaderboard ?? []);
    }

    if (pollsRes && pollsRes.ok) {
      const pollData = (await pollsRes.json()) as { polls?: LivePollRecord[] };
      if (activeMatchRef.current === requestedMatchId) setPolls(pollData.polls ?? []);
    }

    if (activeMatchRef.current === requestedMatchId) setLoading(false);
  }, [fetchSnapshot, matchId]);

  const refreshLeaderboard = useCallback(async () => {
    const requestedMatchId = matchId;
    try {
      const res = await fetch(`/api/matches/${encodeURIComponent(requestedMatchId)}/leaderboard`);
      if (res.ok && activeMatchRef.current === requestedMatchId) {
        const data = (await res.json()) as { leaderboard?: LeaderboardEntry[] };
        setLeaderboard(data.leaderboard ?? []);
      }
    } catch {
      // Non-fatal
    }
  }, [matchId]);

  useEffect(() => {
    let active = true;
    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let attempt = 0;

    // Reset per-match state immediately so switching fixtures never flashes stale data
    lastSeqRef.current = 0;
    seenSeqsRef.current = new Set();
    setBalls([]);
    setChat([]);
    setLeaderboard([]);
    setPolls([]);
    setReplayedCount(0);
    setError(null);
    setSnapshot(null);
    setLoading(true);
    try {
      const cached = localStorage.getItem(cacheKeyFor(matchId));
      if (cached) {
        const parsed = JSON.parse(cached) as MatchSnapshot;
        if (parsed?.match?.id === matchId) {
          setSnapshot(parsed);
        }
      }
    } catch {
      // Ignore invalid cache
    }

    const connect = () => {
      if (!active) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${protocol}//${window.location.host}/ws?matchId=${encodeURIComponent(matchId)}&since=${lastSeqRef.current}`;

      setConnectionState(attempt === 0 ? 'connecting' : 'reconnecting');
      ws = new WebSocket(url);

      ws.onopen = () => {
        if (!active) return;
        attempt = 0;
        setConnectionState('live');
        setError(null);
      };

      ws.onmessage = (event) => {
        if (!active) return;
        try {
          const payload = JSON.parse(String(event.data)) as {
            type: string;
            seq?: number;
            ball?: BallRecord;
            commentary?: string;
            source?: string;
            message?: ChatMessageRecord;
            leaderboard?: LeaderboardEntry[];
            innings?: number;
            summary?: string;
            highlights?: string[];
            poll?: LivePollRecord;
            viewers?: number;
          };

          if (payload.type === 'connected' && typeof payload.viewers === 'number') {
            setSnapshot((prev) => (prev ? { ...prev, viewers: payload.viewers! } : prev));
            return;
          }

          if (payload.type === 'ball' && payload.ball && typeof payload.seq === 'number') {
            const seq = payload.seq;
            if (seenSeqsRef.current.has(seq) || seq <= lastSeqRef.current) {
              return;
            }
            seenSeqsRef.current.add(seq);
            const wasBehind = seq > lastSeqRef.current + 1 && lastSeqRef.current > 0;
            lastSeqRef.current = seq;
            if (wasBehind) {
              setReplayedCount((c) => c + 1);
            }

            const incomingBall = payload.ball;
            setBalls((prev) => [incomingBall, ...prev].slice(0, 60));
            scheduleSnapshotRefresh();
            pulseCallbackRef.current?.(incomingBall);

            if (incomingBall.isWicket) {
              wicketCallbackRef.current?.(incomingBall);
              if (
                wicketAlertsRef.current &&
                'Notification' in window &&
                Notification.permission === 'granted'
              ) {
                try {
                  new Notification(`WICKET! ${incomingBall.batter}`, {
                    body: incomingBall.commentary,
                    tag: `wicket-${seq}`,
                  });
                } catch {
                  // Ignore notification errors inside sandboxed iframes
                }
              }
            }
            return;
          }

          if (
            payload.type === 'commentary' &&
            typeof payload.seq === 'number' &&
            payload.commentary
          ) {
            setBalls((prev) =>
              prev.map((b) =>
                b.seq === payload.seq
                  ? {
                      ...b,
                      commentary: payload.commentary!,
                      commentarySource: payload.source ?? 'ai',
                    }
                  : b,
              ),
            );
            return;
          }

          if (payload.type === 'chat' && payload.message) {
            const msg = payload.message;
            setChat((prev) => {
              if (prev.some((m) => m.id === msg.id)) return prev;
              return [...prev, msg].slice(-80);
            });
            return;
          }

          if (payload.type === 'leaderboard' && Array.isArray(payload.leaderboard)) {
            setLeaderboard(payload.leaderboard);
            return;
          }

          if (payload.type === 'poll' && payload.poll) {
            const updatedPoll = payload.poll;
            setPolls((prev) => {
              const exists = prev.some((p) => p.id === updatedPoll.id);
              if (!exists) return [...prev, updatedPoll];
              return prev.map((p) => (p.id === updatedPoll.id ? updatedPoll : p));
            });
            return;
          }

          if (payload.type === 'summary' && typeof payload.innings === 'number') {
            scheduleSnapshotRefresh();
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onclose = () => {
        if (!active) return;
        setConnectionState(navigator.onLine ? 'reconnecting' : 'offline');
        const delay = Math.min(8000, 600 * Math.pow(1.6, attempt));
        attempt += 1;
        reconnectTimer = window.setTimeout(connect, delay);
      };

      ws.onerror = () => {
        ws?.close();
      };
    };

    const handleOnline = () => {
      if (ws?.readyState !== WebSocket.OPEN) {
        attempt = 0;
        connect();
      }
    };
    const handleOffline = () => setConnectionState('offline');

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    void fetchInitialData().then(() => {
      if (active) connect();
    });

    return () => {
      active = false;
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (reconnectTimer !== null) clearTimeout(reconnectTimer);
      if (snapshotRefreshTimer.current !== null) clearTimeout(snapshotRefreshTimer.current);
      ws?.close();
    };
  }, [fetchInitialData, matchId, scheduleSnapshotRefresh]);

  const updatePoll = useCallback((updatedPoll: LivePollRecord) => {
    setPolls((prev) => {
      const exists = prev.some((p) => p.id === updatedPoll.id);
      if (!exists) return [...prev, updatedPoll];
      return prev.map((p) => (p.id === updatedPoll.id ? updatedPoll : p));
    });
  }, []);

  return {
    snapshot,
    balls,
    chat,
    leaderboard,
    polls,
    connectionState,
    loading,
    error,
    replayedCount,
    refreshSnapshot: fetchSnapshot,
    refreshLeaderboard,
    updatePoll,
  };
}
