import { GoogleGenAI } from '@google/genai';
import {
  buildFallbackCommentary,
  fallbackModerateChat,
  type DeliveryEventType,
} from './cricket.ts';

const GEMINI_MODEL = 'gemini-helium';
const COMMENTARY_MIN_INTERVAL_MS = 30_000; // Reserve free-tier 5 RPM quota for Ask the Match & moderation
const HIGH_IMPACT_EVENTS = new Set<DeliveryEventType>(['wicket', 'six', 'four']);

let cachedClient: GoogleGenAI | null = null;
let lastCommentaryCallAt = 0;
let quotaCooldownUntil = 0;

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env['GEMINI_API_KEY'];
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedClient;
}

function handleGeminiError(context: string, error: unknown): void {
  const message = error instanceof Error ? error.message : String(error);
  const isRateLimit = message.includes('429') || /rate limit|quota/i.test(message);

  if (isRateLimit) {
    const retryMatch = message.match(/retry in\s+(\d+(?:\.\d+)?)s/i);
    const retrySeconds = retryMatch ? Math.ceil(Number(retryMatch[1])) : 60;
    const nextAllowed = Date.now() + (retrySeconds + 2) * 1000;
    if (nextAllowed > quotaCooldownUntil) {
      quotaCooldownUntil = nextAllowed;
      console.info(
        `Gemini rate limit reached during ${context}; pausing AI calls for ${retrySeconds + 2}s and serving grounded fallback.`,
      );
    }
    return;
  }

  console.warn(`Gemini ${context} failed, using fallback:`, message);
}

function isQuotaAvailable(): boolean {
  return Date.now() >= quotaCooldownUntil;
}

export async function generateBallCommentary(input: {
  displayOver: string;
  battingTeam: string;
  batterName: string;
  bowlerName: string;
  eventType: DeliveryEventType;
  runsOffBat: number;
  extraRuns: number;
  totalRuns: number;
  wicketKind?: string | null;
  extraType?: string | null;
  scoreRuns: number;
  scoreWickets: number;
  scoreOvers: string;
}): Promise<{ text: string; source: 'ai' | 'fallback' }> {
  const fallback = buildFallbackCommentary(input);
  const ai = getAiClient();
  if (!ai || !isQuotaAvailable()) {
    return { text: fallback, source: 'fallback' };
  }

  // Only invoke Gemini for key match moments (wickets, sixes, fours) and respect spacing budget
  const now = Date.now();
  if (!HIGH_IMPACT_EVENTS.has(input.eventType) || now - lastCommentaryCallAt < COMMENTARY_MIN_INTERVAL_MS) {
    return { text: fallback, source: 'fallback' };
  }
  lastCommentaryCallAt = now;

  try {
    const facts = JSON.stringify({
      ball: input.displayOver,
      battingTeam: input.battingTeam,
      batter: input.batterName,
      bowler: input.bowlerName,
      event: input.eventType,
      runsOffBat: input.runsOffBat,
      extraRuns: input.extraRuns,
      totalRunsOnBall: input.totalRuns,
      wicketKind: input.wicketKind ?? null,
      extraType: input.extraType ?? null,
      teamScoreAfterBall: `${input.scoreRuns}/${input.scoreWickets} (${input.scoreOvers} ov)`,
    });

    const interaction = await ai.interactions.create({
      model: GEMINI_MODEL,
      system_instruction:
        'You are a crisp T20 cricket TV commentator. Write EXACTLY ONE lively sentence (max 22 words) describing ONLY the delivery facts provided. Never invent shots, player career stats, speeds, distances, or scores not present in the JSON facts. Return plain text only.',
      input: `Delivery facts: ${facts}`,
      generation_config: { thinking_level: 'minimal' },
      store: false,
    });

    const output = interaction.output_text?.trim();
    if (!output) {
      return { text: fallback, source: 'fallback' };
    }
    // Single clean line
    const cleaned = output.replace(/\s+/g, ' ').replace(/^["']|["']$/g, '').slice(0, 220);
    return { text: `${input.displayOver}: ${cleaned.replace(/^\d+\.\d+:\s*/, '')}`, source: 'ai' };
  } catch (error) {
    handleGeminiError('commentary', error);
    return { text: fallback, source: 'fallback' };
  }
}

export async function moderateChatMessage(text: string): Promise<{ allowed: boolean; reason: string }> {
  // Always run deterministic safety filter first for zero-latency catches
  const quickCheck = fallbackModerateChat(text);
  if (!quickCheck.allowed) {
    return quickCheck;
  }

  const ai = getAiClient();
  if (!ai || !isQuotaAvailable()) {
    return { allowed: true, reason: '' };
  }

  try {
    const interaction = await ai.interactions.create({
      model: GEMINI_MODEL,
      system_instruction:
        'You are a sports fan-chat moderator for a live cricket match. Allow enthusiastic banter, cheering, criticism of shots/tactics, and normal cricket conversation. Block ONLY genuinely abusive, hateful, harassing, sexually explicit, or threatening content. Return JSON matching the schema.',
      input: `Evaluate this chat message: ${JSON.stringify(text)}`,
      generation_config: { thinking_level: 'minimal' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            allowed: { type: 'boolean' },
            reason: { type: 'string' },
          },
          required: ['allowed', 'reason'],
        },
      },
      store: false,
    });

    const raw = interaction.output_text?.trim();
    if (!raw) {
      return { allowed: true, reason: '' };
    }
    const parsed = JSON.parse(raw) as { allowed?: boolean; reason?: string };
    if (parsed.allowed === false) {
      return {
        allowed: false,
        reason: parsed.reason?.trim() || 'Message blocked for violating fan chat guidelines.',
      };
    }
    return { allowed: true, reason: '' };
  } catch (error) {
    handleGeminiError('moderation', error);
    return { allowed: true, reason: '' };
  }
}

