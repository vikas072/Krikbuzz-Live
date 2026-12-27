import { useEffect, useState } from 'react';
import { GitCompareArrows, X } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { getPlayerCareerProfile } from '../data/playerProfiles.ts';
import type { PlayerStats } from '../types/match.ts';

const IND_CREST = '/src/assets/images/team_ind_crest_1797867772445.jpg';
const AUS_CREST = '/src/assets/images/team_aus_crest_1797867769584.jpg';

interface PlayerStatsModalProps {
  player: PlayerStats | null;
  onClose: () => void;
  onComparePlayer?: (player: PlayerStats) => void;
}

export function PlayerStatsModal({ player, onClose, onComparePlayer }: PlayerStatsModalProps) {
  const [focus, setFocus] = useState<'batting' | 'bowling'>('batting');

  useEffect(() => {
    if (!player) return;
    setFocus(player.shortRole === 'BOWL' ? 'bowling' : 'batting');
  }, [player]);

  useEffect(() => {
    if (!player) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [player, onClose]);

  if (!player) return null;

  const profile = getPlayerCareerProfile(player.name, player.team, player.shortRole);
  const crest = player.team.toLowerCase().includes('india') ? IND_CREST : AUS_CREST;
  const isIndia = player.team.toLowerCase().includes('india');
  const accentColor = isIndia ? '#38BDF8' : '#A3E635';

  const summaryItems =
    focus === 'batting'
      ? [
          { label: 'Matches', value: String(profile.matches) },
          { label: 'Runs', value: profile.runs.toLocaleString() },
          { label: 'Average', value: profile.battingAvg.toFixed(1) },
          { label: 'Strike Rate', value: profile.strikeRate.toFixed(1) },
          { label: '50s / 100s', value: `${profile.fifties} / ${profile.hundreds}` },
          { label: 'High Score', value: profile.highScore },
        ]
      : [
          { label: 'Matches', value: String(profile.matches) },
          { label: 'Wickets', value: String(profile.wickets) },
          { label: 'Average', value: profile.bowlingAvg > 0 ? profile.bowlingAvg.toFixed(1) : '—' },
          { label: 'Economy', value: profile.economy > 0 ? profile.economy.toFixed(2) : '—' },
          { label: 'Best Figures', value: profile.bestFigures },
          { label: 'This Match', value: `${player.wicketsTaken}/${player.runsConceded}` },
        ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="player-stats-title"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-white/10 bg-[#0F1624] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-white/10 bg-[#0F1624]/95 px-5 py-4 backdrop-blur-md">
          <div className="flex items-center gap-3.5">
            <img
              src={crest}
              alt={`${player.team} crest`}
              referrerPolicy="no-referrer"
              className="h-12 w-12 rounded-xl border border-white/15 object-cover"
            />
            <div>
              <h2
                id="player-stats-title"
                className="font-display text-3xl font-bold leading-none tracking-wide text-white"
              >
                {profile.fullName}
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                {player.team} · {player.shortRole} · {profile.battingStyle}
                {profile.bowlingStyle !== '—' ? ` · ${profile.bowlingStyle}` : ''}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {onComparePlayer && (
              <button
                type="button"
                onClick={() => onComparePlayer(player)}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-lime-400/40 bg-lime-400/12 px-3 py-1.5 text-xs font-semibold text-lime-300 transition-colors hover:bg-lime-400/20 whitespace-nowrap"
              >
                <GitCompareArrows className="h-3.5 w-3.5" aria-hidden="true" />
                Compare
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close player stats"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/5 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="space-y-6 p-5">
          {/* Live Match Stats Strip */}
          <div className="rounded-xl border border-white/10 bg-[#070B14] p-4">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-lime-400">This Match (Live)</span>
              <span className="text-xs text-slate-400">
                {player.isOut
                  ? player.dismissalText ?? 'Out'
                  : player.ballsFaced > 0
                    ? 'Not out'
                    : player.ballsBowled > 0
                      ? 'Active bowler'
                      : 'Yet to bat'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div>
                <p className="text-[11px] text-slate-400">Batting</p>
                <p className="font-mono text-lg font-semibold text-white tabular-nums">
                  {player.runs} ({player.ballsFaced})
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-400">Boundaries / SR</p>
                <p className="font-mono text-sm font-medium text-slate-200 tabular-nums">
                  {player.fours}×4 · {player.sixes}×6 · {player.strikeRate.toFixed(1)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-400">Bowling</p>
                <p className="font-mono text-lg font-semibold text-white tabular-nums">
                  {player.wicketsTaken}/{player.runsConceded} ({player.oversBowled})
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-400">Economy</p>
                <p className="font-mono text-sm font-medium text-slate-200 tabular-nums">
                  {player.ballsBowled > 0 ? player.economy.toFixed(2) : '—'}
                </p>
              </div>
            </div>
          </div>

          {/* Mode Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-white">T20I Career Reference</h3>
              <p className="text-xs text-slate-400">
                Historical trend (2021–2026) and last 5 international outings
              </p>
            </div>
            <div className="flex gap-1 rounded-lg bg-[#070B14] p-1">
              <button
                type="button"
                onClick={() => setFocus('batting')}
                className={`min-h-[36px] rounded-md px-3.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  focus === 'batting'
                    ? 'bg-lime-400 text-[#070B14]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Batting
              </button>
              <button
                type="button"
                onClick={() => setFocus('bowling')}
                className={`min-h-[36px] rounded-md px-3.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  focus === 'bowling'
                    ? 'bg-sky-400 text-[#070B14]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Bowling
              </button>
            </div>
          </div>

          {/* Career KPI Grid */}
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
            {summaryItems.map((item) => (
              <div key={item.label} className="rounded-xl border border-white/[0.07] bg-[#070B14] px-3 py-2.5">
                <p className="text-[11px] text-slate-400">{item.label}</p>
                <p className="mt-1 font-mono text-base font-semibold text-white tabular-nums">
                  {item.value}
                </p>
              </div>
            ))}
          </div>

          {/* Career Trend Chart */}
          <div className="rounded-xl border border-white/[0.07] bg-[#070B14] p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h4 className="text-xs font-semibold text-slate-200">
                {focus === 'batting'
                  ? 'Career Runs & Strike Rate by Year'
                  : 'Career Wickets & Economy by Year'}
              </h4>
              <span className="text-[11px] text-slate-500">
                {focus === 'batting' ? 'Bars: Runs · Line: SR' : 'Bars: Wickets · Line: Econ'}
              </span>
            </div>
            <div className="h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={profile.careerTrend}
                  margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
                >
                  <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                  <XAxis
                    dataKey="year"
                    tick={{ fill: '#94A3B8', fontSize: 11 }}
                    axisLine={{ stroke: 'rgba(255,255,255,0.1)' }}
                    tickLine={false}
                  />
                  <YAxis
                    yAxisId="left"
                    tick={{ fill: '#94A3B8', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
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
                  <Bar
                    yAxisId="left"
                    dataKey={focus === 'batting' ? 'runs' : 'wickets'}
                    name={focus === 'batting' ? 'Runs' : 'Wickets'}
                    fill={accentColor}
                    fillOpacity={0.85}
                    radius={[5, 5, 0, 0]}
                    barSize={26}
                  />
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey={focus === 'batting' ? 'strikeRate' : 'economy'}
                    name={focus === 'batting' ? 'Strike Rate' : 'Economy'}
                    stroke={isIndia ? '#A3E635' : '#38BDF8'}
                    strokeWidth={2.5}
                    dot={{ r: 3.5, fill: '#070B14', strokeWidth: 2 }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Recent Match Form Chart & Table */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
            <div className="rounded-xl border border-white/[0.07] bg-[#070B14] p-4 md:col-span-5">
              <h4 className="mb-3 text-xs font-semibold text-slate-200">
                Last 5 Matches ({focus === 'batting' ? 'Runs' : 'Wickets'})
              </h4>
              <div className="h-[170px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={profile.recentForm}
                    margin={{ top: 6, right: 4, left: -20, bottom: 0 }}
                  >
                    <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                    <XAxis
                      dataKey="opponent"
                      tick={{ fill: '#94A3B8', fontSize: 11 }}
                      axisLine={{ stroke: 'rgba(255,255,255,0.1)' }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: '#94A3B8', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      allowDecimals={false}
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
                    <Bar
                      dataKey={focus === 'batting' ? 'runs' : 'wickets'}
                      name={focus === 'batting' ? 'Runs' : 'Wickets'}
                      radius={[5, 5, 0, 0]}
                      barSize={24}
                    >
                      {profile.recentForm.map((entry) => (
                        <Cell
                          key={entry.id}
                          fill={entry.result === 'Won' ? '#A3E635' : '#38BDF8'}
                          fillOpacity={0.85}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <p className="mt-2 text-[11px] text-slate-500">
                Lime: team won · Blue: team lost
              </p>
            </div>

            <div className="rounded-xl border border-white/[0.07] bg-[#070B14] p-4 md:col-span-7">
              <h4 className="mb-2 text-xs font-semibold text-slate-200">Recent Form Log</h4>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-slate-400">
                      <th className="py-2 pr-2 font-medium">Match</th>
                      <th className="px-2 py-2 text-right font-medium">
                        {focus === 'batting' ? 'Score' : 'Figures'}
                      </th>
                      <th className="px-2 py-2 text-right font-medium">
                        {focus === 'batting' ? '4s/6s' : 'Overs'}
                      </th>
                      <th className="py-2 pl-2 text-right font-medium">Result</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {profile.recentForm.map((m) => (
                      <tr key={m.id}>
                        <td className="py-2.5 pr-2">
                          <span className="font-medium text-slate-100">vs {m.opponent}</span>
                          <span className="ml-1.5 text-slate-500">
                            {m.venue} · {m.dateLabel}
                          </span>
                        </td>
                        <td className="px-2 py-2.5 text-right font-mono font-semibold text-white tabular-nums">
                          {focus === 'batting'
                            ? `${m.runs} (${m.balls})`
                            : `${m.wickets}/${m.runsConceded}`}
                        </td>
                        <td className="px-2 py-2.5 text-right font-mono text-slate-300 tabular-nums">
                          {focus === 'batting' ? `${m.fours}/${m.sixes}` : m.overs}
                        </td>
                        <td
                          className={`py-2.5 pl-2 text-right font-medium ${
                            m.result === 'Won' ? 'text-lime-400' : 'text-sky-300'
                          }`}
                        >
                          {m.result}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
