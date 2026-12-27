export interface PollOption {
  id: string;
  label: string;
  votes: number;
}

export interface LivePoll {
  id: string;
  question: string;
  subtitle: string;
  options: PollOption[];
  totalVotes: number;
  updatedAt: string;
}

interface InternalPoll {
  id: string;
  question: string;
  subtitle: string;
  options: PollOption[];
  voters: Set<string>;
  updatedAt: Date;
}

const pollsByMatch = new Map<string, InternalPoll[]>();

function createDefaultPolls(teamA: string, teamB: string): InternalPoll[] {
  const now = new Date();
  return [
    {
      id: 'match-winner',
      question: 'Who wins from here?',
      subtitle: 'Live fan pulse across the stadium',
      options: [
        { id: 'teamA', label: teamA, votes: 42 },
        { id: 'teamB', label: teamB, votes: 31 },
        { id: 'thriller', label: 'Last-over thriller', votes: 19 },
      ],
      voters: new Set<string>(),
      updatedAt: now,
    },
    {
      id: 'phase-call',
      question: 'Scoring rate over the next 3 overs?',
      subtitle: 'Call the upcoming momentum phase',
      options: [
        { id: 'surge', label: '10+ RPO assault', votes: 36 },
        { id: 'steady', label: '7–9 RPO steady', votes: 28 },
        { id: 'squeeze', label: 'Under 7 RPO squeeze', votes: 14 },
      ],
      voters: new Set<string>(),
      updatedAt: now,
    },
    {
      id: 'impact-role',
      question: 'Who decides the finish?',
      subtitle: 'Vote the decisive role tonight',
      options: [
        { id: 'batter', label: 'Power-hitter', votes: 33 },
        { id: 'pacer', label: 'Death-overs pacer', votes: 27 },
        { id: 'spinner', label: 'Middle-overs spinner', votes: 16 },
      ],
      voters: new Set<string>(),
      updatedAt: now,
    },
  ];
}

function serializePoll(poll: InternalPoll): LivePoll {
  const totalVotes = poll.options.reduce((sum, opt) => sum + opt.votes, 0);
  return {
    id: poll.id,
    question: poll.question,
    subtitle: poll.subtitle,
    options: poll.options.map((opt) => ({ ...opt })),
    totalVotes,
    updatedAt: poll.updatedAt.toISOString(),
  };
}

function ensureMatchPolls(matchId: string, teamA = 'India Blue', teamB = 'Australia Gold'): InternalPoll[] {
  let list = pollsByMatch.get(matchId);
  if (!list) {
    list = createDefaultPolls(teamA, teamB);
    pollsByMatch.set(matchId, list);
  }
  return list;
}

export function getMatchPolls(matchId: string, teamA?: string, teamB?: string): LivePoll[] {
  return ensureMatchPolls(matchId, teamA, teamB).map(serializePoll);
}

export function castPollVote(
  matchId: string,
  pollId: string,
  optionId: string,
  voterKey: string,
): { ok: true; poll: LivePoll } | { ok: false; status: 404 | 409; error: string } {
  const list = ensureMatchPolls(matchId);
  const poll = list.find((p) => p.id === pollId);
  if (!poll) {
    return { ok: false, status: 404, error: 'Poll not found.' };
  }

  const normalizedVoter = voterKey.trim();
  if (normalizedVoter && poll.voters.has(normalizedVoter)) {
    return { ok: false, status: 409, error: 'You have already voted in this poll.' };
  }

  const option = poll.options.find((o) => o.id === optionId);
  if (!option) {
    return { ok: false, status: 404, error: 'Selected poll option not found.' };
  }

  option.votes += 1;
  if (normalizedVoter) {
    poll.voters.add(normalizedVoter);
  }
  poll.updatedAt = new Date();
  return { ok: true, poll: serializePoll(poll) };
}
