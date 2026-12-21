import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Flag, Radio } from 'lucide-react';
import type { MatchSnapshot, OverMomentumPoint } from '../types/match.ts';

interface MatchTimelineSliderProps {
  snapshot: MatchSnapshot;
}

interface TimelineMilestone {
  index: number;
  point: OverMomentumPoint;
  tags: string[];
  tone: 'amber' | 'red' | 'sky' | 'lime';
}

function buildMilestones(timeline: OverMomentumPoint[]): TimelineMilestone[] {
  const results: TimelineMilestone[] = [];
  let prevInnings: number | null = null;
  let prevRuns = 0;

  for (let i = 0; i < timeline.length; i++) {
    const pt = timeline[i];
    const tags: string[] = [];
    let tone: TimelineMilestone['tone'] = 'sky';

    const baselineRuns =
      prevInnings === null || pt.innings !== prevInnings
        ? Math.max(0, pt.cumulativeRuns - pt.runsInOver)
        : prevRuns;

    const prevFifty = Math.floor(baselineRuns / 50);
    const currFifty = Math.floor(pt.cumulativeRuns / 50);
    if (currFifty > prevFifty && pt.cumulativeRuns >= 50) {
      tags.push(`Team ${currFifty * 50}`);
      tone = 'amber';
    }

    if (pt.over === 6 && pt.legalBalls >= 36) {
      tags.push('Powerplay End');
    }

    if (pt.wicketsInOver >= 2) {
      tags.push(`${pt.wicketsInOver} Wickets`);
      tone = 'red';
    }

    if (pt.runsInOver >= 15) {
      tags.push(`Big Over (${pt.runsInOver})`);
      if (tone !== 'red') tone = 'lime';
    }

    if (Math.abs(pt.momentumDelta) >= 8) {
      tags.push(`Swing ${pt.momentumDelta > 0 ? `+${pt.momentumDelta}%` : `${pt.momentumDelta}%`}`);
    }

    const nextPt = timeline[i + 1];
    if (nextPt && nextPt.innings !== pt.innings) {
      tags.push(`Inn ${pt.innings} End`);
      tone = 'amber';
    }

    if (tags.length > 0) {
      results.push({ index: i, point: pt, tags, tone });
    }

    prevInnings = pt.innings;
    prevRuns = pt.cumulativeRuns;
  }

  return results;
}

const TONE_CLASSES: Record<TimelineMilestone['tone'], string> = {
  amber: 'border-amber-400/35 bg-amber-400/10 text-amber-200 hover:bg-amber-400/20',
  red: 'border-red-400/40 bg-red-500/15 text-red-200 hover:bg-red-500/25',
  sky: 'border-sky-400/35 bg-sky-400/10 text-sky-200 hover:bg-sky-400/20',
  lime: 'border-lime-400/35 bg-lime-400/10 text-lime-200 hover:bg-lime-400/20',
};

