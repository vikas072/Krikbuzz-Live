import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  LogOut,
  MessageSquare,
  Sparkles,
  Target,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AdminControls } from './components/AdminControls.tsx';
import { AskMatchPanel } from './components/AskMatchPanel.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import { BallFeed } from './components/BallFeed.tsx';
import { FanChatPanel } from './components/FanChatPanel.tsx';
import { HeadToHeadHistory } from './components/HeadToHeadHistory.tsx';
import { LeaderboardPanel } from './components/LeaderboardPanel.tsx';
import { MatchMvpCalculator } from './components/MatchMvpCalculator.tsx';
import { MatchTimelineSlider } from './components/MatchTimelineSlider.tsx';
import { PredictionsPanel } from './components/PredictionsPanel.tsx';
import { PlayerStatsModal } from './components/PlayerStatsModal.tsx';
import { ScoreboardHero } from './components/ScoreboardHero.tsx';
import { ScorecardView } from './components/ScorecardView.tsx';
import { TeamComparisonRadar } from './components/TeamComparisonRadar.tsx';
import { WinProbabilityChart } from './components/WinProbabilityChart.tsx';
import { useAuth } from './hooks/useAuth.tsx';
import { useMatchLive } from './hooks/useMatchLive.ts';
import { cricketAudio, type CricketSoundEvent } from './lib/cricketAudio.ts';
import type { BallRecord, PlayerStats } from './types/match.ts';

type TabKey = 'live' | 'scorecard' | 'predictions' | 'chat' | 'ask' | 'leaderboard';

interface ToastState {
  id: number;
  message: string;
  tone: 'ok' | 'err' | 'wicket';
}

const MATCH_ID = 'demo';
const SOUND_MUTED_KEY = 'krikbuzz_sound_muted';
const SOUND_EVENTS = new Set<CricketSoundEvent>(['four', 'six', 'wicket', 'wide', 'noball']);

const DESKTOP_NAV: Array<{ key: TabKey; label: string }> = [
  { key: 'live', label: 'Live' },
  { key: 'scorecard', label: 'Scorecard' },
  { key: 'predictions', label: 'Predictions' },
  { key: 'leaderboard', label: 'Leaderboard' },
  { key: 'ask', label: 'Ask Match' },
];

const MOBILE_NAV: Array<{ key: TabKey; label: string; icon: typeof Activity }> = [
  { key: 'live', label: 'Live', icon: Activity },
  { key: 'predictions', label: 'Predict', icon: Target },
  { key: 'chat', label: 'Chat', icon: MessageSquare },
  { key: 'ask', label: 'Ask', icon: Sparkles },
  { key: 'leaderboard', label: 'Leaders', icon: Trophy },
];

