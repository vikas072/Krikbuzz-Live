import { useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { MatchSnapshot, OverMomentumPoint } from '../types/match.ts';

interface WinProbabilityChartProps {
  snapshot: MatchSnapshot;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: OverMomentumPoint }>;
  teamAShort: string;
  teamBShort: string;
  mode: 'probability' | 'runs';
}

function MomentumTooltip({ active, payload, teamAShort, teamBShort, mode }: CustomTooltipProps) {
  if (!active || !payload || !payload[0]) return null;
  const pt = payload[0].payload;
  const swingText =
    pt.momentumDelta > 0
      ? `+${pt.momentumDelta}% ${teamAShort}`
      : pt.momentumDelta < 0
        ? `${pt.momentumDelta}% ${teamAShort}`
        : 'Level';

  return (
    <div className="rounded-xl border border-white/15 bg-[#0B111E]/95 px-3.5 py-2.5 text-xs shadow-xl backdrop-blur-md">
      <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-1.5">
        <span className="font-semibold text-white">
          Inn {pt.innings} · Over {pt.over}
        </span>
        <span className="font-mono text-slate-300 tabular-nums">
          {pt.cumulativeRuns}/{pt.cumulativeWickets} ({pt.overs})
        </span>
      </div>

      {mode === 'probability' ? (
        <div className="mt-2 space-y-1 tabular-nums">
          <div className="flex items-center justify-between gap-4">
            <span className="text-sky-300">{teamAShort} Win</span>
            <span className="font-mono font-semibold text-white">{pt.teamAWinProb}%</span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-lime-300">{teamBShort} Win</span>
            <span className="font-mono font-semibold text-white">{pt.teamBWinProb}%</span>
          </div>
          <div className="pt-1 text-[11px] text-slate-400">
            This over: {pt.runsInOver}r, {pt.wicketsInOver}w · Swing: {swingText}
          </div>
        </div>
      ) : (
        <div className="mt-2 space-y-1 tabular-nums">
          <div className="flex items-center justify-between gap-4">
            <span className="text-slate-300">Runs in over</span>
            <span className="font-mono font-semibold text-lime-300">{pt.runsInOver}</span>
          </div>
          <div className="text-[11px] text-slate-400">
            {pt.foursInOver} fours · {pt.sixesInOver} sixes · {pt.wicketsInOver} wicket
            {pt.wicketsInOver === 1 ? '' : 's'}
          </div>
        </div>
      )}
    </div>
  );
}

