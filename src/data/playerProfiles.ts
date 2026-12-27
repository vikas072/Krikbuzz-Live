export interface CareerYearPoint {
  year: string;
  runs: number;
  strikeRate: number;
  wickets: number;
  economy: number;
}

export interface RecentMatchFormItem {
  id: string;
  opponent: string;
  venue: string;
  dateLabel: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  wickets: number;
  runsConceded: number;
  overs: string;
  result: 'Won' | 'Lost';
}

export interface PlayerCareerProfile {
  name: string;
  fullName: string;
  battingStyle: string;
  bowlingStyle: string;
  matches: number;
  runs: number;
  battingAvg: number;
  strikeRate: number;
  fifties: number;
  hundreds: number;
  highScore: string;
  wickets: number;
  bowlingAvg: number;
  economy: number;
  bestFigures: string;
  careerTrend: CareerYearPoint[];
  recentForm: RecentMatchFormItem[];
}

const OPPONENTS = ['ENG', 'SA', 'NZ', 'PAK', 'WI', 'SL', 'AUS', 'IND'];
const VENUES = ['Mumbai', 'Melbourne', 'Bengaluru', 'Sydney', 'Dubai', 'London', 'Ahmedabad'];

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

const KNOWN_PROFILES: Record<string, Partial<PlayerCareerProfile>> = {
  'R. Sharma': {
    fullName: 'Rohit Sharma',
    battingStyle: 'Right-hand bat',
    bowlingStyle: 'Right-arm offbreak',
    matches: 159,
    runs: 4231,
    battingAvg: 32.1,
    strikeRate: 140.9,
    fifties: 32,
    hundreds: 5,
    highScore: '121*',
    wickets: 1,
    bowlingAvg: 113.0,
    economy: 9.9,
    bestFigures: '1/22',
  },
  'Y. Jaiswal': {
    fullName: 'Yashasvi Jaiswal',
    battingStyle: 'Left-hand bat',
    bowlingStyle: 'Legbreak',
    matches: 28,
    runs: 846,
    battingAvg: 36.8,
    strikeRate: 162.4,
    fifties: 6,
    hundreds: 1,
    highScore: '100',
    wickets: 0,
    bowlingAvg: 0,
    economy: 0,
    bestFigures: '—',
  },
  'V. Kohli': {
    fullName: 'Virat Kohli',
    battingStyle: 'Right-hand bat',
    bowlingStyle: 'Right-arm medium',
    matches: 125,
    runs: 4188,
    battingAvg: 48.7,
    strikeRate: 137.0,
    fifties: 38,
    hundreds: 1,
    highScore: '122*',
    wickets: 4,
    bowlingAvg: 51.0,
    economy: 8.1,
    bestFigures: '1/13',
  },
  'S. Yadav': {
    fullName: 'Suryakumar Yadav',
    battingStyle: 'Right-hand bat',
    bowlingStyle: 'Right-arm medium',
    matches: 81,
    runs: 2634,
    battingAvg: 40.5,
    strikeRate: 168.3,
    fifties: 22,
    hundreds: 4,
    highScore: '117',
    wickets: 2,
    bowlingAvg: 18.0,
    economy: 7.2,
    bestFigures: '2/5',
  },
  'R. Pant': {
    fullName: 'Rishabh Pant',
    battingStyle: 'Left-hand bat · WK',
    bowlingStyle: '—',
    matches: 76,
    runs: 1209,
    battingAvg: 23.3,
    strikeRate: 127.6,
    fifties: 3,
    hundreds: 0,
    highScore: '65*',
    wickets: 0,
    bowlingAvg: 0,
    economy: 0,
    bestFigures: '—',
  },
  'H. Pandya': {
    fullName: 'Hardik Pandya',
    battingStyle: 'Right-hand bat',
    bowlingStyle: 'Right-arm fast-medium',
    matches: 112,
    runs: 1784,
    battingAvg: 27.9,
    strikeRate: 146.5,
    fifties: 5,
    hundreds: 0,
    highScore: '71*',
    wickets: 92,
    bowlingAvg: 26.2,
    economy: 8.1,
    bestFigures: '4/16',
  },
  'R. Jadeja': {
    fullName: 'Ravindra Jadeja',
    battingStyle: 'Left-hand bat',
    bowlingStyle: 'Slow left-arm orthodox',
    matches: 74,
    runs: 515,
    battingAvg: 21.5,
    strikeRate: 127.2,
    fifties: 0,
    hundreds: 0,
    highScore: '46*',
    wickets: 54,
    bowlingAvg: 29.8,
    economy: 7.1,
    bestFigures: '3/15',
  },
  'A. Patel': {
    fullName: 'Axar Patel',
    battingStyle: 'Left-hand bat',
    bowlingStyle: 'Slow left-arm orthodox',
    matches: 68,
    runs: 504,
    battingAvg: 19.4,
    strikeRate: 139.2,
    fifties: 1,
    hundreds: 0,
    highScore: '65',
    wickets: 67,
    bowlingAvg: 22.9,
    economy: 7.2,
    bestFigures: '3/9',
  },
  'K. Yadav': {
    fullName: 'Kuldeep Yadav',
    battingStyle: 'Left-hand bat',
    bowlingStyle: 'Left-arm wrist spin',
    matches: 44,
    runs: 58,
    battingAvg: 11.6,
    strikeRate: 98.3,
    fifties: 0,
    hundreds: 0,
    highScore: '23*',
    wickets: 73,
    bowlingAvg: 14.3,
    economy: 6.7,
    bestFigures: '5/17',
  },
  'J. Bumrah': {
    fullName: 'Jasprit Bumrah',
    battingStyle: 'Right-hand bat',
    bowlingStyle: 'Right-arm fast',
    matches: 74,
    runs: 22,
    battingAvg: 5.5,
    strikeRate: 78.6,
    fifties: 0,
    hundreds: 0,
    highScore: '7',
    wickets: 95,
    bowlingAvg: 17.6,
    economy: 6.3,
    bestFigures: '3/7',
  },
  'A. Singh': {
    fullName: 'Arshdeep Singh',
    battingStyle: 'Left-hand bat',
    bowlingStyle: 'Left-arm medium-fast',
    matches: 63,
    runs: 68,
    battingAvg: 9.7,
    strikeRate: 103.0,
    fifties: 0,
    hundreds: 0,
    highScore: '12',
    wickets: 98,
    bowlingAvg: 18.4,
    economy: 8.2,
    bestFigures: '4/9',
  },
  'T. Head': {
    fullName: 'Travis Head',
    battingStyle: 'Left-hand bat',
    bowlingStyle: 'Right-arm offbreak',
    matches: 42,
    runs: 1148,
    battingAvg: 33.8,
    strikeRate: 161.9,
    fifties: 7,
    hundreds: 0,
    highScore: '91',
    wickets: 1,
    bowlingAvg: 66.0,
    economy: 9.4,
    bestFigures: '1/16',
  },
  'M. Marsh': {
    fullName: 'Mitchell Marsh',
    battingStyle: 'Right-hand bat',
    bowlingStyle: 'Right-arm medium',
    matches: 66,
    runs: 1682,
    battingAvg: 33.6,
    strikeRate: 136.8,
    fifties: 9,
    hundreds: 0,
    highScore: '92*',
    wickets: 17,
    bowlingAvg: 29.4,
    economy: 7.7,
    bestFigures: '3/24',
  },
  'S. Smith': {
    fullName: 'Steve Smith',
    battingStyle: 'Right-hand bat',
    bowlingStyle: 'Legbreak googly',
    matches: 67,
    runs: 1094,
    battingAvg: 24.9,
    strikeRate: 125.4,
    fifties: 5,
    hundreds: 0,
    highScore: '90',
    wickets: 17,
    bowlingAvg: 22.1,
    economy: 7.4,
    bestFigures: '3/20',
  },
  'G. Maxwell': {
    fullName: 'Glenn Maxwell',
    battingStyle: 'Right-hand bat',
    bowlingStyle: 'Right-arm offbreak',
    matches: 116,
    runs: 2664,
    battingAvg: 29.6,
    strikeRate: 155.8,
    fifties: 11,
    hundreds: 5,
    highScore: '145*',
    wickets: 43,
    bowlingAvg: 30.8,
    economy: 7.6,
    bestFigures: '3/10',
  },
  'M. Stoinis': {
    fullName: 'Marcus Stoinis',
    battingStyle: 'Right-hand bat',
    bowlingStyle: 'Right-arm medium',
    matches: 75,
    runs: 1245,
    battingAvg: 31.1,
    strikeRate: 147.8,
    fifties: 5,
    hundreds: 0,
    highScore: '78',
    wickets: 45,
    bowlingAvg: 23.6,
    economy: 8.6,
    bestFigures: '3/18',
  },
  'J. Inglis': {
    fullName: 'Josh Inglis',
    battingStyle: 'Right-hand bat · WK',
    bowlingStyle: '—',
    matches: 30,
    runs: 718,
    battingAvg: 32.6,
    strikeRate: 157.1,
    fifties: 1,
    hundreds: 2,
    highScore: '110',
    wickets: 0,
    bowlingAvg: 0,
    economy: 0,
    bestFigures: '—',
  },
  'T. David': {
    fullName: 'Tim David',
    battingStyle: 'Right-hand bat',
    bowlingStyle: 'Right-arm offbreak',
    matches: 49,
    runs: 1192,
    battingAvg: 37.3,
    strikeRate: 162.8,
    fifties: 6,
    hundreds: 0,
    highScore: '92*',
    wickets: 5,
    bowlingAvg: 21.0,
    economy: 8.8,
    bestFigures: '1/12',
  },
  'P. Cummins': {
    fullName: 'Pat Cummins',
    battingStyle: 'Right-hand bat',
    bowlingStyle: 'Right-arm fast',
    matches: 58,
    runs: 168,
    battingAvg: 12.9,
    strikeRate: 117.5,
    fifties: 0,
    hundreds: 0,
    highScore: '28',
    wickets: 67,
    bowlingAvg: 24.1,
    economy: 7.4,
    bestFigures: '3/15',
  },
  'M. Starc': {
    fullName: 'Mitchell Starc',
    battingStyle: 'Left-hand bat',
    bowlingStyle: 'Left-arm fast',
    matches: 66,
    runs: 102,
    battingAvg: 9.3,
    strikeRate: 101.0,
    fifties: 0,
    hundreds: 0,
    highScore: '14*',
    wickets: 80,
    bowlingAvg: 23.4,
    economy: 7.7,
    bestFigures: '4/20',
  },
  'A. Zampa': {
    fullName: 'Adam Zampa',
    battingStyle: 'Right-hand bat',
    bowlingStyle: 'Legbreak googly',
    matches: 96,
    runs: 64,
    battingAvg: 8.0,
    strikeRate: 92.8,
    fifties: 0,
    hundreds: 0,
    highScore: '13*',
    wickets: 119,
    bowlingAvg: 20.8,
    economy: 7.2,
    bestFigures: '5/19',
  },
  'J. Hazlewood': {
    fullName: 'Josh Hazlewood',
    battingStyle: 'Left-hand bat',
    bowlingStyle: 'Right-arm fast-medium',
    matches: 53,
    runs: 29,
    battingAvg: 7.3,
    strikeRate: 88.0,
    fifties: 0,
    hundreds: 0,
    highScore: '13*',
    wickets: 68,
    bowlingAvg: 22.0,
    economy: 7.5,
    bestFigures: '4/12',
  },
};

