import { useCallback, useEffect, useState } from 'react';
import { Lock, Trophy } from 'lucide-react';
import { useAuth } from '../hooks/useAuth.tsx';
import type { MatchSnapshot, PredictionBucket, PredictionRecord } from '../types/match.ts';

interface PredictionsPanelProps {
  matchId: string;
  snapshot: MatchSnapshot;
  onRequireAuth: () => void;
  onNotify: (message: string, tone?: 'ok' | 'err') => void;
}

const BUCKETS: Array<{ value: PredictionBucket; label: string; hint: string }> = [
  { value: '0-5', label: '0–5', hint: 'Tight over' },
  { value: '6-10', label: '6–10', hint: 'Par over' },
  { value: '11+', label: '11+', hint: 'Big over' },
];

export function PredictionsPanel({
  matchId,
  snapshot,
  onRequireAuth,
  onNotify,
}: PredictionsPanelProps) {
  const { user, authFetch } = useAuth();
  const [selectedBucket, setSelectedBucket] = useState<PredictionBucket>('6-10');
  const [myPredictions, setMyPredictions] = useState<PredictionRecord[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const currentInnings = snapshot.match.currentInnings;
  const currentOver = snapshot.score?.currentOver ?? 1;
  const targetOver = Math.min(snapshot.match.maxOvers, currentOver + 1);
  const canPredictNextOver = currentOver < snapshot.match.maxOvers;
  const ballsLeftInCurrentOver = 6 - ((snapshot.score?.legalBalls ?? 0) % 6);

  const loadMyPredictions = useCallback(async () => {
    if (!user) {
      setMyPredictions([]);
      return;
    }
    try {
      const res = await authFetch(`/api/matches/${encodeURIComponent(matchId)}/predictions/me`);
      if (res.ok) {
        const data = (await res.json()) as { predictions?: PredictionRecord[] };
        setMyPredictions(data.predictions ?? []);
      }
    } catch {
      // Non-fatal
    }
  }, [authFetch, matchId, user]);

  useEffect(() => {
    void loadMyPredictions();
  }, [loadMyPredictions, snapshot.score?.currentOver, snapshot.match.currentInnings]);

  const existingForTarget = myPredictions.find(
    (p) => p.innings === currentInnings && p.over === targetOver,
  );

  const handleSubmit = async () => {
    if (!user) {
      onRequireAuth();
      return;
    }
    setSubmitting(true);
    try {
      const res = await authFetch(`/api/matches/${encodeURIComponent(matchId)}/predictions`, {
        method: 'POST',
        body: JSON.stringify({
          innings: currentInnings,
          over: targetOver,
          bucket: selectedBucket,
        }),
      });
      const data = (await res.json()) as { error?: string; prediction?: PredictionRecord };
      if (!res.ok) {
        onNotify(data.error ?? 'Could not lock prediction.', 'err');
        return;
      }
      onNotify(`Locked ${selectedBucket} runs for Over ${targetOver}.`, 'ok');
      await loadMyPredictions();
    } catch {
      onNotify('Network error submitting prediction.', 'err');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      aria-label="Over predictions"
      className="rounded-2xl border border-white/10 bg-[#0F1624] p-5"
    >
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-wide text-white">
            Predict the Next Over
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Exact bucket: 10 pts · Adjacent bucket: 3 pts · Locks when over starts
          </p>
        </div>
        {canPredictNextOver && (
          <span className="font-mono text-xs text-lime-400 tabular-nums whitespace-nowrap">
            {ballsLeftInCurrentOver} ball{ballsLeftInCurrentOver === 1 ? '' : 's'} left
          </span>
        )}
      </div>

      {!canPredictNextOver ? (
        <div className="rounded-xl border border-white/10 bg-[#070B14] px-4 py-5 text-center text-sm text-slate-400">
          Final over in progress. Next predictions open when the next innings begins.
        </div>
      ) : existingForTarget ? (
        <div className="rounded-xl border border-lime-400/30 bg-lime-400/10 p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-lime-300">
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            Locked for Innings {existingForTarget.innings}, Over {existingForTarget.over}
          </div>
          <p className="mt-1.5 font-display text-3xl font-bold text-white tabular-nums">
            {existingForTarget.bucket} runs
          </p>
          <p className="mt-1 text-xs text-slate-300">
            Scores automatically after the 6th legal delivery of Over {existingForTarget.over}.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between text-xs text-slate-300">
            <span>
              Innings {currentInnings} · Target Over{' '}
              <strong className="font-mono text-white tabular-nums">{targetOver}</strong>
            </span>
            <span className="text-slate-500">1 pick per over</span>
          </div>

          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Select runs bucket">
            {BUCKETS.map((b) => {
              const active = selectedBucket === b.value;
              return (
                <button
                  key={b.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setSelectedBucket(b.value)}
                  className={`flex min-h-[68px] flex-col items-center justify-center rounded-xl border px-2 py-2.5 text-center transition-colors ${
                    active
                      ? 'border-lime-400 bg-lime-400/15 text-white'
                      : 'border-white/10 bg-[#070B14] text-slate-300 hover:border-white/25 hover:text-white'
                  }`}
                >
                  <span className="font-display text-2xl font-bold leading-none tabular-nums">
                    {b.label}
                  </span>
                  <span className="mt-1 text-[11px] text-slate-400">{b.hint}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={handleSubmit}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-lime-400 px-4 py-2.5 text-sm font-semibold text-[#070B14] transition-colors hover:bg-lime-300 disabled:opacity-50"
          >
            <Trophy className="h-4 w-4" aria-hidden="true" />
            {user
              ? submitting
                ? 'Locking...'
                : `Lock ${selectedBucket} for Over ${targetOver}`
              : 'Sign In to Predict'}
          </button>
        </div>
      )}

      {/* Recent prediction history */}
      {user && (
        <div className="mt-5 border-t border-white/10 pt-4">
          <h3 className="mb-2.5 text-xs font-semibold text-slate-300">Your Recent Picks</h3>
          {myPredictions.length === 0 ? (
            <p className="text-xs text-slate-500">No predictions yet. Pick your first over above.</p>
          ) : (
            <ul className="divide-y divide-white/[0.06]">
              {myPredictions.slice(0, 6).map((p) => (
                <li key={p.id} className="flex items-center justify-between py-2 text-xs">
                  <div className="text-slate-300 tabular-nums">
                    Inn {p.innings} · Over {p.over} ·{' '}
                    <span className="font-semibold text-white">{p.bucket}</span>
                  </div>
                  <div className="font-mono tabular-nums">
                    {p.status === 'scored' ? (
                      <span
                        className={
                          (p.pointsAwarded ?? 0) === 10
                            ? 'font-semibold text-lime-400'
                            : (p.pointsAwarded ?? 0) === 3
                              ? 'text-sky-300'
                              : 'text-slate-400'
                        }
                      >
                        {p.actualRuns}r · +{p.pointsAwarded} pts
                      </span>
                    ) : (
                      <span className="text-slate-500">Pending</span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
