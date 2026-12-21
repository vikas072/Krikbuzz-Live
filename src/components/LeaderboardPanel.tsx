import { Medal } from 'lucide-react';
import type { LeaderboardEntry } from '../types/match.ts';

interface LeaderboardPanelProps {
  entries: LeaderboardEntry[];
  currentUserId?: number | null;
}

export function LeaderboardPanel({ entries, currentUserId }: LeaderboardPanelProps) {
  const topThree = entries.slice(0, 3);

  return (
    <section
      aria-label="Prediction leaderboard"
      className="rounded-2xl border border-white/10 bg-[#0F1624] p-5"
    >
      <div className="mb-4 flex items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-wide text-white">
            Leaderboard
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Live standings updated automatically after each over
          </p>
        </div>
        <span className="font-mono text-xs text-slate-400 tabular-nums">
          {entries.length} fan{entries.length === 1 ? '' : 's'}
        </span>
      </div>

      {entries.length === 0 ? (
        <div className="rounded-xl border border-white/5 bg-[#070B14] px-4 py-8 text-center text-sm text-slate-400">
          No scored predictions yet. Lock a pick for the next over to appear here.
        </div>
      ) : (
        <>
          {topThree.length > 0 && (
            <div className="mb-4 grid grid-cols-3 gap-2">
              {topThree.map((entry) => {
                const accent =
                  entry.rank === 1
                    ? 'border-lime-400/40 bg-lime-400/10'
                    : entry.rank === 2
                      ? 'border-sky-400/30 bg-sky-400/5'
                      : 'border-white/10 bg-[#070B14]';
                return (
                  <div
                    key={entry.userId}
                    className={`flex flex-col items-center rounded-xl border px-2 py-3 text-center ${accent}`}
                  >
                    <Medal
                      className={`h-4 w-4 ${
                        entry.rank === 1
                          ? 'text-lime-400'
                          : entry.rank === 2
                            ? 'text-sky-300'
                            : 'text-amber-300'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="mt-1 font-mono text-[11px] text-slate-400">#{entry.rank}</span>
                    <span className="mt-0.5 w-full truncate text-xs font-semibold text-white">
                      {entry.username}
                    </span>
                    <span className="mt-1 font-display text-2xl font-bold leading-none text-lime-300 tabular-nums">
                      {entry.totalPoints}
                    </span>
                    <span className="mt-0.5 text-[10px] text-slate-400 tabular-nums">
                      {entry.accuracy}% acc
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-slate-400">
                  <th className="py-2 pr-2 font-medium">Rank</th>
                  <th className="py-2 pr-2 font-medium">Fan</th>
                  <th className="px-2 py-2 text-right font-medium">Hit</th>
                  <th className="px-2 py-2 text-right font-medium">Acc</th>
                  <th className="py-2 pl-2 text-right font-medium">Pts</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {entries.slice(0, 15).map((entry) => {
                  const isMe = currentUserId != null && entry.userId === currentUserId;
                  return (
                    <tr
                      key={entry.userId}
                      className={isMe ? 'bg-lime-400/[0.08]' : 'hover:bg-white/[0.02]'}
                    >
                      <td className="py-2.5 pr-2 font-mono text-slate-400 tabular-nums">
                        {entry.rank}
                      </td>
                      <td className="py-2.5 pr-2 font-medium text-slate-100">
                        {entry.username}
                        {isMe && <span className="ml-1.5 text-lime-400">(You)</span>}
                      </td>
                      <td className="px-2 py-2.5 text-right font-mono text-slate-300 tabular-nums">
                        {entry.correctPredictions}/{entry.totalPredictions}
                      </td>
                      <td className="px-2 py-2.5 text-right font-mono text-slate-300 tabular-nums">
                        {entry.accuracy.toFixed(0)}%
                      </td>
                      <td className="py-2.5 pl-2 text-right font-mono font-semibold text-white tabular-nums">
                        {entry.totalPoints}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
