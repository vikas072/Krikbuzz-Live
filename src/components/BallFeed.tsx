import { useMemo, useState } from 'react';
import { AudioLines } from 'lucide-react';
import type { BallRecord } from '../types/match.ts';

interface BallFeedProps {
  balls: BallRecord[];
  replayedCount: number;
  voiceEnabled?: boolean;
  voiceSupported?: boolean;
  onToggleVoice?: () => void;
}

type FeedFilter = 'all' | 'boundaries' | 'wickets' | 'milestones';

function getMarker(ball: BallRecord): { label: string; className: string } {
  if (ball.isWicket) return { label: 'W', className: 'bg-red-500 text-white' };
  if (ball.eventType === 'six') return { label: '6', className: 'bg-sky-400 text-[#070B14]' };
  if (ball.eventType === 'four') return { label: '4', className: 'bg-lime-400 text-[#070B14]' };
  if (ball.extraType === 'wide') return { label: 'WD', className: 'bg-amber-400/20 text-amber-200 border border-amber-400/35' };
  if (ball.extraType === 'noball') return { label: 'NB', className: 'bg-amber-400/20 text-amber-200 border border-amber-400/35' };
  if (ball.extraType === 'bye') return { label: `${ball.totalRuns}B`, className: 'bg-white/10 text-slate-200' };
  if (ball.extraType === 'legbye') return { label: `${ball.totalRuns}L`, className: 'bg-white/10 text-slate-200' };
  if (ball.totalRuns === 0) return { label: '0', className: 'bg-white/5 text-slate-400 border border-white/10' };
  return { label: String(ball.totalRuns), className: 'bg-white/10 text-white' };
}

function computeMilestones(balls: BallRecord[]): Map<number, string[]> {
  const milestones = new Map<number, string[]>();
  const ascending = [...balls].sort((a, b) => a.seq - b.seq);

  let prevInnings: number | null = null;
  let prevRuns = 0;

  for (let i = 0; i < ascending.length; i++) {
    const ball = ascending[i];
    const tags: string[] = [];
    const isNewInnings = prevInnings !== null && ball.innings !== prevInnings;
    const baselineRuns = isNewInnings || prevInnings === null ? Math.max(0, ball.score.runs - ball.totalRuns) : prevRuns;

    // Team 50-run score landmarks (50, 100, 150, 200...)
    const prevFifty = Math.floor(baselineRuns / 50);
    const currFifty = Math.floor(ball.score.runs / 50);
    if (currFifty > prevFifty && ball.score.runs >= 50) {
      tags.push(`Team ${currFifty * 50}`);
    }

    // Phase landmarks on legal deliveries
    if (ball.isLegal) {
      if (ball.score.legalBalls === 36) tags.push('Powerplay End (6.0 ov)');
      else if (ball.score.legalBalls === 60) tags.push('Halfway Mark (10.0 ov)');
      else if (ball.score.legalBalls === 90) tags.push('Death Overs (15.0 ov)');
    }

    // Innings end landmark (all out, full overs, or next ball starts new innings)
    const nextBall = ascending[i + 1];
    if (
      ball.score.wickets >= 10 ||
      (ball.isLegal && ball.score.legalBalls >= 120) ||
      (nextBall && nextBall.innings !== ball.innings)
    ) {
      tags.push(`Innings ${ball.innings} Complete`);
    }

    if (tags.length > 0) {
      milestones.set(ball.seq, tags);
    }

    prevInnings = ball.innings;
    prevRuns = ball.score.runs;
  }

  return milestones;
}

const FILTER_OPTIONS: Array<{
  key: FeedFilter;
  label: string;
  activeClass: string;
}> = [
  { key: 'all', label: 'All', activeClass: 'border-lime-400 bg-lime-400/15 text-white' },
  { key: 'boundaries', label: 'Boundaries', activeClass: 'border-sky-400 bg-sky-400/15 text-sky-200' },
  { key: 'wickets', label: 'Wickets', activeClass: 'border-red-400 bg-red-500/20 text-red-200' },
  { key: 'milestones', label: 'Milestones', activeClass: 'border-amber-400 bg-amber-400/15 text-amber-200' },
];

