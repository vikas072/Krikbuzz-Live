# Krikbuzz Live

A full-stack real-time cricket match centre with a continuously running ball simulator, sequenced WebSocket fan-out with race-free replay recovery, over predictions with live leaderboard, rate-limited & AI-moderated fan chat, and grounded Gemini AI commentary & Q&A.

## Architecture

- **Frontend (`src/`)**: React 19 + TypeScript + Vite + Tailwind CSS + Lucide React. Mobile-first responsive broadcast layout with a 3-zone desktop header, 12-column live dashboard, thumb-zone mobile tab bar, offline scorecard caching (`public/sw.js`), Web Push wicket alerts, and Voice "Ask the Match" (Web Speech API).
- **Backend (`server.ts`, `src/server/`)**: Express + native `ws` WebSocketServer attached to the same HTTP server on port `3000`.
  - `src/server/cricket.ts` — pure cricket scoring engine (legal overs, run rate, strike rate, economy, bucket scoring, fallback commentary & moderation).
  - `src/server/matchService.ts` — persistent match state, per-match mutex lock, singleton 3-second continuous ball simulator (`demo`), atomic transaction-safe prediction scoring.
  - `src/server/wsHub.ts` — WebSocket hub with optional Redis pub/sub bridge (`REDIS_URL`) for horizontal multi-instance fan-out.
  - `src/server/gemini.ts` — server-side `@google/genai` Interactions API (`gemini-helium`) for non-blocking ball commentary, grounded "Ask the Match" Q&A, chat moderation, and innings summary highlights.
  - `src/server/auth.ts` — hybrid authentication accepting both bcrypt+JWT tokens (`/api/auth/signup`, `/api/auth/login`) and Firebase Google Sign-In ID tokens, plus sliding-window chat rate limiting (5 msgs / 10s).
- **Database (`src/db/`)**: PostgreSQL (Cloud SQL) managed via **Drizzle ORM** (note: Cloud SQL in AI Studio uses Drizzle ORM instead of Prisma).
  - Tables: `users`, `matches`, `innings`, `players`, `balls`, `predictions`, `leaderboard_scores`, `chat_messages`.
  - Strict unique constraints on `(match_id, seq)` and `(user_id, match_id, innings, over)` prevent duplicate deliveries or double predictions.

## Key Engineering Walkthrough Answers

### 1. How a reconnecting fan gets missed balls (no race condition)
When a client connects to `/ws?matchId=demo&since=<lastSeq>`:
1. The server registers the socket inside the match subscriber set **immediately in buffering mode** *before* querying PostgreSQL.
2. Any live balls broadcast while the DB replay query is running are appended to that socket's private buffer.
3. The server streams every DB ball with `seq > since` in strict ascending order, updating `lastSentSeq`.
4. The server flushes the buffer, skipping any event with `seq <= lastSentSeq` (deduplication), then flips the socket to direct live mode.
5. The client also tracks `lastSeqRef` and `seenSeqsRef` to stay strictly idempotent across reconnects.

### 2. How we stop the AI from inventing stats
- `POST /api/matches/:id/ask` constructs a structured JSON snapshot directly from PostgreSQL (`innings`, `topBatters`, `topBowlers`, `totals`, `recentBalls`).
- The Gemini system instruction strictly forbids estimating or adding any stat outside the JSON and mandates a polite refusal when the data cannot answer the question.
- Ball commentary is generated asynchronously *after* the ball is persisted and broadcast over WebSocket, so Gemini never blocks live scoring, and a deterministic fallback guarantees every delivery always has a grounded line.

### 3. What breaks first at 100,000 fans
- First bottleneck: **single Node.js process WebSocket fan-out memory & event loop** (plus DB replay stampede on a brief network blip).
- Mitigation path:
  - Horizontally scale multiple stateless WS gateway nodes using the built-in **Redis pub/sub** bridge (`REDIS_URL`).
  - Cache the latest 60–120 serialized balls per match in **Redis sorted sets** so reconnect replays hit memory instead of hammering PostgreSQL.
  - Batch/fan-out JSON serialization once per tick (already done in `deliverLocal`) and enforce jittered client reconnect backoff (already done in `useMatchLive`).

## Required API Contract

| Method | Route | Auth | Notes |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | `{ "status": "ok" }` |
| `POST` | `/api/auth/signup` | Public | `{ email, password, name }` → `{ token, user }` (always role `fan`) |
| `POST` | `/api/auth/login` | Public | `{ email, password }` → `{ token, user }` |
| `GET` | `/api/matches` | Public | Lists matches including `demo` |
| `GET` | `/api/matches/:id` | Public | Full scoreboard snapshot, players, innings summaries |
| `GET` | `/api/matches/:id/balls?since=<seq>` | Public | `{ balls: [...] }` after `seq`, ascending |
| `POST` | `/api/matches/:id/predictions` | Bearer | `{ innings, over, bucket: "0-5" \| "6-10" \| "11+" }` |
| `GET` | `/api/matches/:id/leaderboard` | Public | Live ranked standings |
| `GET` / `POST` | `/api/matches/:id/chat` | Public / Bearer | Rate limit 5/10s (429), AI moderation (422) |
| `POST` | `/api/matches/:id/ask` | Public | `{ question }` → `{ answer, grounded }` |
| `POST` | `/api/matches/:id/simulate` | **Admin only** | Triggers immediate delivery (optional `action`) |
| `WS` | `/ws?matchId=demo&since=<seq>` | Public | Streams `{ type: "ball", seq, matchId, ball, score, commentary }` |

## Running & Testing

```bash
# Install dependencies
npm install

# Run development full-stack server (port 3000)
npm run dev

# Build frontend
npm run build

# Run unit tests
npx tsx --test tests/cricket.test.ts

# Run 50-client WebSocket fan-out load test (while server is running)
BASE_URL=http://127.0.0.1:3000 npx tsx tests/ws_load_test.ts
```

## Environment Variables

See `.env.example` for `GEMINI_API_KEY`, `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`, `SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD`, and optional `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and `REDIS_URL`.
