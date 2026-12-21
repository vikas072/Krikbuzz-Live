import { useState, type FormEvent } from 'react';
import { Mic, MicOff, Send } from 'lucide-react';

interface AskMatchPanelProps {
  matchId: string;
}

interface QaItem {
  id: number;
  question: string;
  answer: string;
  source: string;
}

const SUGGESTED_QUESTIONS = [
  'Who is the top scorer?',
  'What is the current run rate?',
  'How many wickets have fallen?',
  'How many sixes have been hit?',
  'Who has taken the most wickets?',
];

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function AskMatchPanel({ matchId }: AskMatchPanelProps) {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState<QaItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [listening, setListening] = useState(false);

  const ask = async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/matches/${encodeURIComponent(matchId)}/ask`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: trimmed }),
      });
      const data = (await res.json()) as { answer?: string; source?: string; error?: string };
      if (!res.ok || !data.answer) {
        setError(data.error ?? 'Could not answer your question.');
        return;
      }
      setHistory((prev) => [
        {
          id: Date.now(),
          question: trimmed,
          answer: data.answer!,
          source: data.source ?? 'ai',
        },
        ...prev.slice(0, 9),
      ]);
      setQuestion('');
    } catch {
      setError('Network error while asking the match.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void ask(question);
  };

  const handleVoice = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const SpeechRec = win.SpeechRecognition ?? win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setError('Voice input is not supported in this browser.');
      return;
    }

    const recognition = new SpeechRec();
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    setListening(true);
    setError(null);

    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript ?? '';
      if (transcript) {
        setQuestion(transcript);
        void ask(transcript);
      }
    };
    recognition.onerror = () => {
      setListening(false);
    };
    recognition.onend = () => {
      setListening(false);
    };
    recognition.start();
  };

  return (
    <section
      aria-label="Ask the match AI assistant"
      className="rounded-2xl border border-white/10 bg-[#0F1624] p-5"
    >
      <div className="mb-3">
        <h2 className="font-display text-2xl font-bold tracking-wide text-white">
          Ask the Match
        </h2>
        <p className="mt-0.5 text-xs text-slate-400">
          Grounded strictly in stored live data · Refuses unrecorded stats
        </p>
      </div>

      <div className="mb-3 flex flex-wrap gap-1.5">
        {SUGGESTED_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={loading}
            onClick={() => void ask(q)}
            className="min-h-[34px] rounded-lg border border-white/10 bg-[#070B14] px-2.5 py-1 text-xs text-slate-300 transition-colors hover:border-sky-400/50 hover:text-white disabled:opacity-50"
          >
            {q}
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="flex gap-2">
        <label htmlFor="ask-match-input" className="sr-only">
          Ask a question about the live match
        </label>
        <input
          id="ask-match-input"
          type="text"
          value={question}
          maxLength={300}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about score, run rate, wickets, top scorer..."
          className="min-h-[44px] flex-1 rounded-lg border border-white/10 bg-[#070B14] px-3.5 text-sm text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none"
        />
        <button
          type="button"
          onClick={handleVoice}
          aria-label="Ask with voice"
          title="Voice question"
          className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border transition-colors ${
            listening
              ? 'border-red-400 bg-red-500/20 text-red-200'
              : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
          }`}
        >
          {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
        </button>
        <button
          type="submit"
          disabled={loading}
          aria-label="Submit question"
          className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg bg-sky-400 px-3.5 text-[#070B14] transition-colors hover:bg-sky-300 disabled:opacity-50"
        >
          <Send className="h-4 w-4" aria-hidden="true" />
        </button>
      </form>

      {error && (
        <div role="alert" className="mt-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-200">
          {error}
        </div>
      )}

      <div className="mt-4 space-y-3">
        {loading && (
          <div className="rounded-xl bg-[#070B14] p-3 text-xs text-sky-300">
            Checking stored match data...
          </div>
        )}
        {history.length === 0 && !loading ? (
          <p className="text-xs text-slate-500">
            Try asking a live stat question — or test guardrails with &quot;What is the weather in London?&quot;.
          </p>
        ) : (
          history.map((item) => (
            <div key={item.id} className="rounded-xl border border-white/[0.07] bg-[#070B14] p-3.5">
              <p className="text-xs font-medium text-sky-300">{item.question}</p>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-100">{item.answer}</p>
              <p className="mt-1.5 text-[11px] text-slate-500">
                Grounded in live PostgreSQL records · {item.source === 'ai' ? 'AI Analyst' : 'Verified Lookup'}
              </p>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
