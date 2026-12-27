import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import { and, desc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { closePool, db } from './src/db/index.ts';
import { chatMessages, predictions, users } from './src/db/schema.ts';
import {
  createLocalUser,
  findUserByEmail,
  hasAnyAdminUser,
  toPublicUser,
} from './src/db/users.ts';
import {
  chatRateLimiter,
  hashPassword,
  requireAdmin,
  requireAuth,
  signAuthToken,
  verifyPassword,
  type AuthRequest,
} from './src/server/auth.ts';
import { getDeliveryOverNumber } from './src/server/cricket.ts';
import { answerMatchQuestion, moderateChatMessage } from './src/server/gemini.ts';
import {
  buildGroundedContext,
  getBallsSince,
  getChatHistory,
  getHeadToHeadHistory,
  getLeaderboard,
  getMatchSnapshot,
  getReplayEventsSince,
  getSimulatorStatus,
  listMatches,
  simulateNextBall,
  startDemoSimulator,
  stopDemoSimulator,
  updateSimulatorConfig,
} from './src/server/matchService.ts';
import { castPollVote, getMatchPolls } from './src/server/polls.ts';
import { wsHub } from './src/server/wsHub.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const signupSchema = z.object({
  email: z.string().email('Please enter a valid email address.'),
  password: z.string().min(6, 'Password must be at least 6 characters.'),
  name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(60),
});

