import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').unique(),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  passwordHash: text('password_hash'),
  role: text('role').notNull().default('fan'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const matches = pgTable('matches', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  venue: text('venue').notNull(),
  format: text('format').notNull().default('T20'),
  maxOvers: integer('max_overs').notNull().default(20),
  teamA: text('team_a').notNull(),
  teamAShort: text('team_a_short').notNull(),
  teamB: text('team_b').notNull(),
  teamBShort: text('team_b_short').notNull(),
  status: text('status').notNull().default('live'),
  currentInnings: integer('current_innings').notNull().default(1),
  lastSeq: integer('last_seq').notNull().default(0),
  tossInfo: text('toss_info').notNull().default(''),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const innings = pgTable(
  'innings',
  {
    id: serial('id').primaryKey(),
    matchId: text('match_id')
      .notNull()
      .references(() => matches.id, { onDelete: 'cascade' }),
    number: integer('number').notNull(),
    battingTeam: text('batting_team').notNull(),
    bowlingTeam: text('bowling_team').notNull(),
    runs: integer('runs').notNull().default(0),
    wickets: integer('wickets').notNull().default(0),
    legalBalls: integer('legal_balls').notNull().default(0),
    fours: integer('fours').notNull().default(0),
    sixes: integer('sixes').notNull().default(0),
    extras: integer('extras').notNull().default(0),
    target: integer('target'),
    strikerId: integer('striker_id'),
    nonStrikerId: integer('non_striker_id'),
    bowlerId: integer('bowler_id'),
    partnershipRuns: integer('partnership_runs').notNull().default(0),
    partnershipBalls: integer('partnership_balls').notNull().default(0),
    status: text('status').notNull().default('in_progress'),
    aiSummary: text('ai_summary'),
    aiHighlights: text('ai_highlights'),
  },
  (table) => [
    uniqueIndex('innings_match_number_uidx').on(table.matchId, table.number),
  ],
);

export const players = pgTable(
  'players',
  {
    id: serial('id').primaryKey(),
    matchId: text('match_id')
      .notNull()
      .references(() => matches.id, { onDelete: 'cascade' }),
    team: text('team').notNull(),
    name: text('name').notNull(),
    shortRole: text('short_role').notNull().default('BAT'),
    orderIdx: integer('order_idx').notNull().default(0),
    runs: integer('runs').notNull().default(0),
    ballsFaced: integer('balls_faced').notNull().default(0),
    fours: integer('fours').notNull().default(0),
    sixes: integer('sixes').notNull().default(0),
    isOut: boolean('is_out').notNull().default(false),
    dismissalText: text('dismissal_text'),
    ballsBowled: integer('balls_bowled').notNull().default(0),
    runsConceded: integer('runs_conceded').notNull().default(0),
    wicketsTaken: integer('wickets_taken').notNull().default(0),
  },
  (table) => [
    uniqueIndex('players_match_team_name_uidx').on(table.matchId, table.team, table.name),
  ],
);

export const balls = pgTable(
  'balls',
  {
    id: serial('id').primaryKey(),
    matchId: text('match_id')
      .notNull()
      .references(() => matches.id, { onDelete: 'cascade' }),
    seq: integer('seq').notNull(),
    inningsNumber: integer('innings_number').notNull(),
    overNumber: integer('over_number').notNull(),
    ballInOver: integer('ball_in_over').notNull(),
    displayOver: text('display_over').notNull(),
    batterName: text('batter_name').notNull(),
    nonStrikerName: text('non_striker_name').notNull(),
    bowlerName: text('bowler_name').notNull(),
    battingTeam: text('batting_team').notNull(),
    eventType: text('event_type').notNull(),
    runsOffBat: integer('runs_off_bat').notNull().default(0),
    extraRuns: integer('extra_runs').notNull().default(0),
    totalRuns: integer('total_runs').notNull().default(0),
    isLegal: boolean('is_legal').notNull().default(true),
    isWicket: boolean('is_wicket').notNull().default(false),
    wicketKind: text('wicket_kind'),
    extraType: text('extra_type'),
    scoreRuns: integer('score_runs').notNull(),
    scoreWickets: integer('score_wickets').notNull(),
    scoreLegalBalls: integer('score_legal_balls').notNull(),
    scoreOvers: text('score_overs').notNull(),
    commentary: text('commentary').notNull().default(''),
    commentarySource: text('commentary_source').notNull().default('fallback'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('balls_match_seq_uidx').on(table.matchId, table.seq),
    index('balls_match_innings_over_idx').on(table.matchId, table.inningsNumber, table.overNumber),
  ],
);

export const predictions = pgTable(
  'predictions',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    matchId: text('match_id')
      .notNull()
      .references(() => matches.id, { onDelete: 'cascade' }),
    innings: integer('innings').notNull(),
    over: integer('over').notNull(),
    bucket: text('bucket').notNull(),
    actualRuns: integer('actual_runs'),
    actualBucket: text('actual_bucket'),
    pointsAwarded: integer('points_awarded'),
    status: text('status').notNull().default('pending'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    scoredAt: timestamp('scored_at'),
  },
  (table) => [
    uniqueIndex('predictions_user_match_innings_over_uidx').on(
      table.userId,
      table.matchId,
      table.innings,
      table.over,
    ),
    index('predictions_match_innings_over_status_idx').on(
      table.matchId,
      table.innings,
      table.over,
      table.status,
    ),
  ],
);

export const leaderboardScores = pgTable(
  'leaderboard_scores',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    matchId: text('match_id')
      .notNull()
      .references(() => matches.id, { onDelete: 'cascade' }),
    totalPoints: integer('total_points').notNull().default(0),
    correctPredictions: integer('correct_predictions').notNull().default(0),
    totalPredictions: integer('total_predictions').notNull().default(0),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('leaderboard_user_match_uidx').on(table.userId, table.matchId),
    index('leaderboard_match_points_idx').on(table.matchId, table.totalPoints),
  ],
);

export const chatMessages = pgTable(
  'chat_messages',
  {
    id: serial('id').primaryKey(),
    matchId: text('match_id')
      .notNull()
      .references(() => matches.id, { onDelete: 'cascade' }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    userName: text('user_name').notNull(),
    text: text('text').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('chat_match_created_idx').on(table.matchId, table.createdAt),
  ],
);

export const headToHeadMatches = pgTable(
  'head_to_head_matches',
  {
    id: serial('id').primaryKey(),
    matchId: text('match_id')
      .notNull()
      .references(() => matches.id, { onDelete: 'cascade' }),
    slug: text('slug').notNull().unique(),
    dateLabel: text('date_label').notNull(),
    series: text('series').notNull(),
    venue: text('venue').notNull(),
    teamA: text('team_a').notNull(),
    teamB: text('team_b').notNull(),
    teamAScore: text('team_a_score').notNull(),
    teamAOvers: text('team_a_overs').notNull(),
    teamARuns: integer('team_a_runs').notNull(),
    teamBScore: text('team_b_score').notNull(),
    teamBOvers: text('team_b_overs').notNull(),
    teamBRuns: integer('team_b_runs').notNull(),
    winner: text('winner').notNull(), // 'teamA' | 'teamB' | 'tie'
    resultText: text('result_text').notNull(),
    playerOfMatch: text('player_of_match').notNull(),
    potmStat: text('potm_stat').notNull(),
    isLiveArchive: boolean('is_live_archive').notNull().default(false),
    playedAt: timestamp('played_at').defaultNow().notNull(),
  },
  (table) => [
    index('h2h_match_played_idx').on(table.matchId, table.playedAt),
  ],
);

export const usersRelations = relations(users, ({ many }) => ({
  predictions: many(predictions),
  leaderboardScores: many(leaderboardScores),
  chatMessages: many(chatMessages),
}));

export const matchesRelations = relations(matches, ({ many }) => ({
  innings: many(innings),
  players: many(players),
  balls: many(balls),
  predictions: many(predictions),
  leaderboardScores: many(leaderboardScores),
  chatMessages: many(chatMessages),
  headToHeadMatches: many(headToHeadMatches),
}));