export default function App() {
  const { user, logout } = useAuth();
  const [activeTab, setActiveTab] = useState<TabKey>('live');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [selectedPlayer, setSelectedPlayer] = useState<PlayerStats | null>(null);
  const [wicketAlertsEnabled, setWicketAlertsEnabled] = useState(false);
  const [lastPulseBall, setLastPulseBall] = useState<BallRecord | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [isMuted, setIsMuted] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(SOUND_MUTED_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const isMutedRef = useRef(isMuted);
  const pulseTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    const unlockAudio = () => {
      if (!isMutedRef.current) {
        cricketAudio.unlock();
      }
    };
    window.addEventListener('pointerdown', unlockAudio, { once: true });
    window.addEventListener('keydown', unlockAudio, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };
  }, []);

  const notify = useCallback((message: string, tone: 'ok' | 'err' | 'wicket' = 'ok') => {
    setToast({ id: Date.now(), message, tone });
    if (toastTimerRef.current !== null) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 3600);
  }, []);

  const handleBallPulse = useCallback((ball: BallRecord) => {
    setLastPulseBall(ball);
    if (pulseTimerRef.current !== null) clearTimeout(pulseTimerRef.current);
    pulseTimerRef.current = window.setTimeout(() => {
      setLastPulseBall(null);
    }, 2800);

    if (!isMutedRef.current) {
      const createdAtMs = Date.parse(ball.createdAt);
      const isFreshLiveBall = Number.isNaN(createdAtMs) || Date.now() - createdAtMs < 12_000;
      if (isFreshLiveBall) {
        const candidate = (ball.isWicket ? 'wicket' : ball.eventType) as CricketSoundEvent;
        if (SOUND_EVENTS.has(candidate)) {
          cricketAudio.playForEvent(candidate);
        }
      }
    }
  }, []);

  const handleToggleMute = useCallback(() => {
    const next = !isMutedRef.current;
    isMutedRef.current = next;
    setIsMuted(next);
    try {
      window.localStorage.setItem(SOUND_MUTED_KEY, String(next));
    } catch {
      // Ignore storage quota or privacy-mode errors
    }
    if (!next) {
      cricketAudio.unlock();
      cricketAudio.playUnmuteChime();
      notify('Match audio enabled.');
    } else {
      notify('Match audio muted.');
    }
  }, [notify]);

  const handleWicket = useCallback(
    (ball: BallRecord) => {
      notify(`WICKET! ${ball.batter} dismissed (${ball.wicketKind ?? 'out'}).`, 'wicket');
    },
    [notify],
  );

  const {
    snapshot,
    balls,
    chat,
    leaderboard,
    connectionState,
    loading,
    error,
    replayedCount,
    refreshSnapshot,
  } = useMatchLive({
    matchId: MATCH_ID,
    wicketAlertsEnabled,
    onWicket: handleWicket,
    onBallPulse: handleBallPulse,
  });

  const handleToggleWicketAlerts = async () => {
    if (wicketAlertsEnabled) {
      setWicketAlertsEnabled(false);
      notify('Wicket push notifications turned off.');
      return;
    }
    if (!('Notification' in window)) {
      notify('Browser notifications are unavailable here.', 'err');
      return;
    }
    if (Notification.permission === 'granted') {
      setWicketAlertsEnabled(true);
      notify('Wicket push alerts enabled.');
      return;
    }
    const permission = await Notification.requestPermission();
    if (permission === 'granted') {
      setWicketAlertsEnabled(true);
      notify('Wicket push alerts enabled.');
    } else {
      notify('Notification permission denied in browser settings.', 'err');
    }
  };

  return (
    <div className="min-h-screen bg-[#070B14] text-slate-100">
      {/* Three-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#070B14]/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-[1380px] items-center justify-between gap-8 px-4 sm:px-6 lg:h-16">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('live')}
            className="font-display text-2xl font-bold tracking-wider text-white whitespace-nowrap shrink-0"
          >
            Krikbuzz <span className="text-lime-400">Live</span>
          </button>

          {/* Zone 2: Concise single-line desktop nav links */}
          <nav aria-label="Primary navigation" className="hidden items-center gap-6 md:flex">
            {DESKTOP_NAV.map((item) => {
              const active = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setActiveTab(item.key)}
                  className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active ? 'text-lime-400' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute right-0 -bottom-[17px] left-0 h-0.5 bg-lime-400 lg:-bottom-[21px]" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Audio Toggle & Primary Action */}
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={isMuted ? 'Unmute match audio' : 'Mute match audio'}
              aria-pressed={!isMuted}
              title={isMuted ? 'Unmute sound effects' : 'Mute sound effects'}
              className={`inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border transition-colors shrink-0 ${
                isMuted
                  ? 'border-white/10 bg-white/5 text-slate-400 hover:bg-white/10 hover:text-white'
                  : 'border-lime-400/40 bg-lime-400/10 text-lime-300 hover:bg-lime-400/20'
              }`}
            >
              {isMuted ? (
                <VolumeX className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Volume2 className="h-4 w-4" aria-hidden="true" />
              )}
            </button>

            {user ? (
              <button
                type="button"
                onClick={() => void logout().then(() => notify('Signed out.'))}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-white/10 whitespace-nowrap shrink-0"
                title={`Signed in as ${user.name} (${user.role})`}
              >
                <span className="max-w-[110px] truncate">{user.name}</span>
                <LogOut className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="inline-flex min-h-[40px] items-center justify-center rounded-lg bg-lime-400 px-4 py-2 text-xs font-semibold text-[#070B14] transition-colors hover:bg-lime-300 whitespace-nowrap shrink-0"
              >
                Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-[1380px] px-4 pt-5 pb-24 sm:px-6 md:pb-12">
        {loading && !snapshot ? (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12" aria-busy="true">
            <div className="space-y-5 lg:col-span-8">
              <div className="h-72 animate-pulse rounded-2xl border border-white/5 bg-[#0F1624]" />
              <div className="h-96 animate-pulse rounded-2xl border border-white/5 bg-[#0F1624]" />
            </div>
            <div className="space-y-5 lg:col-span-4">
              <div className="h-64 animate-pulse rounded-2xl border border-white/5 bg-[#0F1624]" />
              <div className="h-80 animate-pulse rounded-2xl border border-white/5 bg-[#0F1624]" />
            </div>
          </div>
        ) : error && !snapshot ? (
          <div className="mx-auto max-w-lg rounded-2xl border border-red-500/30 bg-[#0F1624] p-8 text-center">
            <BarChart3 className="mx-auto h-10 w-10 text-red-400" aria-hidden="true" />
            <h1 className="mt-3 font-display text-2xl font-bold text-white">
              Unable to connect to live match
            </h1>
            <p className="mt-2 text-sm text-slate-400">{error}</p>
            <button
              type="button"
              onClick={() => void refreshSnapshot()}
              className="mt-5 min-h-[44px] rounded-lg bg-lime-400 px-5 py-2.5 text-sm font-semibold text-[#070B14] transition-colors hover:bg-lime-300"
            >
              Retry Connection
            </button>
          </div>
        ) : snapshot ? (
          <>
            {/* Always-visible Scorecard Hero on desktop or Live/Scorecard tabs */}
            <div className={activeTab === 'live' ? 'grid grid-cols-1 gap-5 lg:grid-cols-12' : 'space-y-5'}>
              {activeTab === 'live' && (
                <>
                  <div className="space-y-5 lg:col-span-8">
                    <ScoreboardHero
                      snapshot={snapshot}
                      connectionState={connectionState}
                      lastPulseBall={lastPulseBall}
                      wicketAlertsEnabled={wicketAlertsEnabled}
                      onToggleWicketAlerts={() => void handleToggleWicketAlerts()}
                      onSelectPlayer={setSelectedPlayer}
                    />
                    <WinProbabilityChart snapshot={snapshot} />
                    <MatchTimelineSlider snapshot={snapshot} />
                    <TeamComparisonRadar snapshot={snapshot} />
                    <MatchMvpCalculator snapshot={snapshot} onSelectPlayer={setSelectedPlayer} />
                    <HeadToHeadHistory snapshot={snapshot} />
                    <AdminControls matchId={MATCH_ID} onNotify={notify} />
                    <BallFeed balls={balls} replayedCount={replayedCount} />
                  </div>

                  <aside className="space-y-5 lg:col-span-4">
                    <PredictionsPanel
                      matchId={MATCH_ID}
                      snapshot={snapshot}
                      onRequireAuth={() => setAuthModalOpen(true)}
                      onNotify={notify}
                    />
                    <FanChatPanel
                      matchId={MATCH_ID}
                      messages={chat}
                      onRequireAuth={() => setAuthModalOpen(true)}
                      onNotify={notify}
                    />
                    <AskMatchPanel matchId={MATCH_ID} />
                    <LeaderboardPanel entries={leaderboard} currentUserId={user?.id} />
                  </aside>
                </>
              )}

              {activeTab === 'scorecard' && (
                <>
                  <ScoreboardHero
                    snapshot={snapshot}
                    connectionState={connectionState}
                    lastPulseBall={lastPulseBall}
                    wicketAlertsEnabled={wicketAlertsEnabled}
                    onToggleWicketAlerts={() => void handleToggleWicketAlerts()}
                    onSelectPlayer={setSelectedPlayer}
                  />
                  <ScorecardView snapshot={snapshot} onSelectPlayer={setSelectedPlayer} />
                </>
              )}

              {activeTab === 'predictions' && (
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                  <div className="space-y-5 lg:col-span-7">
                    <PredictionsPanel
                      matchId={MATCH_ID}
                      snapshot={snapshot}
                      onRequireAuth={() => setAuthModalOpen(true)}
                      onNotify={notify}
                    />
                  </div>
                  <div className="lg:col-span-5">
                    <LeaderboardPanel entries={leaderboard} currentUserId={user?.id} />
                  </div>
                </div>
              )}

              {activeTab === 'leaderboard' && (
                <div className="mx-auto max-w-3xl">
                  <LeaderboardPanel entries={leaderboard} currentUserId={user?.id} />
                </div>
              )}

              {activeTab === 'chat' && (
                <div className="mx-auto max-w-2xl">
                  <FanChatPanel
                    matchId={MATCH_ID}
                    messages={chat}
                    onRequireAuth={() => setAuthModalOpen(true)}
                    onNotify={notify}
                  />
                </div>
              )}

              {activeTab === 'ask' && (
                <div className="mx-auto max-w-3xl space-y-5">
                  <ScoreboardHero
                    snapshot={snapshot}
                    connectionState={connectionState}
                    lastPulseBall={lastPulseBall}
                    wicketAlertsEnabled={wicketAlertsEnabled}
                    onToggleWicketAlerts={() => void handleToggleWicketAlerts()}
                    onSelectPlayer={setSelectedPlayer}
                  />
                  <AskMatchPanel matchId={MATCH_ID} />
                </div>
              )}
            </div>
          </>
        ) : null}
      </main>

      {/* Mobile Bottom Tab Bar (Thumb-zone navigation, 44px+ touch targets) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed right-0 bottom-0 left-0 z-40 grid h-16 grid-cols-5 border-t border-white/10 bg-[#070B14]/95 backdrop-blur-md md:hidden"
      >
        {MOBILE_NAV.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setActiveTab(item.key)}
              className={`flex min-h-[44px] flex-col items-center justify-center gap-1 transition-colors ${
                active ? 'text-lime-400' : 'text-slate-400'
              }`}
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
              <span className="text-[11px] font-medium">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Auth Modal */}
      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={(msg) => notify(msg, 'ok')}
      />

      {/* Player Career Stats Modal */}
      <PlayerStatsModal player={selectedPlayer} onClose={() => setSelectedPlayer(null)} />

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed right-4 bottom-20 z-50 max-w-sm rounded-xl border px-4 py-3 text-sm font-medium shadow-xl md:bottom-6 ${
            toast.tone === 'wicket'
              ? 'border-red-400/50 bg-red-950/95 text-red-100'
              : toast.tone === 'err'
                ? 'border-red-500/40 bg-[#1A1014] text-red-200'
                : 'border-lime-400/40 bg-[#0F1B12] text-lime-200'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
