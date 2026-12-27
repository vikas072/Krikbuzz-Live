import { Bell, BellOff, Share2, Wifi, WifiOff } from 'lucide-react';
import { VenueWeatherWidget } from './VenueWeatherWidget.tsx';
import type { BallRecord, MatchSnapshot, PlayerStats } from '../types/match.ts';
import type { ConnectionState } from '../hooks/useMatchLive.ts';

const STADIUM_IMAGE = '/src/assets/images/stadium_hero_night_1797867771521.jpg';
const IND_CREST = '/src/assets/images/team_ind_crest_1797867772445.jpg';
const AUS_CREST = '/src/assets/images/team_aus_crest_1797867769584.jpg';

interface ScoreboardHeroProps {
  snapshot: MatchSnapshot;
  connectionState: ConnectionState;
  lastPulseBall: BallRecord | null;
  wicketAlertsEnabled: boolean;
  onToggleWicketAlerts: () => void;
  onSelectPlayer?: (player: PlayerStats) => void;
  onNotify?: (message: string, tone?: 'ok' | 'err' | 'wicket') => void;
}

function getBallLabel(ball: BallRecord): { text: string; tone: string } {
  if (ball.isWicket) return { text: 'W', tone: 'bg-red-500 text-white' };
  if (ball.eventType === 'six') return { text: '6', tone: 'bg-sky-400 text-[#070B14]' };
  if (ball.eventType === 'four') return { text: '4', tone: 'bg-lime-400 text-[#070B14]' };
  if (ball.extraType === 'wide') return { text: 'WD', tone: 'bg-amber-400/20 text-amber-200 border border-amber-400/40' };
  if (ball.extraType === 'noball') return { text: 'NB', tone: 'bg-amber-400/20 text-amber-200 border border-amber-400/40' };
  if (ball.extraType === 'bye') return { text: `${ball.totalRuns}B`, tone: 'bg-white/10 text-slate-200' };
  if (ball.extraType === 'legbye') return { text: `${ball.totalRuns}LB`, tone: 'bg-white/10 text-slate-200' };
  if (ball.totalRuns === 0) return { text: '•', tone: 'bg-white/10 text-slate-300' };
  return { text: String(ball.totalRuns), tone: 'bg-white/15 text-white' };
}

function getCrestForTeam(teamName: string): string {
  return teamName.toLowerCase().includes('india') ? IND_CREST : AUS_CREST;
}