const loginSchema = z.object({
  email: z.string().email('Please enter a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
});

const predictionSchema = z.object({
  innings: z.number().int().min(1).max(2),
  over: z.number().int().min(1).max(50),
  bucket: z.enum(['0-5', '6-10', '11+']),
});

const chatSchema = z.object({
  text: z.string().trim().min(1, 'Message cannot be empty.').max(400, 'Message too long (max 400 chars).'),
});

const askSchema = z.object({
  question: z.string().trim().min(2, 'Please ask a question.').max(300, 'Question too long.'),
});

const simulateSchema = z
  .object({
    action: z.enum(['next', 'wicket', 'six', 'four', 'wide', 'noball', 'dot']).optional(),
  })
  .optional();

function formatZodError(error: z.ZodError): string {
  return error.issues[0]?.message ?? 'Invalid request payload.';
}

const pollVoteSchema = z.object({
  optionId: z.string().trim().min(1, 'Poll option is required.').max(40),
  voterKey: z.string().trim().max(120).optional(),
});

const simulatorConfigSchema = z.object({
  running: z.boolean().optional(),
  intervalMs: z.number().int().min(1000).max(10000).optional(),
});

async function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), geolocation=()');
    next();
  });
  app.use(express.json({ limit: '1mb' }));

  // Health check (Required contract)
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok' });
  });

  // Readiness probe verifying database connectivity for production deploys
  app.get('/api/ready', async (_req: Request, res: Response) => {
    try {
      await db.execute(sql`SELECT 1`);
      res.json({
        status: 'ok',
        db: 'connected',
        wsClients: wsHub.getConnectedCount(),
        uptimeSeconds: Math.round(process.uptime()),
      });
    } catch (error) {
      console.error('Readiness check failed:', error);
      res.status(503).json({ status: 'unavailable', db: 'disconnected' });
    }
  });

  // Admin bootstrap status (safe boolean metadata only)
  app.get('/api/auth/admin-status', async (_req: Request, res: Response) => {
    try {
      const envConfigured = Boolean(
        process.env['ADMIN_EMAIL']?.trim() && process.env['ADMIN_PASSWORD']?.trim(),
      );
      const hasAdmin = envConfigured || (await hasAnyAdminUser());
      res.json({ hasAdmin, envConfigured });
    } catch (error) {
      console.error('Admin status check failed:', error);
      res.status(500).json({ error: 'Unable to check admin status.' });
    }
  });

  // One-time admin claim route (locks immediately once an admin exists or ADMIN_PASSWORD is set)
  app.post('/api/auth/claim-admin', async (req: Request, res: Response) => {
    try {
      const envPassword = process.env['ADMIN_PASSWORD']?.trim();
      if (envPassword) {
        res.status(403).json({ error: 'Admin account is configured via environment secrets.' });
        return;
      }
      if (await hasAnyAdminUser()) {
        res.status(403).json({ error: 'An admin account has already been claimed.' });
        return;
      }
      const parsed = signupSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }
      const passwordHash = await hashPassword(parsed.data.password);
      const existing = await findUserByEmail(parsed.data.email);
      let adminUser;
      if (existing) {
        const [updated] = await db
          .update(users)
          .set({ role: 'admin', passwordHash, name: parsed.data.name })
          .where(eq(users.id, existing.id))
          .returning();
        adminUser = updated;
      } else {
        adminUser = await createLocalUser({
          email: parsed.data.email,
          name: parsed.data.name,
          passwordHash,
          role: 'admin',
        });
      }
      const publicUser = toPublicUser(adminUser);
      const token = signAuthToken(publicUser);
      res.status(201).json({ token, user: publicUser });
    } catch (error) {
      console.error('Claim admin error:', error);
      res.status(500).json({ error: 'Failed to set up admin account.' });
    }
  });

  // POST /api/auth/signup — ALWAYS assigns role: 'fan'
  app.post('/api/auth/signup', async (req: Request, res: Response) => {
    try {
      const parsed = signupSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }

      const existing = await findUserByEmail(parsed.data.email);
      if (existing) {
        res.status(409).json({ error: 'An account with this email already exists.' });
        return;
      }

      const passwordHash = await hashPassword(parsed.data.password);
      const created = await createLocalUser({
        email: parsed.data.email,
        name: parsed.data.name,
        passwordHash,
        role: 'fan',
      });
      const publicUser = toPublicUser(created);
      const token = signAuthToken(publicUser);

      res.status(201).json({ token, user: publicUser });
    } catch (error: unknown) {
      const code = (error as { code?: string; cause?: { code?: string } })?.code
        ?? (error as { cause?: { code?: string } })?.cause?.code;
      if (code === '23505') {
        res.status(409).json({ error: 'An account with this email already exists.' });
        return;
      }
      console.error('Signup failed:', error);
      res.status(500).json({ error: 'Could not create account. Please try again.' });
    }
  });

  // POST /api/auth/login
  app.post('/api/auth/login', async (req: Request, res: Response) => {
    try {
      const parsed = loginSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }

      const normalizedEmail = parsed.data.email.trim().toLowerCase();
      const envAdminEmail = process.env['ADMIN_EMAIL']?.trim().toLowerCase();
      const envAdminPassword = process.env['ADMIN_PASSWORD']?.trim();

      // Server-env admin account login
      if (
        envAdminEmail &&
        envAdminPassword &&
        normalizedEmail === envAdminEmail &&
        parsed.data.password === envAdminPassword
      ) {
        const passwordHash = await hashPassword(envAdminPassword);
        let adminRow = await findUserByEmail(envAdminEmail);
        if (!adminRow) {
          adminRow = await createLocalUser({
            email: envAdminEmail,
            name: 'Match Admin',
            passwordHash,
            role: 'admin',
          });
        } else if (adminRow.role !== 'admin') {
          const [promoted] = await db
            .update(users)
            .set({ role: 'admin', passwordHash })
            .where(eq(users.id, adminRow.id))
            .returning();
          adminRow = promoted;
        }
        const publicUser = toPublicUser(adminRow);
        res.json({ token: signAuthToken(publicUser), user: publicUser });
        return;
      }

      const userRow = await findUserByEmail(normalizedEmail);
      if (!userRow || !userRow.passwordHash) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }

      const valid = await verifyPassword(parsed.data.password, userRow.passwordHash);
      if (!valid) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }

      const publicUser = toPublicUser(userRow);
      res.json({ token: signAuthToken(publicUser), user: publicUser });
    } catch (error) {
      console.error('Login failed:', error);
      res.status(500).json({ error: 'Could not sign in. Please try again.' });
    }
  });

  // GET /api/auth/me — resolves either local JWT or Firebase ID token
  app.get('/api/auth/me', requireAuth, (req: AuthRequest, res: Response) => {
    res.json({ user: req.user });
  });

  // GET /api/matches (Required contract)
  app.get('/api/matches', async (_req: Request, res: Response) => {
    try {
      const items = await listMatches();
      res.json({ matches: items });
    } catch (error) {
      console.error('Failed to list matches:', error);
      res.status(500).json({ error: 'Failed to load matches.' });
    }
  });

  // GET /api/matches/:id — full rich scoreboard snapshot
  app.get('/api/matches/:id', async (req: Request, res: Response) => {
    try {
      const matchId = String(req.params.id);
      const snapshot = await getMatchSnapshot(matchId);
      if (!snapshot) {
        res.status(404).json({ error: 'Match not found.' });
        return;
      }
      res.json(snapshot);
    } catch (error) {
      console.error('Failed to load match snapshot:', error);
      res.status(500).json({ error: 'Failed to load match details.' });
    }
  });

  // GET /api/matches/:id/balls?since=<seq> (Required contract)
  app.get('/api/matches/:id/balls', async (req: Request, res: Response) => {
    try {
      const matchId = String(req.params.id);
      const sinceRaw = req.query.since;
      const sinceNum = typeof sinceRaw === 'string' ? Number.parseInt(sinceRaw, 10) : 0;
      const since = Number.isFinite(sinceNum) && sinceNum >= 0 ? sinceNum : 0;

      const ballList = await getBallsSince(matchId, since);
      res.json({ balls: ballList });
    } catch (error) {
      console.error('Failed to fetch balls:', error);
      res.status(500).json({ error: 'Failed to load deliveries.' });
    }
  });

  // POST /api/matches/:id/predictions (Required contract)
  app.post('/api/matches/:id/predictions', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const matchId = String(req.params.id);
      const parsed = predictionSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }

      const snapshot = await getMatchSnapshot(matchId);
      if (!snapshot || !snapshot.score) {
        res.status(404).json({ error: 'Match not found.' });
        return;
      }

      const { innings: predInnings, over: predOver, bucket } = parsed.data;
      const currentInnings = snapshot.match.currentInnings;
      const currentOverInProgress = getDeliveryOverNumber(snapshot.score.legalBalls);

      if (predOver > snapshot.match.maxOvers) {
        res.status(400).json({ error: `Over must be between 1 and ${snapshot.match.maxOvers}.` });
        return;
      }

      // Lock predictions once the target over has started (or innings has already passed)
      if (
        predInnings < currentInnings ||
        (predInnings === currentInnings && predOver <= currentOverInProgress)
      ) {
        res.status(409).json({
          error: `Predictions for innings ${predInnings}, over ${predOver} are locked because that over has already started.`,
        });
        return;
      }

      const existing = await db
        .select({ id: predictions.id })
        .from(predictions)
        .where(
          and(
            eq(predictions.userId, req.user!.id),
            eq(predictions.matchId, matchId),
            eq(predictions.innings, predInnings),
            eq(predictions.over, predOver),
          ),
        )
        .limit(1);

      if (existing[0]) {
        res.status(409).json({
          error: 'You have already submitted a prediction for this over.',
        });
        return;
      }

      const [created] = await db
        .insert(predictions)
        .values({
          userId: req.user!.id,
          matchId,
          innings: predInnings,
          over: predOver,
          bucket,
          status: 'pending',
        })
        .returning();

      res.status(201).json({ prediction: created });
    } catch (error: unknown) {
      const code = (error as { code?: string; cause?: { code?: string } })?.code
        ?? (error as { cause?: { code?: string } })?.cause?.code;
      if (code === '23505') {
        res.status(409).json({
          error: 'You have already submitted a prediction for this over.',
        });
        return;
      }
      console.error('Prediction failed:', error);
      res.status(500).json({ error: 'Could not save prediction.' });
    }
  });

  // GET /api/matches/:id/predictions/me — authenticated user's predictions
  app.get('/api/matches/:id/predictions/me', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const matchId = String(req.params.id);
      const rows = await db
        .select()
        .from(predictions)
        .where(and(eq(predictions.matchId, matchId), eq(predictions.userId, req.user!.id)))
        .orderBy(desc(predictions.createdAt))
        .limit(40);
      res.json({ predictions: rows });
    } catch (error) {
      console.error('Failed to load user predictions:', error);
      res.status(500).json({ error: 'Failed to load your predictions.' });
    }
  });

  // GET /api/matches/:id/history — PostgreSQL-persisted head-to-head encounters
  app.get('/api/matches/:id/history', async (req: Request, res: Response) => {
    try {
      const matchId = String(req.params.id);
      const encounters = await getHeadToHeadHistory(matchId);
      if (!encounters) {
        res.status(404).json({ error: 'Match not found.' });
        return;
      }
      res.json({ encounters });
    } catch (error) {
      console.error('Failed to load head-to-head history:', error);
      res.status(500).json({ error: 'Failed to load match history.' });
    }
  });

  // GET /api/matches/:id/polls — live fan polls
  app.get('/api/matches/:id/polls', async (req: Request, res: Response) => {
    try {
      const matchId = String(req.params.id);
      const snapshot = await getMatchSnapshot(matchId);
      const polls = getMatchPolls(matchId, snapshot?.match.teamA, snapshot?.match.teamB);
      res.json({ polls });
    } catch (error) {
      console.error('Failed to load polls:', error);
      res.status(500).json({ error: 'Failed to load polls.' });
    }
  });

  // POST /api/matches/:id/polls/:pollId/vote — cast live fan poll vote & broadcast via WS
  app.post('/api/matches/:id/polls/:pollId/vote', (req: Request, res: Response) => {
    const matchId = String(req.params.id);
    const pollId = String(req.params.pollId);
    const parsed = pollVoteSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }

    const voterKey = parsed.data.voterKey?.trim() || `${req.ip ?? 'anon'}`;
    const result = castPollVote(matchId, pollId, parsed.data.optionId, voterKey);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    wsHub.broadcast({
      type: 'poll',
      matchId,
      poll: result.poll,
    });
    res.json({ poll: result.poll });
  });

  // GET /api/matches/:id/leaderboard (Required contract)
  app.get('/api/matches/:id/leaderboard', async (req: Request, res: Response) => {
    try {
      const matchId = String(req.params.id);
      const rows = await getLeaderboard(matchId);
      res.json({ leaderboard: rows });
    } catch (error) {
      console.error('Failed to load leaderboard:', error);
      res.status(500).json({ error: 'Failed to load leaderboard.' });
    }
  });

  // GET /api/matches/:id/chat
  app.get('/api/matches/:id/chat', async (req: Request, res: Response) => {
    try {
      const matchId = String(req.params.id);
      const messages = await getChatHistory(matchId);
      res.json({ messages });
    } catch (error) {
      console.error('Failed to load chat messages:', error);
      res.status(500).json({ error: 'Failed to load chat.' });
    }
  });

  // POST /api/matches/:id/chat (Required contract: auth + 5/10s rate limit + AI moderation HTTP 422)
  app.post('/api/matches/:id/chat', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const matchId = String(req.params.id);
      const parsed = chatSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }

      const rateCheck = chatRateLimiter.check(`chat:${req.user!.id}`);
      if (!rateCheck.allowed) {
        res.setHeader('Retry-After', String(Math.ceil(rateCheck.retryAfterMs / 1000)));
        res.status(429).json({
          error: `Rate limit exceeded: max 5 messages every 10 seconds. Try again in ${Math.ceil(rateCheck.retryAfterMs / 1000)}s.`,
        });
        return;
      }

      const moderation = await moderateChatMessage(parsed.data.text);
      if (!moderation.allowed) {
        res.status(422).json({
          error: moderation.reason || 'Message blocked by AI moderation.',
          moderated: true,
        });
        return;
      }

      const [saved] = await db
        .insert(chatMessages)
        .values({
          matchId,
          userId: req.user!.id,
          userName: req.user!.name,
          text: parsed.data.text,
        })
        .returning();

      const payload = {
        id: saved.id,
        userId: saved.userId,
        userName: saved.userName,
        text: saved.text,
        createdAt: saved.createdAt.toISOString(),
      };

      wsHub.broadcast({
        type: 'chat',
        matchId,
        message: payload,
      });

      res.status(201).json({ message: payload });
    } catch (error) {
      console.error('Failed to post chat message:', error);
      res.status(500).json({ error: 'Could not send message.' });
    }
  });

  // POST /api/matches/:id/ask (Required contract: grounded Gemini Q&A)
  app.post('/api/matches/:id/ask', async (req: Request, res: Response) => {
    try {
      const matchId = String(req.params.id);
      const parsed = askSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: formatZodError(parsed.error) });
        return;
      }

      const context = await buildGroundedContext(matchId);
      if (!context) {
        res.status(404).json({ error: 'Match not found.' });
        return;
      }

      const result = await answerMatchQuestion(parsed.data.question, context);
      res.json({
        answer: result.answer,
        grounded: result.grounded,
        source: result.source,
      });
    } catch (error) {
      console.error('Ask the match failed:', error);
      res.status(500).json({ error: 'Could not answer the question right now.' });
    }
  });

  // GET /api/admin/simulator — ADMIN ONLY simulator status
  app.get('/api/admin/simulator', requireAuth, requireAdmin, (_req: AuthRequest, res: Response) => {
    res.json(getSimulatorStatus());
  });

  // POST /api/admin/simulator — ADMIN ONLY pause/resume & speed slider control
  app.post('/api/admin/simulator', requireAuth, requireAdmin, (req: AuthRequest, res: Response) => {
    const parsed = simulatorConfigSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    const status = updateSimulatorConfig(parsed.data);
    res.json(status);
  });

  // POST /api/matches/:id/simulate — ADMIN ONLY (Required contract)
  app.post(
    '/api/matches/:id/simulate',
    requireAuth,
    requireAdmin,
    async (req: AuthRequest, res: Response) => {
      try {
        const matchId = String(req.params.id);
        const parsed = simulateSchema.safeParse(req.body ?? {});
        const action = parsed.success ? parsed.data?.action : undefined;
        const forced = action && action !== 'next' ? action : undefined;

        const ball = await simulateNextBall(matchId, forced);
        res.json({ ball, seq: ball.seq });
      } catch (error) {
        console.error('Admin simulate failed:', error);
        res.status(500).json({ error: 'Could not simulate delivery.' });
      }
    },
  );

  // Unknown API routes return clean JSON 404
  app.use('/api/*', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Express error handler
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Unhandled API error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  });

  const httpServer = http.createServer(app);
  wsHub.attach(httpServer, getReplayEventsSince);

  const isProd = process.env['NODE_ENV'] === 'production';
  if (!isProd) {
    const hmrDisabled = process.env['DISABLE_HMR'] !== 'false';
    if (hmrDisabled) {
      // Vite 8 still injects /@vite/client with a hardcoded HMR port (24678) even when
      // hmr/ws are false in middlewareMode, causing an unhandled "WebSocket closed without opened."
      // rejection in proxied environments. Serve a lightweight client module with working CSS
      // helpers and no-op HMR hooks so no dead WebSocket connection is opened.
      const viteClientNoHmr = `const sheetsMap = new Map();
const linkSheetsMap = new Map();
if (typeof document !== "undefined") {
  document.querySelectorAll("style[data-vite-dev-id]").forEach((el) => {
    sheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
  document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id]').forEach((el) => {
    linkSheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
}
let lastInsertedStyle;
const cspNonce = typeof document !== "undefined"
  ? document.querySelector("meta[property=csp-nonce]")?.nonce
  : undefined;

function updateStyle(id, content) {
  if (linkSheetsMap.has(id)) return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement("style");
    style.setAttribute("type", "text/css");
    style.setAttribute("data-vite-dev-id", id);
    style.textContent = content;
    if (cspNonce) style.setAttribute("nonce", cspNonce);
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => {
        lastInsertedStyle = undefined;
      }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement("afterend", style);
    }
    lastInsertedStyle = style;
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}

function removeStyle(id) {
  if (linkSheetsMap.has(id)) {
    document
      .querySelectorAll('link[rel="stylesheet"][data-vite-dev-id="' + CSS.escape(id) + '"]')
      .forEach((el) => el.remove());
    linkSheetsMap.delete(id);
  }
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}

function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}

function injectQuery(url, queryToInject) {
  if (url[0] !== "." && url[0] !== "/") return url;
  const pathname = url.replace(/[?#].*$/, "");
  const { search, hash } = new URL(url, "http://vite.dev");
  return pathname + "?" + queryToInject + (search ? "&" + search.slice(1) : "") + (hash || "");
}

class ErrorOverlay extends (typeof HTMLElement !== "undefined" ? HTMLElement : class {}) {}

export { ErrorOverlay, createHotContext, injectQuery, removeStyle, updateStyle };
`;
      app.get('/@vite/client', (_req: Request, res: Response) => {
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.send(viteClientNoHmr);
      });
    }

    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: hmrDisabled ? false : { server: httpServer, path: '/vite-hmr' },
        ws: hmrDisabled ? false : undefined,
        watch: hmrDisabled ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        index: false,
        setHeaders: (res, filePath) => {
          if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (
            filePath.endsWith('sw.js') ||
            filePath.endsWith('manifest.webmanifest') ||
            filePath.endsWith('index.html')
          ) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      }),
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env['PORT'] ?? 3000);
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`Krikbuzz Live server running on http://0.0.0.0:${port} (${isProd ? 'production' : 'development'})`);
    startDemoSimulator();
  });

  const shutdown = () => {
    stopDemoSimulator();
    wsHub.close();
    httpServer.close(() => {
      void closePool().finally(() => process.exit(0));
    });
    // Force exit safety timer if open keep-alive sockets linger
    setTimeout(() => {
      void closePool().finally(() => process.exit(0));
    }, 5000).unref();
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  process.on('unhandledRejection', (reason) => {
    console.error('Unhandled promise rejection:', reason);
  });
}

void createApp().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