export function WinProbabilityChart({ snapshot }: WinProbabilityChartProps) {
  const [mode, setMode] = useState<'probability' | 'runs'>('probability');
  const { match, overTimeline } = snapshot;

  const hasData = overTimeline.length > 0;
  const chartData: OverMomentumPoint[] = hasData
    ? [
        {
          key: 'start',
          label: '0.0',
          innings: 1,
          over: 0,
          battingTeam: match.teamA,
          runsInOver: 0,
          wicketsInOver: 0,
          foursInOver: 0,
          sixesInOver: 0,
          cumulativeRuns: 0,
          cumulativeWickets: 0,
          legalBalls: 0,
          overs: '0.0',
          target: null,
          teamAWinProb: 50,
          teamBWinProb: 50,
          momentumDelta: 0,
        },
        ...overTimeline,
      ]
    : [];

  const latest = hasData ? overTimeline[overTimeline.length - 1] : null;
  const teamAProb = latest?.teamAWinProb ?? 50;
  const teamBProb = latest?.teamBWinProb ?? 50;
  const swing = latest?.momentumDelta ?? 0;

  return (
    <section
      aria-label="Live win probability and momentum chart"
      className="rounded-2xl border border-white/10 bg-[#0F1624] p-5"
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-wide text-white">
            Win Probability &amp; Momentum
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Updates live across overs from run rate, wickets lost, and chase pressure
          </p>
        </div>

        <div className="flex gap-1 rounded-lg bg-[#070B14] p-1">
          <button
            type="button"
            onClick={() => setMode('probability')}
            className={`min-h-[34px] rounded-md px-3 text-xs font-medium transition-colors whitespace-nowrap ${
              mode === 'probability'
                ? 'bg-sky-400 text-[#070B14]'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Win Prob
          </button>
          <button
            type="button"
            onClick={() => setMode('runs')}
            className={`min-h-[34px] rounded-md px-3 text-xs font-medium transition-colors whitespace-nowrap ${
              mode === 'runs'
                ? 'bg-lime-400 text-[#070B14]'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Over Runs
          </button>
        </div>
      </div>

      {/* Live Probability Split Bar */}
      <div className="mb-4 space-y-2">
        <div className="flex items-baseline justify-between gap-2 text-xs">
          <div className="flex items-baseline gap-2">
            <span className="font-semibold text-sky-300">{match.teamAShort}</span>
            <span className="font-display text-2xl font-bold leading-none text-white tabular-nums">
              {teamAProb}%
            </span>
          </div>

          <span className="font-mono text-[11px] text-slate-400 tabular-nums">
            {swing === 0
              ? 'Even over'
              : `${swing > 0 ? `+${swing}% ${match.teamAShort}` : `+${Math.abs(swing)}% ${match.teamBShort}`} this over`}
          </span>

          <div className="flex items-baseline gap-2">
            <span className="font-display text-2xl font-bold leading-none text-white tabular-nums">
              {teamBProb}%
            </span>
            <span className="font-semibold text-lime-300">{match.teamBShort}</span>
          </div>
        </div>

        <div
          className="flex h-2.5 w-full overflow-hidden rounded-full bg-[#070B14]"
          role="img"
          aria-label={`${match.teamA} win probability ${teamAProb}%, ${match.teamB} win probability ${teamBProb}%`}
        >
          <div
            className="h-full bg-sky-400 transition-all duration-500 ease-out"
            style={{ width: `${teamAProb}%` }}
          />
          <div
            className="h-full bg-lime-400 transition-all duration-500 ease-out"
            style={{ width: `${teamBProb}%` }}
          />
        </div>
      </div>

      {/* Recharts Visualization */}
      {!hasData ? (
        <div className="flex h-[220px] items-center justify-center rounded-xl border border-white/5 bg-[#070B14] px-4 text-center text-sm text-slate-400">
          Win probability curve will appear after the first delivery is bowled.
        </div>
      ) : (
        <div className="h-[230px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            {mode === 'probability' ? (
              <AreaChart
                data={chartData}
                margin={{ top: 10, right: 10, left: -18, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="winProbGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#38BDF8" stopOpacity={0.42} />
                    <stop offset="100%" stopColor="#38BDF8" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#94A3B8', fontSize: 11 }}
                  axisLine={{ stroke: 'rgba(255,255,255,0.1)' }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  ticks={[0, 25, 50, 75, 100]}
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fill: '#94A3B8', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <ReferenceLine
                  y={50}
                  stroke="rgba(163,230,53,0.45)"
                  strokeDasharray="4 4"
                />
                <Tooltip
                  content={
                    <MomentumTooltip
                      teamAShort={match.teamAShort}
                      teamBShort={match.teamBShort}
                      mode="probability"
                    />
                  }
                />
                <Area
                  type="monotone"
                  dataKey="teamAWinProb"
                  stroke="#38BDF8"
                  strokeWidth={2.5}
                  fill="url(#winProbGrad)"
                  isAnimationActive={false}
                  dot={(props) => {
                    const { cx, cy, payload } = props as {
                      cx?: number;
                      cy?: number;
                      payload?: OverMomentumPoint;
                    };
                    if (cx == null || cy == null || !payload) return <g key="empty" />;
                    if (payload.wicketsInOver > 0) {
                      return (
                        <circle
                          key={payload.key}
                          cx={cx}
                          cy={cy}
                          r={4.5}
                          fill="#EF4444"
                          stroke="#070B14"
                          strokeWidth={1.5}
                        />
                      );
                    }
                    return <g key={payload.key} />;
                  }}
                  activeDot={{ r: 5, fill: '#38BDF8', stroke: '#070B14', strokeWidth: 2 }}
                />
              </AreaChart>
            ) : (
              <BarChart
                data={overTimeline}
                margin={{ top: 10, right: 10, left: -18, bottom: 0 }}
              >
                <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#94A3B8', fontSize: 11 }}
                  axisLine={{ stroke: 'rgba(255,255,255,0.1)' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: '#94A3B8', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  content={
                    <MomentumTooltip
                      teamAShort={match.teamAShort}
                      teamBShort={match.teamBShort}
                      mode="runs"
                    />
                  }
                />
                <Bar dataKey="runsInOver" radius={[4, 4, 0, 0]} isAnimationActive={false}>
                  {overTimeline.map((pt) => (
                    <Cell
                      key={pt.key}
                      fill={
                        pt.wicketsInOver > 0
                          ? '#EF4444'
                          : pt.runsInOver >= 11
                            ? '#A3E635'
                            : '#38BDF8'
                      }
                      fillOpacity={0.85}
                    />
                  ))}
                </Bar>
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-400">
        {mode === 'probability' ? (
          <>
            <span>Curve: {match.teamA} win probability</span>
            <span>·</span>
            <span>Dashed line: 50% equilibrium</span>
            <span>·</span>
            <span className="text-red-300">Red markers: wicket overs</span>
          </>
        ) : (
          <>
            <span className="text-lime-300">Lime: 11+ run over</span>
            <span>·</span>
            <span className="text-sky-300">Blue: standard over</span>
            <span>·</span>
            <span className="text-red-300">Red: wicket fell</span>
          </>
        )}
      </div>
    </section>
  );
}
