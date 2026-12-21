import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Send } from 'lucide-react';
import { useAuth } from '../hooks/useAuth.tsx';
import type { ChatMessageRecord } from '../types/match.ts';

interface FanChatPanelProps {
  matchId: string;
  messages: ChatMessageRecord[];
  onRequireAuth: () => void;
  onNotify: (message: string, tone?: 'ok' | 'err') => void;
}

export function FanChatPanel({
  matchId,
  messages,
  onRequireAuth,
  onNotify,
}: FanChatPanelProps) {
  const { user, authFetch } = useAuth();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const listEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length]);

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    const trimmed = text.trim();
    if (!trimmed) return;

    setSending(true);
    setInlineError(null);
    try {
      const res = await authFetch(`/api/matches/${encodeURIComponent(matchId)}/chat`, {
        method: 'POST',
        body: JSON.stringify({ text: trimmed }),
      });
      const data = (await res.json()) as { error?: string; moderated?: boolean };
      if (!res.ok) {
        const msg =
          res.status === 422
            ? `Blocked by moderation: ${data.error ?? 'Please keep chat respectful.'}`
            : res.status === 429
              ? data.error ?? 'Slow down — max 5 messages per 10 seconds.'
              : data.error ?? 'Could not send message.';
        setInlineError(msg);
        onNotify(msg, 'err');
        return;
      }
      setText('');
    } catch {
      setInlineError('Network error sending message.');
    } finally {
      setSending(false);
    }
  };

  return (
    <section
      aria-label="Live fan chat"
      className="flex h-[460px] flex-col rounded-2xl border border-white/10 bg-[#0F1624] p-5"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-wide text-white">Fan Chat</h2>
          <p className="mt-0.5 text-xs text-slate-400">
            AI-moderated · 5 msgs / 10s limit
          </p>
        </div>
        <span className="font-mono text-xs text-slate-400 tabular-nums">{messages.length}</span>
      </div>

      <div
        className="flex-1 space-y-3 overflow-y-auto rounded-xl bg-[#070B14] p-3.5"
        aria-live="polite"
      >
        {messages.length === 0 ? (
          <div className="flex h-full items-center justify-center text-center text-xs text-slate-500">
            No messages yet. Cheer on the chase or call the next boundary.
          </div>
        ) : (
          messages.map((m) => {
            const isMine = user?.id === m.userId;
            const timeLabel = new Date(m.createdAt).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            });
            return (
              <div key={m.id} className="space-y-0.5">
                <div className="flex items-baseline gap-2 text-xs">
                  <span className={`font-semibold ${isMine ? 'text-lime-400' : 'text-sky-300'}`}>
                    {m.userName}
                  </span>
                  <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                    {timeLabel}
                  </span>
                </div>
                <p className="break-words text-sm leading-snug text-slate-200">{m.text}</p>
              </div>
            );
          })
        )}
        <div ref={listEndRef} />
      </div>

      {inlineError && (
        <div
          role="alert"
          className="mt-2.5 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-200"
        >
          {inlineError}
        </div>
      )}

      <form onSubmit={handleSend} className="mt-3 flex gap-2">
        <label htmlFor="fan-chat-input" className="sr-only">
          Write a chat message
        </label>
        <input
          id="fan-chat-input"
          type="text"
          value={text}
          maxLength={400}
          onChange={(e) => setText(e.target.value)}
          placeholder={user ? 'React to the match...' : 'Sign in to join fan chat...'}
          className="min-h-[44px] flex-1 rounded-lg border border-white/10 bg-[#070B14] px-3.5 text-sm text-white placeholder-slate-500 focus:border-lime-400 focus:outline-none"
        />
        <button
          type="submit"
          disabled={sending}
          aria-label="Send chat message"
          className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg bg-lime-400 px-3.5 text-[#070B14] transition-colors hover:bg-lime-300 disabled:opacity-50"
        >
          <Send className="h-4 w-4" aria-hidden="true" />
        </button>
      </form>
    </section>
  );
}
