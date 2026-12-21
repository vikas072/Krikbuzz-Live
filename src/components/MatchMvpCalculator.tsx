import { useMemo, useState } from 'react';
import { Award, RotateCcw, SlidersHorizontal } from 'lucide-react';
import type { MatchSnapshot, PlayerStats } from '../types/match.ts';

interface MatchMvpCalculatorProps {
  snapshot: MatchSnapshot;
  onSelectPlayer?: (player: PlayerStats) => void;
}

interface MvpWeights {
  run: number;
  four: number;
  six: number;
  wicket: number;
  srBonus: number;
  econBonus: number;
}

interface RankedMvp {
  player: PlayerStats;
  batPoints: number;
  bowlPoints: number;
  bonusPoints: number;
  totalPoints: number;
  statSummary: string;
}

type PresetKey = 'balanced' | 'batting' | 'bowling';
type TeamFilter = 'all' | 'teamA' | 'teamB';

const PRESETS: Record<PresetKey, { label: string; weights: MvpWeights }> = {
  balanced: {
    label: 'Balanced',
    weights: { run: 1, four: 1, six: 2, wicket: 25, srBonus: 1, econBonus: 1 },
  },
  batting: {
    label: 'Batting',
    weights: { run: 1.5, four: 2, six: 4, wicket: 18, srBonus: 1.5, econBonus: 0.5 },
  },
  bowling: {
    label: 'Bowling',
    weights: { run: 0.8, four: 0.5, six: 1, wicket: 35, srBonus: 0.5, econBonus: 2 },
  },
};

function computeMvpScore(player: PlayerStats, weights: MvpWeights): RankedMvp {
  const batBase = player.runs * weights.run;
  const boundaryPts = player.fours * weights.four + player.sixes * weights.six;
  const batPoints = batBase + boundaryPts;

  const bowlPoints = player.wicketsTaken * weights.wicket;

  let bonus = 0;
  // Batting milestones
  if (player.runs >= 100) bonus += 16;
  else if (player.runs >= 50) bonus += 8;
  else if (player.runs >= 30) bonus += 4;

  // Strike rate bonus (min 10 balls faced)
  if (player.ballsFaced >= 10) {
    if (player.strikeRate >= 170) bonus += 6 * weights.srBonus;
    else if (player.strikeRate >= 150) bonus += 4 * weights.srBonus;
    else if (player.strikeRate >= 130) bonus += 2 * weights.srBonus;
  }

  // Bowling milestones
  if (player.wicketsTaken >= 5) bonus += 16;
  else if (player.wicketsTaken >= 3) bonus += 8;
  else if (player.wicketsTaken >= 2) bonus += 4;

  // Economy bonus (min 6 legal balls bowled)
  if (player.ballsBowled >= 6) {
    if (player.economy <= 6.0) bonus += 6 * weights.econBonus;
    else if (player.economy <= 7.5) bonus += 4 * weights.econBonus;
    else if (player.economy <= 9.0) bonus += 2 * weights.econBonus;
  }

  const parts: string[] = [];
  if (player.ballsFaced > 0 || player.runs > 0) {
    parts.push(`${player.runs}(${player.ballsFaced})`);
  }
  if (player.ballsBowled > 0 || player.wicketsTaken > 0) {
    parts.push(`${player.wicketsTaken}/${player.runsConceded}`);
  }

  const roundedBat = Math.round(batPoints * 10) / 10;
  const roundedBowl = Math.round(bowlPoints * 10) / 10;
  const roundedBonus = Math.round(bonus * 10) / 10;

  return {
    player,
    batPoints: roundedBat,
    bowlPoints: roundedBowl,
    bonusPoints: roundedBonus,
    totalPoints: Math.round((roundedBat + roundedBowl + roundedBonus) * 10) / 10,
    statSummary: parts.join(' · ') || 'Yet to feature',
  };
}

