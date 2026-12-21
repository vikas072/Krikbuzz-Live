import { useMemo, useState } from 'react';
import { Calendar, MapPin, Trophy } from 'lucide-react';
import type { MatchSnapshot } from '../types/match.ts';

interface HeadToHeadHistoryProps {
  snapshot: MatchSnapshot;
}

interface PastEncounter {
  id: string;
  dateLabel: string;
  series: string;
  venue: string;
  teamAScore: string;
  teamAOvers: string;
  teamARuns: number;
  teamBScore: string;
  teamBOvers: string;
  teamBRuns: number;
  winner: 'teamA' | 'teamB';
  resultText: string;
  playerOfMatch: string;
  potmStat: string;
}

type HistoryFilter = 'all' | 'teamA' | 'teamB';

export function HeadToHeadHistory({ snapshot }: HeadToHeadHistoryProps) {
  const { match, players } = snapshot;
  const [filter, setFilter] = useState<HistoryFilter>('all');

  const encounters = useMemo<PastEncounter[]>(() => {
    const teamAPlayers = players.filter((p) => p.team === match.teamA).map((p) => p.name);
    const teamBPlayers = players.filter((p) => p.team === match.teamB).map((p) => p.name);

    const pickA = (idx: number, fallback: string) => teamAPlayers[idx] ?? fallback;
    const pickB = (idx: number, fallback: string) => teamBPlayers[idx] ?? fallback;

    return [
      {
        id: 'h2h-1',
        dateLabel: '18 Nov 2026',
        series: 'Bilateral T20 Series · Match 3',
        venue: 'M. Chinnaswamy Stadium, Bengaluru',
        teamAScore: '198/5',
        teamAOvers: '20.0',
        teamARuns: 198,
        teamBScore: '184/7',
        teamBOvers: '20.0',
        teamBRuns: 184,
        winner: 'teamA',
        resultText: `${match.teamA} won by 14 runs`,
        playerOfMatch: pickA(3, pickA(0, `${match.teamAShort} Batter`)),
        potmStat: '68 (34)',
      },
      {
        id: 'h2h-2',
        dateLabel: '15 Nov 2026',
        series: 'Bilateral T20 Series · Match 2',
        venue: 'Melbourne Cricket Ground, Melbourne',
        teamAScore: '176/8',
        teamAOvers: '20.0',
        teamARuns: 176,
        teamBScore: '179/4',
        teamBOvers: '19.1',
        teamBRuns: 179,
        winner: 'teamB',
        resultText: `${match.teamB} won by 6 wickets`,
        playerOfMatch: pickB(1, pickB(0, `${match.teamBShort} Batter`)),
        potmStat: '74* (45)',
      },
      {
        id: 'h2h-3',
        dateLabel: '12 Nov 2026',
        series: 'Bilateral T20 Series · Match 1',
        venue: 'Wankhede Stadium, Mumbai',
        teamAScore: '211/4',
        teamAOvers: '20.0',
        teamARuns: 211,
        teamBScore: '192/8',
        teamBOvers: '20.0',
        teamBRuns: 192,
        winner: 'teamA',
        resultText: `${match.teamA} won by 19 runs`,
        playerOfMatch: pickA(2, pickA(0, `${match.teamAShort} Captain`)),
        potmStat: '81 (47)',
      },
      {
        id: 'h2h-4',
        dateLabel: '04 Oct 2026',
        series: 'Champions Trophy Warm-Up',
        venue: 'Sydney Cricket Ground, Sydney',
        teamAScore: '169/9',
        teamAOvers: '20.0',
        teamARuns: 169,
        teamBScore: '171/5',
        teamBOvers: '18.4',
        teamBRuns: 171,
        winner: 'teamB',
        resultText: `${match.teamB} won by 5 wickets`,
        playerOfMatch: pickB(6, pickB(2, `${match.teamBShort} Pacer`)),
        potmStat: '3/26 (4.0)',
      },
      {
        id: 'h2h-5',
        dateLabel: '22 Sep 2026',
        series: 'Tri-Nation Final',
        venue: 'Narendra Modi Stadium, Ahmedabad',
        teamAScore: '186/6',
        teamAOvers: '19.3',
        teamARuns: 186,
        teamBScore: '182/7',
        teamBOvers: '20.0',
        teamBRuns: 182,
        winner: 'teamA',
        resultText: `${match.teamA} won by 4 wickets`,
        playerOfMatch: pickA(6, pickA(1, `${match.teamAShort} Bowler`)),
        potmStat: '3/29 (4.0)',
      },
    ];
  }, [match.teamA, match.teamAShort, match.teamB, match.teamBShort, players]);

  const summary = useMemo(() => {
    const teamAWins = encounters.filter((e) => e.winner === 'teamA').length;
    const teamBWins = encounters.filter((e) => e.winner === 'teamB').length;
    const total = encounters.length;
    const teamAHigh = Math.max(...encounters.map((e) => e.teamARuns));
    const teamBHigh = Math.max(...encounters.map((e) => e.teamBRuns));
    const teamAPct = total > 0 ? Math.round((teamAWins / total) * 100) : 50;
    const teamBPct = 100 - teamAPct;
    return { teamAWins, teamBWins, total, teamAHigh, teamBHigh, teamAPct, teamBPct };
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
            Last {summary.total} T20 encounters between {match.teamA} and {match.teamB}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter past encounters">
          {[
            { key: 'all' as const, label: `All (${summary.total})`, activeClass: 'border-white/30 bg-white/10 text-white' },
            { key: 'teamA' as const, label: `${match.teamAShort} Wins (${summary.teamAWins})`, activeClass: 'border-sky-400 bg-sky-400/15 text-sky-200' },
            { key: 'teamB' as const, label: `${match.teamBShort} Wins (${summary.teamBWins})`, activeClass: 'border-lime-400 bg-lime-400/15 text-lime-200' },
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
        </div>
      </div>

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
            {summary.total} Played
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
          return (
            <li key={enc.id} className="py-3.5 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-slate-400">
                <span className="font-medium text-slate-300">{enc.series}</span>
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
                    {match.teamA}
                  </span>
                  <span className="font-mono text-sm font-semibold text-white tabular-nums">
                    {enc.teamAScore}{' '}
                    <span className="text-xs font-normal text-slate-400">({enc.teamAOvers})</span>
                  </span>
                </div>

                <div
                  className={`flex items-baseline justify-between rounded-lg border px-3 py-2 ${
                    !teamAWon
                      ? 'border-lime-400/35 bg-lime-400/[0.07]'
                      : 'border-white/[0.07] bg-[#070B14]'
                  }`}
                >
                  <span className={`text-sm font-medium ${!teamAWon ? 'text-white' : 'text-slate-300'}`}>
                    {match.teamB}
                  </span>
                  <span className="font-mono text-sm font-semibold text-white tabular-nums">
                    {enc.teamBScore}{' '}
                    <span className="text-xs font-normal text-slate-400">({enc.teamBOvers})</span>
                  </span>
                </div>
              </div>

              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className={`font-medium ${teamAWon ? 'text-sky-300' : 'text-lime-300'}`}>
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
    </section>
  );
}
