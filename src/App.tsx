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
import { LiveFanPollPanel } from './components/LiveFanPollPanel.tsx';
import { MatchHighlightsReel } from './components/MatchHighlightsReel.tsx';
import { MatchMvpCalculator } from './components/MatchMvpCalculator.tsx';
import { MatchSwitcherStrip } from './components/MatchSwitcherStrip.tsx';
import { MatchTimelineSlider } from './components/MatchTimelineSlider.tsx';
import { PredictionsPanel } from './components/PredictionsPanel.tsx';
import { PlayerComparisonModal } from './components/PlayerComparisonModal.tsx';
import { PlayerStatsModal } from './components/PlayerStatsModal.tsx';
import { ScoreboardHero } from './components/ScoreboardHero.tsx';
import { ScorecardView } from './components/ScorecardView.tsx';
import { SquadsView } from './components/SquadsView.tsx';
import { TeamComparisonRadar } from './components/TeamComparisonRadar.tsx';
import { WagonWheelChart } from './components/WagonWheelChart.tsx';
import { WinProbabilityChart } from './components/WinProbabilityChart.tsx';
import { WormManhattanChart } from './components/WormManhattanChart.tsx';
import { useAuth } from './hooks/useAuth.tsx';
import { useMatchLive } from './hooks/useMatchLive.ts';
import { cricketAudio, type CricketSoundEvent } from './lib/cricketAudio.ts';
import { speechCommentary } from './lib/speechCommentary.ts';
import type { BallRecord, MatchListItem, PlayerStats } from './types/match.ts';

type TabKey = 'live' | 'scorecard' | 'predictions' | 'chat' | 'ask' | 'leaderboard';
type LiveSubTabKey = 'commentary' | 'analytics' | 'highlights' | 'squads' | 'mvp' | 'h2h';
type AnalyticsSubTabKey = 'worm' | 'wagon' | 'winprob' | 'timeline' | 'radar';

interface ToastState {
  id: number;
  message: string;
  tone: 'ok' | 'err' | 'wicket';
}

const DEFAULT_MATCH_ID = 'demo';
const SOUND_MUTED_KEY = 'krikbuzz_sound_muted';
const VOICE_COMMENTARY_KEY = 'krikbuzz_voice_commentary';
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

const LIVE_SUB_TABS: Array<{ key: LiveSubTabKey; label: string }> = [
  { key: 'commentary', label: 'Commentary' },
  { key: 'analytics', label: 'Analytics' },
  { key: 'highlights', label: 'Highlights' },
  { key: 'squads', label: 'Squads' },
  { key: 'mvp', label: 'MVP' },
  { key: 'h2h', label: 'Head-to-Head' },
];

const ANALYTICS_SUB_TABS: Array<{ key: AnalyticsSubTabKey; label: string }> = [
  { key: 'worm', label: 'Worm & Manhattan' },
  { key: 'wagon', label: 'Wagon Wheel' },
  { key: 'winprob', label: 'Win Probability' },
  { key: 'timeline', label: 'Timeline Scrubber' },
  { key: 'radar', label: 'Team Radar' },
];

