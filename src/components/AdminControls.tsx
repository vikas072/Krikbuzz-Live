import { useEffect, useState } from 'react';
import { Gauge, Pause, Play, Shield } from 'lucide-react';
import { useAuth } from '../hooks/useAuth.tsx';

interface AdminControlsProps {
  matchId: string;
  onNotify: (message: string, tone?: 'ok' | 'err') => void;
}

const ACTIONS: Array<{ key: 'next' | 'dot' | 'four' | 'six' | 'wicket' | 'wide' | 'noball'; label: string }> = [
  { key: 'next', label: 'Next Ball' },
  { key: 'dot', label: 'Dot' },
  { key: 'four', label: 'Four' },
  { key: 'six', label: 'Six' },
  { key: 'wicket', label: 'Wicket' },
  { key: 'wide', label: 'Wide' },
  { key: 'noball', label: 'No Ball' },
];

function describePace(intervalMs: number): string {
  if (intervalMs <= 2000) return 'Fast';
  if (intervalMs <= 4500) return 'Standard';
  return 'Relaxed';
}

export function AdminControls({ matchId, onNotify }: AdminControlsProps) {
  const { user, authFetch } = useAuth();
  const [busy, setBusy] = useState(false);
  const [simBusy, setSimBusy] = useState(false);
  const [simRunning, setSimRunning] = useState(true);
  const [simIntervalMs, setSimIntervalMs] = useState(3000);
  const [simMatchId, setSimMatchId] = useState('demo');

  const isAdmin = user?.role === 'admin';

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    authFetch('/api/admin/simulator')
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json()) as {
          running?: boolean;
          intervalMs?: number;
          matchId?: string;
        };
        if (!active) return;
        if (typeof data.running === 'boolean') setSimRunning(data.running);
        if (typeof data.intervalMs === 'number') setSimIntervalMs(data.intervalMs);
        if (typeof data.matchId === 'string') setSimMatchId(data.matchId);
      })
      .catch(() => {
        // Ignore initial status error
      });
    return () => {
      active = false;
    };
  }, [authFetch, isAdmin]);

  if (!isAdmin) return null;

  const updateSimulator = async (patch: { running?: boolean; intervalMs?: number }) => {
    setSimBusy(true);
    try {
      const res = await authFetch('/api/admin/simulator', {
        method: 'POST',
        body: JSON.stringify(patch),
      });
      const data = (await res.json()) as {
        error?: string;
        running?: boolean;
        intervalMs?: number;
      };
      if (!res.ok) {
        onNotify(data.error ?? 'Could not update auto-simulator.', 'err');
        return;
      }
      if (typeof data.running === 'boolean') setSimRunning(data.running);
      if (typeof data.intervalMs === 'number') setSimIntervalMs(data.intervalMs);
      if (typeof patch.running === 'boolean') {
        onNotify(patch.running ? 'Auto-simulator resumed.' : 'Auto-simulator paused.', 'ok');
      } else if (typeof patch.intervalMs === 'number') {
        onNotify(`Simulator speed set to ${(patch.intervalMs / 1000).toFixed(1)}s per ball.`, 'ok');
      }
    } catch {
      onNotify('Network error updating simulator.', 'err');
    } finally {
      setSimBusy(false);
    }
  };

  const trigger = async (action: (typeof ACTIONS)[number]['key']) => {
    setBusy(true);
    try {
      const res = await authFetch(`/api/matches/${encodeURIComponent(matchId)}/simulate`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      const data = (await res.json()) as { error?: string; seq?: number };
      if (!res.ok) {
        onNotify(data.error ?? 'Could not trigger delivery.', 'err');
        return;
      }
      onNotify(`Simulated delivery #${data.seq}.`, 'ok');
    } catch {
      onNotify('Network error simulating delivery.', 'err');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      aria-label="Admin simulator controls"
      className="space-y-3 rounded-2xl border border-sky-400/25 bg-[#0F1624] p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-sky-300">
          <Shield className="h-4 w-4" aria-hidden="true" />
          Admin Match Controls
        </div>
        <span className="font-mono text-[11px] text-slate-400">
          Target: <span className="text-slate-200">{matchId}</span>
        </span>
      </div>

      {/* Auto-Simulator Play/Pause + Speed Slider */}
      <div className="flex flex-col gap-3 rounded-xl border border-white/10 bg-[#070B14] p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={simBusy}
            onClick={() => void updateSimulator({ running: !simRunning })}
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap disabled:opacity-50 ${
              simRunning
                ? 'border-lime-400/50 bg-lime-400/15 text-lime-300 hover:bg-lime-400/25'
                : 'border-amber-400/50 bg-amber-400/15 text-amber-200 hover:bg-amber-400/25'
            }`}
          >
            {simRunning ? (
              <>
                <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                Pause Auto-Sim
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                Resume Auto-Sim
              </>
            )}
          </button>
          <span className="text-[11px] text-slate-400">
            Auto feed ({simMatchId})
          </span>
        </div>

        <label className="flex flex-1 items-center gap-2.5 sm:max-w-[260px]">
          <Gauge className="h-4 w-4 shrink-0 text-sky-300" aria-hidden="true" />
          <input
            type="range"
            min={1000}
            max={10000}
            step={500}
            value={simIntervalMs}
            aria-label="Auto-simulator speed in seconds per ball"
            onChange={(e) => setSimIntervalMs(Number(e.target.value))}
            onMouseUp={(e) =>
              void updateSimulator({ intervalMs: Number((e.target as HTMLInputElement).value) })
            }
            onTouchEnd={(e) =>
              void updateSimulator({ intervalMs: Number((e.target as HTMLInputElement).value) })
            }
            onKeyUp={(e) =>
              void updateSimulator({ intervalMs: Number((e.target as HTMLInputElement).value) })
            }
            className="h-1.5 w-full cursor-pointer accent-lime-400"
          />
          <span className="min-w-[82px] text-right font-mono text-[11px] font-medium tabular-nums text-white whitespace-nowrap">
            {(simIntervalMs / 1000).toFixed(1)}s · {describePace(simIntervalMs)}
          </span>
        </label>
      </div>

      {/* Forced delivery buttons scoped to the active match */}
      <div className="flex flex-wrap gap-2">
        {ACTIONS.map((a) => (
          <button
            key={a.key}
            type="button"
            disabled={busy}
            onClick={() => void trigger(a.key)}
            className="min-h-[38px] rounded-lg border border-white/10 bg-[#070B14] px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-lime-400/60 hover:text-white disabled:opacity-50"
          >
            {a.label}
          </button>
        ))}
      </div>
    </section>
  );
}