export function BallFeed({
  balls,
  replayedCount,
  voiceEnabled = false,
  voiceSupported = false,
  onToggleVoice,
}: BallFeedProps) {
  const [activeFilter, setActiveFilter] = useState<FeedFilter>('all');

  const milestoneMap = useMemo(() => computeMilestones(balls), [balls]);

  const counts = useMemo(() => {
    let boundaries = 0;
    let wickets = 0;
    for (const ball of balls) {
      if (ball.eventType === 'four' || ball.eventType === 'six') boundaries += 1;
      if (ball.isWicket) wickets += 1;
    }
    return {
      all: balls.length,
      boundaries,
      wickets,
      milestones: milestoneMap.size,
    };
  }, [balls, milestoneMap]);

  const filteredBalls = useMemo(() => {
    switch (activeFilter) {
      case 'boundaries':
        return balls.filter((b) => b.eventType === 'four' || b.eventType === 'six');
      case 'wickets':
        return balls.filter((b) => b.isWicket);
      case 'milestones':
        return balls.filter((b) => milestoneMap.has(b.seq));
      default:
        return balls;
    }
  }, [activeFilter, balls, milestoneMap]);

  return (
    <section
      aria-label="Ball-by-ball commentary feed"
      className="rounded-2xl border border-white/10 bg-[#0F1624] p-5"
    >
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-wide text-white">
            Ball-by-Ball Commentary
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Instant sequenced feed · Filter the latest {balls.length} deliveries
          </p>
        </div>
        <div className="flex items-center gap-2">
          {voiceSupported && onToggleVoice && (
            <button
              type="button"
              onClick={onToggleVoice}
              aria-pressed={voiceEnabled}
              title={voiceEnabled ? 'Stop spoken commentary' : 'Listen to spoken commentary'}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                voiceEnabled
                  ? 'border-sky-400/50 bg-sky-400/15 text-sky-200'
                  : 'border-white/10 bg-[#070B14] text-slate-400 hover:border-white/20 hover:text-white'
              }`}
            >
              <AudioLines className="h-3.5 w-3.5" aria-hidden="true" />
              {voiceEnabled ? 'Voice On' : 'Voice'}
            </button>
          )}
          {replayedCount > 0 && (
            <span className="font-mono text-xs text-sky-300 tabular-nums">
              {replayedCount} replayed
            </span>
          )}
        </div>
      </div>

      {/* Filter Bar */}
      <div
        role="group"
        aria-label="Filter ball feed"
        className="mb-4 flex flex-wrap items-center gap-2 border-b border-white/[0.07] pb-3.5"
      >
        {FILTER_OPTIONS.map((option) => {
          const isActive = activeFilter === option.key;
          const count = counts[option.key];
          return (
            <button
              key={option.key}
              type="button"
              aria-pressed={isActive}
              onClick={() => setActiveFilter(option.key)}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                isActive
                  ? option.activeClass
                  : 'border-white/10 bg-[#070B14] text-slate-400 hover:border-white/20 hover:text-white'
              }`}
            >
              <span>{option.label}</span>
              <span
                className={`font-mono text-[11px] tabular-nums ${
                  isActive ? 'opacity-90' : 'text-slate-500'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {balls.length === 0 ? (
        <div className="rounded-xl border border-white/5 bg-[#070B14] px-4 py-10 text-center text-sm text-slate-400">
          Waiting for the next delivery from the live simulator...
        </div>
      ) : filteredBalls.length === 0 ? (
        <div className="rounded-xl border border-white/5 bg-[#070B14] px-4 py-8 text-center">
          <p className="text-sm text-slate-300">
            No {activeFilter} recorded in the latest {balls.length} deliveries yet.
          </p>
          <button
            type="button"
            onClick={() => setActiveFilter('all')}
            className="mt-3 inline-flex min-h-[34px] items-center rounded-lg border border-white/15 bg-white/5 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/10"
          >
            Show all deliveries
          </button>
        </div>
      ) : (
        <ol className="divide-y divide-white/[0.07]">
          {filteredBalls.slice(0, 24).map((ball, index) => {
            const marker = getMarker(ball);
            const tags = milestoneMap.get(ball.seq);
            return (
              <li
                key={ball.seq}
                className={`flex items-start gap-3.5 py-3.5 first:pt-1 last:pb-1 ${
                  index === 0 && activeFilter === 'all' ? 'animate-ball-arrive' : ''
                }`}
              >
                <div className="flex w-11 shrink-0 flex-col items-center gap-1 pt-0.5">
                  <span className="font-mono text-xs font-medium text-slate-300 tabular-nums">
                    {ball.displayOver}
                  </span>
                  <span
                    className={`inline-flex h-7 min-w-[28px] items-center justify-center rounded-md px-1 font-mono text-xs font-bold tabular-nums ${marker.className}`}
                  >
                    {marker.label}
                  </span>
                </div>

                <div className="min-w-0 flex-1">
                  {tags && tags.length > 0 && (
                    <div className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] font-semibold tracking-wide text-amber-300 uppercase">
                      {tags.map((tag) => (
                        <span key={tag}>{tag}</span>
                      ))}
                    </div>
                  )}
                  <p className="text-sm leading-relaxed text-slate-100">{ball.commentary}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400">
                    <span>
                      {ball.bowler} to {ball.batter}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {ball.score.runs}/{ball.score.wickets}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-slate-500 tabular-nums">#{ball.seq}</span>
                    {ball.commentarySource === 'ai' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-sky-400">AI</span>
                      </>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
