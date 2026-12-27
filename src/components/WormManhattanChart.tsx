import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { MatchSnapshot } from '../types/match.ts';

interface WormManhattanChartProps {
  snapshot: MatchSnapshot;
}

type ChartMode = 'worm' | 'manhattan';

interface OverComparisonDatum {
  over: number;
  label: string;
  inn1Cum: number | null;
  inn1Wkts: number;
  inn1OverRuns: number | null;
  inn1OverWkts: number;
  inn2Cum: number | null;
  inn2Wkts: number;
  inn2OverRuns: number | null;
  inn2OverWkts: number;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: OverComparisonDatum }>;
  inn1Label: string;
  inn2Label: string;
  mode: ChartMode;
}

function ComparisonTooltip({ active, payload, inn1Label, inn2Label, mode }: CustomTooltipProps) {
  if (!active || !payload || !payload[0]) return null;
  const pt = payload[0].payload;

  return (
    <div className="rounded-xl border border-white/15 bg-[#0B111E]/95 px-3.5 py-2.5 text-xs shadow-xl backdrop-blur-md">
      <div className="border-b border-white/10 pb-1 font-semibold text-white">
        Over {pt.over}
      </div>
      <div className="mt-2 space-y-1.5 tabular-nums">
        {mode === 'worm' ? (
          <>
            {pt.inn1Cum !== null && (
              <div className="flex items-center justify-between gap-4">
                <span className="text-sky-300">{inn1Label}</span>
                <span className="font-mono font-semibold text-white">
                  {pt.inn1Cum}/{pt.inn1Wkts}
                </span>
              </div>
            )}
            {pt.inn2Cum !== null && (
              <div className="flex items-center justify-between gap-4">
                <span className="text-lime-300">{inn2Label}</span>
                <span className="font-mono font-semibold text-white">
                  {pt.inn2Cum}/{pt.inn2Wkts}
                </span>
              </div>
            )}
          </>
        ) : (
          <>
            {pt.inn1OverRuns !== null && (
              <div className="flex items-center justify-between gap-4">
                <span className="text-sky-300">{inn1Label}</span>
                <span className="font-mono font-semibold text-white">
                  {pt.inn1OverRuns} runs{pt.inn1OverWkts > 0 ? ` · ${pt.inn1OverWkts}W` : ''}
                </span>
              </div>
            )}
            {pt.inn2OverRuns !== null && (
              <div className="flex items-center justify-between gap-4">
                <span className="text-lime-300">{inn2Label}</span>
                <span className="font-mono font-semibold text-white">
                  {pt.inn2OverRuns} runs{pt.inn2OverWkts > 0 ? ` · ${pt.inn2OverWkts}W` : ''}
                </span>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export function WormManhattanChart({ snapshot }: WormManhattanChartProps) {
  const { match, innings, overTimeline } = snapshot;
  const [mode, setMode] = useState<ChartMode>('worm');

  const inn1 = innings.find((i) => i.number === 1);
  const inn2 = innings.find((i) => i.number === 2);

  const shortFor = (team?: string) => {
    if (!team) return 'TBD';
    return team === match.teamA ? match.teamAShort : match.teamBShort;
  };

  const inn1Label = `${shortFor(inn1?.battingTeam)} (Inn 1)`;
  const inn2Label = `${shortFor(inn2?.battingTeam)} (Inn 2)`;

  const data = useMemo<OverComparisonDatum[]>(() => {
    const byOver = new Map<number, OverComparisonDatum>();
    const maxObservedOver = Math.max(
      1,
      ...overTimeline.map((pt) => pt.over),
    );

    for (let ov = 1; ov <= maxObservedOver; ov++) {
      byOver.set(ov, {
        over: ov,
        label: String(ov),
        inn1Cum: null,
        inn1Wkts: 0,
        inn1OverRuns: null,
        inn1OverWkts: 0,
        inn2Cum: null,
        inn2Wkts: 0,
        inn2OverRuns: null,
        inn2OverWkts: 0,
      });
    }

    for (const pt of overTimeline) {
      const slot = byOver.get(pt.over);
      if (!slot) continue;
      if (pt.innings === 1) {
        slot.inn1Cum = pt.cumulativeRuns;
        slot.inn1Wkts = pt.cumulativeWickets;
        slot.inn1OverRuns = pt.runsInOver;
        slot.inn1OverWkts = pt.wicketsInOver;
      } else if (pt.innings === 2) {
        slot.inn2Cum = pt.cumulativeRuns;
        slot.inn2Wkts = pt.cumulativeWickets;
        slot.inn2OverRuns = pt.runsInOver;
        slot.inn2OverWkts = pt.wicketsInOver;
      }
    }

    return Array.from(byOver.values()).sort((a, b) => a.over - b.over);
  }, [overTimeline]);

  const hasInn2 = data.some((d) => d.inn2Cum !== null);

  return (
    <section
      aria-label="Worm and Manhattan innings comparison charts"
      className="rounded-2xl border border-white/10 bg-[#0F1624] p-5"
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-wide text-white">
            {mode === 'worm' ? 'Worm Run Comparison' : 'Manhattan Over-by-Over'}
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            {mode === 'worm'
              ? 'Cumulative innings scoring curves with red markers on wicket overs'
              : 'Runs scored per over comparing both innings side by side'}
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#070B14] p-1" role="tablist" aria-label="Chart type">
          {[
            { key: 'worm' as const, label: 'Worm' },
            { key: 'manhattan' as const, label: 'Manhattan' },
          ].map((tab) => {
            const active = mode === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setMode(tab.key)}
                className={`min-h-[30px] rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  active ? 'bg-lime-400 text-[#070B14]' : 'text-slate-400 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Legend */}
      <div className="mb-3 flex flex-wrap items-center gap-4 text-xs">
        <span className="inline-flex items-center gap-1.5 font-medium text-sky-300">
          <span className="h-2.5 w-2.5 rounded-sm bg-sky-400" aria-hidden="true" />
          {inn1Label}
        </span>
        {hasInn2 && (
          <span className="inline-flex items-center gap-1.5 font-medium text-lime-300">
            <span className="h-2.5 w-2.5 rounded-sm bg-lime-400" aria-hidden="true" />
            {inn2Label}
          </span>
        )}
        {mode === 'worm' && (
          <span className="inline-flex items-center gap-1.5 text-slate-400">
            <span className="h-2.5 w-2.5 rounded-full bg-red-500" aria-hidden="true" />
            Wicket fallen
          </span>
        )}
      </div>

      {data.length === 0 ? (
        <div className="flex h-60 items-center justify-center rounded-xl border border-white/5 bg-[#070B14] text-sm text-slate-400">
          Charts will appear once the first over gets underway.
        </div>
      ) : (
        <div className="h-[280px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            {mode === 'worm' ? (
              <LineChart data={data} margin={{ top: 10, right: 16, left: -12, bottom: 4 }}>
                <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis
                  dataKey="label"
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
                  content={
                    <ComparisonTooltip
                      inn1Label={inn1Label}
                      inn2Label={inn2Label}
                      mode="worm"
                    />
                  }
                />
                <Line
                  type="monotone"
                  dataKey="inn1Cum"
                  name={inn1Label}
                  stroke="#38BDF8"
                  strokeWidth={2.5}
                  connectNulls={false}
                  isAnimationActive={false}
                  dot={(props) => {
                    const { cx, cy, payload } = props as {
                      cx?: number;
                      cy?: number;
                      payload?: OverComparisonDatum;
                    };
                    if (cx == null || cy == null || !payload || payload.inn1OverWkts <= 0) {
                      return <g key={`i1-empty-${payload?.over ?? 0}`} />;
                    }
                    return (
                      <circle
                        key={`i1-wkt-${payload.over}`}
                        cx={cx}
                        cy={cy}
                        r={4.5}
                        fill="#EF4444"
                        stroke="#070B14"
                        strokeWidth={1.5}
                      />
                    );
                  }}
                />
                {hasInn2 && (
                  <Line
                    type="monotone"
                    dataKey="inn2Cum"
                    name={inn2Label}
                    stroke="#A3E635"
                    strokeWidth={2.5}
                    connectNulls={false}
                    isAnimationActive={false}
                    dot={(props) => {
                      const { cx, cy, payload } = props as {
                        cx?: number;
                        cy?: number;
                        payload?: OverComparisonDatum;
                      };
                      if (cx == null || cy == null || !payload || payload.inn2OverWkts <= 0) {
                        return <g key={`i2-empty-${payload?.over ?? 0}`} />;
                      }
                      return (
                        <circle
                          key={`i2-wkt-${payload.over}`}
                          cx={cx}
                          cy={cy}
                          r={4.5}
                          fill="#EF4444"
                          stroke="#070B14"
                          strokeWidth={1.5}
                        />
                      );
                    }}
                  />
                )}
              </LineChart>
            ) : (
              <BarChart data={data} margin={{ top: 10, right: 16, left: -12, bottom: 4 }}>
                <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis
                  dataKey="label"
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
                  cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                  content={
                    <ComparisonTooltip
                      inn1Label={inn1Label}
                      inn2Label={inn2Label}
                      mode="manhattan"
                    />
                  }
                />
                <Bar
                  dataKey="inn1OverRuns"
                  name={inn1Label}
                  fill="#38BDF8"
                  radius={[4, 4, 0, 0]}
                  isAnimationActive={false}
                />
                {hasInn2 && (
                  <Bar
                    dataKey="inn2OverRuns"
                    name={inn2Label}
                    fill="#A3E635"
                    radius={[4, 4, 0, 0]}
                    isAnimationActive={false}
                  />
                )}
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
