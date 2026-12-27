import { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, GitCompareArrows, Swords, X } from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  getHeadToHeadMatchup,
  getPlayerCareerProfile,
  type HeadToHeadMatchup,
} from '../data/playerProfiles.ts';
import type { BallRecord, MatchSnapshot, PlayerStats } from '../types/match.ts';

interface PlayerComparisonModalProps {
  open: boolean;
  snapshot: MatchSnapshot;
  balls: BallRecord[];
  initialPlayerAName?: string | null;
  initialPlayerBName?: string | null;
  onClose: () => void;
}

type CompareTab = 'overview' | 'batting' | 'bowling';
type TrendMetric = 'strikeRate' | 'runs' | 'economy';

function ComparisonBarRow({
  label,
  valueA,
  valueB,
  displayA,
  displayB,
  lowerIsBetter = false,
}: {
  label: string;
  valueA: number;
  valueB: number;
  displayA: string;
  displayB: string;
  lowerIsBetter?: boolean;
}) {
  const validA = Number.isFinite(valueA) && valueA > 0;
  const validB = Number.isFinite(valueB) && valueB > 0;
  const total = (validA ? valueA : 0) + (validB ? valueB : 0);

  let shareA = 50;
  if (total > 0) {
    if (lowerIsBetter && validA && validB) {
      // Invert so the better (lower) value gets the larger visual bar
      const invA = 1 / valueA;
      const invB = 1 / valueB;
      shareA = (invA / (invA + invB)) * 100;
    } else {
      shareA = ((validA ? valueA : 0) / total) * 100;
    }
  }
  const shareB = 100 - shareA;

  const winner: 'A' | 'B' | 'tie' =
    !validA && !validB
      ? 'tie'
      : validA && !validB
        ? 'A'
        : !validA && validB
          ? 'B'
          : valueA === valueB
            ? 'tie'
            : lowerIsBetter
              ? valueA < valueB
                ? 'A'
                : 'B'
              : valueA > valueB
                ? 'A'
                : 'B';

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-3 text-xs">
        <span
          className={`min-w-[68px] font-mono text-sm font-semibold tabular-nums ${
            winner === 'A' ? 'text-sky-300' : 'text-slate-300'
          }`}
        >
          {displayA}
        </span>
        <span className="text-center text-[11px] font-medium text-slate-400">{label}</span>
        <span
          className={`min-w-[68px] text-right font-mono text-sm font-semibold tabular-nums ${
            winner === 'B' ? 'text-lime-300' : 'text-slate-300'
          }`}
        >
          {displayB}
        </span>
      </div>
      <div className="flex h-2 w-full overflow-hidden rounded-full bg-white/[0.06]">
        <div
          className="h-full bg-sky-400/90 transition-all duration-300"
          style={{ width: `${shareA.toFixed(1)}%` }}
        />
        <div className="w-[2px] shrink-0 bg-[#070B14]" />
        <div
          className="h-full bg-lime-400/90 transition-all duration-300"
          style={{ width: `${shareB.toFixed(1)}%` }}
        />
      </div>
    </div>
  );
}

