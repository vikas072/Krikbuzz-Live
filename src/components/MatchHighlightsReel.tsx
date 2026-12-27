import { useMemo } from 'react';
import { Flame, Sparkles, TrendingUp, Trophy, Zap } from 'lucide-react';
import type { BallRecord, MatchSnapshot, PlayerStats } from '../types/match.ts';

interface MatchHighlightsReelProps {
  snapshot: MatchSnapshot;
  balls: BallRecord[];
  onSelectPlayer?: (player: PlayerStats) => void;
}

interface HighlightCard {
  id: string;
  tag: string;
  title: string;
  detail: string;
  overLabel: string;
  tone: 'lime' | 'sky' | 'red' | 'amber';
}

const TONE_BORDER: Record<HighlightCard['tone'], string> = {
  lime: 'border-lime-400/30 bg-lime-400/[0.06]',
  sky: 'border-sky-400/30 bg-sky-400/[0.06]',
  red: 'border-red-400/30 bg-red-500/[0.08]',
  amber: 'border-amber-400/30 bg-amber-400/[0.06]',
};

const TONE_TEXT: Record<HighlightCard['tone'], string> = {
  lime: 'text-lime-300',
  sky: 'text-sky-300',
  red: 'text-red-300',
  amber: 'text-amber-300',
};

