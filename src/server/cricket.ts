export type PredictionBucket = '0-5' | '6-10' | '11+';

export type DeliveryEventType =
  | 'dot'
  | 'single'
  | 'double'
  | 'triple'
  | 'four'
  | 'six'
  | 'wicket'
  | 'wide'
  | 'noball'
  | 'bye'
  | 'legbye';

export const PREDICTION_BUCKETS: PredictionBucket[] = ['0-5', '6-10', '11+'];

/**
 * Format legal balls count into standard cricket overs notation (e.g. 0 -> "0.0", 6 -> "1.0", 7 -> "1.1").
 */
export function formatOvers(legalBalls: number): string {
  const safeBalls = Math.max(0, Math.floor(legalBalls));
  const completedOvers = Math.floor(safeBalls / 6);
  const ballsInOver = safeBalls % 6;
  return `${completedOvers}.${ballsInOver}`;
}

/**
 * Compute current run rate from total runs and legal balls bowled.
 */
export function calculateRunRate(runs: number, legalBalls: number): number {
  if (legalBalls <= 0) return 0;
  return Number(((runs * 6) / legalBalls).toFixed(2));
}

/**
 * Compute strike rate from runs and balls faced.
 */
export function calculateStrikeRate(runs: number, ballsFaced: number): number {
  if (ballsFaced <= 0) return 0;
  return Number(((runs * 100) / ballsFaced).toFixed(1));
}

/**
 * Compute bowling economy rate from runs conceded and legal balls bowled.
 */
export function calculateEconomy(runsConceded: number, ballsBowled: number): number {
  if (ballsBowled <= 0) return 0;
  return Number(((runsConceded * 6) / ballsBowled).toFixed(2));
}

/**
 * Determine 1-indexed over number that a delivery belongs to given legal balls BEFORE the delivery.
 */
export function getDeliveryOverNumber(legalBallsBefore: number): number {
  return Math.floor(Math.max(0, legalBallsBefore) / 6) + 1;
}

/**
 * Classify total runs scored in an over into the exact prediction bucket.
 */