export function ScoreboardHero({
  snapshot,
  connectionState,
  lastPulseBall,
  wicketAlertsEnabled,
  onToggleWicketAlerts,
  onSelectPlayer,
  onNotify,
}: ScoreboardHeroProps) {
  const { match, score, striker, nonStriker, bowler, partnership, lastSixBalls, innings } = snapshot;

  if (!score) return null;

  const isChasing = score.target != null;
  const runsNeeded = isChasing ? Math.max(0, (score.target ?? 0) - score.runs) : 0;
  const ballsRemaining = Math.max(0, match.maxOvers * 6 - score.legalBalls);
  const completedFirst = innings.find((i) => i.number === 1 && i.status === 'completed');

  const connectionLabel =
    connectionState === 'live'
      ? 'Live Feed'
      : connectionState === 'reconnecting'
        ? 'Reconnecting'
        : connectionState === 'offline'
          ? 'Offline Scorecard'
          : 'Connecting';

  const statusTone =
    connectionState === 'live'
      ? 'text-lime-400'
      : connectionState === 'reconnecting'
        ? 'text-amber-300'
        : 'text-red-300';

  const pulseBanner =
    lastPulseBall &&
    (lastPulseBall.isWicket || lastPulseBall.eventType === 'six' || lastPulseBall.eventType === 'four');

  return (
    <section
      aria-label="Live match scoreboard"
      className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#0F1624]"
    >
      {/* Stadium broadcast backdrop with scrim */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#0B1220] via-[#0F1624] to-[#070B14]">
        <img
          src={STADIUM_IMAGE}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover opacity-30"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#070B14] via-[#070B14]/80 to-[#070B14]/55" />
      </div>

      <div className="relative z-10 p-5 sm:p-6">
        {/* Top match meta line — clean unboxed typography */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-300">
            <span className={`inline-flex items-center gap-1.5 font-semibold ${statusTone}`}>
              {connectionState === 'offline' ? (
                <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {connectionLabel}
            </span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span>{match.venue}</span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span>{match.format}</span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span className="tabular-nums">{snapshot.viewers} watching</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={async () => {
                const lines = [
                  `Krikbuzz Live — ${match.title}`,
                  `${score.battingTeam}: ${score.runs}/${score.wickets} (${score.overs} ov) · CRR ${score.runRate.toFixed(2)}`,
                  isChasing ? `Target ${score.target} · Need ${runsNeeded} off ${ballsRemaining} balls` : match.tossInfo,
                  striker ? `Striker: ${striker.name} ${striker.runs} (${striker.ballsFaced})` : '',
                  bowler ? `Bowler: ${bowler.name} ${bowler.wicketsTaken}/${bowler.runsConceded} (${bowler.oversBowled})` : '',
                  `Venue: ${match.venue}`,
                ].filter(Boolean);
                const text = lines.join('\n');
                try {
                  if (navigator.clipboard?.writeText) {
                    await navigator.clipboard.writeText(text);
                  } else {
                    const ta = document.createElement('textarea');
                    ta.value = text;
                    ta.style.position = 'fixed';
                    ta.style.opacity = '0';
                    document.body.appendChild(ta);
                    ta.select();
                    document.execCommand('copy');
                    document.body.removeChild(ta);
                  }
                  onNotify?.('Scorecard summary copied to clipboard.');
                } catch {
                  onNotify?.('Unable to copy scorecard right now.', 'err');
                }
              }}
              aria-label="Share live scorecard"
              title="Copy live scorecard summary"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:bg-white/10 hover:text-white whitespace-nowrap shrink-0"
            >
              <Share2 className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
              <span className="hidden sm:inline">Share</span>
            </button>

            <button
              type="button"
              onClick={onToggleWicketAlerts}
              aria-pressed={wicketAlertsEnabled}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:bg-white/10 whitespace-nowrap shrink-0"
            >
              {wicketAlertsEnabled ? (
                <>
                  <Bell className="h-3.5 w-3.5 text-lime-400" aria-hidden="true" />
                  Wicket Alerts On
                </>
              ) : (
                <>
                  <BellOff className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  Wicket Alerts
                </>
              )}
            </button>
          </div>
        </div>

        {/* Main scoreboard headline */}
        <div className="mt-5 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div className="flex items-center gap-4">
            <div className="flex -space-x-2.5">
              <img
                src={getCrestForTeam(score.battingTeam)}
                alt={`${score.battingTeam} crest`}
                referrerPolicy="no-referrer"
                className="h-14 w-14 rounded-xl border border-white/15 object-cover"
              />
              <img
                src={getCrestForTeam(score.bowlingTeam)}
                alt={`${score.bowlingTeam} crest`}
                referrerPolicy="no-referrer"
                className="h-10 w-10 self-end rounded-lg border border-white/15 object-cover opacity-85"
              />
            </div>

            <div>
              <p className="text-xs font-medium text-slate-400">
                Innings {score.number} · Batting vs {score.bowlingTeam}
              </p>
              <h1 className="font-display text-3xl font-bold leading-tight tracking-wide text-white sm:text-4xl">
                {score.battingTeam}
              </h1>
              <p className="mt-0.5 text-xs text-slate-400">
                {isChasing
                  ? `Need ${runsNeeded} runs in ${ballsRemaining} balls · Target ${score.target}`
                  : match.tossInfo}
              </p>
            </div>
          </div>

          <div className="flex items-baseline gap-4">
            <div className="font-display text-6xl font-bold leading-none tracking-tight text-white tabular-nums sm:text-7xl">
              {score.runs}
              <span className="text-lime-400">/{score.wickets}</span>
            </div>
            <div className="pb-1 text-right">
              <div className="font-mono text-lg font-semibold text-white tabular-nums">
                ({score.overs} ov)
              </div>
              <div className="mt-0.5 text-xs text-slate-300 tabular-nums">
                CRR {score.runRate.toFixed(2)}
                {score.requiredRunRate != null ? ` · RRR ${score.requiredRunRate.toFixed(2)}` : ''}
              </div>
            </div>
          </div>
        </div>

        {/* Transient high-energy event callout (Four / Six / Wicket) */}
        {pulseBanner && (
          <div
            role="status"
            aria-live="polite"
            className={`mt-4 flex items-center justify-between rounded-xl px-4 py-2 text-sm font-semibold animate-ball-arrive ${
              lastPulseBall.isWicket
                ? 'bg-red-500/20 text-red-100 border border-red-400/40'
                : lastPulseBall.eventType === 'six'
                  ? 'bg-sky-500/20 text-sky-100 border border-sky-400/40'
                  : 'bg-lime-400/15 text-lime-100 border border-lime-400/40'
            }`}
          >
            <span>
              {lastPulseBall.isWicket
                ? `WICKET — ${lastPulseBall.batter} (${lastPulseBall.wicketKind ?? 'out'})`
                : lastPulseBall.eventType === 'six'
                  ? `MAXIMUM SIX — ${lastPulseBall.batter} launches ${lastPulseBall.bowler}`
                  : `BOUNDARY FOUR — ${lastPulseBall.batter} beats the field`}
            </span>
            <span className="font-mono text-xs tabular-nums">{lastPulseBall.displayOver}</span>
          </div>
        )}

        {/* Active batters, bowler, partnership, and last 6 deliveries */}
        <div className="mt-5 grid grid-cols-1 gap-4 border-t border-white/10 pt-4 md:grid-cols-12">
          <div className="grid grid-cols-2 gap-4 md:col-span-6">
            <div>
              <p className="text-[11px] font-medium text-slate-400">On Strike</p>
              {striker && onSelectPlayer ? (
                <button
                  type="button"
                  onClick={() => onSelectPlayer(striker)}
                  className="mt-0.5 max-w-full truncate text-left text-sm font-semibold text-white underline-offset-4 hover:text-lime-300 hover:underline"
                >
                  {striker.name}*
                </button>
              ) : (
                <p className="mt-0.5 truncate text-sm font-semibold text-white">
                  {striker ? `${striker.name}*` : '—'}
                </p>
              )}
              <p className="font-mono text-xs text-lime-300 tabular-nums">
                {striker ? `${striker.runs} (${striker.ballsFaced}) · SR ${striker.strikeRate}` : '—'}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-400">Non-Striker</p>
              {nonStriker && onSelectPlayer ? (
                <button
                  type="button"
                  onClick={() => onSelectPlayer(nonStriker)}
                  className="mt-0.5 max-w-full truncate text-left text-sm font-medium text-slate-200 underline-offset-4 hover:text-lime-300 hover:underline"
                >
                  {nonStriker.name}
                </button>
              ) : (
                <p className="mt-0.5 truncate text-sm font-medium text-slate-200">
                  {nonStriker ? nonStriker.name : '—'}
                </p>
              )}
              <p className="font-mono text-xs text-slate-400 tabular-nums">
                {nonStriker
                  ? `${nonStriker.runs} (${nonStriker.ballsFaced}) · SR ${nonStriker.strikeRate}`
                  : '—'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 md:col-span-6">
            <div>
              <p className="text-[11px] font-medium text-slate-400">Bowler</p>
              {bowler && onSelectPlayer ? (
                <button
                  type="button"
                  onClick={() => onSelectPlayer(bowler)}
                  className="mt-0.5 max-w-full truncate text-left text-sm font-semibold text-white underline-offset-4 hover:text-sky-300 hover:underline"
                >
                  {bowler.name}
                </button>
              ) : (
                <p className="mt-0.5 truncate text-sm font-semibold text-white">
                  {bowler ? bowler.name : '—'}
                </p>
              )}
              <p className="font-mono text-xs text-sky-300 tabular-nums">
                {bowler
                  ? `${bowler.wicketsTaken}/${bowler.runsConceded} (${bowler.oversBowled})`
                  : '—'}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-400">Partnership</p>
              <p className="mt-0.5 font-mono text-sm font-semibold text-white tabular-nums">
                {partnership.runs} ({partnership.balls})
              </p>
              <p className="text-xs text-slate-400 tabular-nums">
                {score.fours} fours · {score.sixes} sixes · {score.extras} ext
              </p>
            </div>
          </div>
        </div>

        {/* Last six deliveries strip */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-slate-400">Last 6</span>
            <div className="flex items-center gap-1.5" aria-label="Last six deliveries">
              {lastSixBalls.length === 0 ? (
                <span className="text-xs text-slate-500">Waiting for first delivery...</span>
              ) : (
                lastSixBalls.map((ball) => {
                  const style = getBallLabel(ball);
                  return (
                    <span
                      key={ball.seq}
                      title={`${ball.displayOver}: ${ball.commentary}`}
                      className={`inline-flex h-8 min-w-[32px] items-center justify-center rounded-md px-1.5 font-mono text-xs font-semibold tabular-nums ${style.tone}`}
                    >
                      {style.text}
                    </span>
                  );
                })
              )}
            </div>
          </div>

          <div className="font-mono text-xs text-slate-400 tabular-nums">
            Seq #{match.lastSeq}
          </div>
        </div>

        {/* Live venue weather & expandable pitch report */}
        <VenueWeatherWidget
          venue={match.venue}
          inningsNumber={score.number}
          runRate={score.runRate}
        />

        {/* Completed innings summary with 3 AI highlights (G2) */}
        {completedFirst && completedFirst.aiSummary && (
          <div className="mt-4 rounded-xl border border-sky-400/25 bg-sky-500/10 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-sky-300">
                Innings 1 Summary · {completedFirst.battingTeam} {completedFirst.runs}/{completedFirst.wickets} ({completedFirst.overs} ov)
              </p>
            </div>
            <p className="mt-1 text-sm text-slate-100">{completedFirst.aiSummary}</p>
            {completedFirst.aiHighlights.length > 0 && (
              <ul className="mt-2 space-y-1 text-xs text-slate-300">
                {completedFirst.aiHighlights.map((h, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="font-mono text-lime-400">{i + 1}.</span>
                    <span>{h}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
