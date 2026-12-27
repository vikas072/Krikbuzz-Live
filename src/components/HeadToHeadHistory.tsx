import { useCallback, useEffect, useMemo, useState } from 'react';
import { Calendar, MapPin, RefreshCw, Trophy } from 'lucide-react';
import type { HeadToHeadEncounter, MatchSnapshot } from '../types/match.ts';

interface HeadToHeadHistoryProps {
  matchId: string;
  snapshot: MatchSnapshot;
}

type HistoryFilter = 'all' | 'teamA' | 'teamB';

export function HeadToHeadHistory({ matchId, snapshot }: HeadToHeadHistoryProps) {
  const { match } = snapshot;
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [encounters, setEncounters] = useState<HeadToHeadEncounter[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/matches/${encodeURIComponent(matchId)}/history`);
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? 'Could not load head-to-head history.');
      }
      const data = (await res.json()) as { encounters?: HeadToHeadEncounter[] };
      setEncounters(data.encounters ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load head-to-head history.');
    } finally {
      setLoading(false);
    }
  }, [matchId]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const summary = useMemo(() => {
    const teamAWins = encounters.filter((e) => e.winner === 'teamA').length;
    const teamBWins = encounters.filter((e) => e.winner === 'teamB').length;
    const ties = encounters.filter((e) => e.winner === 'tie').length;
    const total = encounters.length;
    const teamAHigh = total > 0 ? Math.max(...encounters.map((e) => e.teamARuns)) : 0;
    const teamBHigh = total > 0 ? Math.max(...encounters.map((e) => e.teamBRuns)) : 0;
    const decisive = teamAWins + teamBWins;
    const teamAPct = decisive > 0 ? Math.round((teamAWins / decisive) * 100) : 50;
    const teamBPct = decisive > 0 ? 100 - teamAPct : 50;
    return { teamAWins, teamBWins, ties, total, teamAHigh, teamBHigh, teamAPct, teamBPct };
  }, [encounters]);

  const visibleEncounters = useMemo(() => {
    if (filter === 'all') return encounters;
    return encounters.filter((e) => e.winner === filter);
  }, [encounters, filter]);

  return (
    <section
      aria-label="Head-to-head match history"
      className="rounded-2xl border border-white/10 bg-[#0F1624] p-5"
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-wide text-white">
            Head-to-Head History
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Persisted series results between {match.teamA} and {match.teamB} · Completed live matches archive automatically
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter past encounters">
          {[
            { key: 'all' as const, label: `All (${summary.total})`, activeClass: 'border-white/30 bg-white/10 text-white' },
            { key: 'teamA' as const, label: `${match.teamAShort} (${summary.teamAWins})`, activeClass: 'border-sky-400 bg-sky-400/15 text-sky-200' },
            { key: 'teamB' as const, label: `${match.teamBShort} (${summary.teamBWins})`, activeClass: 'border-lime-400 bg-lime-400/15 text-lime-200' },
          ].map((btn) => {
            const active = filter === btn.key;
            return (
              <button
                key={btn.key}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(btn.key)}
                className={`min-h-[34px] rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? btn.activeClass
                    : 'border-white/10 bg-[#070B14] text-slate-400 hover:border-white/20 hover:text-white'
                }`}
              >
                {btn.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => void loadHistory()}
            aria-label="Refresh match history"
            title="Refresh match history"
            className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg border border-white/10 bg-[#070B14] text-slate-400 transition-colors hover:border-white/25 hover:text-white"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          </button>
        </div>
      </div>

      {loading && encounters.length === 0 ? (
        <div className="space-y-3" aria-busy="true">
          <div className="h-24 animate-pulse rounded-xl bg-[#070B14]" />
          <div className="h-20 animate-pulse rounded-xl bg-[#070B14]" />
          <div className="h-20 animate-pulse rounded-xl bg-[#070B14]" />
        </div>
      ) : error && encounters.length === 0 ? (
        <div className="rounded-xl border border-red-500/30 bg-[#070B14] px-4 py-8 text-center">
          <p className="text-sm text-red-200">{error}</p>
          <button
            type="button"
            onClick={() => void loadHistory()}
            className="mt-3 inline-flex min-h-[36px] items-center rounded-lg bg-lime-400 px-4 py-1.5 text-xs font-semibold text-[#070B14] hover:bg-lime-300"
          >
            Retry
          </button>
        </div>
      ) : encounters.length === 0 ? (
        <div className="rounded-xl border border-white/5 bg-[#070B14] px-4 py-8 text-center text-sm text-slate-400">
          No previous encounters recorded yet.
        </div>
      ) : (
        <>
          {/* Win-share summary strip */}
          <div className="mb-5 rounded-xl border border-white/[0.08] bg-[#070B14] p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex items-baseline gap-2">
                <span className="font-display text-3xl font-bold text-sky-300 tabular-nums">
                  {summary.teamAWins}
                </span>
                <span className="text-xs font-medium text-slate-300">
                  {match.teamA} ({summary.teamAPct}%)
                </span>
              </div>
              <span className="font-mono text-[11px] uppercase tracking-wider text-slate-500">
                {summary.total} Played{summary.ties > 0 ? ` · ${summary.ties} Tied` : ''}
              </span>
              <div className="flex items-baseline gap-2">
                <span className="text-xs font-medium text-slate-300">
                  {match.teamB} ({summary.teamBPct}%)
                </span>
                <span className="font-display text-3xl font-bold text-lime-300 tabular-nums">
                  {summary.teamBWins}
                </span>
              </div>
            </div>

            <div className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-white/[0.06]" aria-hidden="true">
              <div
                className="h-full bg-sky-400 transition-all duration-300"
                style={{ width: `${summary.teamAPct}%` }}
              />
              <div
                className="h-full bg-lime-400 transition-all duration-300"
                style={{ width: `${summary.teamBPct}%` }}
              />
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
              <span>
                High total: <span className="font-mono text-sky-300 tabular-nums">{summary.teamAHigh}</span>
              </span>
              <span>
                High total: <span className="font-mono text-lime-300 tabular-nums">{summary.teamBHigh}</span>
              </span>
            </div>
          </div>

          {/* Encounter rows */}
          <ol className="divide-y divide-white/[0.07]">
            {visibleEncounters.map((enc) => {
              const teamAWon = enc.winner === 'teamA';
              const teamBWon = enc.winner === 'teamB';
              return (
                <li key={enc.id} className="py-3.5 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-slate-400">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-slate-300">{enc.series}</span>
                      {enc.isLiveArchive && (
                        <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-lime-400">
                          Archived Live
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3 w-3 text-slate-500" aria-hidden="true" />
                        {enc.dateLabel}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3 w-3 text-slate-500" aria-hidden="true" />
                        {enc.venue}
                      </span>
                    </div>
                  </div>

                  <div className="mt-2.5 grid grid-cols-1 items-center gap-2 sm:grid-cols-2">
                    <div
                      className={`flex items-baseline justify-between rounded-lg border px-3 py-2 ${
                        teamAWon
                          ? 'border-sky-400/35 bg-sky-400/[0.07]'
                          : 'border-white/[0.07] bg-[#070B14]'
                      }`}
                    >
                      <span className={`text-sm font-medium ${teamAWon ? 'text-white' : 'text-slate-300'}`}>
                        {enc.teamA}
                      </span>
                      <span className="font-mono text-sm font-semibold text-white tabular-nums">
                        {enc.teamAScore}{' '}
                        <span className="text-xs font-normal text-slate-400">({enc.teamAOvers})</span>
                      </span>
                    </div>

                    <div
                      className={`flex items-baseline justify-between rounded-lg border px-3 py-2 ${
                        teamBWon
                          ? 'border-lime-400/35 bg-lime-400/[0.07]'
                          : 'border-white/[0.07] bg-[#070B14]'
                      }`}
                    >
                      <span className={`text-sm font-medium ${teamBWon ? 'text-white' : 'text-slate-300'}`}>
                        {enc.teamB}
                      </span>
                      <span className="font-mono text-sm font-semibold text-white tabular-nums">
                        {enc.teamBScore}{' '}
                        <span className="text-xs font-normal text-slate-400">({enc.teamBOvers})</span>
                      </span>
                    </div>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span
                      className={`font-medium ${
                        teamAWon ? 'text-sky-300' : teamBWon ? 'text-lime-300' : 'text-slate-300'
                      }`}
                    >
                      {enc.resultText}
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-slate-400">
                      <Trophy className="h-3 w-3 text-amber-400" aria-hidden="true" />
                      <span>
                        POTM: <span className="text-slate-200">{enc.playerOfMatch}</span>{' '}
                        <span className="font-mono text-slate-400 tabular-nums">{enc.potmStat}</span>
                      </span>
                    </span>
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
