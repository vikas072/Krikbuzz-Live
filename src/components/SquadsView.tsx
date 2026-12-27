import { useMemo, useState } from 'react';
import { ChevronRight, GitCompareArrows, Shield, Users } from 'lucide-react';
import { getPlayerCareerProfile } from '../data/playerProfiles.ts';
import type { MatchSnapshot, PlayerStats } from '../types/match.ts';

interface SquadsViewProps {
  snapshot: MatchSnapshot;
  onSelectPlayer?: (player: PlayerStats) => void;
  onOpenCompare?: () => void;
}

type RoleFilter = 'ALL' | 'BAT' | 'WK' | 'ALLR' | 'BOWL';

function formatRoleLabel(shortRole: string): string {
  switch (shortRole.toUpperCase()) {
    case 'WK':
      return 'Wicketkeeper-Batter';
    case 'ALL':
      return 'All-Rounder';
    case 'BOWL':
      return 'Bowler';
    default:
      return 'Batter';
  }
}

function getRoleAccent(shortRole: string): string {
  switch (shortRole.toUpperCase()) {
    case 'WK':
      return 'text-amber-300';
    case 'ALL':
      return 'text-lime-300';
    case 'BOWL':
      return 'text-sky-300';
    default:
      return 'text-slate-200';
  }
}

export function SquadsView({ snapshot, onSelectPlayer, onOpenCompare }: SquadsViewProps) {
  const { match, players } = snapshot;
  const [selectedTeam, setSelectedTeam] = useState<'both' | 'teamA' | 'teamB'>('both');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('ALL');

  const teamGroups = useMemo(() => {
    const matchesRole = (p: PlayerStats) => {
      if (roleFilter === 'ALL') return true;
      if (roleFilter === 'ALLR') return p.shortRole.toUpperCase() === 'ALL';
      return p.shortRole.toUpperCase() === roleFilter;
    };

    const teamAPlayers = players.filter((p) => p.team === match.teamA && matchesRole(p));
    const teamBPlayers = players.filter((p) => p.team === match.teamB && matchesRole(p));

    const allGroups = [
      {
        key: 'teamA' as const,
        name: match.teamA,
        short: match.teamAShort,
        accent: 'text-sky-300',
        border: 'border-sky-400/25',
        roster: teamAPlayers,
      },
      {
        key: 'teamB' as const,
        name: match.teamB,
        short: match.teamBShort,
        accent: 'text-lime-300',
        border: 'border-lime-400/25',
        roster: teamBPlayers,
      },
    ];

    if (selectedTeam === 'both') return allGroups;
    return allGroups.filter((g) => g.key === selectedTeam);
  }, [match.teamA, match.teamAShort, match.teamB, match.teamBShort, players, roleFilter, selectedTeam]);

  return (
    <section
      aria-label="Full match squads"
      className="rounded-2xl border border-white/10 bg-[#0F1624] p-5"
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-display text-2xl font-bold tracking-wide text-white">
            <Users className="h-5 w-5 text-sky-400" aria-hidden="true" />
            Playing Squads
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Full roster roles, batting styles, and bowling types · Select any player for career stats
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter squad by team">
          {onOpenCompare && (
            <button
              type="button"
              onClick={onOpenCompare}
              className="mr-1 inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-lime-400/45 bg-lime-400/12 px-3 py-1 text-xs font-semibold text-lime-300 transition-colors hover:bg-lime-400/20 whitespace-nowrap"
            >
              <GitCompareArrows className="h-3.5 w-3.5" aria-hidden="true" />
              Compare Players
            </button>
          )}
          {[
            { key: 'both' as const, label: 'Both Teams', activeClass: 'border-white/30 bg-white/10 text-white' },
            { key: 'teamA' as const, label: match.teamAShort, activeClass: 'border-sky-400 bg-sky-400/15 text-sky-200' },
            { key: 'teamB' as const, label: match.teamBShort, activeClass: 'border-lime-400 bg-lime-400/15 text-lime-200' },
          ].map((btn) => {
            const active = selectedTeam === btn.key;
            return (
              <button
                key={btn.key}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedTeam(btn.key)}
                className={`min-h-[34px] rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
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

      {/* Role Filter Row */}
      <div
        role="group"
        aria-label="Filter squad by role"
        className="mb-4 flex flex-wrap items-center gap-1.5 border-b border-white/[0.07] pb-3.5"
      >
        {[
          { key: 'ALL' as const, label: 'All Roles' },
          { key: 'BAT' as const, label: 'Batters' },
          { key: 'WK' as const, label: 'Keepers' },
          { key: 'ALLR' as const, label: 'All-Rounders' },
          { key: 'BOWL' as const, label: 'Bowlers' },
        ].map((rf) => {
          const active = roleFilter === rf.key;
          return (
            <button
              key={rf.key}
              type="button"
              aria-pressed={active}
              onClick={() => setRoleFilter(rf.key)}
              className={`min-h-[32px] rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'border-lime-400 bg-lime-400/15 text-white'
                  : 'border-white/10 bg-[#070B14] text-slate-400 hover:text-white'
              }`}
            >
              {rf.label}
            </button>
          );
        })}
      </div>

      <div className={`grid grid-cols-1 gap-4 ${teamGroups.length === 2 ? 'xl:grid-cols-2' : ''}`}>
        {teamGroups.map((group) => (
          <div
            key={group.key}
            className={`rounded-xl border ${group.border} bg-[#070B14] p-4`}
          >
            <div className="mb-3 flex items-center justify-between gap-2 border-b border-white/[0.07] pb-2.5">
              <div className="flex items-center gap-2">
                <Shield className={`h-4 w-4 ${group.accent}`} aria-hidden="true" />
                <h3 className="font-display text-xl font-bold tracking-wide text-white">
                  {group.name}
                </h3>
              </div>
              <span className="font-mono text-xs text-slate-400 tabular-nums">
                {group.roster.length} players
              </span>
            </div>

            {group.roster.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                No players match this role filter.
              </p>
            ) : (
              <ul className="divide-y divide-white/[0.06]">
                {group.roster.map((player) => {
                  const profile = getPlayerCareerProfile(
                    player.name,
                    player.team,
                    player.shortRole,
                  );
                  const liveLine = [
                    player.ballsFaced > 0 || player.runs > 0
                      ? `${player.runs}(${player.ballsFaced})`
                      : null,
                    player.ballsBowled > 0
                      ? `${player.wicketsTaken}/${player.runsConceded}`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' · ');

                  return (
                    <li key={player.id}>
                      <button
                        type="button"
                        onClick={() => onSelectPlayer?.(player)}
                        className="group flex w-full items-center justify-between gap-3 py-2.5 text-left transition-colors hover:bg-white/[0.03] rounded-lg px-1.5 -mx-1.5"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-baseline gap-x-2">
                            <span className="text-sm font-semibold text-white group-hover:text-lime-300">
                              {profile.fullName}
                            </span>
                            <span className={`text-[11px] font-medium ${getRoleAccent(player.shortRole)}`}>
                              {formatRoleLabel(player.shortRole)}
                            </span>
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400">
                            <span>{profile.battingStyle}</span>
                            {profile.bowlingStyle !== '—' && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{profile.bowlingStyle}</span>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          {liveLine && (
                            <span className="font-mono text-xs text-slate-300 tabular-nums">
                              {liveLine}
                            </span>
                          )}
                          <ChevronRight className="h-4 w-4 text-slate-600 transition-transform group-hover:translate-x-0.5 group-hover:text-lime-300" aria-hidden="true" />
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