export default function App() {
  const { user, logout } = useAuth();
  const [activeMatchId, setActiveMatchId] = useState<string>(DEFAULT_MATCH_ID);
  const [matches, setMatches] = useState<MatchListItem[]>([]);
  const [matchesLoading, setMatchesLoading] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<TabKey>('live');
  const [liveSubTab, setLiveSubTab] = useState<LiveSubTabKey>('commentary');
  const [analyticsSubTab, setAnalyticsSubTab] = useState<AnalyticsSubTabKey>('worm');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [selectedPlayer, setSelectedPlayer] = useState<PlayerStats | null>(null);
  const [compareModal, setCompareModal] = useState<{
    open: boolean;
    playerAName: string | null;
    playerBName: string | null;
  }>({ open: false, playerAName: null, playerBName: null });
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
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(VOICE_COMMENTARY_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const isMutedRef = useRef(isMuted);
  const voiceEnabledRef = useRef(voiceEnabled);
  const voiceSupported = speechCommentary.isSupported();
  const pulseTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    voiceEnabledRef.current = voiceEnabled;
    if (!voiceEnabled) {
      speechCommentary.stop();
    }
  }, [voiceEnabled]);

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

    const createdAtMs = Date.parse(ball.createdAt);
    const isFreshLiveBall = Number.isNaN(createdAtMs) || Date.now() - createdAtMs < 12_000;

    if (isFreshLiveBall && !isMutedRef.current) {
      const candidate = (ball.isWicket ? 'wicket' : ball.eventType) as CricketSoundEvent;
      if (SOUND_EVENTS.has(candidate)) {
        cricketAudio.playForEvent(candidate);
      }
    }

    if (isFreshLiveBall && voiceEnabledRef.current && ball.commentary) {
      const highImpact = ball.isWicket || ball.eventType === 'six' || ball.eventType === 'four';
      speechCommentary.speak(ball.commentary, highImpact);
    }
  }, []);

  const handleToggleVoice = useCallback(() => {
    const next = !voiceEnabledRef.current;
    voiceEnabledRef.current = next;
    setVoiceEnabled(next);
    try {
      window.localStorage.setItem(VOICE_COMMENTARY_KEY, String(next));
    } catch {
      // Ignore storage quota issues
    }
    if (next) {
      notify('Spoken commentary enabled.');
    } else {
      speechCommentary.stop();
      notify('Spoken commentary turned off.');
    }
  }, [notify]);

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

  const fetchMatchList = useCallback(async () => {
    try {
      const res = await fetch('/api/matches');
      if (!res.ok) return;
      const data = (await res.json()) as { matches?: MatchListItem[] };
      if (Array.isArray(data.matches)) {
        setMatches(data.matches);
      }
    } catch {
      // Keep existing fixtures list on transient error
    } finally {
      setMatchesLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchMatchList();
    const timer = window.setInterval(() => {
      void fetchMatchList();
    }, 15_000);
    return () => clearInterval(timer);
  }, [fetchMatchList]);

  const {
    snapshot,
    balls,
    chat,
    leaderboard,
    polls,
    connectionState,
    loading,
    error,
    replayedCount,
    refreshSnapshot,
    updatePoll,
  } = useMatchLive({
    matchId: activeMatchId,
    wicketAlertsEnabled,
    onWicket: handleWicket,
    onBallPulse: handleBallPulse,
  });

  // Mirror live snapshot score directly onto the active card inside the fixture strip
  useEffect(() => {
    if (!snapshot) return;
    setMatches((prev) =>
      prev.map((m) =>
        m.id === snapshot.match.id
          ? {
              ...m,
              status: snapshot.match.status,
              currentInnings: snapshot.match.currentInnings,
              lastSeq: snapshot.match.lastSeq,
              score: snapshot.score
                ? {
                    innings: snapshot.score.number,
                    battingTeam: snapshot.score.battingTeam,
                    bowlingTeam: snapshot.score.bowlingTeam,
                    runs: snapshot.score.runs,
                    wickets: snapshot.score.wickets,
                    legalBalls: snapshot.score.legalBalls,
                    overs: snapshot.score.overs,
                    runRate: snapshot.score.runRate,
                    target: snapshot.score.target,
                  }
                : null,
            }
          : m,
      ),
    );
  }, [snapshot]);

  const handleSelectMatch = useCallback(
    (nextMatchId: string) => {
      if (nextMatchId === activeMatchId) return;
      setSelectedPlayer(null);
      setCompareModal({ open: false, playerAName: null, playerBName: null });
      setLastPulseBall(null);
      setActiveMatchId(nextMatchId);
      void fetchMatchList();
    },
    [activeMatchId, fetchMatchList],
  );

  const handleOpenCompare = useCallback((playerA?: PlayerStats) => {
    setSelectedPlayer(null);
    setCompareModal({
      open: true,
      playerAName: playerA?.name ?? null,
      playerBName: null,
    });
  }, []);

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
      <main className="mx-auto max-w-[1380px] px-4 pt-4 pb-24 sm:px-6 md:pb-12">
        <MatchSwitcherStrip
          matches={matches}
          activeMatchId={activeMatchId}
          onSelectMatch={handleSelectMatch}
          loading={matchesLoading}
        />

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
                  <div className="space-y-4 lg:col-span-8">
                    <ScoreboardHero
                      snapshot={snapshot}
                      connectionState={connectionState}
                      lastPulseBall={lastPulseBall}
                      wicketAlertsEnabled={wicketAlertsEnabled}
                      onToggleWicketAlerts={() => void handleToggleWicketAlerts()}
                      onSelectPlayer={setSelectedPlayer}
                      onNotify={notify}
                    />

                    {/* Compact Live Sub-Tab Bar — keeps Commentary right above the fold */}
                    <div
                      role="tablist"
                      aria-label="Live match sections"
                      className="flex items-center gap-1.5 overflow-x-auto rounded-xl border border-white/10 bg-[#0F1624] p-1.5"
                    >
                      {LIVE_SUB_TABS.map((tab) => {
                        const active = liveSubTab === tab.key;
                        return (
                          <button
                            key={tab.key}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            onClick={() => setLiveSubTab(tab.key)}
                            className={`min-h-[36px] shrink-0 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                              active
                                ? 'bg-lime-400 text-[#070B14]'
                                : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
                            }`}
                          >
                            {tab.label}
                          </button>
                        );
                      })}
                    </div>

                    {liveSubTab === 'commentary' && (
                      <div className="space-y-4">
                        <AdminControls matchId={activeMatchId} onNotify={notify} />
                        <BallFeed
                          balls={balls}
                          replayedCount={replayedCount}
                          voiceEnabled={voiceEnabled}
                          voiceSupported={voiceSupported}
                          onToggleVoice={handleToggleVoice}
                        />
                      </div>
                    )}

                    {liveSubTab === 'analytics' && (
                      <div className="space-y-4">
                        <div
                          role="tablist"
                          aria-label="Analytics charts"
                          className="flex flex-wrap items-center gap-1.5"
                        >
                          {ANALYTICS_SUB_TABS.map((sub) => {
                            const active = analyticsSubTab === sub.key;
                            return (
                              <button
                                key={sub.key}
                                type="button"
                                role="tab"
                                aria-selected={active}
                                onClick={() => setAnalyticsSubTab(sub.key)}
                                className={`min-h-[34px] rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                                  active
                                    ? 'border-sky-400 bg-sky-400/15 text-sky-200'
                                    : 'border-white/10 bg-[#0F1624] text-slate-400 hover:text-white'
                                }`}
                              >
                                {sub.label}
                              </button>
                            );
                          })}
                        </div>

                        {analyticsSubTab === 'worm' && <WormManhattanChart snapshot={snapshot} />}
                        {analyticsSubTab === 'wagon' && (
                          <WagonWheelChart balls={balls} snapshot={snapshot} />
                        )}
                        {analyticsSubTab === 'winprob' && <WinProbabilityChart snapshot={snapshot} />}
                        {analyticsSubTab === 'timeline' && <MatchTimelineSlider snapshot={snapshot} />}
                        {analyticsSubTab === 'radar' && <TeamComparisonRadar snapshot={snapshot} />}
                      </div>
                    )}

                    {liveSubTab === 'highlights' && (
                      <MatchHighlightsReel
                        snapshot={snapshot}
                        balls={balls}
                        onSelectPlayer={setSelectedPlayer}
                      />
                    )}

                    {liveSubTab === 'squads' && (
                      <SquadsView
                        snapshot={snapshot}
                        onSelectPlayer={setSelectedPlayer}
                        onOpenCompare={() => handleOpenCompare()}
                      />
                    )}

                    {liveSubTab === 'mvp' && (
                      <MatchMvpCalculator snapshot={snapshot} onSelectPlayer={setSelectedPlayer} />
                    )}

                    {liveSubTab === 'h2h' && (
                      <HeadToHeadHistory matchId={activeMatchId} snapshot={snapshot} />
                    )}
                  </div>

                  <aside className="space-y-5 lg:col-span-4">
                    <PredictionsPanel
                      matchId={activeMatchId}
                      snapshot={snapshot}
                      onRequireAuth={() => setAuthModalOpen(true)}
                      onNotify={notify}
                    />
                    <LiveFanPollPanel
                      matchId={activeMatchId}
                      polls={polls}
                      onNotify={notify}
                      onPollUpdate={updatePoll}
                    />
                    <FanChatPanel
                      matchId={activeMatchId}
                      messages={chat}
                      onRequireAuth={() => setAuthModalOpen(true)}
                      onNotify={notify}
                    />
                    <AskMatchPanel matchId={activeMatchId} />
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
                    onNotify={notify}
                  />
                  <ScorecardView snapshot={snapshot} onSelectPlayer={setSelectedPlayer} />
                </>
              )}

              {activeTab === 'predictions' && (
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                  <div className="space-y-5 lg:col-span-7">
                    <PredictionsPanel
                      matchId={activeMatchId}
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
                    matchId={activeMatchId}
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
                    onNotify={notify}
                  />
                  <AskMatchPanel matchId={activeMatchId} />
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
      <PlayerStatsModal
        player={selectedPlayer}
        onClose={() => setSelectedPlayer(null)}
        onComparePlayer={(p) => handleOpenCompare(p)}
      />

      {/* Head-to-Head Player Comparison Modal */}
      {snapshot && (
        <PlayerComparisonModal
          open={compareModal.open}
          snapshot={snapshot}
          balls={balls}
          initialPlayerAName={compareModal.playerAName}
          initialPlayerBName={compareModal.playerBName}
          onClose={() => setCompareModal({ open: false, playerAName: null, playerBName: null })}
        />
      )}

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