export function MatchTimelineSlider({ snapshot }: MatchTimelineSliderProps) {
  const { match, overTimeline } = snapshot;
  // null means pinned to the live (latest) over
  const [pinnedIndex, setPinnedIndex] = useState<number | null>(null);

  const milestones = useMemo(() => buildMilestones(overTimeline), [overTimeline]);
  const milestoneByIndex = useMemo(() => {
    const map = new Map<number, TimelineMilestone>();
    for (const m of milestones) map.set(m.index, m);
    return map;
  }, [milestones]);

  if (overTimeline.length === 0) {
    return null;
  }

  const maxIndex = overTimeline.length - 1;
  const activeIndex = pinnedIndex === null ? maxIndex : Math.min(pinnedIndex, maxIndex);
  const isFollowingLive = pinnedIndex === null || activeIndex === maxIndex;
  const activePoint = overTimeline[activeIndex];
  const activeMilestone = milestoneByIndex.get(activeIndex);
  const maxOverRuns = Math.max(12, ...overTimeline.map((pt) => pt.runsInOver));

  const swingLabel =
    activePoint.momentumDelta > 0
      ? `+${activePoint.momentumDelta}% ${match.teamAShort}`
      : activePoint.momentumDelta < 0
        ? `${activePoint.momentumDelta}% ${match.teamAShort}`
        : 'Level';

  const handleScrub = (nextIdx: number) => {
    const clamped = Math.max(0, Math.min(maxIndex, nextIdx));
    setPinnedIndex(clamped === maxIndex ? null : clamped);
  };

  return (
    <section
      aria-label="Interactive match timeline slider"
      className="rounded-2xl border border-white/10 bg-[#0F1624] p-5"
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-wide text-white">
            Match Timeline Scrubber
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Scrub through every over to replay scores, win swings, and key milestones
          </p>
        </div>

        <button
          type="button"
          onClick={() => setPinnedIndex(null)}
          className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
            isFollowingLive
              ? 'border-lime-400/40 bg-lime-400/15 text-lime-200'
              : 'border-white/15 bg-white/5 text-slate-200 hover:border-lime-400/40 hover:text-white'
          }`}
        >
          <Radio className="h-3.5 w-3.5" aria-hidden="true" />
          {isFollowingLive ? 'Live Over' : 'Jump to Live'}
        </button>
      </div>

      {/* Selected over readout card */}
      <div className="rounded-xl border border-white/[0.08] bg-[#070B14] p-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span className="font-semibold text-white">
                Innings {activePoint.innings} · Over {activePoint.over}
              </span>
              <span aria-hidden="true">·</span>
              <span>{activePoint.battingTeam}</span>
              {!isFollowingLive && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-300">Historical snapshot</span>
                </>
              )}
            </div>
            <div className="mt-1 flex items-baseline gap-2.5">
              <span className="font-display text-4xl font-bold leading-none text-white tabular-nums">
                {activePoint.cumulativeRuns}
                <span className="text-lime-400">/{activePoint.cumulativeWickets}</span>
              </span>
              <span className="font-mono text-sm text-slate-400 tabular-nums">
                ({activePoint.overs} ov)
              </span>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-3 text-center">
            <div>
              <p className="text-[10px] uppercase tracking-wider text-slate-500">Runs</p>
              <p className="font-mono text-base font-semibold text-white tabular-nums">
                {activePoint.runsInOver}
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider text-slate-500">Wkts</p>
              <p
                className={`font-mono text-base font-semibold tabular-nums ${
                  activePoint.wicketsInOver > 0 ? 'text-red-400' : 'text-slate-300'
                }`}
              >
                {activePoint.wicketsInOver}
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider text-slate-500">4s / 6s</p>
              <p className="font-mono text-base font-semibold text-sky-300 tabular-nums">
                {activePoint.foursInOver}/{activePoint.sixesInOver}
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider text-slate-500">Swing</p>
              <p className="font-mono text-xs font-semibold text-lime-300 tabular-nums pt-1">
                {swingLabel}
              </p>
            </div>
          </div>
        </div>

        {/* Win Probability bar at scrubbed over */}
        <div className="mt-3.5">
          <div className="mb-1 flex items-center justify-between text-[11px] font-medium">
            <span className="text-sky-300 tabular-nums">
              {match.teamAShort} {activePoint.teamAWinProb}%
            </span>
            <span className="text-lime-300 tabular-nums">
              {match.teamBShort} {activePoint.teamBWinProb}%
            </span>
          </div>
          <div className="flex h-2 overflow-hidden rounded-full bg-white/[0.06]" aria-hidden="true">
            <div
              className="h-full bg-sky-400 transition-all duration-200"
              style={{ width: `${activePoint.teamAWinProb}%` }}
            />
            <div
              className="h-full bg-lime-400 transition-all duration-200"
              style={{ width: `${activePoint.teamBWinProb}%` }}
            />
          </div>
        </div>

        {activeMilestone && (
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-white/[0.07] pt-2.5 text-xs">
            <Flag className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
            <span className="font-medium text-amber-200">
              {activeMilestone.tags.join(' · ')}
            </span>
          </div>
        )}
      </div>

      {/* Mini visual over bar rail + range slider */}
      <div className="mt-4">
        <div
          className="mb-2 flex h-12 items-end gap-1 px-0.5"
          aria-hidden="true"
        >
          {overTimeline.map((pt, idx) => {
            const heightPct = Math.max(12, Math.round((pt.runsInOver / maxOverRuns) * 100));
            const selected = idx === activeIndex;
            const hasWicket = pt.wicketsInOver > 0;
            const isPast = idx < activeIndex;
            return (
              <button
                key={pt.key}
                type="button"
                tabIndex={-1}
                onClick={() => handleScrub(idx)}
                title={`Inn ${pt.innings} Ov ${pt.over}: ${pt.runsInOver} runs, ${pt.wicketsInOver} wkt`}
                className="group flex h-full flex-1 items-end focus:outline-none"
              >
                <div
                  className={`w-full rounded-t-sm transition-all duration-150 ${
                    selected
                      ? 'bg-lime-400'
                      : hasWicket
                        ? isPast
                          ? 'bg-red-500/80'
                          : 'bg-red-500/40'
                        : isPast
                          ? 'bg-sky-400/70'
                          : 'bg-white/15'
                  }`}
                  style={{ height: `${heightPct}%` }}
                />
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => handleScrub(activeIndex - 1)}
            disabled={activeIndex <= 0}
            aria-label="Previous over"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-[#070B14] text-slate-300 transition-colors hover:border-white/25 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>

          <input
            type="range"
            min={0}
            max={maxIndex}
            step={1}
            value={activeIndex}
            onChange={(e) => handleScrub(Number(e.target.value))}
            aria-label="Scrub match overs"
            aria-valuetext={`Innings ${activePoint.innings} over ${activePoint.over}: ${activePoint.cumulativeRuns} for ${activePoint.cumulativeWickets}`}
            className="h-2 w-full cursor-pointer appearance-none rounded-full bg-white/10 accent-lime-400"
          />

          <button
            type="button"
            onClick={() => handleScrub(activeIndex + 1)}
            disabled={activeIndex >= maxIndex}
            aria-label="Next over"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-[#070B14] text-slate-300 transition-colors hover:border-white/25 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-1.5 flex items-center justify-between px-12 font-mono text-[10px] text-slate-500 tabular-nums">
          <span>
            Inn {overTimeline[0].innings} · Ov {overTimeline[0].over}
          </span>
          <span>
            Over {activeIndex + 1} of {overTimeline.length}
          </span>
          <span>
            Inn {overTimeline[maxIndex].innings} · Ov {overTimeline[maxIndex].over}
          </span>
        </div>
      </div>

      {/* Clickable milestone shortcuts */}
      {milestones.length > 0 && (
        <div className="mt-4 border-t border-white/[0.07] pt-3.5">
          <p className="mb-2 text-[11px] font-medium uppercase tracking-wider text-slate-400">
            Jump to Milestone
          </p>
          <div className="flex flex-wrap gap-1.5">
            {milestones.slice(-10).map((m) => {
              const isSelected = m.index === activeIndex;
              return (
                <button
                  key={`${m.point.key}-ms`}
                  type="button"
                  onClick={() => handleScrub(m.index)}
                  className={`inline-flex min-h-[30px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    isSelected
                      ? 'border-white bg-white/15 text-white'
                      : TONE_CLASSES[m.tone]
                  }`}
                >
                  <span className="font-mono text-[10px] opacity-80 tabular-nums">
                    I{m.point.innings}·{m.point.over}
                  </span>
                  <span>{m.tags[0]}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
