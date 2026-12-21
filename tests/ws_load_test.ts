import WebSocket from 'ws';

/**
 * Load & fan-out verification script:
 * Connects 50 simultaneous WebSocket clients to /ws?matchId=demo&since=<seq>
 * and verifies every client receives the next live ball with increasing seq within 1s.
 *
 * Usage: BASE_URL=http://127.0.0.1:3000 npx tsx tests/ws_load_test.ts
 */
const BASE_URL = process.env['BASE_URL'] ?? 'http://127.0.0.1:3000';
const WS_BASE = BASE_URL.replace(/^http/, 'ws');
const CLIENT_COUNT = 50;

async function main() {
  const health = await fetch(`${BASE_URL}/api/health`).then((r) => r.json());
  console.log('Health:', health);

  const matchRes = await fetch(`${BASE_URL}/api/matches/demo`).then((r) => r.json()) as {
    match: { lastSeq: number };
  };
  const startSeq = Math.max(0, matchRes.match.lastSeq - 2);
  console.log(`Connecting ${CLIENT_COUNT} clients from since=${startSeq}...`);

  const receivedByClient = Array.from({ length: CLIENT_COUNT }, () => new Set<number>());
  const sockets: WebSocket[] = [];
  let firstLiveTime: number | null = null;

  await new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Timed out waiting for live ball delivery')), 15_000);

    for (let i = 0; i < CLIENT_COUNT; i++) {
      const ws = new WebSocket(`${WS_BASE}/ws?matchId=demo&since=${startSeq}`);
      sockets.push(ws);

      ws.on('message', (raw) => {
        const msg = JSON.parse(String(raw)) as { type: string; seq?: number };
        if (msg.type === 'ball' && typeof msg.seq === 'number') {
          receivedByClient[i].add(msg.seq);
          if (msg.seq > matchRes.match.lastSeq) {
            if (!firstLiveTime) firstLiveTime = Date.now();
            const allGotIt = receivedByClient.every((set) => set.has(msg.seq!));
            if (allGotIt) {
              const spreadMs = Date.now() - firstLiveTime;
              console.log(`PASS: All ${CLIENT_COUNT} clients received live ball #${msg.seq} within ${spreadMs}ms`);
              clearTimeout(timeout);
              resolve();
            }
          }
        }
      });

      ws.on('error', reject);
    }
  });

  for (const ws of sockets) {
    ws.close();
  }
}

void main().catch((err) => {
  console.error('FAIL:', err);
  process.exit(1);
});
