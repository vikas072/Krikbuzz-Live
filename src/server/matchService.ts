import { and, asc, desc, eq, gt, sql } from 'drizzle-orm';
import { db, isTransientPgError } from '../db/index.ts';
import {
  balls,
  chatMessages,
  headToHeadMatches,
  innings,
  leaderboardScores,
  matches,
  players,
  predictions,
  users,
} from '../db/schema.ts';
import {
  buildFallbackCommentary,
  calculateEconomy,
  calculateRunRate,
  calculateStrikeRate,
  formatOvers,
  generateDeliveryOutcome,
  getDeliveryOverNumber,
  scorePrediction,
  type DeliveryEventType,
  type PredictionBucket,
} from './cricket.ts';
import {
  generateBallCommentary,
  generateInningsSummary,
  type GroundedMatchContext,
} from './gemini.ts';
import { wsHub, type BallWsEvent } from './wsHub.ts';

const DEMO_MATCH_ID = 'demo';
const SIMULATOR_INTERVAL_MS = 3000;

const INDIA_SQUAD = [
  { name: 'R. Sharma', shortRole: 'BAT' },
  { name: 'Y. Jaiswal', shortRole: 'BAT' },
  { name: 'V. Kohli', shortRole: 'BAT' },
  { name: 'S. Yadav', shortRole: 'BAT' },
  { name: 'R. Pant', shortRole: 'WK' },
  { name: 'H. Pandya', shortRole: 'ALL' },
  { name: 'R. Jadeja', shortRole: 'ALL' },
  { name: 'A. Patel', shortRole: 'ALL' },
  { name: 'K. Yadav', shortRole: 'BOWL' },
  { name: 'J. Bumrah', shortRole: 'BOWL' },
  { name: 'A. Singh', shortRole: 'BOWL' },
];

const AUS_SQUAD = [
  { name: 'T. Head', shortRole: 'BAT' },
  { name: 'M. Marsh', shortRole: 'ALL' },
  { name: 'S. Smith', shortRole: 'BAT' },
  { name: 'G. Maxwell', shortRole: 'ALL' },
  { name: 'M. Stoinis', shortRole: 'ALL' },
  { name: 'J. Inglis', shortRole: 'WK' },
  { name: 'T. David', shortRole: 'BAT' },
  { name: 'P. Cummins', shortRole: 'BOWL' },
  { name: 'M. Starc', shortRole: 'BOWL' },
  { name: 'A. Zampa', shortRole: 'BOWL' },
  { name: 'J. Hazlewood', shortRole: 'BOWL' },
];

const MUMBAI_SQUAD = [
  { name: 'R. Sharma', shortRole: 'BAT' },
  { name: 'I. Kishan', shortRole: 'WK' },
  { name: 'S. Yadav', shortRole: 'BAT' },
  { name: 'T. Varma', shortRole: 'BAT' },
  { name: 'H. Pandya', shortRole: 'ALL' },
  { name: 'T. David', shortRole: 'BAT' },
  { name: 'R. Shepherd', shortRole: 'ALL' },
  { name: 'P. Chawla', shortRole: 'BOWL' },
  { name: 'J. Bumrah', shortRole: 'BOWL' },
  { name: 'G. Coetzee', shortRole: 'BOWL' },
  { name: 'A. Madhwal', shortRole: 'BOWL' },
];

const CHENNAI_SQUAD = [
  { name: 'R. Gaikwad', shortRole: 'BAT' },
  { name: 'D. Conway', shortRole: 'BAT' },
  { name: 'A. Rahane', shortRole: 'BAT' },
  { name: 'S. Dube', shortRole: 'ALL' },
  { name: 'R. Jadeja', shortRole: 'ALL' },
  { name: 'M. Dhoni', shortRole: 'WK' },
  { name: 'D. Mitchell', shortRole: 'ALL' },
  { name: 'S. Thakur', shortRole: 'BOWL' },
  { name: 'D. Chahar', shortRole: 'BOWL' },
  { name: 'M. Pathirana', shortRole: 'BOWL' },
  { name: 'M. Theekshana', shortRole: 'BOWL' },
];

const ENGLAND_SQUAD = [
  { name: 'P. Salt', shortRole: 'WK' },
  { name: 'J. Buttler', shortRole: 'BAT' },
  { name: 'W. Jacks', shortRole: 'ALL' },
  { name: 'H. Brook', shortRole: 'BAT' },
  { name: 'L. Livingstone', shortRole: 'ALL' },
  { name: 'S. Curran', shortRole: 'ALL' },
  { name: 'M. Ali', shortRole: 'ALL' },
  { name: 'C. Jordan', shortRole: 'BOWL' },
  { name: 'A. Rashid', shortRole: 'BOWL' },
  { name: 'J. Archer', shortRole: 'BOWL' },
  { name: 'M. Wood', shortRole: 'BOWL' },
];

const SA_SQUAD = [
  { name: 'Q. de Kock', shortRole: 'WK' },
  { name: 'R. Hendricks', shortRole: 'BAT' },
  { name: 'A. Markram', shortRole: 'ALL' },
  { name: 'H. Klaasen', shortRole: 'WK' },
  { name: 'D. Miller', shortRole: 'BAT' },
  { name: 'T. Stubbs', shortRole: 'BAT' },
  { name: 'M. Jansen', shortRole: 'ALL' },
  { name: 'K. Maharaj', shortRole: 'BOWL' },
  { name: 'K. Rabada', shortRole: 'BOWL' },
  { name: 'A. Nortje', shortRole: 'BOWL' },
  { name: 'T. Shamsi', shortRole: 'BOWL' },
];

const inFlightByMatch = new Map<string, Promise<unknown>>();
let simulatorTimer: NodeJS.Timeout | null = null;
let simulatorBooted = false;
let simulatorRunning = true;
let simulatorIntervalMs = SIMULATOR_INTERVAL_MS;
let extraFixturesSeeded = false;

function runWithMatchLock<T>(matchId: string, fn: () => Promise<T>): Promise<T> {
  const previous = inFlightByMatch.get(matchId) ?? Promise.resolve();
  const next = previous.catch(() => undefined).then(fn);
  inFlightByMatch.set(matchId, next);
  next.finally(() => {
    if (inFlightByMatch.get(matchId) === next) {
      inFlightByMatch.delete(matchId);
    }
  });
  return next;
}

