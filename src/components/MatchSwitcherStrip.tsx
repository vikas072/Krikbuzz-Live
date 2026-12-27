import { CalendarClock, MapPin, Radio } from 'lucide-react';
import type { MatchListItem } from '../types/match.ts';

interface MatchSwitcherStripProps {
  matches: MatchListItem[];
  activeMatchId: string;
  onSelectMatch: (matchId: string) => void;
  loading?: boolean;
}

function getShortCity(venue: string): string {
  const parts = venue.split(',');
  return parts[parts.length - 1]?.trim() || venue;
}

function getStatusMeta(status: string): { label: string; badgeClass: string; isLive: boolean } {
  const normalized = status.toLowerCase();
  if (normalized === 'live') {
    return {
      label: 'Live',
      badgeClass: 'text-lime-400',
      isLive: true,
    };
  }
  if (normalized === 'innings_break' || normalized === 'break') {
    return {
      label: 'Break',
      badgeClass: 'text-amber-300',
      isLive: false,
    };
  }
  if (normalized === 'completed' || normalized === 'finished') {
    return {
      label: 'Final',
      badgeClass: 'text-slate-400',
      isLive: false,
    };
  }
  return {
    label: 'Upcoming',
    badgeClass: 'text-sky-300',
    isLive: false,
  };
}

export function MatchSwitcherStrip({
  matches,
  activeMatchId,
  onSelectMatch,
  loading = false,
}: MatchSwitcherStripProps) {
  if (loading && matches.length === 0) {
    return (
      <div className="mb-4 flex gap-3 overflow-x-auto pb-1" aria-busy="true" aria-label="Loading matches">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="h-[74px] w-[260px] shrink-0 animate-pulse rounded-xl border border-white/5 bg-[#0F1624]"
          />
        ))}
      </div>
    );
  }

  if (matches.length === 0) return null;

  return (
    <section aria-label="Match fixture switcher" className="mb-4">
      <div
        role="tablist"
        aria-label="Matches"
        className="flex snap-x snap-mandatory items-stretch gap-2.5 overflow-x-auto pb-1.5"
      >
        {matches.map((item) => {
          const active = item.id === activeMatchId;
          const status = getStatusMeta(item.status);
          const hasScore = Boolean(item.score && (item.score.legalBalls > 0 || item.score.runs > 0 || item.score.wickets > 0));
          const battingShort =
            item.score?.battingTeam === item.teamB ? item.teamBShort : item.teamAShort;

          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onSelectMatch(item.id)}
              className={`group flex min-h-[72px] min-w-[238px] shrink-0 snap-start flex-col justify-between rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                active
                  ? 'border-lime-400/60 bg-lime-400/[0.08]'
                  : 'border-white/10 bg-[#0F1624] hover:border-white/25 hover:bg-[#131C2E]'
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <span className="font-display text-base font-bold tracking-wide text-white whitespace-nowrap">
                  {item.teamAShort} <span className="text-slate-500 font-normal text-xs">vs</span>{' '}
                  {item.teamBShort}
                </span>
                <span
                  className={`inline-flex items-center gap-1 text-[11px] font-semibold whitespace-nowrap ${status.badgeClass}`}
                >
                  {status.isLive ? (
                    <>
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-lime-400" aria-hidden="true" />
                      <Radio className="h-3 w-3" aria-hidden="true" />
                    </>
                  ) : (
                    <CalendarClock className="h-3 w-3 opacity-80" aria-hidden="true" />
                  )}
                  {status.label}
                </span>
              </div>

              <div className="mt-1.5 flex items-baseline justify-between gap-3">
                {hasScore && item.score ? (
                  <span className="font-mono text-sm font-semibold tabular-nums text-white whitespace-nowrap">
                    {battingShort} {item.score.runs}/{item.score.wickets}{' '}
                    <span className="text-[11px] font-normal text-slate-400">
                      ({item.score.overs})
                    </span>
                  </span>
                ) : (
                  <span className="text-xs font-medium text-sky-300 whitespace-nowrap">
                    {item.format} · Toss pending
                  </span>
                )}

                <span className="inline-flex max-w-[105px] items-center gap-1 truncate text-[11px] text-slate-400">
                  <MapPin className="h-3 w-3 shrink-0 opacity-70" aria-hidden="true" />
                  <span className="truncate">{getShortCity(item.venue)}</span>
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