export function getPlayerCareerProfile(
  name: string,
  team: string,
  shortRole: string,
): PlayerCareerProfile {
  const base = KNOWN_PROFILES[name] ?? {};
  const seed = hashString(`${team}:${name}`);
  const isBowler = shortRole === 'BOWL';
  const isAll = shortRole === 'ALL';

  const matches = base.matches ?? 36 + (seed % 50);
  const runs = base.runs ?? (isBowler ? 40 + (seed % 110) : 650 + (seed % 1800));
  const battingAvg = base.battingAvg ?? (isBowler ? 10.5 : 28 + (seed % 14));
  const strikeRate = base.strikeRate ?? (isBowler ? 98 : 132 + (seed % 32));
  const wickets = base.wickets ?? (isBowler ? 45 + (seed % 55) : isAll ? 20 + (seed % 40) : 0);
  const bowlingAvg = base.bowlingAvg ?? (wickets > 0 ? 19 + (seed % 11) : 0);
  const economy = base.economy ?? (wickets > 0 ? Number((6.6 + ((seed % 18) / 10)).toFixed(1)) : 0);

  const years = ['2021', '2022', '2023', '2024', '2025', '2026'];
  const avgYearlyRuns = Math.max(12, Math.round(runs / 6));
  const avgYearlyWkts = wickets > 0 ? Math.max(1, Math.round(wickets / 6)) : 0;

  const careerTrend: CareerYearPoint[] = years.map((year, idx) => {
    const wave = ((seed >> (idx + 1)) % 5) - 2; // -2..2
    const yearRuns = isBowler
      ? Math.max(0, Math.round(avgYearlyRuns * (0.7 + idx * 0.08) + wave * 3))
      : Math.max(45, Math.round(avgYearlyRuns * (0.82 + (idx === 5 ? 0.12 : wave * 0.09))));
    const yearSr = Number(
      Math.max(78, Math.min(188, strikeRate + wave * 4.5 + (idx - 2) * 1.6)).toFixed(1),
    );
    const yearWkts =
      wickets > 0 ? Math.max(0, Math.round(avgYearlyWkts + wave * (isBowler ? 2.5 : 1.1))) : 0;
    const yearEcon =
      wickets > 0
        ? Number(Math.max(5.5, Math.min(9.9, economy - wave * 0.25)).toFixed(2))
        : 0;

    return { year, runs: yearRuns, strikeRate: yearSr, wickets: yearWkts, economy: yearEcon };
  });

  const opponentPool = OPPONENTS.filter((o) =>
    team.toLowerCase().includes('india') ? o !== 'IND' : o !== 'AUS',
  );
  const recentForm: RecentMatchFormItem[] = Array.from({ length: 5 }, (_, idx) => {
    const s = hashString(`${name}-form-${idx}`);
    const opponent = opponentPool[(s + idx) % opponentPool.length];
    const venue = VENUES[(s >> 2) % VENUES.length];
    const mRuns = isBowler
      ? s % 12
      : isAll
        ? 10 + (s % 46)
        : 8 + (s % 68);
    const mBalls = isBowler
      ? Math.max(2, Math.min(12, Math.round(mRuns * 0.9 + 2)))
      : Math.max(6, Math.round((mRuns / Math.max(105, strikeRate)) * 100));
    const mFours = isBowler ? (mRuns >= 4 ? 1 : 0) : Math.floor(mRuns / 10);
    const mSixes = isBowler ? 0 : Math.floor(mRuns / 22);
    const mWkts = wickets > 0 ? (isBowler ? s % 4 : s % 3 === 0 ? 1 + (s % 2) : 0) : 0;
    const mOvers = wickets > 0 ? (isBowler ? '4.0' : mWkts > 0 ? '3.0' : '2.0') : '0.0';
    const mConceded =
      wickets > 0
        ? Math.round(Number(mOvers) * (economy + ((s % 5) - 2) * 0.6))
        : 0;

    return {
      id: `${name}-${idx}`,
      opponent,
      venue,
      dateLabel: `${['Nov', 'Nov', 'Dec', 'Dec', 'Dec'][idx]} ${[12, 18, 2, 8, 14][idx]}`,
      runs: mRuns,
      balls: mBalls,
      fours: mFours,
      sixes: mSixes,
      wickets: mWkts,
      runsConceded: Math.max(10, mConceded),
      overs: mOvers,
      result: (s + idx) % 3 === 0 ? 'Lost' : 'Won',
    };
  });

  return {
    name,
    fullName: base.fullName ?? name,
    battingStyle: base.battingStyle ?? 'Right-hand bat',
    bowlingStyle: base.bowlingStyle ?? (isBowler ? 'Right-arm fast' : '—'),
    matches,
    runs,
    battingAvg,
    strikeRate,
    fifties: base.fifties ?? Math.floor(runs / 400),
    hundreds: base.hundreds ?? (runs > 2000 ? 1 : 0),
    highScore: base.highScore ?? String(Math.max(24, Math.round(battingAvg * 2.1))),
    wickets,
    bowlingAvg,
    economy,
    bestFigures: base.bestFigures ?? (wickets > 0 ? '3/21' : '—'),
    careerTrend,
    recentForm,
  };
}