export async function ensureDemoMatch(): Promise<void> {
  const existing = await db
    .select()
    .from(matches)
    .where(eq(matches.id, DEMO_MATCH_ID))
    .limit(1);

  if (existing[0]) {
    // Ensure innings & players exist if a partial setup ever occurred
    const existingInnings = await db
      .select()
      .from(innings)
      .where(eq(innings.matchId, DEMO_MATCH_ID));
    if (existingInnings.length >= 2) {
      return;
    }
  }

  await db
    .insert(matches)
    .values({
      id: DEMO_MATCH_ID,
      title: 'India Blue vs Australia Gold — 3rd T20I',
      venue: 'Wankhede Stadium, Mumbai',
      format: 'T20',
      maxOvers: 20,
      teamA: 'India Blue',
      teamAShort: 'IND',
      teamB: 'Australia Gold',
      teamBShort: 'AUS',
      status: 'live',
      currentInnings: 1,
      lastSeq: 0,
      tossInfo: 'India Blue won the toss and elected to bat first',
    })
    .onConflictDoNothing();

  for (let i = 0; i < INDIA_SQUAD.length; i++) {
    await db
      .insert(players)
      .values({
        matchId: DEMO_MATCH_ID,
        team: 'India Blue',
        name: INDIA_SQUAD[i].name,
        shortRole: INDIA_SQUAD[i].shortRole,
        orderIdx: i,
      })
      .onConflictDoNothing();
  }

  for (let i = 0; i < AUS_SQUAD.length; i++) {
    await db
      .insert(players)
      .values({
        matchId: DEMO_MATCH_ID,
        team: 'Australia Gold',
        name: AUS_SQUAD[i].name,
        shortRole: AUS_SQUAD[i].shortRole,
        orderIdx: i,
      })
      .onConflictDoNothing();
  }

  const allPlayers = await db
    .select()
    .from(players)
    .where(eq(players.matchId, DEMO_MATCH_ID))
    .orderBy(asc(players.orderIdx));

  const teamAPlayers = allPlayers.filter((p) => p.team === 'India Blue');
  const teamBPlayers = allPlayers.filter((p) => p.team === 'Australia Gold');

  const bowlersB = teamBPlayers.filter((p) => p.shortRole === 'BOWL' || p.shortRole === 'ALL');
  const bowlersA = teamAPlayers.filter((p) => p.shortRole === 'BOWL' || p.shortRole === 'ALL');

  await db
    .insert(innings)
    .values({
      matchId: DEMO_MATCH_ID,
      number: 1,
      battingTeam: 'India Blue',
      bowlingTeam: 'Australia Gold',
      strikerId: teamAPlayers[0]?.id ?? null,
      nonStrikerId: teamAPlayers[1]?.id ?? null,
      bowlerId: bowlersB[bowlersB.length - 2]?.id ?? teamBPlayers[8]?.id ?? null,
      status: 'in_progress',
    })
    .onConflictDoNothing();

  await db
    .insert(innings)
    .values({
      matchId: DEMO_MATCH_ID,
      number: 2,
      battingTeam: 'Australia Gold',
      bowlingTeam: 'India Blue',
      strikerId: teamBPlayers[0]?.id ?? null,
      nonStrikerId: teamBPlayers[1]?.id ?? null,
      bowlerId: bowlersA[bowlersA.length - 2]?.id ?? teamAPlayers[9]?.id ?? null,
      status: 'pending',
    })
    .onConflictDoNothing();
}

async function seedFixture(cfg: {
  id: string;
  title: string;
  venue: string;
  teamA: string;
  teamAShort: string;
  teamB: string;
  teamBShort: string;
  squadA: Array<{ name: string; shortRole: string }>;
  squadB: Array<{ name: string; shortRole: string }>;
  status: 'live' | 'upcoming';
  tossInfo: string;
}) {
  const existing = await db.select().from(matches).where(eq(matches.id, cfg.id)).limit(1);
  if (existing[0]) {
    const existingInnings = await db.select().from(innings).where(eq(innings.matchId, cfg.id));
    if (existingInnings.length >= 2) return false;
  }

  await db
    .insert(matches)
    .values({
      id: cfg.id,
      title: cfg.title,
      venue: cfg.venue,
      format: 'T20',
      maxOvers: 20,
      teamA: cfg.teamA,
      teamAShort: cfg.teamAShort,
      teamB: cfg.teamB,
      teamBShort: cfg.teamBShort,
      status: cfg.status,
      currentInnings: 1,
      lastSeq: 0,
      tossInfo: cfg.tossInfo,
    })
    .onConflictDoNothing();

  for (let i = 0; i < cfg.squadA.length; i++) {
    await db
      .insert(players)
      .values({
        matchId: cfg.id,
        team: cfg.teamA,
        name: cfg.squadA[i].name,
        shortRole: cfg.squadA[i].shortRole,
        orderIdx: i,
      })
      .onConflictDoNothing();
  }
  for (let i = 0; i < cfg.squadB.length; i++) {
    await db
      .insert(players)
      .values({
        matchId: cfg.id,
        team: cfg.teamB,
        name: cfg.squadB[i].name,
        shortRole: cfg.squadB[i].shortRole,
        orderIdx: i,
      })
      .onConflictDoNothing();
  }

  const allPlayers = await db
    .select()
    .from(players)
    .where(eq(players.matchId, cfg.id))
    .orderBy(asc(players.orderIdx));
  const teamAPlayers = allPlayers.filter((p) => p.team === cfg.teamA);
  const teamBPlayers = allPlayers.filter((p) => p.team === cfg.teamB);
  const bowlersB = teamBPlayers.filter((p) => p.shortRole === 'BOWL' || p.shortRole === 'ALL');
  const bowlersA = teamAPlayers.filter((p) => p.shortRole === 'BOWL' || p.shortRole === 'ALL');

  await db
    .insert(innings)
    .values({
      matchId: cfg.id,
      number: 1,
      battingTeam: cfg.teamA,
      bowlingTeam: cfg.teamB,
      strikerId: teamAPlayers[0]?.id ?? null,
      nonStrikerId: teamAPlayers[1]?.id ?? null,
      bowlerId: bowlersB[bowlersB.length - 1]?.id ?? teamBPlayers[8]?.id ?? null,
      status: 'in_progress',
    })
    .onConflictDoNothing();

  await db
    .insert(innings)
    .values({
      matchId: cfg.id,
      number: 2,
      battingTeam: cfg.teamB,
      bowlingTeam: cfg.teamA,
      strikerId: teamBPlayers[0]?.id ?? null,
      nonStrikerId: teamBPlayers[1]?.id ?? null,
      bowlerId: bowlersA[bowlersA.length - 1]?.id ?? teamAPlayers[8]?.id ?? null,
      status: 'pending',
    })
    .onConflictDoNothing();

  return true;
}

export async function ensureSeededFixtures(): Promise<void> {
  if (extraFixturesSeeded) return;
  extraFixturesSeeded = true;
  try {
    const derbyCreated = await seedFixture({
      id: 'mumbai-derby',
      title: 'Mumbai Mavericks vs Chennai Kings — T20 Derby',
      venue: 'M. Chinnaswamy Stadium, Bengaluru',
      teamA: 'Mumbai Mavericks',
      teamAShort: 'MUM',
      teamB: 'Chennai Kings',
      teamBShort: 'CHE',
      squadA: MUMBAI_SQUAD,
      squadB: CHENNAI_SQUAD,
      status: 'live',
      tossInfo: 'Chennai Kings won the toss and elected to bowl first',
    });
    if (derbyCreated) {
      // Seed 14 live deliveries so the second live fixture opens rich immediately
      for (let i = 0; i < 14; i++) {
        await simulateNextBall('mumbai-derby');
      }
    }

    await seedFixture({
      id: 'lions-proteas',
      title: 'England Lions vs South Africa — 2nd T20I',
      venue: 'Sydney Cricket Ground, Sydney',
      teamA: 'England Lions',
      teamAShort: 'ENG',
      teamB: 'South Africa',
      teamBShort: 'RSA',
      squadA: ENGLAND_SQUAD,
      squadB: SA_SQUAD,
      status: 'upcoming',
      tossInfo: 'Starts tonight at 19:30 local · Toss pending',
    });
  } catch (err) {
    extraFixturesSeeded = false;
    console.warn('Extra fixtures seed skipped:', err instanceof Error ? err.message : err);
  }
}

export async function listMatches() {
  await ensureDemoMatch();
  await ensureSeededFixtures();
  const matchRows = await db.select().from(matches).orderBy(asc(matches.createdAt));
  const inningsRows = await db.select().from(innings).orderBy(asc(innings.number));

  return matchRows.map((m) => {
    const mInnings = inningsRows.filter((i) => i.matchId === m.id);
    const current = mInnings.find((i) => i.number === m.currentInnings) ?? mInnings[0];
    return {
      id: m.id,
      title: m.title,
      venue: m.venue,
      format: m.format,
      maxOvers: m.maxOvers,
      teamA: m.teamA,
      teamAShort: m.teamAShort,
      teamB: m.teamB,
      teamBShort: m.teamBShort,
      status: m.status,
      currentInnings: m.currentInnings,
      lastSeq: m.lastSeq,
      tossInfo: m.tossInfo,
      score: current
        ? {
            innings: current.number,
            battingTeam: current.battingTeam,
            bowlingTeam: current.bowlingTeam,
            runs: current.runs,
            wickets: current.wickets,
            legalBalls: current.legalBalls,
            overs: formatOvers(current.legalBalls),
            runRate: calculateRunRate(current.runs, current.legalBalls),
            target: current.target,
          }
        : null,
    };
  });
}