export function MatchHighlightsReel({
  snapshot,
  balls,
  onSelectPlayer,
}: MatchHighlightsReelProps) {
  const { match, innings, overTimeline, players } = snapshot;

  const topBatter = useMemo(
    () => [...players].sort((a, b) => b.runs - a.runs || b.strikeRate - a.strikeRate)[0] ?? null,
    [players],
  );

  const topBowler = useMemo(
    () =>
      [...players]
        .filter((p) => p.ballsBowled > 0)
        .sort((a, b) => b.wicketsTaken - a.wicketsTaken || a.runsConceded - b.runsConceded)[0] ?? null,
    [players],
  );

  const completedInnings = useMemo(
    () => innings.filter((i) => i.status === 'completed' && i.aiSummary),
    [innings],
  );

  const reel = useMemo<HighlightCard[]>(() => {
    const items: HighlightCard[] = [];

    // Biggest momentum swings from overTimeline
    const swings = [...overTimeline]
      .filter((pt) => Math.abs(pt.momentumDelta) >= 6)
      .sort((a, b) => Math.abs(b.momentumDelta) - Math.abs(a.momentumDelta))
      .slice(0, 3);

    for (const sw of swings) {
      const favTeam = sw.momentumDelta > 0 ? match.teamAShort : match.teamBShort;
      items.push({
        id: `swing-${sw.key}`,
        tag: 'Turning Point',
        title: `${favTeam} swung win odds by ${Math.abs(sw.momentumDelta)}%`,
        detail: `${sw.battingTeam} scored ${sw.runsInOver} runs (${sw.wicketsInOver} wkt) to reach ${sw.cumulativeRuns}/${sw.cumulativeWickets}.`,
        overLabel: `Inn ${sw.innings} · Ov ${sw.over}`,
        tone: sw.wicketsInOver > 0 ? 'red' : 'lime',
      });
    }

    // Highest-scoring overs
    const bigOvers = [...overTimeline]
      .filter((pt) => pt.runsInOver >= 14)
      .sort((a, b) => b.runsInOver - a.runsInOver)
      .slice(0, 2);

    for (const bo of bigOvers) {
      items.push({
        id: `big-${bo.key}`,
        tag: 'Big Over',
        title: `${bo.runsInOver}-run blitz by ${bo.battingTeam}`,
        detail: `Included ${bo.foursInOver} four${bo.foursInOver === 1 ? '' : 's'} and ${bo.sixesInOver} six${bo.sixesInOver === 1 ? '' : 'es'} in over ${bo.over}.`,
        overLabel: `Inn ${bo.innings} · Ov ${bo.over}`,
        tone: 'sky',
      });
    }

    // Recent high-impact ball moments (wickets & sixes) from live feed
    const keyBalls = balls
      .filter((b) => b.isWicket || b.eventType === 'six')
      .slice(0, 4);

    for (const b of keyBalls) {
      items.push({
        id: `ball-${b.seq}`,
        tag: b.isWicket ? 'Key Wicket' : 'Maximum Six',
        title: b.isWicket
          ? `${b.batter} dismissed by ${b.bowler}`
          : `${b.batter} clears the ropes off ${b.bowler}`,
        detail: b.commentary,
        overLabel: `Inn ${b.innings} · ${b.displayOver}`,
        tone: b.isWicket ? 'red' : 'amber',
      });
    }

    return items.slice(0, 8);
  }, [balls, match.teamAShort, match.teamBShort, overTimeline]);

  return (
    <section
      aria-label="AI match highlights reel"
      className="rounded-2xl border border-white/10 bg-[#0F1624] p-5"
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-display text-2xl font-bold tracking-wide text-white">
            <Sparkles className="h-5 w-5 text-lime-400" aria-hidden="true" />
            AI Match Highlights Reel
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Auto-curated turning points, milestone moments, and standout match performances
          </p>
        </div>
        <span className="font-mono text-xs text-slate-400 tabular-nums">
          {reel.length} moments
        </span>
      </div>

      {/* Standout performer strip */}
      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-white/[0.08] bg-[#070B14] p-3.5">
          <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-sky-300">
            <Flame className="h-3.5 w-3.5" aria-hidden="true" />
            Top Scorer
          </p>
          {topBatter && topBatter.runs > 0 ? (
            <div className="mt-1.5 flex items-baseline justify-between gap-2">
              {onSelectPlayer ? (
                <button
                  type="button"
                  onClick={() => onSelectPlayer(topBatter)}
                  className="truncate text-base font-semibold text-white underline-offset-4 hover:text-lime-300 hover:underline"
                >
                  {topBatter.name}
                </button>
              ) : (
                <span className="truncate text-base font-semibold text-white">{topBatter.name}</span>
              )}
              <span className="font-mono text-sm font-semibold text-lime-300 tabular-nums">
                {topBatter.runs} ({topBatter.ballsFaced})
              </span>
            </div>
          ) : (
            <p className="mt-1 text-xs text-slate-500">Awaiting first runs</p>
          )}
        </div>

        <div className="rounded-xl border border-white/[0.08] bg-[#070B14] p-3.5">
          <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-red-300">
            <Zap className="h-3.5 w-3.5" aria-hidden="true" />
            Strike Bowler
          </p>
          {topBowler ? (
            <div className="mt-1.5 flex items-baseline justify-between gap-2">
              {onSelectPlayer ? (
                <button
                  type="button"
                  onClick={() => onSelectPlayer(topBowler)}
                  className="truncate text-base font-semibold text-white underline-offset-4 hover:text-sky-300 hover:underline"
                >
                  {topBowler.name}
                </button>
              ) : (
                <span className="truncate text-base font-semibold text-white">{topBowler.name}</span>
              )}
              <span className="font-mono text-sm font-semibold text-sky-300 tabular-nums">
                {topBowler.wicketsTaken}/{topBowler.runsConceded} ({topBowler.oversBowled})
              </span>
            </div>
          ) : (
            <p className="mt-1 text-xs text-slate-500">Awaiting first spell</p>
          )}
        </div>
      </div>

      {/* Completed innings AI summaries */}
      {completedInnings.length > 0 && (
        <div className="mb-5 space-y-3">
          {completedInnings.map((inn) => (
            <div
              key={inn.number}
              className="rounded-xl border border-sky-400/25 bg-sky-500/10 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-300">
                  <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                  Innings {inn.number} Recap · {inn.battingTeam} {inn.runs}/{inn.wickets} ({inn.overs} ov)
                </span>
              </div>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-100">{inn.aiSummary}</p>
              {inn.aiHighlights.length > 0 && (
                <ul className="mt-2.5 space-y-1 text-xs text-slate-300">
                  {inn.aiHighlights.map((h, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="font-mono text-lime-400">{i + 1}.</span>
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Curated Moment Cards */}
      {reel.length === 0 ? (
        <div className="rounded-xl border border-white/5 bg-[#070B14] px-4 py-10 text-center text-sm text-slate-400">
          Highlights will auto-populate as boundaries, wickets, and momentum swings unfold.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {reel.map((card) => (
            <article
              key={card.id}
              className={`rounded-xl border p-3.5 ${TONE_BORDER[card.tone]}`}
            >
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className={`inline-flex items-center gap-1 font-semibold uppercase tracking-wider ${TONE_TEXT[card.tone]}`}>
                  <TrendingUp className="h-3 w-3" aria-hidden="true" />
                  {card.tag}
                </span>
                <span className="font-mono text-slate-400 tabular-nums">{card.overLabel}</span>
              </div>
              <h3 className="mt-1.5 text-sm font-semibold text-white">{card.title}</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-300">{card.detail}</p>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
