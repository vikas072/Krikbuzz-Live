import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import type { MatchSnapshot, PlayerStats } from '../types/match.ts';

interface ScorecardViewProps {
  snapshot: MatchSnapshot;
  onSelectPlayer: (player: PlayerStats) => void;
}

export function ScorecardView({ snapshot, onSelectPlayer }: ScorecardViewProps) {
  const { match, players, innings } = snapshot;
  const [selectedTeam, setSelectedTeam] = useState<string>(match.teamA);

  const batters = players.filter((p) => p.team === selectedTeam);
  const bowlers = players.filter((p) => p.team !== selectedTeam && p.ballsBowled > 0);
  const teamInnings = innings.find((i) => i.battingTeam === selectedTeam);

  return (
    <section
      aria-label="Full match scorecard"
      className="rounded-2xl border border-white/10 bg-[#0F1624] p-5"
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-wide text-white">
            Full Scorecard
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Live stats synced per legal ball · Select any player for career graphs &amp; recent form
          </p>
        </div>

        <div className="flex gap-1 rounded-lg bg-[#070B14] p-1">
          {[match.teamA, match.teamB].map((team) => (
            <button
              key={team}
              type="button"
              onClick={() => setSelectedTeam(team)}
              className={`min-h-[38px] rounded-md px-3 text-xs font-medium transition-colors whitespace-nowrap ${
                selectedTeam === team
                  ? 'bg-lime-400 text-[#070B14]'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {team}
            </button>
          ))}
        </div>
      </div>

      {teamInnings && (
        <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-white/10 pb-3 text-xs text-slate-300 tabular-nums">
          <span className="font-semibold text-white">
            {teamInnings.runs}/{teamInnings.wickets}
          </span>
          <span>({teamInnings.overs} overs)</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span>RR {teamInnings.runRate.toFixed(2)}</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span>Extras {teamInnings.extras}</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span>
            {teamInnings.fours} fours, {teamInnings.sixes} sixes
          </span>
        </div>
      )}

      {/* Batting Table */}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[460px] text-left text-sm">
          <thead>
            <tr className="border-b border-white/10 text-xs font-medium text-slate-400">
              <th className="py-2.5 pr-3">Batter</th>
              <th className="px-2 py-2.5 text-right">R</th>
              <th className="px-2 py-2.5 text-right">B</th>
              <th className="px-2 py-2.5 text-right">4s</th>
              <th className="px-2 py-2.5 text-right">6s</th>
              <th className="py-2.5 pl-2 text-right">SR</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06]">
            {batters.map((p) => {
              const isStriker = snapshot.striker?.id === p.id;
              const isNonStriker = snapshot.nonStriker?.id === p.id;
              return (
                <tr
                  key={p.id}
                  onClick={() => onSelectPlayer(p)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectPlayer(p);
                    }
                  }}
                  tabIndex={0}
                  role="button"
                  aria-label={`View career stats for ${p.name}`}
                  className="cursor-pointer transition-colors hover:bg-white/[0.04] focus-visible:bg-white/[0.05]"
                >
                  <td className="py-2.5 pr-3">
                    <div className="flex items-center gap-1.5 font-medium text-slate-100">
                      <span>
                        {p.name}
                        {isStriker ? <span className="ml-1 text-lime-400">*</span> : null}
                      </span>
                      <ChevronRight className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                    </div>
                    <div className="text-xs text-slate-400">
                      {p.isOut
                        ? p.dismissalText ?? 'out'
                        : isStriker || isNonStriker
                          ? 'batting'
                          : p.ballsFaced > 0
                            ? 'not out'
                            : 'yet to bat'}
                    </div>
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono font-semibold text-white tabular-nums">
                    {p.runs}
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono text-slate-300 tabular-nums">
                    {p.ballsFaced}
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono text-slate-300 tabular-nums">
                    {p.fours}
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono text-slate-300 tabular-nums">
                    {p.sixes}
                  </td>
                  <td className="py-2.5 pl-2 text-right font-mono text-slate-300 tabular-nums">
                    {p.strikeRate.toFixed(1)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Bowling Table */}
      <div className="mt-6">
        <h3 className="mb-2 text-xs font-semibold text-slate-300">Bowling</h3>
        {bowlers.length === 0 ? (
          <p className="py-4 text-xs text-slate-500">No deliveries bowled against this team yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] text-left text-sm">
              <thead>
                <tr className="border-b border-white/10 text-xs font-medium text-slate-400">
                  <th className="py-2 pr-3">Bowler</th>
                  <th className="px-2 py-2 text-right">O</th>
                  <th className="px-2 py-2 text-right">R</th>
                  <th className="px-2 py-2 text-right">W</th>
                  <th className="py-2 pl-2 text-right">Econ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {bowlers.map((b) => (
                  <tr
                    key={b.id}
                    onClick={() => onSelectPlayer(b)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectPlayer(b);
                      }
                    }}
                    tabIndex={0}
                    role="button"
                    aria-label={`View career stats for ${b.name}`}
                    className="cursor-pointer transition-colors hover:bg-white/[0.04] focus-visible:bg-white/[0.05]"
                  >
                    <td className="py-2.5 pr-3">
                      <div className="flex items-center gap-1.5 font-medium text-slate-100">
                        <span>{b.name}</span>
                        <ChevronRight className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                      </div>
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono text-slate-300 tabular-nums">
                      {b.oversBowled}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono text-slate-300 tabular-nums">
                      {b.runsConceded}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono font-semibold text-lime-400 tabular-nums">
                      {b.wicketsTaken}
                    </td>
                    <td className="py-2.5 pl-2 text-right font-mono text-slate-300 tabular-nums">
                      {b.economy.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
