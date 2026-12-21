import { useState } from 'react';
import { Shield } from 'lucide-react';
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

export function AdminControls({ matchId, onNotify }: AdminControlsProps) {
  const { user, authFetch } = useAuth();
  const [busy, setBusy] = useState(false);

  if (user?.role !== 'admin') return null;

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
      className="rounded-2xl border border-sky-400/25 bg-[#0F1624] p-4"
    >
      <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-sky-300">
        <Shield className="h-4 w-4" aria-hidden="true" />
        Admin Match Controls
      </div>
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