export interface HeadToHeadMatchup {
  batterName: string;
  bowlerName: string;
  runs: number;
  balls: number;
  dismissals: number;
  fours: number;
  sixes: number;
  dotBalls: number;
  strikeRate: number;
  average: number | null;
  dotPct: number;
  liveBalls: number;
  liveRuns: number;
  liveWickets: number;
  edge: 'batter' | 'bowler' | 'balanced';
}

interface MatchupPlayerInput {
  name: string;
  team: string;
  shortRole: string;
}

interface MatchupBallInput {
  batter: string;
  bowler: string;
  runsOffBat: number;
  isLegal: boolean;
  isWicket: boolean;
  wicketKind: string | null;
}

export function getHeadToHeadMatchup(
  batter: MatchupPlayerInput,
  bowler: MatchupPlayerInput,
  matchBalls: MatchupBallInput[] = [],
): HeadToHeadMatchup | null {
  if (batter.name === bowler.name || batter.team === bowler.team) {
    return null;
  }

  const bowlerProfile = getPlayerCareerProfile(bowler.name, bowler.team, bowler.shortRole);
  const batterProfile = getPlayerCareerProfile(batter.name, batter.team, batter.shortRole);

  // Real deliveries faced between these two in the current live match
  let liveBalls = 0;
  let liveRuns = 0;
  let liveWickets = 0;
  let liveFours = 0;
  let liveSixes = 0;
  let liveDots = 0;

  for (const ball of matchBalls) {
    if (ball.batter === batter.name && ball.bowler === bowler.name) {
      if (ball.isLegal) liveBalls += 1;
      liveRuns += ball.runsOffBat;
      if (ball.runsOffBat === 4) liveFours += 1;
      if (ball.runsOffBat >= 6) liveSixes += 1;
      if (ball.isLegal && ball.runsOffBat === 0 && !ball.isWicket) liveDots += 1;
      if (ball.isWicket && ball.wicketKind !== 'run out') liveWickets += 1;
    }
  }

  const canBowl =
    bowler.shortRole === 'BOWL' ||
    bowler.shortRole === 'ALL' ||
    bowlerProfile.wickets >= 3 ||
    liveBalls > 0;

  if (!canBowl) {
    return null;
  }

  // Deterministic historical career baseline scaled to batter SR & bowler economy
  const seed = hashString(`h2h:${batter.name}->${bowler.name}`);
  const baseBalls = 14 + (seed % 46); // 14..59 career deliveries
  const expectedSr =
    (batterProfile.strikeRate * 0.55) +
    ((bowlerProfile.economy > 0 ? (bowlerProfile.economy / 6) * 100 : 128) * 0.45);
  const srJitter = ((seed >> 5) % 34) - 17; // -17..+16
  const careerSr = Math.max(75, Math.min(205, expectedSr + srJitter));
  const baseRuns = Math.max(4, Math.round((baseBalls * careerSr) / 100));
  const baseDismissals =
    seed % 11 === 0 ? 0 : 1 + ((seed >> 9) % (baseBalls >= 36 ? 4 : 2));
  const baseSixes = Math.min(Math.floor(baseRuns / 18), (seed >> 3) % 5);
  const remainingAfterSixes = Math.max(0, baseRuns - baseSixes * 6);
  const baseFours = Math.min(Math.floor(remainingAfterSixes / 7), (seed >> 6) % 7);
  const baseDotPct = Math.max(
    22,
    Math.min(58, Math.round(48 - (careerSr - 115) * 0.28 + ((seed >> 12) % 9) - 4)),
  );
  const baseDots = Math.min(baseBalls, Math.round((baseBalls * baseDotPct) / 100));

  const balls = baseBalls + liveBalls;
  const runs = baseRuns + liveRuns;
  const dismissals = baseDismissals + liveWickets;
  const fours = baseFours + liveFours;
  const sixes = baseSixes + liveSixes;
  const dotBalls = Math.min(balls, baseDots + liveDots);
  const strikeRate = balls > 0 ? Number(((runs / balls) * 100).toFixed(1)) : 0;
  const average = dismissals > 0 ? Number((runs / dismissals).toFixed(1)) : null;
  const dotPct = balls > 0 ? Math.round((dotBalls / balls) * 100) : 0;

  let edge: 'batter' | 'bowler' | 'balanced' = 'balanced';
  if (strikeRate >= 145 && (dismissals === 0 || (average ?? 99) >= 28)) {
    edge = 'batter';
  } else if (dismissals >= 2 && (strikeRate < 125 || (average ?? 99) < 18)) {
    edge = 'bowler';
  } else if (strikeRate < 105 || dotPct >= 48) {
    edge = 'bowler';
  } else if (strikeRate >= 158) {
    edge = 'batter';
  }

  return {
    batterName: batter.name,
    bowlerName: bowler.name,
    runs,
    balls,
    dismissals,
    fours,
    sixes,
    dotBalls,
    strikeRate,
    average,
    dotPct,
    liveBalls,
    liveRuns,
    liveWickets,
    edge,
  };
}
