export type PredictionBucket = '0-5' | '6-10' | '11+';

export interface AuthUser {
  id: number;
  email: string;
  name: string;
  role: 'fan' | 'admin';
}

export interface PlayerStats {
  id: number;
  team: string;
  name: string;
  shortRole: string;
  runs: number;
  ballsFaced: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  isOut: boolean;
  dismissalText: string | null;
  ballsBowled: number;
  oversBowled: string;
  runsConceded: number;
  wicketsTaken: number;
  economy: number;
}

export interface InningsSummary {
  number: number;
  battingTeam: string;
  bowlingTeam: string;
  runs: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  runRate: number;
  fours: number;
  sixes: number;
  extras: number;
  target: number | null;
  partnershipRuns: number;
  partnershipBalls: number;
  status: string;
  aiSummary: string | null;
  aiHighlights: string[];
  currentOver?: number;
  nextPredictableOver?: number;
  requiredRunRate?: number | null;
}

export interface BallRecord {
  id: number;
  seq: number;
  matchId: string;
  innings: number;
  over: number;
  ballInOver: number;
  displayOver: string;
  batter: string;
  nonStriker: string;
  bowler: string;
  battingTeam: string;
  eventType: string;
  runsOffBat: number;
  extraRuns: number;
  totalRuns: number;
  isLegal: boolean;
  isWicket: boolean;
  wicketKind: string | null;
  extraType: string | null;
  score: {
    runs: number;
    wickets: number;
    legalBalls: number;
    overs: string;
    runRate: number;
  };
  commentary: string;
  commentarySource: string;
  createdAt: string;
}

export interface OverMomentumPoint {
  key: string;
  label: string;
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
  target: number | null;
  teamAWinProb: number;
  teamBWinProb: number;
  momentumDelta: number;
}

export interface MatchSnapshot {
  match: {
    id: string;
    title: string;
    venue: string;
    format: string;
    maxOvers: number;
    teamA: string;
    teamAShort: string;
    teamB: string;
    teamBShort: string;
    status: string;
    currentInnings: number;
    lastSeq: number;
    tossInfo: string;
    updatedAt: string;
  };
  score: InningsSummary | null;
  innings: InningsSummary[];
  striker: PlayerStats | null;
  nonStriker: PlayerStats | null;
  bowler: PlayerStats | null;
  partnership: {
    runs: number;
    balls: number;
  };
  players: PlayerStats[];
  lastSixBalls: BallRecord[];
  recentBalls: BallRecord[];
  overTimeline: OverMomentumPoint[];
  viewers: number;
}

export interface LeaderboardEntry {
  rank: number;
  userId: number;
  username: string;
  totalPoints: number;
  correctPredictions: number;
  totalPredictions: number;
  accuracy: number;
}

export interface PredictionRecord {
  id: number;
  innings: number;
  over: number;
  bucket: PredictionBucket;
  actualRuns: number | null;
  actualBucket: string | null;
  pointsAwarded: number | null;
  status: string;
  createdAt: string;
}

export interface ChatMessageRecord {
  id: number;
  userId: number;
  userName: string;
  text: string;
  createdAt: string;
}

export interface HeadToHeadEncounter {
  id: number;
  slug: string;
  dateLabel: string;
  series: string;
  venue: string;
  teamA: string;
  teamB: string;
  teamAScore: string;
  teamAOvers: string;
  teamARuns: number;
  teamBScore: string;
  teamBOvers: string;
  teamBRuns: number;
  winner: 'teamA' | 'teamB' | 'tie';
  resultText: string;
  playerOfMatch: string;
  potmStat: string;
  isLiveArchive: boolean;
  playedAt: string;
}

export interface LivePollOption {
  id: string;
  label: string;
  votes: number;
}

export interface LivePollRecord {
  id: string;
  question: string;
  subtitle: string;
  options: LivePollOption[];
  totalVotes: number;
  updatedAt: string;
}

export interface MatchListItem {
  id: string;
  title: string;
  venue: string;
  format: string;
  maxOvers: number;
  teamA: string;
  teamAShort: string;
  teamB: string;
  teamBShort: string;
  status: string;
  currentInnings: number;
  lastSeq: number;
  tossInfo: string;
  score: {
    innings: number;
    battingTeam: string;
    bowlingTeam: string;
    runs: number;
    wickets: number;
    legalBalls: number;
    overs: string;
    runRate: number;
    target: number | null;
  } | null;
}