export function getBucketForRuns(runs: number): PredictionBucket {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

/**
 * Score a prediction: 10 points for exact bucket, 3 points for adjacent bucket, 0 otherwise.
 */
export function scorePrediction(predicted: PredictionBucket, actualRuns: number): {
  actualBucket: PredictionBucket;
  points: number;
  isExact: boolean;
} {
  const actualBucket = getBucketForRuns(actualRuns);
  const pIdx = PREDICTION_BUCKETS.indexOf(predicted);
  const aIdx = PREDICTION_BUCKETS.indexOf(actualBucket);
  const diff = Math.abs(pIdx - aIdx);

  if (diff === 0) {
    return { actualBucket, points: 10, isExact: true };
  }
  if (diff === 1) {
    return { actualBucket, points: 3, isExact: false };
  }
  return { actualBucket, points: 0, isExact: false };
}

/**
 * Build deterministic commentary strictly from delivery data (used instantly before async AI refinement or when AI is unavailable).
 */
export function buildFallbackCommentary(input: {
  displayOver: string;
  batterName: string;
  bowlerName: string;
  eventType: DeliveryEventType;
  runsOffBat: number;
  extraRuns: number;
  totalRuns: number;
  wicketKind?: string | null;
  extraType?: string | null;
}): string {
  const { displayOver, batterName, bowlerName, eventType, totalRuns, wicketKind, extraType } = input;
  const seed = displayOver
    .split('')
    .reduce((acc, ch) => acc + ch.charCodeAt(0), batterName.length + bowlerName.length);
  const pick = (options: string[]) => options[seed % options.length];

  switch (eventType) {
    case 'six':
      return pick([
        `${displayOver}: MASSIVE SIX! ${batterName} launches ${bowlerName} clean over the ropes for 6 runs.`,
        `${displayOver}: SIX! ${batterName} connects cleanly against ${bowlerName} for 6 runs into the stands.`,
        `${displayOver}: ALL THE WAY! ${batterName} takes 6 runs off ${bowlerName} with a towering strike.`,
      ]);
    case 'four':
      return pick([
        `${displayOver}: FOUR! ${batterName} pierces the field off ${bowlerName} for 4 runs.`,
        `${displayOver}: Crisp timing! ${batterName} finds the rope off ${bowlerName} for 4 runs.`,
        `${displayOver}: BOUNDARY! ${batterName} punishes ${bowlerName} through the gap for 4 runs.`,
      ]);
    case 'wicket':
      return `${displayOver}: WICKET! ${bowlerName} strikes — ${batterName} is out (${wicketKind ?? 'caught'}).`;
    case 'wide':
      return `${displayOver}: Wide ball from ${bowlerName}, ${totalRuns} extra run${totalRuns === 1 ? '' : 's'} added to the total.`;
    case 'noball':
      return `${displayOver}: No ball by ${bowlerName}! ${totalRuns} run${totalRuns === 1 ? '' : 's'} added and the free hit is on.`;
    case 'bye':
      return `${displayOver}: ${totalRuns} ${extraType ?? 'bye'}${totalRuns === 1 ? '' : 's'} sneaking past the keeper off ${bowlerName}.`;
    case 'legbye':
      return `${displayOver}: Off the pads for ${totalRuns} leg bye${totalRuns === 1 ? '' : 's'} as ${batterName} rotates the strike.`;
    case 'triple':
      return `${displayOver}: Excellent running! ${batterName} pushes ${bowlerName} into the deep and comes back for 3 runs.`;
    case 'double':
      return pick([
        `${displayOver}: Crisp placement by ${batterName} off ${bowlerName}, comfortably back for 2 runs.`,
        `${displayOver}: Good running between the wickets! ${batterName} collects a brace off ${bowlerName}.`,
      ]);
    case 'single':
      return pick([
        `${displayOver}: ${batterName} taps ${bowlerName} into the gap for a quick single.`,
        `${displayOver}: Sensible batting from ${batterName}, working ${bowlerName} away for 1 run.`,
        `${displayOver}: Strike rotated! ${batterName} picks up a single off ${bowlerName}.`,
      ]);
    default:
      return pick([
        `${displayOver}: Dot ball. Tight line from ${bowlerName}, ${batterName} defends solidly.`,
        `${displayOver}: No run. Disciplined delivery from ${bowlerName} keeps ${batterName} quiet.`,
        `${displayOver}: Dot ball — ${batterName} watches ${bowlerName} closely and leaves it safe.`,
      ]);
  }
}

export interface GeneratedDeliveryOutcome {
  eventType: DeliveryEventType;
  runsOffBat: number;
  extraRuns: number;
  totalRuns: number;
  isLegal: boolean;
  isWicket: boolean;
  wicketKind: string | null;
  extraType: string | null;
  rotateStrike: boolean;
}

const WICKET_KINDS = [
  'caught at deep mid-wicket',
  'bowled off the inside edge',
  'lbw plum in front',
  'caught behind by the keeper',
  'caught at long-on',
  'run out at the striker end',
];

/**
 * Generate a realistic T20 cricket delivery outcome. Optionally force a specific event (admin controls).
 */
export function generateDeliveryOutcome(
  forced?: 'wicket' | 'six' | 'four' | 'wide' | 'noball' | 'dot',
  rng: () => number = Math.random,
): GeneratedDeliveryOutcome {
  if (forced === 'wicket') {
    const kind = WICKET_KINDS[Math.floor(rng() * WICKET_KINDS.length)];
    return {
      eventType: 'wicket',
      runsOffBat: 0,
      extraRuns: 0,
      totalRuns: 0,
      isLegal: true,
      isWicket: true,
      wicketKind: kind,
      extraType: null,
      rotateStrike: false,
    };
  }
  if (forced === 'six') {
    return {
      eventType: 'six',
      runsOffBat: 6,
      extraRuns: 0,
      totalRuns: 6,
      isLegal: true,
      isWicket: false,
      wicketKind: null,
      extraType: null,
      rotateStrike: false,
    };
  }
  if (forced === 'four') {
    return {
      eventType: 'four',
      runsOffBat: 4,
      extraRuns: 0,
      totalRuns: 4,
      isLegal: true,
      isWicket: false,
      wicketKind: null,
      extraType: null,
      rotateStrike: false,
    };
  }
  if (forced === 'wide') {
    return {
      eventType: 'wide',
      runsOffBat: 0,
      extraRuns: 1,
      totalRuns: 1,
      isLegal: false,
      isWicket: false,
      wicketKind: null,
      extraType: 'wide',
      rotateStrike: false,
    };
  }
  if (forced === 'noball') {
    const extraOffBat = rng() < 0.25 ? 4 : rng() < 0.5 ? 1 : 0;
    return {
      eventType: 'noball',
      runsOffBat: extraOffBat,
      extraRuns: 1,
      totalRuns: 1 + extraOffBat,
      isLegal: false,
      isWicket: false,
      wicketKind: null,
      extraType: 'noball',
      rotateStrike: extraOffBat % 2 === 1,
    };
  }
  if (forced === 'dot') {
    return {
      eventType: 'dot',
      runsOffBat: 0,
      extraRuns: 0,
      totalRuns: 0,
      isLegal: true,
      isWicket: false,
      wicketKind: null,
      extraType: null,
      rotateStrike: false,
    };
  }

  const roll = rng();
  if (roll < 0.28) {
    return {
      eventType: 'dot',
      runsOffBat: 0,
      extraRuns: 0,
      totalRuns: 0,
      isLegal: true,
      isWicket: false,
      wicketKind: null,
      extraType: null,
      rotateStrike: false,
    };
  }
  if (roll < 0.56) {
    return {
      eventType: 'single',
      runsOffBat: 1,
      extraRuns: 0,
      totalRuns: 1,
      isLegal: true,
      isWicket: false,
      wicketKind: null,
      extraType: null,
      rotateStrike: true,
    };
  }
  if (roll < 0.68) {
    return {
      eventType: 'double',
      runsOffBat: 2,
      extraRuns: 0,
      totalRuns: 2,
      isLegal: true,
      isWicket: false,
      wicketKind: null,
      extraType: null,
      rotateStrike: false,
    };
  }
  if (roll < 0.71) {
    return {
      eventType: 'triple',
      runsOffBat: 3,
      extraRuns: 0,
      totalRuns: 3,
      isLegal: true,
      isWicket: false,
      wicketKind: null,
      extraType: null,
      rotateStrike: true,
    };
  }
  if (roll < 0.83) {
    return {
      eventType: 'four',
      runsOffBat: 4,
      extraRuns: 0,
      totalRuns: 4,
      isLegal: true,
      isWicket: false,
      wicketKind: null,
      extraType: null,
      rotateStrike: false,
    };
  }
  if (roll < 0.90) {
    return {
      eventType: 'six',
      runsOffBat: 6,
      extraRuns: 0,
      totalRuns: 6,
      isLegal: true,
      isWicket: false,
      wicketKind: null,
      extraType: null,
      rotateStrike: false,
    };
  }
  if (roll < 0.945) {
    const kind = WICKET_KINDS[Math.floor(rng() * WICKET_KINDS.length)];
    return {
      eventType: 'wicket',
      runsOffBat: 0,
      extraRuns: 0,
      totalRuns: 0,
      isLegal: true,
      isWicket: true,
      wicketKind: kind,
      extraType: null,
      rotateStrike: false,
    };
  }
  if (roll < 0.97) {
    return {
      eventType: 'wide',
      runsOffBat: 0,
      extraRuns: 1,
      totalRuns: 1,
      isLegal: false,
      isWicket: false,
      wicketKind: null,
      extraType: 'wide',
      rotateStrike: false,
    };
  }
  if (roll < 0.985) {
    const runs = rng() < 0.35 ? 4 : 0;
    return {
      eventType: 'noball',
      runsOffBat: runs,
      extraRuns: 1,
      totalRuns: 1 + runs,
      isLegal: false,
      isWicket: false,
      wicketKind: null,
      extraType: 'noball',
      rotateStrike: false,
    };
  }
  if (roll < 0.993) {
    return {
      eventType: 'legbye',
      runsOffBat: 0,
      extraRuns: 1,
      totalRuns: 1,
      isLegal: true,
      isWicket: false,
      wicketKind: null,
      extraType: 'legbye',
      rotateStrike: true,
    };
  }
  return {
    eventType: 'bye',
    runsOffBat: 0,
    extraRuns: 1,
    totalRuns: 1,
    isLegal: true,
    isWicket: false,
    wicketKind: null,
    extraType: 'bye',
    rotateStrike: true,
  };
}

/**
 * Deterministic profanity / abuse fallback filter (used if Gemini moderation is unavailable).
 */
const BLOCKED_TERMS_REGEX =
  /\b(fuck|shit|bastard|bitch|asshole|cunt|slur|kill yourself|i will kill|die bitch|moron|idiot scum|nigger|faggot|retard)\b/i;

export function fallbackModerateChat(text: string): { allowed: boolean; reason: string } {
  if (BLOCKED_TERMS_REGEX.test(text)) {
    return {
      allowed: false,
      reason: 'Message blocked by moderation policy for abusive or threatening language.',
    };
  }
  return { allowed: true, reason: '' };
}
