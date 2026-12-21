import { useMemo, useState } from 'react';
import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import type { MatchSnapshot } from '../types/match.ts';

interface TeamComparisonRadarProps {
  snapshot: MatchSnapshot;
}

interface RadarDatum {
  metric: string;
  teamA: number;
  teamB: number;
  insight: string;
}

function clampScore(value: number): number {
  return Math.max(35, Math.min(98, Math.round(value)));
}

export function TeamComparisonRadar({ snapshot }: TeamComparisonRadarProps) {
  const { match, innings, players, overTimeline } = snapshot;
  const [selectedMetric, setSelectedMetric] = useState<string>('Batting');

  const data = useMemo<RadarDatum[]>(() => {
    const teamAInn = innings.find((i) => i.battingTeam === match.teamA);
    const teamBInn = innings.find((i) => i.battingTeam === match.teamB);

    const teamAPlayers = players.filter((p) => p.team === match.teamA);
    const teamBPlayers = players.filter((p) => p.team === match.teamB);

    // 1. Batting rating (blends live run rate + wickets preserved with team baseline)
    const batScore = (inn: typeof teamAInn, base: number) => {
      if (!inn || inn.legalBalls === 0) return base;
      const rrBonus = (inn.runRate - 8.0) * 4.2;
      const wicketDrag = inn.wickets * 1.4;
      return clampScore(base + rrBonus - wicketDrag);
    };
    const battingA = batScore(teamAInn, 80);
    const battingB = batScore(teamBInn, 78);

    // 2. Bowling rating (wickets taken & economy control of the team's bowlers)
    const bowlScore = (teamRoster: typeof teamAPlayers, base: number) => {
      const balls = teamRoster.reduce((acc, p) => acc + p.ballsBowled, 0);
      if (balls === 0) return base;
      const runs = teamRoster.reduce((acc, p) => acc + p.runsConceded, 0);
      const wkts = teamRoster.reduce((acc, p) => acc + p.wicketsTaken, 0);
      const econ = (runs * 6) / balls;
      const econBonus = (8.6 - econ) * 4.0;
      const wktBonus = Math.min(18, wkts * 2.8);
      return clampScore(base + econBonus + wktBonus - 6);
    };
    const bowlingA = bowlScore(teamAPlayers, 79);
    const bowlingB = bowlScore(teamBPlayers, 77);

    // 3. Fielding rating (derived from live catches & run-outs against opposing roster + baseline)
    const fieldScore = (oppRoster: typeof teamAPlayers, base: number) => {
      const catches = oppRoster.filter(
        (p) => p.isOut && p.dismissalText?.toLowerCase().includes('caught'),
      ).length;
      const runOuts = oppRoster.filter(
        (p) => p.isOut && p.dismissalText?.toLowerCase().includes('run out'),
      ).length;
      return clampScore(base + catches * 2.2 + runOuts * 4.5);
    };
    const fieldingA = fieldScore(teamBPlayers, 76);
    const fieldingB = fieldScore(teamAPlayers, 79);

    // 4. Recent Form rating (derived from last 3 overs momentum & recent swing)
    const lastThree = overTimeline.slice(-3);
    const latestWinProbA = lastThree[lastThree.length - 1]?.teamAWinProb ?? 50;
    const avgSwingA =
      lastThree.length > 0
        ? lastThree.reduce((acc, pt) => acc + pt.momentumDelta, 0) / lastThree.length
        : 0;
    const formA = clampScore(68 + (latestWinProbA - 50) * 0.45 + avgSwingA * 0.9);
    const formB = clampScore(68 + (50 - latestWinProbA) * 0.45 - avgSwingA * 0.9);

    // 5. Boundary Power rating (fours & sixes frequency per over)
    const powerScore = (inn: typeof teamAInn, base: number) => {
      if (!inn || inn.legalBalls === 0) return base;
      const overs = Math.max(0.5, inn.legalBalls / 6);
      const boundaryImpact = (inn.fours + inn.sixes * 1.65) / overs;
      return clampScore(base + (boundaryImpact - 1.7) * 9.5);
    };
    const powerA = powerScore(teamAInn, 77);
    const powerB = powerScore(teamBInn, 79);

    return [
      {
        metric: 'Batting',
        teamA: battingA,
        teamB: battingB,
        insight: `${match.teamAShort} RR ${teamAInn?.runRate.toFixed(2) ?? '0.00'} vs ${match.teamBShort} RR ${teamBInn?.runRate.toFixed(2) ?? '0.00'}`,
      },
      {
        metric: 'Bowling',
        teamA: bowlingA,
        teamB: bowlingB,
        insight: `Wickets taken: ${match.teamAShort} ${teamAPlayers.reduce((a, p) => a + p.wicketsTaken, 0)} · ${match.teamBShort} ${teamBPlayers.reduce((a, p) => a + p.wicketsTaken, 0)}`,
      },
      {
        metric: 'Fielding',
        teamA: fieldingA,
        teamB: fieldingB,
        insight: 'Live catches & run-outs combined with squad fielding baseline',
      },
      {
        metric: 'Recent Form',
        teamA: formA,
        teamB: formB,
        insight: `Last ${Math.max(1, lastThree.length)} over momentum shift · ${match.teamAShort} ${latestWinProbA}% live win edge`,
      },
      {
        metric: 'Power',
        teamA: powerA,
        teamB: powerB,
        insight: `Boundaries: ${match.teamAShort} ${(teamAInn?.fours ?? 0) + (teamAInn?.sixes ?? 0)} · ${match.teamBShort} ${(teamBInn?.fours ?? 0) + (teamBInn?.sixes ?? 0)}`,
      },
    ];
  }, [innings, match.teamA, match.teamAShort, match.teamB, match.teamBShort, overTimeline, players]);

  const active = data.find((d) => d.metric === selectedMetric) ?? data[0];
  const leader =
    active.teamA > active.teamB
      ? `${match.teamAShort} +${active.teamA - active.teamB}`
      : active.teamB > active.teamA
        ? `${match.teamBShort} +${active.teamB - active.teamA}`
        : 'Even';

  return (
    <section
      aria-label="Team comparison radar chart"
      className="rounded-2xl border border-white/10 bg-[#0F1624] p-5"
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-wide text-white">
            Team Comparison Radar
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Live ratings across batting, bowling, fielding, recent form, and boundary power
          </p>
        </div>

        <div className="flex items-center gap-4 text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium text-sky-300">
            <span className="h-2.5 w-2.5 rounded-sm bg-sky-400" aria-hidden="true" />
            {match.teamAShort}
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-lime-300">
            <span className="h-2.5 w-2.5 rounded-sm bg-lime-400" aria-hidden="true" />
            {match.teamBShort}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 items-center gap-5 md:grid-cols-12">
        <div className="h-[270px] w-full md:col-span-7">
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart data={data} outerRadius="74%">
              <PolarGrid stroke="rgba(255,255,255,0.12)" />
              <PolarAngleAxis
                dataKey="metric"
                tick={{ fill: '#CBD5E1', fontSize: 12, fontWeight: 500 }}
              />
              <PolarRadiusAxis
                angle={90}
                domain={[0, 100]}
                tick={{ fill: '#64748B', fontSize: 10 }}
                axisLine={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0B111E',
                  borderColor: 'rgba(255,255,255,0.15)',
                  borderRadius: '10px',
                  fontSize: '12px',
                  color: '#F1F5F9',
                }}
              />
              <Radar
                name={match.teamA}
                dataKey="teamA"
                stroke="#38BDF8"
                strokeWidth={2.5}
                fill="#38BDF8"
                fillOpacity={0.22}
                isAnimationActive={false}
              />
              <Radar
                name={match.teamB}
                dataKey="teamB"
                stroke="#A3E635"
                strokeWidth={2.5}
                fill="#A3E635"
                fillOpacity={0.18}
                isAnimationActive={false}
              />
            </RadarChart>
          </ResponsiveContainer>
        </div>

        {/* Interactive Metric Inspector */}
        <div className="space-y-4 md:col-span-5">
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Select comparison metric">
            {data.map((d) => {
              const isSelected = d.metric === active.metric;
              return (
                <button
                  key={d.metric}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setSelectedMetric(d.metric)}
                  className={`min-h-[34px] rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    isSelected
                      ? 'border-lime-400 bg-lime-400/15 text-white'
                      : 'border-white/10 bg-[#070B14] text-slate-400 hover:text-white'
                  }`}
                >
                  {d.metric}
                </button>
              );
            })}
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-[#070B14] p-4">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold text-white">{active.metric}</h3>
              <span className="font-mono text-xs text-lime-300 tabular-nums">{leader}</span>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="text-sky-300">{match.teamA}</span>
                  <span className="font-mono font-semibold text-white tabular-nums">
                    {active.teamA}/100
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-white/[0.07]">
                  <div
                    className="h-full rounded-full bg-sky-400 transition-all duration-300"
                    style={{ width: `${active.teamA}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="text-lime-300">{match.teamB}</span>
                  <span className="font-mono font-semibold text-white tabular-nums">
                    {active.teamB}/100
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-white/[0.07]">
                  <div
                    className="h-full rounded-full bg-lime-400 transition-all duration-300"
                    style={{ width: `${active.teamB}%` }}
                  />
                </div>
              </div>
            </div>

            <p className="mt-3.5 text-xs text-slate-400">{active.insight}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