export interface GroundedMatchContext {
  match: {
    id: string;
    title: string;
    venue: string;
    format: string;
    maxOvers: number;
    status: string;
    teamA: string;
    teamB: string;
    currentInnings: number;
    tossInfo: string;
  };
  innings: Array<{
    number: number;
    battingTeam: string;
    bowlingTeam: string;
    runs: number;
    wickets: number;
    overs: string;
    legalBalls: number;
    runRate: number;
    fours: number;
    sixes: number;
    extras: number;
    target: number | null;
    status: string;
  }>;
  topBatters: Array<{
    name: string;
    team: string;
    runs: number;
    balls: number;
    fours: number;
    sixes: number;
    strikeRate: number;
    isOut: boolean;
  }>;
  topBowlers: Array<{
    name: string;
    team: string;
    overs: string;
    runsConceded: number;
    wickets: number;
    economy: number;
  }>;
  totals: {
    totalBallsRecorded: number;
    totalFours: number;
    totalSixes: number;
    totalWickets: number;
    totalExtras: number;
  };
  recentBalls: Array<{
    seq: number;
    over: string;
    batter: string;
    bowler: string;
    event: string;
    runs: number;
  }>;
}

export async function answerMatchQuestion(
  question: string,
  context: GroundedMatchContext,
): Promise<{ answer: string; grounded: boolean; source: 'ai' | 'fallback' }> {
  const ai = getAiClient();
  const contextJson = JSON.stringify(context, null, 2);

  if (ai && isQuotaAvailable()) {
    try {
      const interaction = await ai.interactions.create({
        model: GEMINI_MODEL,
        system_instruction: `You are Krikbuzz Live's grounded cricket analyst.
STRICT RULES:
1. Answer ONLY using the exact JSON match data provided below.
2. NEVER invent, estimate, extrapolate, or guess any player stat, score, wicket, over, weather, venue crowd, pitch report, historical record, or external fact not explicitly in the JSON.
3. If the question asks about anything NOT present in the JSON (such as weather, career stats, future match winners, umpires, pitch condition, ticket prices, or other matches), explicitly refuse in one polite sentence: "I can only answer using live recorded data for this match, and that information isn't available."
4. Keep answers concise (1–2 sentences), accurate to the exact number, and cite team/player names directly from the data.

MATCH DATA:
${contextJson}`,
        input: `Fan question: ${question}`,
        generation_config: { thinking_level: 'low' },
        store: false,
      });

      const answer = interaction.output_text?.trim();
      if (answer) {
        return { answer, grounded: true, source: 'ai' };
      }
    } catch (error) {
      handleGeminiError('Ask the Match', error);
    }
  }

  return {
    answer: deterministicAnswerMatchQuestion(question, context),
    grounded: true,
    source: 'fallback',
  };
}