export function serializeBallRow(row: typeof balls.$inferSelect) {
  return {
    id: row.id,
    seq: row.seq,
    matchId: row.matchId,
    innings: row.inningsNumber,
    over: row.overNumber,
    ballInOver: row.ballInOver,
    displayOver: row.displayOver,
    batter: row.batterName,
    nonStriker: row.nonStrikerName,
    bowler: row.bowlerName,
    battingTeam: row.battingTeam,
    eventType: row.eventType,
    runsOffBat: row.runsOffBat,
    extraRuns: row.extraRuns,
    totalRuns: row.totalRuns,
    isLegal: row.isLegal,
    isWicket: row.isWicket,
    wicketKind: row.wicketKind,
    extraType: row.extraType,
    score: {
      runs: row.scoreRuns,
      wickets: row.scoreWickets,
      legalBalls: row.scoreLegalBalls,
      overs: row.scoreOvers,
      runRate: calculateRunRate(row.scoreRuns, row.scoreLegalBalls),
    },
    commentary: row.commentary,
    commentarySource: row.commentarySource,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function getBallsSince(matchId: string, sinceSeq: number) {
  const rows = await db
    .select()
    .from(balls)
    .where(and(eq(balls.matchId, matchId), gt(balls.seq, Math.max(0, sinceSeq))))
    .orderBy(asc(balls.seq));

  return rows.map(serializeBallRow);
}

export async function getReplayEventsSince(matchId: string, sinceSeq: number): Promise<BallWsEvent[]> {
  const rows = await db
    .select()
    .from(balls)
    .where(and(eq(balls.matchId, matchId), gt(balls.seq, Math.max(0, sinceSeq))))
    .orderBy(asc(balls.seq));

  return rows.map((row) => ({
    type: 'ball',
    seq: row.seq,
    matchId: row.matchId,
    ball: serializeBallRow(row),
    score: {
      innings: row.inningsNumber,
      battingTeam: row.battingTeam,
      runs: row.scoreRuns,
      wickets: row.scoreWickets,
      legalBalls: row.scoreLegalBalls,
      overs: row.scoreOvers,
      runRate: calculateRunRate(row.scoreRuns, row.scoreLegalBalls),
    },
    commentary: row.commentary,
  }));
}

export async function getLeaderboard(matchId: string) {
  const rows = await db
    .select({
      userId: leaderboardScores.userId,
      username: users.name,
      totalPoints: leaderboardScores.totalPoints,
      correctPredictions: leaderboardScores.correctPredictions,
      totalPredictions: leaderboardScores.totalPredictions,
    })
    .from(leaderboardScores)
    .innerJoin(users, eq(leaderboardScores.userId, users.id))
    .where(eq(leaderboardScores.matchId, matchId))
    .orderBy(
      desc(leaderboardScores.totalPoints),
      desc(leaderboardScores.correctPredictions),
      asc(leaderboardScores.userId),
    )
    .limit(50);

  return rows.map((row, idx) => ({
    rank: idx + 1,
    userId: row.userId,
    username: row.username,
    totalPoints: row.totalPoints,
    correctPredictions: row.correctPredictions,
    totalPredictions: row.totalPredictions,
    accuracy:
      row.totalPredictions > 0
        ? Number(((row.correctPredictions * 100) / row.totalPredictions).toFixed(1))
        : 0,
  }));
}

export async function getMatchSnapshot(matchId: string) {
  if (matchId === DEMO_MATCH_ID) {
    await ensureDemoMatch();
  }

  const [matchRow] = await db
    .select()
    .from(matches)
    .where(eq(matches.id, matchId))
    .limit(1);

  if (!matchRow) return null;

  const inningsRows = await db
    .select()
    .from(innings)
    .where(eq(innings.matchId, matchId))
    .orderBy(asc(innings.number));

  const playerRows = await db
    .select()
    .from(players)
    .where(eq(players.matchId, matchId))
    .orderBy(asc(players.orderIdx));

  const recentBallRows = await db
    .select()
    .from(balls)
    .where(eq(balls.matchId, matchId))
    .orderBy(desc(balls.seq))
    .limit(Math.max(60, matchRow.maxOvers * 12 + 40));

  const currentInnings =
    inningsRows.find((i) => i.number === matchRow.currentInnings) ?? inningsRows[0];

  const byId = new Map(playerRows.map((p) => [p.id, p]));
  const striker = currentInnings?.strikerId ? byId.get(currentInnings.strikerId) ?? null : null;
  const nonStriker = currentInnings?.nonStrikerId
    ? byId.get(currentInnings.nonStrikerId) ?? null
    : null;
  const bowler = currentInnings?.bowlerId ? byId.get(currentInnings.bowlerId) ?? null : null;

  const currentOver = currentInnings ? getDeliveryOverNumber(currentInnings.legalBalls) : 1;
  const nextPredictableOver = currentOver + 1;

  // Isolate only the current match cycle (newest backwards) so looped demo cycles never mix
  const currentCycleDesc: Array<typeof balls.$inferSelect> = [];
  for (let i = 0; i < recentBallRows.length; i++) {
    const row = recentBallRows[i];
    if (i > 0) {
      const newer = recentBallRows[i - 1];
      if (row.inningsNumber > newer.inningsNumber) break;
      if (row.inningsNumber === newer.inningsNumber && row.scoreLegalBalls > newer.scoreLegalBalls) {
        break;
      }
      if (row.inningsNumber === newer.inningsNumber && row.scoreRuns > newer.scoreRuns) {
        break;
      }
    }
    currentCycleDesc.push(row);
  }
  const currentCycleAsc = currentCycleDesc.reverse();

  const overBuckets = new Map<
    string,
    {
      innings: number;
      over: number;
      battingTeam: string;
      runsInOver: number;
      wicketsInOver: number;
      foursInOver: number;
      sixesInOver: number;
      cumulativeRuns: number;
      cumulativeWickets: number;
      legalBalls: number;
      overs: string;
    }
  >();

  for (const b of currentCycleAsc) {
    const key = `${b.inningsNumber}-${b.overNumber}`;
    let bucket = overBuckets.get(key);
    if (!bucket) {
      bucket = {
        innings: b.inningsNumber,
        over: b.overNumber,
        battingTeam: b.battingTeam,
        runsInOver: 0,
        wicketsInOver: 0,
        foursInOver: 0,
        sixesInOver: 0,
        cumulativeRuns: b.scoreRuns,
        cumulativeWickets: b.scoreWickets,
        legalBalls: b.scoreLegalBalls,
        overs: b.scoreOvers,
      };
      overBuckets.set(key, bucket);
    }
    bucket.runsInOver += b.totalRuns;
    if (b.isWicket) bucket.wicketsInOver += 1;
    if (b.eventType === 'four') bucket.foursInOver += 1;
    if (b.eventType === 'six') bucket.sixesInOver += 1;
    bucket.cumulativeRuns = b.scoreRuns;
    bucket.cumulativeWickets = b.scoreWickets;
    bucket.legalBalls = b.scoreLegalBalls;
    bucket.overs = b.scoreOvers;
  }

  const inningsByNumber = new Map(inningsRows.map((inn) => [inn.number, inn]));
  const totalBallsPerInnings = Math.max(6, matchRow.maxOvers * 6);
  const clampProb = (val: number) => Math.max(5, Math.min(95, Math.round(val)));

  let prevTeamAProb = 50;
  const overTimeline = Array.from(overBuckets.entries()).map(([key, b]) => {
    const inn = inningsByNumber.get(b.innings);
    const battingIsTeamA = b.battingTeam === matchRow.teamA;
    const crr = b.legalBalls > 0 ? (b.cumulativeRuns * 6) / b.legalBalls : 8;
    const parRate = 8.4;

    let battingWinProb = 50;
    if (b.innings === 1) {
      const progress = Math.min(1, b.legalBalls / totalBallsPerInnings);
      const rateEdge = (crr - parRate) * (2.6 + progress * 2.2);
      const wicketPenalty = b.cumulativeWickets * (4.2 + (1 - progress) * 1.4);
      const deathFinishBoost = b.over >= matchRow.maxOvers - 3 && b.runsInOver >= 12 ? 3.5 : 0;
      battingWinProb = clampProb(50 + rateEdge - wicketPenalty + deathFinishBoost);
    } else {
      const target = inn?.target ?? 170;
      const runsNeeded = Math.max(0, target - b.cumulativeRuns);
      const ballsLeft = Math.max(0, totalBallsPerInnings - b.legalBalls);
      const wicketsInHand = Math.max(0, 10 - b.cumulativeWickets);

      if (runsNeeded <= 0) {
        battingWinProb = 99;
      } else if (wicketsInHand <= 0 || ballsLeft <= 0) {
        battingWinProb = 1;
      } else {
        const rrr = (runsNeeded * 6) / ballsLeft;
        const rateGap = crr - rrr;
        const rrrDifficulty = (8.8 - rrr) * 4.5;
        const wicketFactor = (wicketsInHand - 5) * 4.8;
        const pressureProgress = 1 - ballsLeft / totalBallsPerInnings;
        battingWinProb = clampProb(
          50 + rrrDifficulty + rateGap * (1.8 + pressureProgress * 2.4) + wicketFactor,
        );
      }
    }

    const teamAWinProb = battingIsTeamA ? battingWinProb : 100 - battingWinProb;
    const teamBWinProb = 100 - teamAWinProb;
    const momentumDelta = teamAWinProb - prevTeamAProb;
    prevTeamAProb = teamAWinProb;

    return {
      key,
      label: b.innings === 1 ? `1.${b.over}` : `2.${b.over}`,
      innings: b.innings,
      over: b.over,
      battingTeam: b.battingTeam,
      runsInOver: b.runsInOver,
      wicketsInOver: b.wicketsInOver,
      foursInOver: b.foursInOver,
      sixesInOver: b.sixesInOver,
      cumulativeRuns: b.cumulativeRuns,
      cumulativeWickets: b.cumulativeWickets,
      legalBalls: b.legalBalls,
      overs: b.overs,
      target: inn?.target ?? null,
      teamAWinProb,
      teamBWinProb,
      momentumDelta,
    };
  });

  const recentBalls = recentBallRows.slice(0, 36).map(serializeBallRow);
  const lastSixBalls = recentBalls.slice(0, 6).reverse();

  const serializedInnings = inningsRows.map((inn) => ({
    number: inn.number,
    battingTeam: inn.battingTeam,
    bowlingTeam: inn.bowlingTeam,
    runs: inn.runs,
    wickets: inn.wickets,
    legalBalls: inn.legalBalls,
    overs: formatOvers(inn.legalBalls),
    runRate: calculateRunRate(inn.runs, inn.legalBalls),
    fours: inn.fours,
    sixes: inn.sixes,
    extras: inn.extras,
    target: inn.target,
    partnershipRuns: inn.partnershipRuns,
    partnershipBalls: inn.partnershipBalls,
    status: inn.status,
    aiSummary: inn.aiSummary,
    aiHighlights: inn.aiHighlights ? (JSON.parse(inn.aiHighlights) as string[]) : [],
  }));

  const currentSerializedInnings =
    serializedInnings.find((i) => i.number === matchRow.currentInnings) ?? serializedInnings[0];

  const mapPlayer = (p: typeof players.$inferSelect) => ({
    id: p.id,
    team: p.team,
    name: p.name,
    shortRole: p.shortRole,
    runs: p.runs,
    ballsFaced: p.ballsFaced,
    fours: p.fours,
    sixes: p.sixes,
    strikeRate: calculateStrikeRate(p.runs, p.ballsFaced),
    isOut: p.isOut,
    dismissalText: p.dismissalText,
    ballsBowled: p.ballsBowled,
    oversBowled: formatOvers(p.ballsBowled),
    runsConceded: p.runsConceded,
    wicketsTaken: p.wicketsTaken,
    economy: calculateEconomy(p.runsConceded, p.ballsBowled),
  });

  const requiredRunRate =
    currentSerializedInnings?.target != null &&
    matchRow.maxOvers * 6 - currentSerializedInnings.legalBalls > 0
      ? Number(
          (
            (Math.max(0, currentSerializedInnings.target - currentSerializedInnings.runs) * 6) /
            (matchRow.maxOvers * 6 - currentSerializedInnings.legalBalls)
          ).toFixed(2),
        )
      : null;

  return {
    match: {
      id: matchRow.id,
      title: matchRow.title,
      venue: matchRow.venue,
      format: matchRow.format,
      maxOvers: matchRow.maxOvers,
      teamA: matchRow.teamA,
      teamAShort: matchRow.teamAShort,
      teamB: matchRow.teamB,
      teamBShort: matchRow.teamBShort,
      status: matchRow.status,
      currentInnings: matchRow.currentInnings,
      lastSeq: matchRow.lastSeq,
      tossInfo: matchRow.tossInfo,
      updatedAt: matchRow.updatedAt.toISOString(),
    },
    score: currentSerializedInnings
      ? {
          ...currentSerializedInnings,
          currentOver,
          nextPredictableOver,
          requiredRunRate,
        }
      : null,
    innings: serializedInnings,
    striker: striker ? mapPlayer(striker) : null,
    nonStriker: nonStriker ? mapPlayer(nonStriker) : null,
    bowler: bowler ? mapPlayer(bowler) : null,
    partnership: currentInnings
      ? {
          runs: currentInnings.partnershipRuns,
          balls: currentInnings.partnershipBalls,
        }
      : { runs: 0, balls: 0 },
    players: playerRows.map(mapPlayer),
    lastSixBalls,
    recentBalls,
    overTimeline,
    viewers: wsHub.getConnectedCount(matchId),
  };
}

export async function getChatHistory(matchId: string, limit = 60) {
  const rows = await db
    .select()
    .from(chatMessages)
    .where(eq(chatMessages.matchId, matchId))
    .orderBy(desc(chatMessages.createdAt))
    .limit(limit);

  return rows.reverse().map((m) => ({
    id: m.id,
    userId: m.userId,
    userName: m.userName,
    text: m.text,
    createdAt: m.createdAt.toISOString(),
  }));
}

export async function buildGroundedContext(matchId: string): Promise<GroundedMatchContext | null> {
  const snapshot = await getMatchSnapshot(matchId);
  if (!snapshot) return null;

  const topBatters = [...snapshot.players]
    .filter((p) => p.ballsFaced > 0 || p.runs > 0)
    .sort((a, b) => b.runs - a.runs || a.ballsFaced - b.ballsFaced)
    .slice(0, 8)
    .map((p) => ({
      name: p.name,
      team: p.team,
      runs: p.runs,
      balls: p.ballsFaced,
      fours: p.fours,
      sixes: p.sixes,
      strikeRate: p.strikeRate,
      isOut: p.isOut,
    }));

  const topBowlers = [...snapshot.players]
    .filter((p) => p.ballsBowled > 0)
    .sort((a, b) => b.wicketsTaken - a.wicketsTaken || a.runsConceded - b.runsConceded)
    .slice(0, 8)
    .map((p) => ({
      name: p.name,
      team: p.team,
      overs: p.oversBowled,
      runsConceded: p.runsConceded,
      wickets: p.wicketsTaken,
      economy: p.economy,
    }));

  const totalFours = snapshot.innings.reduce((acc, i) => acc + i.fours, 0);
  const totalSixes = snapshot.innings.reduce((acc, i) => acc + i.sixes, 0);
  const totalWickets = snapshot.innings.reduce((acc, i) => acc + i.wickets, 0);
  const totalExtras = snapshot.innings.reduce((acc, i) => acc + i.extras, 0);

  return {
    match: {
      id: snapshot.match.id,
      title: snapshot.match.title,
      venue: snapshot.match.venue,
      format: snapshot.match.format,
      maxOvers: snapshot.match.maxOvers,
      status: snapshot.match.status,
      teamA: snapshot.match.teamA,
      teamB: snapshot.match.teamB,
      currentInnings: snapshot.match.currentInnings,
      tossInfo: snapshot.match.tossInfo,
    },
    innings: snapshot.innings.map((i) => ({
      number: i.number,
      battingTeam: i.battingTeam,
      bowlingTeam: i.bowlingTeam,
      runs: i.runs,
      wickets: i.wickets,
      overs: i.overs,
      legalBalls: i.legalBalls,
      runRate: i.runRate,
      fours: i.fours,
      sixes: i.sixes,
      extras: i.extras,
      target: i.target,
      status: i.status,
    })),
    topBatters,
    topBowlers,
    totals: {
      totalBallsRecorded: snapshot.match.lastSeq,
      totalFours,
      totalSixes,
      totalWickets,
      totalExtras,
    },
    recentBalls: snapshot.recentBalls.slice(0, 12).map((b) => ({
      seq: b.seq,
      over: b.displayOver,
      batter: b.batter,
      bowler: b.bowler,
      event: b.eventType,
      runs: b.totalRuns,
    })),
  };
}

/**
 * Simulate and persist a single delivery atomically, broadcast immediately via WebSocket,
 * and enrich commentary / innings summary asynchronously without blocking the live feed.
 */
export async function simulateNextBall(
  matchId: string,
  forced?: 'wicket' | 'six' | 'four' | 'wide' | 'noball' | 'dot',
) {
  return runWithMatchLock(matchId, async () => {
    if (matchId === DEMO_MATCH_ID) {
      await ensureDemoMatch();
    }

    const txResult = await db.transaction(async (tx) => {
      const [matchRow] = await tx
        .select()
        .from(matches)
        .where(eq(matches.id, matchId))
        .limit(1);

      if (!matchRow) {
        throw new Error(`Match ${matchId} not found`);
      }

      let activeInningsRows = await tx
        .select()
        .from(innings)
        .where(eq(innings.matchId, matchId))
        .orderBy(asc(innings.number));

      let allPlayers = await tx
        .select()
        .from(players)
        .where(eq(players.matchId, matchId))
        .orderBy(asc(players.orderIdx));

      let currentInningsNum = matchRow.currentInnings;
      let activeInnings = activeInningsRows.find((i) => i.number === currentInningsNum);

      // If previous innings finished, transition or start fresh loop cycle while keeping seq monotonic
      if (!activeInnings || activeInnings.status === 'completed') {
        if (currentInningsNum === 1) {
          const second = activeInningsRows.find((i) => i.number === 2);
          if (second) {
            const target = (activeInnings?.runs ?? 0) + 1;
            const [updated] = await tx
              .update(innings)
              .set({ status: 'in_progress', target })
              .where(eq(innings.id, second.id))
              .returning();
            activeInnings = updated;
            currentInningsNum = 2;
            await tx
              .update(matches)
              .set({ currentInnings: 2, status: 'live', updatedAt: new Date() })
              .where(eq(matches.id, matchId));
          }
        } else {
          // Archive the completed live match result into PostgreSQL head-to-head history
          const firstInn = activeInningsRows.find((i) => i.number === 1);
          const secondInn = activeInningsRows.find((i) => i.number === 2);
          if (firstInn && secondInn && (firstInn.legalBalls > 0 || secondInn.legalBalls > 0)) {
            const teamAInn = firstInn.battingTeam === matchRow.teamA ? firstInn : secondInn;
            const teamBInn = firstInn.battingTeam === matchRow.teamB ? firstInn : secondInn;
            const winner: 'teamA' | 'teamB' | 'tie' =
              teamAInn.runs > teamBInn.runs
                ? 'teamA'
                : teamBInn.runs > teamAInn.runs
                  ? 'teamB'
                  : 'tie';

            let resultText = 'Match tied';
            if (winner === 'teamA') {
              resultText =
                teamAInn.number === 1
                  ? `${matchRow.teamA} won by ${teamAInn.runs - teamBInn.runs} runs`
                  : `${matchRow.teamA} won by ${Math.max(1, 10 - teamAInn.wickets)} wickets`;
            } else if (winner === 'teamB') {
              resultText =
                teamBInn.number === 1
                  ? `${matchRow.teamB} won by ${teamBInn.runs - teamAInn.runs} runs`
                  : `${matchRow.teamB} won by ${Math.max(1, 10 - teamBInn.wickets)} wickets`;
            }

            const rankedPotm = [...allPlayers]
              .map((p) => {
                const pts = p.runs + p.fours + p.sixes * 2 + p.wicketsTaken * 25;
                const stat =
                  p.wicketsTaken >= 2 && p.wicketsTaken * 25 >= p.runs
                    ? `${p.wicketsTaken}/${p.runsConceded} (${formatOvers(p.ballsBowled)})`
                    : `${p.runs} (${p.ballsFaced})`;
                return { name: p.name, pts, stat };
              })
              .sort((a, b) => b.pts - a.pts)[0];

            const now = new Date();
            const dateLabel = now.toLocaleDateString('en-GB', {
              day: '2-digit',
              month: 'short',
              year: 'numeric',
            });

            await tx
              .insert(headToHeadMatches)
              .values({
                matchId,
                slug: `${matchId}-live-${matchRow.lastSeq}-${now.getTime()}`,
                dateLabel,
                series: 'Live Match Archive',
                venue: matchRow.venue,
                teamA: matchRow.teamA,
                teamB: matchRow.teamB,
                teamAScore: `${teamAInn.runs}/${teamAInn.wickets}`,
                teamAOvers: formatOvers(teamAInn.legalBalls),
                teamARuns: teamAInn.runs,
                teamBScore: `${teamBInn.runs}/${teamBInn.wickets}`,
                teamBOvers: formatOvers(teamBInn.legalBalls),
                teamBRuns: teamBInn.runs,
                winner,
                resultText,
                playerOfMatch: rankedPotm?.name ?? allPlayers[0]?.name ?? 'Top Performer',
                potmStat: rankedPotm?.stat ?? '—',
                isLiveArchive: true,
                playedAt: now,
              })
              .onConflictDoNothing();
          }

          // Loop demo match seamlessly for always-live broadcast while preserving monotonic lastSeq
          await tx
            .update(players)
            .set({
              runs: 0,
              ballsFaced: 0,
              fours: 0,
              sixes: 0,
              isOut: false,
              dismissalText: null,
              ballsBowled: 0,
              runsConceded: 0,
              wicketsTaken: 0,
            })
            .where(eq(players.matchId, matchId));

          allPlayers = await tx
            .select()
            .from(players)
            .where(eq(players.matchId, matchId))
            .orderBy(asc(players.orderIdx));

          const teamAPlayers = allPlayers.filter((p) => p.team === matchRow.teamA);
          const teamBPlayers = allPlayers.filter((p) => p.team === matchRow.teamB);
          const bowlersB = teamBPlayers.filter((p) => p.shortRole === 'BOWL' || p.shortRole === 'ALL');
          const bowlersA = teamAPlayers.filter((p) => p.shortRole === 'BOWL' || p.shortRole === 'ALL');

          const first = activeInningsRows.find((i) => i.number === 1)!;
          const second = activeInningsRows.find((i) => i.number === 2)!;

          const [resetFirst] = await tx
            .update(innings)
            .set({
              runs: 0,
              wickets: 0,
              legalBalls: 0,
              fours: 0,
              sixes: 0,
              extras: 0,
              target: null,
              strikerId: teamAPlayers[0]?.id ?? null,
              nonStrikerId: teamAPlayers[1]?.id ?? null,
              bowlerId: bowlersB[bowlersB.length - 2]?.id ?? teamBPlayers[8]?.id ?? null,
              partnershipRuns: 0,
              partnershipBalls: 0,
              status: 'in_progress',
              aiSummary: null,
              aiHighlights: null,
            })
            .where(eq(innings.id, first.id))
            .returning();

          await tx
            .update(innings)
            .set({
              runs: 0,
              wickets: 0,
              legalBalls: 0,
              fours: 0,
              sixes: 0,
              extras: 0,
              target: null,
              strikerId: teamBPlayers[0]?.id ?? null,
              nonStrikerId: teamBPlayers[1]?.id ?? null,
              bowlerId: bowlersA[bowlersA.length - 2]?.id ?? teamAPlayers[9]?.id ?? null,
              partnershipRuns: 0,
              partnershipBalls: 0,
              status: 'pending',
              aiSummary: null,
              aiHighlights: null,
            })
            .where(eq(innings.id, second.id));

          await tx
            .update(matches)
            .set({ currentInnings: 1, status: 'live', updatedAt: new Date() })
            .where(eq(matches.id, matchId));

          activeInnings = resetFirst;
          currentInningsNum = 1;
        }
      }

      if (!activeInnings) {
        throw new Error(`Active innings not available for match ${matchId}`);
      }

      const battingPlayers = allPlayers.filter((p) => p.team === activeInnings.battingTeam);
      const bowlingPlayers = allPlayers.filter((p) => p.team === activeInnings.bowlingTeam);
      const bowlerPool = bowlingPlayers.filter(
        (p) => p.shortRole === 'BOWL' || p.shortRole === 'ALL',
      );
      const effectiveBowlers = bowlerPool.length > 0 ? bowlerPool : bowlingPlayers;

      let striker =
        battingPlayers.find((p) => p.id === activeInnings!.strikerId) ?? battingPlayers[0];
      let nonStriker =
        battingPlayers.find((p) => p.id === activeInnings!.nonStrikerId) ?? battingPlayers[1];
      let bowler =
        bowlingPlayers.find((p) => p.id === activeInnings!.bowlerId) ?? effectiveBowlers[0];

      const legalBallsBefore = activeInnings.legalBalls;
      const overNumber = getDeliveryOverNumber(legalBallsBefore);
      const outcome = generateDeliveryOutcome(forced);

      const newLegalBalls = legalBallsBefore + (outcome.isLegal ? 1 : 0);
      const newRuns = activeInnings.runs + outcome.totalRuns;
      const newWickets = activeInnings.wickets + (outcome.isWicket ? 1 : 0);
      const newFours = activeInnings.fours + (outcome.eventType === 'four' ? 1 : 0);
      const newSixes = activeInnings.sixes + (outcome.eventType === 'six' ? 1 : 0);
      const newExtras = activeInnings.extras + outcome.extraRuns;
      const displayOver = outcome.isLegal
        ? formatOvers(newLegalBalls)
        : formatOvers(legalBallsBefore);
      const ballInOver = outcome.isLegal
        ? ((newLegalBalls - 1) % 6) + 1
        : (legalBallsBefore % 6) + 1;

      const scoreOvers = formatOvers(newLegalBalls);
      const seq = matchRow.lastSeq + 1;

      // Update striker stats
      let nextStrikerId = striker.id;
      let nextNonStrikerId = nonStriker.id;
      let newPartnershipRuns = activeInnings.partnershipRuns + outcome.totalRuns;
      let newPartnershipBalls = activeInnings.partnershipBalls + (outcome.isLegal ? 1 : 0);

      const strikerFacesBall = outcome.extraType !== 'wide';
      await tx
        .update(players)
        .set({
          runs: striker.runs + outcome.runsOffBat,
          ballsFaced: striker.ballsFaced + (strikerFacesBall ? 1 : 0),
          fours: striker.fours + (outcome.eventType === 'four' ? 1 : 0),
          sixes: striker.sixes + (outcome.eventType === 'six' ? 1 : 0),
          isOut: outcome.isWicket ? true : striker.isOut,
          dismissalText: outcome.isWicket ? outcome.wicketKind ?? 'out' : striker.dismissalText,
        })
        .where(eq(players.id, striker.id));

      // Update bowler stats (byes & legbyes don't count against bowler's runs conceded)
      const bowlerConcededDelta =
        outcome.extraType === 'bye' || outcome.extraType === 'legbye' ? 0 : outcome.totalRuns;
      const bowlerWicketDelta =
        outcome.isWicket && outcome.wicketKind && !outcome.wicketKind.includes('run out') ? 1 : 0;

      await tx
        .update(players)
        .set({
          ballsBowled: bowler.ballsBowled + (outcome.isLegal ? 1 : 0),
          runsConceded: bowler.runsConceded + bowlerConcededDelta,
          wicketsTaken: bowler.wicketsTaken + bowlerWicketDelta,
        })
        .where(eq(players.id, bowler.id));

      // Handle wicket replacement
      if (outcome.isWicket) {
        newPartnershipRuns = 0;
        newPartnershipBalls = 0;
        const nextBatter = battingPlayers.find(
          (p) => !p.isOut && p.id !== striker.id && p.id !== nonStriker.id,
        );
        if (nextBatter) {
          nextStrikerId = nextBatter.id;
        }
      } else if (outcome.rotateStrike) {
        const tmp = nextStrikerId;
        nextStrikerId = nextNonStrikerId;
        nextNonStrikerId = tmp;
      }

      const overCompleted = outcome.isLegal && newLegalBalls > 0 && newLegalBalls % 6 === 0;
      let nextBowlerId = bowler.id;
      if (overCompleted) {
        // Rotate strike at end of over
        const tmp = nextStrikerId;
        nextStrikerId = nextNonStrikerId;
        nextNonStrikerId = tmp;

        // Rotate bowler
        const currentIdx = effectiveBowlers.findIndex((b) => b.id === bowler.id);
        const nextBowler = effectiveBowlers[(currentIdx + 1) % effectiveBowlers.length];
        nextBowlerId = nextBowler.id;
      }

      // Check innings end conditions
      const maxBalls = matchRow.maxOvers * 6;
      const targetReached =
        currentInningsNum === 2 && activeInnings.target != null && newRuns >= activeInnings.target;
      const inningsEnded = newWickets >= 10 || newLegalBalls >= maxBalls || targetReached;

      const fallbackCommentary = buildFallbackCommentary({
        displayOver,
        batterName: striker.name,
        bowlerName: bowler.name,
        eventType: outcome.eventType,
        runsOffBat: outcome.runsOffBat,
        extraRuns: outcome.extraRuns,
        totalRuns: outcome.totalRuns,
        wicketKind: outcome.wicketKind,
        extraType: outcome.extraType,
      });

      const [insertedBall] = await tx
        .insert(balls)
        .values({
          matchId,
          seq,
          inningsNumber: currentInningsNum,
          overNumber,
          ballInOver,
          displayOver,
          batterName: striker.name,
          nonStrikerName: nonStriker.name,
          bowlerName: bowler.name,
          battingTeam: activeInnings.battingTeam,
          eventType: outcome.eventType,
          runsOffBat: outcome.runsOffBat,
          extraRuns: outcome.extraRuns,
          totalRuns: outcome.totalRuns,
          isLegal: outcome.isLegal,
          isWicket: outcome.isWicket,
          wicketKind: outcome.wicketKind,
          extraType: outcome.extraType,
          scoreRuns: newRuns,
          scoreWickets: newWickets,
          scoreLegalBalls: newLegalBalls,
          scoreOvers,
          commentary: fallbackCommentary,
          commentarySource: 'fallback',
        })
        .returning();

      await tx
        .update(innings)
        .set({
          runs: newRuns,
          wickets: newWickets,
          legalBalls: newLegalBalls,
          fours: newFours,
          sixes: newSixes,
          extras: newExtras,
          strikerId: nextStrikerId,
          nonStrikerId: nextNonStrikerId,
          bowlerId: nextBowlerId,
          partnershipRuns: newPartnershipRuns,
          partnershipBalls: newPartnershipBalls,
          status: inningsEnded ? 'completed' : 'in_progress',
        })
        .where(eq(innings.id, activeInnings.id));

      await tx
        .update(matches)
        .set({
          lastSeq: seq,
          status: inningsEnded
            ? currentInningsNum === 1
              ? 'innings_break'
              : 'completed'
            : 'live',
          updatedAt: new Date(),
        })
        .where(eq(matches.id, matchId));

      // Transaction-safe prediction scoring when an over completes (or innings ends mid-over)
      let scoredPredictionsCount = 0;
      if (overCompleted || inningsEnded) {
        const pendingPreds = await tx
          .select()
          .from(predictions)
          .where(
            and(
              eq(predictions.matchId, matchId),
              eq(predictions.innings, currentInningsNum),
              eq(predictions.over, overNumber),
              eq(predictions.status, 'pending'),
            ),
          );

        if (pendingPreds.length > 0) {
          const overBallRows = await tx
            .select({ totalRuns: balls.totalRuns })
            .from(balls)
            .where(
              and(
                eq(balls.matchId, matchId),
                eq(balls.inningsNumber, currentInningsNum),
                eq(balls.overNumber, overNumber),
              ),
            );
          const actualOverRuns = overBallRows.reduce((acc, r) => acc + r.totalRuns, 0);

          for (const pred of pendingPreds) {
            const { actualBucket, points, isExact } = scorePrediction(
              pred.bucket as PredictionBucket,
              actualOverRuns,
            );

            // Atomic conditional update ensures duplicate points can never be awarded
            const updatedPred = await tx
              .update(predictions)
              .set({
                actualRuns: actualOverRuns,
                actualBucket,
                pointsAwarded: points,
                status: 'scored',
                scoredAt: new Date(),
              })
              .where(and(eq(predictions.id, pred.id), eq(predictions.status, 'pending')))
              .returning();

            if (updatedPred.length === 1) {
              scoredPredictionsCount++;
              await tx
                .insert(leaderboardScores)
                .values({
                  userId: pred.userId,
                  matchId,
                  totalPoints: points,
                  correctPredictions: isExact ? 1 : 0,
                  totalPredictions: 1,
                })
                .onConflictDoUpdate({
                  target: [leaderboardScores.userId, leaderboardScores.matchId],
                  set: {
                    totalPoints: sql`${leaderboardScores.totalPoints} + ${points}`,
                    correctPredictions: sql`${leaderboardScores.correctPredictions} + ${isExact ? 1 : 0}`,
                    totalPredictions: sql`${leaderboardScores.totalPredictions} + 1`,
                    updatedAt: new Date(),
                  },
                });
            }
          }
        }
      }

      return {
        ball: insertedBall,
        inningsId: activeInnings.id,
        inningsNumber: currentInningsNum,
        battingTeam: activeInnings.battingTeam,
        bowlingTeam: activeInnings.bowlingTeam,
        matchTitle: matchRow.title,
        scoreRuns: newRuns,
        scoreWickets: newWickets,
        scoreLegalBalls: newLegalBalls,
        scoreOvers,
        fours: newFours,
        sixes: newSixes,
        extras: newExtras,
        inningsEnded,
        scoredPredictionsCount,
      };
    });

    // Broadcast live ball IMMEDIATELY (<50ms from DB commit — NEVER wait for Gemini!)
    const serialized = serializeBallRow(txResult.ball);
    wsHub.broadcast({
      type: 'ball',
      seq: serialized.seq,
      matchId,
      ball: serialized,
      score: {
        innings: txResult.inningsNumber,
        battingTeam: txResult.battingTeam,
        bowlingTeam: txResult.bowlingTeam,
        runs: txResult.scoreRuns,
        wickets: txResult.scoreWickets,
        legalBalls: txResult.scoreLegalBalls,
        overs: txResult.scoreOvers,
        runRate: calculateRunRate(txResult.scoreRuns, txResult.scoreLegalBalls),
      },
      commentary: serialized.commentary,
    });

    // Broadcast updated leaderboard if predictions were scored on this delivery
    if (txResult.scoredPredictionsCount > 0) {
      void getLeaderboard(matchId).then((leaderboard) => {
        wsHub.broadcast({ type: 'leaderboard', matchId, leaderboard });
      });
    }

    // Async non-blocking Gemini commentary refinement
    void generateBallCommentary({
      displayOver: serialized.displayOver,
      battingTeam: txResult.battingTeam,
      batterName: serialized.batter,
      bowlerName: serialized.bowler,
      eventType: serialized.eventType as DeliveryEventType,
      runsOffBat: serialized.runsOffBat,
      extraRuns: serialized.extraRuns,
      totalRuns: serialized.totalRuns,
      wicketKind: serialized.wicketKind,
      extraType: serialized.extraType,
      scoreRuns: txResult.scoreRuns,
      scoreWickets: txResult.scoreWickets,
      scoreOvers: txResult.scoreOvers,
    })
      .then(async (result) => {
        if (result.source === 'ai') {
          await db
            .update(balls)
            .set({ commentary: result.text, commentarySource: 'ai' })
            .where(eq(balls.id, txResult.ball.id));
          wsHub.broadcast({
            type: 'commentary',
            seq: serialized.seq,
            matchId,
            commentary: result.text,
            source: 'ai',
          });
        }
      })
      .catch((err) => {
        console.warn('Async commentary update skipped:', err instanceof Error ? err.message : err);
      });

    // Async non-blocking AI Innings Summary (G2) when an innings ends
    if (txResult.inningsEnded) {
      void (async () => {
        try {
          const allPlayers = await db
            .select()
            .from(players)
            .where(eq(players.matchId, matchId));
          const topBatterRow = [...allPlayers]
            .filter((p) => p.team === txResult.battingTeam)
            .sort((a, b) => b.runs - a.runs)[0];
          const topBowlerRow = [...allPlayers]
            .filter((p) => p.team === txResult.bowlingTeam && p.ballsBowled > 0)
            .sort((a, b) => b.wicketsTaken - a.wicketsTaken || a.runsConceded - b.runsConceded)[0];

          const summaryResult = await generateInningsSummary({
            matchTitle: txResult.matchTitle,
            battingTeam: txResult.battingTeam,
            bowlingTeam: txResult.bowlingTeam,
            runs: txResult.scoreRuns,
            wickets: txResult.scoreWickets,
            overs: txResult.scoreOvers,
            runRate: calculateRunRate(txResult.scoreRuns, txResult.scoreLegalBalls),
            fours: txResult.fours,
            sixes: txResult.sixes,
            extras: txResult.extras,
            topBatter: topBatterRow
              ? { name: topBatterRow.name, runs: topBatterRow.runs, balls: topBatterRow.ballsFaced }
              : null,
            topBowler: topBowlerRow
              ? {
                  name: topBowlerRow.name,
                  wickets: topBowlerRow.wicketsTaken,
                  runsConceded: topBowlerRow.runsConceded,
                  overs: formatOvers(topBowlerRow.ballsBowled),
                }
              : null,
          });

          await db
            .update(innings)
            .set({
              aiSummary: summaryResult.summary,
              aiHighlights: JSON.stringify(summaryResult.highlights),
            })
            .where(eq(innings.id, txResult.inningsId));

          wsHub.broadcast({
            type: 'summary',
            matchId,
            innings: txResult.inningsNumber,
            summary: summaryResult.summary,
            highlights: summaryResult.highlights,
          });
        } catch (err) {
          console.warn('Innings summary skipped:', err instanceof Error ? err.message : err);
        }
      })();
    }

    return serialized;
  });
}

/**
 * Ensure historical bilateral head-to-head series rows exist in PostgreSQL (idempotent).
 */
async function ensureHeadToHeadSeed(matchId: string, teamA: string, teamB: string) {
  const existing = await db
    .select({ id: headToHeadMatches.id })
    .from(headToHeadMatches)
    .where(eq(headToHeadMatches.matchId, matchId))
    .limit(1);

  if (existing.length > 0) return;

  const rosterRows = await db
    .select({ team: players.team, name: players.name, orderIdx: players.orderIdx })
    .from(players)
    .where(eq(players.matchId, matchId))
    .orderBy(asc(players.orderIdx));

  const teamAPlayers = rosterRows.filter((p) => p.team === teamA).map((p) => p.name);
  const teamBPlayers = rosterRows.filter((p) => p.team === teamB).map((p) => p.name);
  const pickA = (idx: number, fallback: string) => teamAPlayers[idx] ?? teamAPlayers[0] ?? fallback;
  const pickB = (idx: number, fallback: string) => teamBPlayers[idx] ?? teamBPlayers[0] ?? fallback;

  const seedRows = [
    {
      matchId,
      slug: `${matchId}-seed-1`,
      dateLabel: '18 Nov 2026',
      series: 'Bilateral T20 Series · Match 3',
      venue: 'M. Chinnaswamy Stadium, Bengaluru',
      teamA,
      teamB,
      teamAScore: '198/5',
      teamAOvers: '20.0',
      teamARuns: 198,
      teamBScore: '184/7',
      teamBOvers: '20.0',
      teamBRuns: 184,
      winner: 'teamA',
      resultText: `${teamA} won by 14 runs`,
      playerOfMatch: pickA(3, 'S. Yadav'),
      potmStat: '68 (34)',
      isLiveArchive: false,
      playedAt: new Date('2026-11-18T19:00:00Z'),
    },
    {
      matchId,
      slug: `${matchId}-seed-2`,
      dateLabel: '15 Nov 2026',
      series: 'Bilateral T20 Series · Match 2',
      venue: 'Melbourne Cricket Ground, Melbourne',
      teamA,
      teamB,
      teamAScore: '176/8',
      teamAOvers: '20.0',
      teamARuns: 176,
      teamBScore: '179/4',
      teamBOvers: '19.1',
      teamBRuns: 179,
      winner: 'teamB',
      resultText: `${teamB} won by 6 wickets`,
      playerOfMatch: pickB(1, 'T. Head'),
      potmStat: '74* (45)',
      isLiveArchive: false,
      playedAt: new Date('2026-11-15T19:00:00Z'),
    },
    {
      matchId,
      slug: `${matchId}-seed-3`,
      dateLabel: '12 Nov 2026',
      series: 'Bilateral T20 Series · Match 1',
      venue: 'Wankhede Stadium, Mumbai',
      teamA,
      teamB,
      teamAScore: '211/4',
      teamAOvers: '20.0',
      teamARuns: 211,
      teamBScore: '192/8',
      teamBOvers: '20.0',
      teamBRuns: 192,
      winner: 'teamA',
      resultText: `${teamA} won by 19 runs`,
      playerOfMatch: pickA(2, 'V. Kohli'),
      potmStat: '81 (47)',
      isLiveArchive: false,
      playedAt: new Date('2026-11-12T19:00:00Z'),
    },
    {
      matchId,
      slug: `${matchId}-seed-4`,
      dateLabel: '04 Oct 2026',
      series: 'Champions Trophy Warm-Up',
      venue: 'Sydney Cricket Ground, Sydney',
      teamA,
      teamB,
      teamAScore: '169/9',
      teamAOvers: '20.0',
      teamARuns: 169,
      teamBScore: '171/5',
      teamBOvers: '18.4',
      teamBRuns: 171,
      winner: 'teamB',
      resultText: `${teamB} won by 5 wickets`,
      playerOfMatch: pickB(6, 'M. Starc'),
      potmStat: '3/26 (4.0)',
      isLiveArchive: false,
      playedAt: new Date('2026-10-04T19:00:00Z'),
    },
    {
      matchId,
      slug: `${matchId}-seed-5`,
      dateLabel: '22 Sep 2026',
      series: 'Tri-Nation Final',
      venue: 'Narendra Modi Stadium, Ahmedabad',
      teamA,
      teamB,
      teamAScore: '186/6',
      teamAOvers: '19.3',
      teamARuns: 186,
      teamBScore: '182/7',
      teamBOvers: '20.0',
      teamBRuns: 182,
      winner: 'teamA',
      resultText: `${teamA} won by 4 wickets`,
      playerOfMatch: pickA(6, 'J. Bumrah'),
      potmStat: '3/29 (4.0)',
      isLiveArchive: false,
      playedAt: new Date('2026-09-22T19:00:00Z'),
    },
  ];

  await db.insert(headToHeadMatches).values(seedRows).onConflictDoNothing();
}

export async function getHeadToHeadHistory(matchId: string) {
  if (matchId === DEMO_MATCH_ID) {
    await ensureDemoMatch();
  }

  const [matchRow] = await db
    .select({ id: matches.id, teamA: matches.teamA, teamB: matches.teamB })
    .from(matches)
    .where(eq(matches.id, matchId))
    .limit(1);

  if (!matchRow) return null;

  await ensureHeadToHeadSeed(matchRow.id, matchRow.teamA, matchRow.teamB);

  const rows = await db
    .select()
    .from(headToHeadMatches)
    .where(eq(headToHeadMatches.matchId, matchRow.id))
    .orderBy(desc(headToHeadMatches.playedAt))
    .limit(15);

  return rows.map((row) => ({
    id: row.id,
    slug: row.slug,
    dateLabel: row.dateLabel,
    series: row.series,
    venue: row.venue,
    teamA: row.teamA,
    teamB: row.teamB,
    teamAScore: row.teamAScore,
    teamAOvers: row.teamAOvers,
    teamARuns: row.teamARuns,
    teamBScore: row.teamBScore,
    teamBOvers: row.teamBOvers,
    teamBRuns: row.teamBRuns,
    winner: row.winner as 'teamA' | 'teamB' | 'tie',
    resultText: row.resultText,
    playerOfMatch: row.playerOfMatch,
    potmStat: row.potmStat,
    isLiveArchive: row.isLiveArchive,
    playedAt: row.playedAt.toISOString(),
  }));
}

function scheduleSimulatorTimer(): void {
  if (simulatorTimer) {
    clearInterval(simulatorTimer);
    simulatorTimer = null;
  }
  if (!simulatorRunning) return;
  simulatorTimer = setInterval(() => {
    void simulateNextBall(DEMO_MATCH_ID).catch((err) => {
      if (isTransientPgError(err)) {
        console.warn('Demo simulator tick hit recycled SQL connection; retrying on next tick.');
        return;
      }
      console.error('Demo simulator tick failed:', err instanceof Error ? err.message : err);
    });
  }, simulatorIntervalMs);
}

/**
 * Start the continuous demo match ball simulator (singleton guard prevents duplicates).
 * First tick waits simulatorIntervalMs so no eager DB probe runs on server module load.
 */
export function startDemoSimulator(): void {
  if (simulatorBooted) return;
  simulatorBooted = true;
  simulatorRunning = true;
  scheduleSimulatorTimer();
  console.log(`Krikbuzz demo simulator started (${simulatorIntervalMs}ms interval)`);
}

export function stopDemoSimulator(): void {
  if (simulatorTimer) {
    clearInterval(simulatorTimer);
    simulatorTimer = null;
  }
  simulatorRunning = false;
  simulatorBooted = false;
}

export function getSimulatorStatus() {
  return {
    running: simulatorRunning,
    intervalMs: simulatorIntervalMs,
    matchId: DEMO_MATCH_ID,
  };
}

export function updateSimulatorConfig(opts: { running?: boolean; intervalMs?: number }) {
  if (typeof opts.intervalMs === 'number' && Number.isFinite(opts.intervalMs)) {
    simulatorIntervalMs = Math.max(1000, Math.min(10000, Math.round(opts.intervalMs)));
  }
  if (typeof opts.running === 'boolean') {
    simulatorRunning = opts.running;
  }
  if (simulatorBooted) {
    scheduleSimulatorTimer();
  }
  return getSimulatorStatus();
}
