import { useMemo, useState } from 'react';
import { BarChart2, Check } from 'lucide-react';
import type { LivePollRecord } from '../types/match.ts';

interface LiveFanPollPanelProps {
  matchId: string;
  polls: LivePollRecord[];
  onNotify: (message: string, tone?: 'ok' | 'err' | 'wicket') => void;
  onPollUpdate: (poll: LivePollRecord) => void;
}

const VOTES_STORAGE_KEY = 'krikbuzz_poll_votes';
const VOTER_ID_KEY = 'krikbuzz_voter_id';

function getOrCreateVoterKey(): string {
  try {
    let existing = window.localStorage.getItem(VOTER_ID_KEY);
    if (!existing) {
      existing = `v-${Math.random().toString(36).slice(2, 10)}-${Date.now().toString(36)}`;
      window.localStorage.setItem(VOTER_ID_KEY, existing);
    }
    return existing;
  } catch {
    return `v-${Math.random().toString(36).slice(2, 10)}`;
  }
}

function loadSavedVotes(matchId: string): Record<string, string> {
  try {
    const raw = window.localStorage.getItem(`${VOTES_STORAGE_KEY}_${matchId}`);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export function LiveFanPollPanel({
  matchId,
  polls,
  onNotify,
  onPollUpdate,
}: LiveFanPollPanelProps) {
  const [activePollId, setActivePollId] = useState<string>('');
  const [votedMap, setVotedMap] = useState<Record<string, string>>(() => loadSavedVotes(matchId));
  const [submittingId, setSubmittingId] = useState<string | null>(null);

  const activePoll = useMemo(() => {
    if (polls.length === 0) return null;
    return polls.find((p) => p.id === activePollId) ?? polls[0];
  }, [activePollId, polls]);

  if (!activePoll) {
    return null;
  }

  const chosenOptionId = votedMap[activePoll.id];
  const hasVoted = Boolean(chosenOptionId);
  const total = Math.max(1, activePoll.totalVotes);

  const handleVote = async (optionId: string) => {
    if (hasVoted || submittingId) return;
    setSubmittingId(optionId);
    try {
      const voterKey = getOrCreateVoterKey();
      const res = await fetch(
        `/api/matches/${encodeURIComponent(matchId)}/polls/${encodeURIComponent(activePoll.id)}/vote`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ optionId, voterKey }),
        },
      );
      const data = (await res.json().catch(() => ({}))) as {
        poll?: LivePollRecord;
        error?: string;
      };
      if (res.status === 409) {
        const next = { ...votedMap, [activePoll.id]: optionId };
        setVotedMap(next);
        try {
          window.localStorage.setItem(`${VOTES_STORAGE_KEY}_${matchId}`, JSON.stringify(next));
        } catch {
          // Ignore storage quota issues
        }
        onNotify(data.error ?? 'You have already voted in this poll.');
        return;
      }
      if (!res.ok || !data.poll) {
        throw new Error(data.error ?? 'Could not submit vote.');
      }

      onPollUpdate(data.poll);
      const next = { ...votedMap, [activePoll.id]: optionId };
      setVotedMap(next);
      try {
        window.localStorage.setItem(`${VOTES_STORAGE_KEY}_${matchId}`, JSON.stringify(next));
      } catch {
        // Ignore storage quota issues
      }
      onNotify('Vote recorded live.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not submit vote.', 'err');
    } finally {
      setSubmittingId(null);
    }
  };

  return (
    <section
      aria-label="Live fan poll"
      className="rounded-2xl border border-white/10 bg-[#0F1624] p-5"
    >
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-display text-2xl font-bold tracking-wide text-white">
            <BarChart2 className="h-5 w-5 text-sky-400" aria-hidden="true" />
            Live Fan Poll
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">{activePoll.subtitle}</p>
        </div>
        <span className="font-mono text-xs text-slate-400 tabular-nums">
          {activePoll.totalVotes} votes
        </span>
      </div>

      {/* Poll switcher */}
      {polls.length > 1 && (
        <div className="mb-3 flex items-center gap-1.5" role="tablist" aria-label="Choose poll">
          {polls.map((poll, idx) => {
            const active = poll.id === activePoll.id;
            return (
              <button
                key={poll.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActivePollId(poll.id)}
                className={`min-h-[30px] rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'border-sky-400 bg-sky-400/15 text-sky-200'
                    : 'border-white/10 bg-[#070B14] text-slate-400 hover:text-white'
                }`}
              >
                Poll {idx + 1}
              </button>
            );
          })}
        </div>
      )}

      <p className="mb-3 text-sm font-semibold text-white">{activePoll.question}</p>

      <div className="space-y-2">
        {activePoll.options.map((opt) => {
          const pct = activePoll.totalVotes > 0 ? Math.round((opt.votes / total) * 100) : 0;
          const isSelected = chosenOptionId === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              disabled={hasVoted || Boolean(submittingId)}
              onClick={() => void handleVote(opt.id)}
              className={`relative w-full overflow-hidden rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                isSelected
                  ? 'border-lime-400/50 bg-[#070B14]'
                  : hasVoted
                    ? 'border-white/[0.08] bg-[#070B14] cursor-default'
                    : 'border-white/10 bg-[#070B14] hover:border-sky-400/50 hover:bg-white/[0.03]'
              }`}
            >
              {hasVoted && (
                <div
                  className={`pointer-events-none absolute inset-y-0 left-0 transition-all duration-300 ${
                    isSelected ? 'bg-lime-400/20' : 'bg-sky-400/10'
                  }`}
                  style={{ width: `${pct}%` }}
                  aria-hidden="true"
                />
              )}
              <div className="relative z-10 flex items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium text-white">
                  {isSelected && <Check className="h-3.5 w-3.5 text-lime-400" aria-hidden="true" />}
                  {opt.label}
                </span>
                {hasVoted ? (
                  <span className="font-mono font-semibold text-slate-200 tabular-nums">
                    {pct}%
                  </span>
                ) : (
                  <span className="text-[11px] text-slate-500">Vote</span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {hasVoted && (
        <p className="mt-2.5 text-[11px] text-slate-400">
          Live results update automatically as fans vote.
        </p>
      )}
    </section>
  );
}