function deterministicAnswerMatchQuestion(question: string, ctx: GroundedMatchContext): string {
  const q = question.toLowerCase();
  const activeInnings =
    ctx.innings.find((i) => i.number === ctx.match.currentInnings) ?? ctx.innings[0];

  if (!activeInnings) {
    return "I can only answer using live recorded data for this match, and no innings data is available yet.";
  }

  if (/(top scorer|most runs|highest score|leading scorer)/.test(q)) {
    const top = ctx.topBatters[0];
    if (!top || top.runs === 0) {
      return 'No runs have been scored off the bat yet in this match.';
    }
    return `${top.name} (${top.team}) is the top scorer with ${top.runs} runs off ${top.balls} balls (${top.fours} fours, ${top.sixes} sixes, SR ${top.strikeRate}).`;
  }

  if (/(most wickets|top bowler|best bowler|leading wicket)/.test(q)) {
    const top = ctx.topBowlers[0];
    if (!top || top.wickets === 0) {
      return 'No bowler has taken a wicket yet in this match.';
    }
    return `${top.name} (${top.team}) leads the bowling with ${top.wickets} wicket${top.wickets === 1 ? '' : 's'} for ${top.runsConceded} runs in ${top.overs} overs (econ ${top.economy}).`;
  }

  if (/(run rate|crr)/.test(q)) {
    return `${activeInnings.battingTeam}'s current run rate is ${activeInnings.runRate.toFixed(2)} runs per over at ${activeInnings.runs}/${activeInnings.wickets} (${activeInnings.overs} overs).`;
  }

  if (/(six|sixes|6s)/.test(q)) {
    return `There have been ${ctx.totals.totalSixes} sixes hit so far in the match (${activeInnings.sixes} in the current innings).`;
  }

  if (/(four|fours|4s|boundar)/.test(q)) {
    return `There have been ${ctx.totals.totalFours} fours hit so far in the match (${activeInnings.fours} in the current innings).`;
  }

  if (/(wicket|out|fallen)/.test(q)) {
    return `${activeInnings.wickets} wicket${activeInnings.wickets === 1 ? '' : 's'} have fallen in the current innings (${ctx.totals.totalWickets} total in the match).`;
  }

  if (/(over|overs)/.test(q)) {
    return `${activeInnings.battingTeam} have batted ${activeInnings.overs} overs (${activeInnings.legalBalls} legal deliveries) in innings ${activeInnings.number}.`;
  }

  if (/(score|runs|how many)/.test(q)) {
    const summary = ctx.innings
      .map((i) => `${i.battingTeam}: ${i.runs}/${i.wickets} (${i.overs} ov, RR ${i.runRate.toFixed(2)})`)
      .join(' · ');
    return `Current match score — ${summary}.`;
  }

  return "I can only answer using live recorded data for this match, and that information isn't available.";
}

export async function generateInningsSummary(input: {
  matchTitle: string;
  battingTeam: string;
  bowlingTeam: string;
  runs: number;
  wickets: number;
  overs: string;
  runRate: number;
  fours: number;
  sixes: number;
  extras: number;
  topBatter: { name: string; runs: number; balls: number } | null;
  topBowler: { name: string; wickets: number; runsConceded: number; overs: string } | null;
}): Promise<{ summary: string; highlights: string[] }> {
  const fallbackHighlights = [
    `${input.battingTeam} posted ${input.runs}/${input.wickets} in ${input.overs} overs at a run rate of ${input.runRate.toFixed(2)}.`,
    input.topBatter
      ? `${input.topBatter.name} led the batting with ${input.topBatter.runs} runs off ${input.topBatter.balls} balls.`
      : `Boundary tally reached ${input.fours} fours and ${input.sixes} sixes.`,
    input.topBowler && input.topBowler.wickets > 0
      ? `${input.topBowler.name} topped the bowling figures with ${input.topBowler.wickets}/${input.topBowler.runsConceded} in ${input.topBowler.overs} overs.`
      : `${input.bowlingTeam} conceded ${input.extras} extras across the innings.`,
  ];
  const fallbackSummary = `${input.battingTeam} finished their innings on ${input.runs}/${input.wickets} (${input.overs} ov).`;

  const ai = getAiClient();
  if (!ai || !isQuotaAvailable()) {
    return { summary: fallbackSummary, highlights: fallbackHighlights };
  }

  try {
    const interaction = await ai.interactions.create({
      model: GEMINI_MODEL,
      system_instruction:
        'Summarize the completed cricket innings strictly using the provided JSON stats. Provide 1 short summary sentence and EXACTLY 3 crisp highlight bullets. Never invent any fact or number.',
      input: JSON.stringify(input),
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            summary: { type: 'string' },
            highlights: {
              type: 'array',
              items: { type: 'string' },
            },
          },
          required: ['summary', 'highlights'],
        },
      },
      store: false,
    });
    const raw = interaction.output_text?.trim();
    if (!raw) return { summary: fallbackSummary, highlights: fallbackHighlights };
    const parsed = JSON.parse(raw) as { summary?: string; highlights?: string[] };
    const highlights = Array.isArray(parsed.highlights)
      ? parsed.highlights.slice(0, 3).filter(Boolean)
      : [];
    return {
      summary: parsed.summary?.trim() || fallbackSummary,
      highlights: highlights.length === 3 ? highlights : fallbackHighlights,
    };
  } catch (error) {
    handleGeminiError('innings summary', error);
    return { summary: fallbackSummary, highlights: fallbackHighlights };
  }
}