export function MatchMvpCalculator({ snapshot, onSelectPlayer }: MatchMvpCalculatorProps) {
  const { match, players } = snapshot;
  const [preset, setPreset] = useState<PresetKey>('balanced');
  const [weights, setWeights] = useState<MvpWeights>(PRESETS.balanced.weights);
  const [teamFilter, setTeamFilter] = useState<TeamFilter>('all');
  const [showWeights, setShowWeights] = useState(false);

  const ranked = useMemo(() => {
    const activePlayers = players.filter(
      (p) => p.ballsFaced > 0 || p.ballsBowled > 0 || p.runs > 0 || p.wicketsTaken > 0,
    );
    const pool =
      teamFilter === 'teamA'
        ? activePlayers.filter((p) => p.team === match.teamA)
        : teamFilter === 'teamB'
          ? activePlayers.filter((p) => p.team === match.teamB)
          : activePlayers;

    return pool
      .map((p) => computeMvpScore(p, weights))
      .sort((a, b) => b.totalPoints - a.totalPoints || b.player.runs - a.player.runs)
      .slice(0, 6);
  }, [match.teamA, match.teamB, players, teamFilter, weights]);

  const leader = ranked[0];
  const maxPoints = Math.max(1, leader?.totalPoints ?? 1);

  const handlePreset = (key: PresetKey) => {
    setPreset(key);
    setWeights(PRESETS[key].weights);
  };

  const handleWeightChange = (field: keyof MvpWeights, value: number) => {
    setPreset('balanced');
    setWeights((prev) => ({ ...prev, [field]: value }));
  };

  return (
    <section
      aria-label="Match MVP calculator"
      className="rounded-2xl border border-white/10 bg-[#0F1624] p-5"
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-wide text-white">
            Match MVP Calculator
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Live fantasy-weighted rankings across batting, bowling, and impact bonuses
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowWeights((prev) => !prev)}
          aria-expanded={showWeights}
          className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
            showWeights
              ? 'border-lime-400/50 bg-lime-400/15 text-lime-200'
              : 'border-white/10 bg-[#070B14] text-slate-300 hover:border-white/20 hover:text-white'
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
          Weights
        </button>
      </div>

      {/* Presets & team filter */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] pb-3.5">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Scoring preset">
          {(Object.keys(PRESETS) as PresetKey[]).map((key) => {
            const active = preset === key;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={active}
                onClick={() => handlePreset(key)}
                className={`min-h-[32px] rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'border-lime-400 bg-lime-400/15 text-white'
                    : 'border-white/10 bg-[#070B14] text-slate-400 hover:text-white'
                }`}
              >
                {PRESETS[key].label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter MVP by team">
          {[
            { key: 'all' as const, label: 'Both Teams', activeClass: 'border-white/30 bg-white/10 text-white' },
            { key: 'teamA' as const, label: match.teamAShort, activeClass: 'border-sky-400 bg-sky-400/15 text-sky-200' },
            { key: 'teamB' as const, label: match.teamBShort, activeClass: 'border-lime-400 bg-lime-400/15 text-lime-200' },
          ].map((btn) => {
            const active = teamFilter === btn.key;
            return (
              <button
                key={btn.key}
                type="button"
                aria-pressed={active}
                onClick={() => setTeamFilter(btn.key)}
                className={`min-h-[32px] rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? btn.activeClass
                    : 'border-white/10 bg-[#070B14] text-slate-400 hover:text-white'
                }`}
              >
                {btn.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Collapsible Weight Tuners */}
      {showWeights && (
        <div className="mb-4 rounded-xl border border-white/[0.08] bg-[#070B14] p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-white">Custom Fantasy Weights</p>
            <button
              type="button"
              onClick={() => handlePreset('balanced')}
              className="inline-flex items-center gap-1 text-xs text-slate-400 transition-colors hover:text-lime-300"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              Reset
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
            <label className="block text-xs">
              <div className="mb-1 flex items-center justify-between">
                <span className="text-slate-400">Pts / Run</span>
                <span className="font-mono font-semibold text-white tabular-nums">
                  {weights.run.toFixed(1)}
                </span>
              </div>
              <input
                type="range"
                min={0.5}
                max={3}
                step={0.1}
                value={weights.run}
                onChange={(e) => handleWeightChange('run', Number(e.target.value))}
                className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/10 accent-sky-400"
              />
            </label>

            <label className="block text-xs">
              <div className="mb-1 flex items-center justify-between">
                <span className="text-slate-400">Pts / Six</span>
                <span className="font-mono font-semibold text-white tabular-nums">
                  {weights.six.toFixed(1)}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={8}
                step={0.5}
                value={weights.six}
                onChange={(e) => handleWeightChange('six', Number(e.target.value))}
                className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/10 accent-lime-400"
              />
            </label>

            <label className="block text-xs">
              <div className="mb-1 flex items-center justify-between">
                <span className="text-slate-400">Pts / Wicket</span>
                <span className="font-mono font-semibold text-white tabular-nums">
                  {weights.wicket}
                </span>
              </div>
              <input
                type="range"
                min={10}
                max={45}
                step={1}
                value={weights.wicket}
                onChange={(e) => handleWeightChange('wicket', Number(e.target.value))}
                className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/10 accent-amber-400"
              />
            </label>
          </div>
        </div>
      )}

      {!leader ? (
        <div className="rounded-xl border border-white/5 bg-[#070B14] px-4 py-8 text-center text-sm text-slate-400">
          MVP rankings will appear once players record batting or bowling stats.
        </div>
      ) : (
        <>
          {/* Spotlight MVP Leader */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-lime-400/25 bg-lime-400/[0.06] p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-lime-400/15 text-lime-300">
                <Award className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-lime-300">
                  Projected Match MVP
                </p>
                {onSelectPlayer ? (
                  <button
                    type="button"
                    onClick={() => onSelectPlayer(leader.player)}
                    className="font-display text-2xl font-bold leading-tight text-white underline-offset-4 hover:text-lime-300 hover:underline"
                  >
                    {leader.player.name}
                  </button>
                ) : (
                  <p className="font-display text-2xl font-bold leading-tight text-white">
                    {leader.player.name}
                  </p>
                )}
                <p className="text-xs text-slate-300">
                  {leader.player.team} · <span className="font-mono tabular-nums">{leader.statSummary}</span>
                </p>
              </div>
            </div>

            <div className="text-right">
              <div className="font-display text-4xl font-bold leading-none text-lime-300 tabular-nums">
                {leader.totalPoints}
              </div>
              <div className="mt-1 font-mono text-[11px] text-slate-300 tabular-nums">
                Bat {leader.batPoints} · Bowl {leader.bowlPoints} · Bon {leader.bonusPoints}
              </div>
            </div>
          </div>

          {/* Ranked List */}
          <div className="mb-2 flex items-center justify-between text-[11px] text-slate-400">
            <span>Top Performers</span>
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-sm bg-sky-400" aria-hidden="true" /> Bat
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-sm bg-red-400" aria-hidden="true" /> Bowl
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-sm bg-amber-400" aria-hidden="true" /> Bonus
              </span>
            </div>
          </div>

          <ol className="divide-y divide-white/[0.07]">
            {ranked.map((entry, idx) => {
              const isTeamA = entry.player.team === match.teamA;
              const batPct = (entry.batPoints / maxPoints) * 100;
              const bowlPct = (entry.bowlPoints / maxPoints) * 100;
              const bonusPct = (entry.bonusPoints / maxPoints) * 100;
              return (
                <li key={entry.player.id} className="py-3 first:pt-1 last:pb-1">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="w-5 font-mono text-xs font-semibold text-slate-500 tabular-nums">
                        #{idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-baseline gap-x-2">
                          {onSelectPlayer ? (
                            <button
                              type="button"
                              onClick={() => onSelectPlayer(entry.player)}
                              className="truncate text-sm font-semibold text-white underline-offset-4 hover:text-lime-300 hover:underline"
                            >
                              {entry.player.name}
                            </button>
                          ) : (
                            <span className="truncate text-sm font-semibold text-white">
                              {entry.player.name}
                            </span>
                          )}
                          <span
                            className={`text-[11px] font-medium ${
                              isTeamA ? 'text-sky-300' : 'text-lime-300'
                            }`}
                          >
                            {isTeamA ? match.teamAShort : match.teamBShort}
                          </span>
                        </div>
                        <p className="font-mono text-xs text-slate-400 tabular-nums">
                          {entry.statSummary}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <span className="font-mono text-base font-bold text-white tabular-nums">
                        {entry.totalPoints}
                      </span>
                      <span className="ml-1 text-[10px] text-slate-500">pts</span>
                    </div>
                  </div>

                  {/* Stacked weighted contribution bar */}
                  <div
                    className="mt-2 ml-7 flex h-1.5 overflow-hidden rounded-full bg-white/[0.06]"
                    aria-hidden="true"
                  >
                    <div
                      className="h-full bg-sky-400 transition-all duration-300"
                      style={{ width: `${batPct}%` }}
                    />
                    <div
                      className="h-full bg-red-400 transition-all duration-300"
                      style={{ width: `${bowlPct}%` }}
                    />
                    <div
                      className="h-full bg-amber-400 transition-all duration-300"
                      style={{ width: `${bonusPct}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ol>
        </>
      )}
    </section>
  );
}