function MatchupCard({
  matchup,
  batterColorClass,
  bowlerColorClass,
}: {
  matchup: HeadToHeadMatchup;
  batterColorClass: string;
  bowlerColorClass: string;
}) {
  const edgeMeta =
    matchup.edge === 'batter'
      ? { label: `${matchup.batterName} edge`, cls: 'border-lime-400/35 bg-lime-400/10 text-lime-300' }
      : matchup.edge === 'bowler'
        ? { label: `${matchup.bowlerName} edge`, cls: 'border-sky-400/35 bg-sky-400/10 text-sky-300' }
        : { label: 'Balanced duel', cls: 'border-white/15 bg-white/[0.05] text-slate-300' };

  return (
    <div className="rounded-xl border border-white/10 bg-[#070B14] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm font-semibold text-white">
          <span className={batterColorClass}>{matchup.batterName}</span>
          <span className="mx-1.5 text-xs font-normal text-slate-500">vs</span>
          <span className={bowlerColorClass}>{matchup.bowlerName}</span>
          <span className="ml-1.5 text-[11px] font-normal text-slate-400">(bowling)</span>
        </div>
        <span className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${edgeMeta.cls}`}>
          {edgeMeta.label}
        </span>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2.5 sm:grid-cols-6">
        <div className="rounded-lg border border-white/[0.06] bg-[#0F1624] px-2.5 py-2">
          <p className="text-[10px] text-slate-400">Runs (Balls)</p>
          <p className="mt-0.5 font-mono text-sm font-semibold text-white tabular-nums">
            {matchup.runs} ({matchup.balls})
          </p>
        </div>
        <div className="rounded-lg border border-white/[0.06] bg-[#0F1624] px-2.5 py-2">
          <p className="text-[10px] text-slate-400">Strike Rate</p>
          <p className="mt-0.5 font-mono text-sm font-semibold text-white tabular-nums">
            {matchup.strikeRate.toFixed(1)}
          </p>
        </div>
        <div className="rounded-lg border border-white/[0.06] bg-[#0F1624] px-2.5 py-2">
          <p className="text-[10px] text-slate-400">Dismissals</p>
          <p className="mt-0.5 font-mono text-sm font-semibold text-white tabular-nums">
            {matchup.dismissals}
          </p>
        </div>
        <div className="rounded-lg border border-white/[0.06] bg-[#0F1624] px-2.5 py-2">
          <p className="text-[10px] text-slate-400">Average</p>
          <p className="mt-0.5 font-mono text-sm font-semibold text-white tabular-nums">
            {matchup.average !== null ? matchup.average.toFixed(1) : 'Not out'}
          </p>
        </div>
        <div className="rounded-lg border border-white/[0.06] bg-[#0F1624] px-2.5 py-2">
          <p className="text-[10px] text-slate-400">Dot %</p>
          <p className="mt-0.5 font-mono text-sm font-semibold text-white tabular-nums">
            {matchup.dotPct}%
          </p>
        </div>
        <div className="rounded-lg border border-white/[0.06] bg-[#0F1624] px-2.5 py-2">
          <p className="text-[10px] text-slate-400">4s / 6s</p>
          <p className="mt-0.5 font-mono text-sm font-semibold text-white tabular-nums">
            {matchup.fours} / {matchup.sixes}
          </p>
        </div>
      </div>

      {matchup.liveBalls > 0 && (
        <div className="mt-2.5 flex items-center justify-between rounded-lg border border-lime-400/20 bg-lime-400/[0.06] px-3 py-1.5 text-xs">
          <span className="font-medium text-lime-300">This match (live)</span>
          <span className="font-mono font-semibold text-white tabular-nums">
            {matchup.liveRuns} ({matchup.liveBalls})
            {matchup.liveWickets > 0 ? ` · ${matchup.liveWickets} wkt` : ''}
          </span>
        </div>
      )}
    </div>
  );
}

export function PlayerComparisonModal({
  open,
  snapshot,
  balls,
  initialPlayerAName,
  initialPlayerBName,
  onClose,
}: PlayerComparisonModalProps) {
  const { match, players } = snapshot;

  const teamAPlayers = useMemo(
    () => players.filter((p) => p.team === match.teamA),
    [players, match.teamA],
  );
  const teamBPlayers = useMemo(
    () => players.filter((p) => p.team === match.teamB),
    [players, match.teamB],
  );

  const [playerAName, setPlayerAName] = useState<string>('');
  const [playerBName, setPlayerBName] = useState<string>('');
  const [activeTab, setActiveTab] = useState<CompareTab>('overview');
  const [trendMetric, setTrendMetric] = useState<TrendMetric>('strikeRate');

  // Seed sensible opposing defaults whenever modal opens or fixture changes
  useEffect(() => {
    if (!open || players.length === 0) return;

    const findPlayer = (name?: string | null) =>
      name ? players.find((p) => p.name === name) : undefined;

    const chosenA =
      findPlayer(initialPlayerAName) ??
      teamAPlayers.find((p) => p.runs > 0) ??
      teamAPlayers[0] ??
      players[0];

    const defaultB =
      findPlayer(initialPlayerBName) ??
      (chosenA?.team === match.teamA
        ? teamBPlayers.find((p) => p.shortRole === 'BOWL' || p.wicketsTaken > 0) ??
          teamBPlayers[0]
        : teamAPlayers.find((p) => p.shortRole === 'BOWL' || p.wicketsTaken > 0) ??
          teamAPlayers[0]) ??
      players.find((p) => p.name !== chosenA?.name) ??
      players[0];

    setPlayerAName(chosenA?.name ?? '');
    setPlayerBName(defaultB?.name ?? '');
    setActiveTab('overview');
  }, [
    open,
    match.id,
    match.teamA,
    initialPlayerAName,
    initialPlayerBName,
    players,
    teamAPlayers,
    teamBPlayers,
  ]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const playerA: PlayerStats | undefined =
    players.find((p) => p.name === playerAName) ?? teamAPlayers[0] ?? players[0];
  const playerB: PlayerStats | undefined =
    players.find((p) => p.name === playerBName) ?? teamBPlayers[0] ?? players[1] ?? players[0];

  const profileA = useMemo(
    () => (playerA ? getPlayerCareerProfile(playerA.name, playerA.team, playerA.shortRole) : null),
    [playerA],
  );
  const profileB = useMemo(
    () => (playerB ? getPlayerCareerProfile(playerB.name, playerB.team, playerB.shortRole) : null),
    [playerB],
  );

  const matchupAVsB = useMemo(
    () => (playerA && playerB ? getHeadToHeadMatchup(playerA, playerB, balls) : null),
    [playerA, playerB, balls],
  );
  const matchupBVsA = useMemo(
    () => (playerA && playerB ? getHeadToHeadMatchup(playerB, playerA, balls) : null),
    [playerA, playerB, balls],
  );

  const trendData = useMemo(() => {
    if (!profileA || !profileB) return [];
    return profileA.careerTrend.map((point, idx) => {
      const bPoint = profileB.careerTrend[idx];
      return {
        year: point.year,
        a: point[trendMetric],
        b: bPoint ? bPoint[trendMetric] : 0,
      };
    });
  }, [profileA, profileB, trendMetric]);

  if (!open || !playerA || !playerB || !profileA || !profileB) return null;

  const isSameTeam = playerA.team === playerB.team;
  const isSamePlayer = playerA.name === playerB.name;

  const handleSwap = () => {
    const prevA = playerA.name;
    setPlayerAName(playerB.name);
    setPlayerBName(prevA);
  };

  const metricRows =
    activeTab === 'batting'
      ? [
          {
            label: 'Career Strike Rate',
            valueA: profileA.strikeRate,
            valueB: profileB.strikeRate,
            displayA: profileA.strikeRate.toFixed(1),
            displayB: profileB.strikeRate.toFixed(1),
          },
          {
            label: 'Career Batting Avg',
            valueA: profileA.battingAvg,
            valueB: profileB.battingAvg,
            displayA: profileA.battingAvg.toFixed(1),
            displayB: profileB.battingAvg.toFixed(1),
          },
          {
            label: 'Career Runs',
            valueA: profileA.runs,
            valueB: profileB.runs,
            displayA: profileA.runs.toLocaleString(),
            displayB: profileB.runs.toLocaleString(),
          },
          {
            label: '50s + 100s',
            valueA: profileA.fifties + profileA.hundreds,
            valueB: profileB.fifties + profileB.hundreds,
            displayA: `${profileA.fifties} / ${profileA.hundreds}`,
            displayB: `${profileB.fifties} / ${profileB.hundreds}`,
          },
          {
            label: 'This Match Runs',
            valueA: playerA.runs,
            valueB: playerB.runs,
            displayA: `${playerA.runs} (${playerA.ballsFaced})`,
            displayB: `${playerB.runs} (${playerB.ballsFaced})`,
          },
        ]
      : activeTab === 'bowling'
        ? [
            {
              label: 'Career Wickets',
              valueA: profileA.wickets,
              valueB: profileB.wickets,
              displayA: String(profileA.wickets),
              displayB: String(profileB.wickets),
            },
            {
              label: 'Bowling Average',
              valueA: profileA.bowlingAvg,
              valueB: profileB.bowlingAvg,
              displayA: profileA.bowlingAvg > 0 ? profileA.bowlingAvg.toFixed(1) : '—',
              displayB: profileB.bowlingAvg > 0 ? profileB.bowlingAvg.toFixed(1) : '—',
              lowerIsBetter: true,
            },
            {
              label: 'Career Economy',
              valueA: profileA.economy,
              valueB: profileB.economy,
              displayA: profileA.economy > 0 ? profileA.economy.toFixed(2) : '—',
              displayB: profileB.economy > 0 ? profileB.economy.toFixed(2) : '—',
              lowerIsBetter: true,
            },
            {
              label: 'This Match Wickets',
              valueA: playerA.wicketsTaken,
              valueB: playerB.wicketsTaken,
              displayA: `${playerA.wicketsTaken}/${playerA.runsConceded}`,
              displayB: `${playerB.wicketsTaken}/${playerB.runsConceded}`,
            },
          ]
        : [
            {
              label: 'Career Matches',
              valueA: profileA.matches,
              valueB: profileB.matches,
              displayA: String(profileA.matches),
              displayB: String(profileB.matches),
            },
            {
              label: 'Career Strike Rate',
              valueA: profileA.strikeRate,
              valueB: profileB.strikeRate,
              displayA: profileA.strikeRate.toFixed(1),
              displayB: profileB.strikeRate.toFixed(1),
            },
            {
              label: 'Career Batting Avg',
              valueA: profileA.battingAvg,
              valueB: profileB.battingAvg,
              displayA: profileA.battingAvg.toFixed(1),
              displayB: profileB.battingAvg.toFixed(1),
            },
            {
              label: 'Career Runs',
              valueA: profileA.runs,
              valueB: profileB.runs,
              displayA: profileA.runs.toLocaleString(),
              displayB: profileB.runs.toLocaleString(),
            },
            {
              label: 'Career Wickets',
              valueA: profileA.wickets,
              valueB: profileB.wickets,
              displayA: String(profileA.wickets),
              displayB: String(profileB.wickets),
            },
            {
              label: 'Career Economy',
              valueA: profileA.economy,
              valueB: profileB.economy,
              displayA: profileA.economy > 0 ? profileA.economy.toFixed(2) : '—',
              displayB: profileB.economy > 0 ? profileB.economy.toFixed(2) : '—',
              lowerIsBetter: true,
            },
          ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="player-compare-title"
      onClick={onClose}
    >
      <div
        className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-white/10 bg-[#0F1624] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sticky Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-white/10 bg-[#0F1624]/95 px-5 py-4 backdrop-blur-md">
          <div>
            <h2
              id="player-compare-title"
              className="flex items-center gap-2 font-display text-2xl font-bold tracking-wide text-white sm:text-3xl"
            >
              <GitCompareArrows className="h-5 w-5 text-lime-400" aria-hidden="true" />
              Head-to-Head Player Comparison
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Select any two players from {match.teamAShort} or {match.teamBShort} to compare career
              numbers and bowling matchups
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close player comparison"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/5 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-6 p-5">
          {/* Dual Squad Player Selectors */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_auto_1fr] md:items-center">
            <div className="rounded-xl border border-sky-400/35 bg-[#070B14] p-3.5">
              <label
                htmlFor="compare-player-a"
                className="block text-[11px] font-semibold tracking-wide text-sky-300"
              >
                Player A
              </label>
              <select
                id="compare-player-a"
                value={playerA.name}
                onChange={(e) => setPlayerAName(e.target.value)}
                className="mt-1.5 min-h-[38px] w-full rounded-lg border border-white/10 bg-[#0F1624] px-3 py-1.5 text-sm font-semibold text-white focus:border-sky-400 focus:outline-none"
              >
                <optgroup label={match.teamA}>
                  {teamAPlayers.map((p) => (
                    <option key={p.id} value={p.name}>
                      {p.name} ({p.shortRole})
                    </option>
                  ))}
                </optgroup>
                <optgroup label={match.teamB}>
                  {teamBPlayers.map((p) => (
                    <option key={p.id} value={p.name}>
                      {p.name} ({p.shortRole})
                    </option>
                  ))}
                </optgroup>
              </select>
              <p className="mt-2 truncate text-[11px] text-slate-400">
                {playerA.team} · {profileA.battingStyle}
                {profileA.bowlingStyle !== '—' ? ` · ${profileA.bowlingStyle}` : ''}
              </p>
            </div>

            <button
              type="button"
              onClick={handleSwap}
              aria-label="Swap selected players"
              title="Swap Player A and Player B"
              className="mx-auto flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-[#070B14] text-slate-300 transition-colors hover:border-lime-400/50 hover:text-lime-300"
            >
              <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
            </button>

            <div className="rounded-xl border border-lime-400/35 bg-[#070B14] p-3.5">
              <label
                htmlFor="compare-player-b"
                className="block text-[11px] font-semibold tracking-wide text-lime-300"
              >
                Player B
              </label>
              <select
                id="compare-player-b"
                value={playerB.name}
                onChange={(e) => setPlayerBName(e.target.value)}
                className="mt-1.5 min-h-[38px] w-full rounded-lg border border-white/10 bg-[#0F1624] px-3 py-1.5 text-sm font-semibold text-white focus:border-lime-400 focus:outline-none"
              >
                <optgroup label={match.teamA}>
                  {teamAPlayers.map((p) => (
                    <option key={p.id} value={p.name}>
                      {p.name} ({p.shortRole})
                    </option>
                  ))}
                </optgroup>
                <optgroup label={match.teamB}>
                  {teamBPlayers.map((p) => (
                    <option key={p.id} value={p.name}>
                      {p.name} ({p.shortRole})
                    </option>
                  ))}
                </optgroup>
              </select>
              <p className="mt-2 truncate text-[11px] text-slate-400">
                {playerB.team} · {profileB.battingStyle}
                {profileB.bowlingStyle !== '—' ? ` · ${profileB.bowlingStyle}` : ''}
              </p>
            </div>
          </div>

          {/* Career Metrics Comparison */}
          <div className="rounded-xl border border-white/10 bg-[#070B14] p-4 sm:p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-white">T20I Career Comparison</h3>
                <p className="text-xs text-slate-400">
                  Highlighted numbers mark the stronger career figure
                </p>
              </div>
              <div
                role="tablist"
                aria-label="Comparison category"
                className="flex gap-1 rounded-lg bg-[#0F1624] p-1"
              >
                {(
                  [
                    { key: 'overview', label: 'Overview' },
                    { key: 'batting', label: 'Batting' },
                    { key: 'bowling', label: 'Bowling' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === tab.key}
                    onClick={() => setActiveTab(tab.key)}
                    className={`min-h-[30px] rounded-md px-3 text-xs font-medium transition-colors whitespace-nowrap ${
                      activeTab === tab.key
                        ? 'bg-lime-400 text-[#070B14]'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mb-3 flex items-center justify-between text-[11px] font-semibold">
              <span className="inline-flex items-center gap-1.5 text-sky-300">
                <span className="h-2 w-2 rounded-full bg-sky-400" aria-hidden="true" />
                {profileA.fullName}
              </span>
              <span className="inline-flex items-center gap-1.5 text-lime-300">
                {profileB.fullName}
                <span className="h-2 w-2 rounded-full bg-lime-400" aria-hidden="true" />
              </span>
            </div>

            <div className="space-y-3.5">
              {metricRows.map((row) => (
                <ComparisonBarRow
                  key={row.label}
                  label={row.label}
                  valueA={row.valueA}
                  valueB={row.valueB}
                  displayA={row.displayA}
                  displayB={row.displayB}
                  lowerIsBetter={row.lowerIsBetter}
                />
              ))}
            </div>
          </div>

          {/* Career Trend Overlay Chart */}
          <div className="rounded-xl border border-white/10 bg-[#070B14] p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-slate-200">
                Year-by-Year Trend (2021–2026)
              </h3>
              <div className="flex items-center gap-1 rounded-lg bg-[#0F1624] p-0.5">
                {(
                  [
                    { key: 'strikeRate', label: 'Strike Rate' },
                    { key: 'runs', label: 'Runs' },
                    { key: 'economy', label: 'Economy' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => setTrendMetric(m.key)}
                    className={`min-h-[26px] rounded px-2.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                      trendMetric === m.key
                        ? 'bg-sky-400/20 text-sky-200'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="h-[200px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trendData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                  <XAxis
                    dataKey="year"
                    tick={{ fill: '#94A3B8', fontSize: 11 }}
                    axisLine={{ stroke: 'rgba(255,255,255,0.1)' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: '#94A3B8', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0F1624',
                      borderColor: 'rgba(255,255,255,0.12)',
                      borderRadius: '10px',
                      fontSize: '12px',
                      color: '#F1F5F9',
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="a"
                    name={playerA.name}
                    stroke="#38BDF8"
                    strokeWidth={2.5}
                    dot={{ r: 3.5, fill: '#070B14', strokeWidth: 2 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="b"
                    name={playerB.name}
                    stroke="#A3E635"
                    strokeWidth={2.5}
                    dot={{ r: 3.5, fill: '#070B14', strokeWidth: 2 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Head-to-Head Bowling Matchups */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 font-display text-xl font-bold tracking-wide text-white">
                <Swords className="h-4 w-4 text-amber-300" aria-hidden="true" />
                Head-to-Head Bowling Matchups
              </h3>
              <span className="text-[11px] text-slate-400">
                Career baseline + live match balls
              </span>
            </div>

            {isSamePlayer ? (
              <div className="rounded-xl border border-dashed border-white/15 bg-[#070B14] px-4 py-6 text-center text-xs text-slate-400">
                Select two different players to inspect head-to-head matchups.
              </div>
            ) : isSameTeam ? (
              <div className="rounded-xl border border-dashed border-white/15 bg-[#070B14] px-4 py-6 text-center text-xs text-slate-400">
                <span className="font-semibold text-slate-200">{playerA.name}</span> and{' '}
                <span className="font-semibold text-slate-200">{playerB.name}</span> play for the
                same team ({playerA.team}). Pick players from opposing squads to view head-to-head
                bowling matchups.
              </div>
            ) : !matchupAVsB && !matchupBVsA ? (
              <div className="rounded-xl border border-dashed border-white/15 bg-[#070B14] px-4 py-6 text-center text-xs text-slate-400">
                Neither selected player bowls regularly. Choose at least one bowler or all-rounder
                to view direct bowling matchups.
              </div>
            ) : (
              <div className="space-y-3">
                {matchupAVsB && (
                  <MatchupCard
                    matchup={matchupAVsB}
                    batterColorClass="text-sky-300"
                    bowlerColorClass="text-lime-300"
                  />
                )}
                {matchupBVsA && (
                  <MatchupCard
                    matchup={matchupBVsA}
                    batterColorClass="text-lime-300"
                    bowlerColorClass="text-sky-300"
                  />
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
