import { Participant, Team, Match, MatchScore, Speech } from './types';

export const INITIAL_PARTICIPANTS: Participant[] = [
  // Team A (Sophists)
  {
    id: 'p1',
    name: 'Zeno of Elea',
    email: 'zeno.elea@debate.edu',
    role: 'debater',
    points: 1250,
    bio: 'Captain of The Sophists. Specializes in rhetorical paradoxes and logical deconstructions.',
    category: 'collegiate_debate',
    teamId: 'team-sophists',
    avatarColor: 'from-amber-400 to-orange-500',
    wins: 14,
    losses: 4
  },
  {
    id: 'p2',
    name: 'Socrates of Athens',
    email: 'socrates@debate.edu',
    role: 'debater',
    points: 1420,
    bio: 'Inquisitive street debater. Known for questioning premises and leaving opponents in complete gridlock.',
    category: 'collegiate_debate',
    teamId: 'team-sophists',
    avatarColor: 'from-emerald-400 to-teal-500',
    wins: 16,
    losses: 2
  },
  {
    id: 'p3',
    name: 'Gorgias of Leontini',
    email: 'gorgias@debate.edu',
    role: 'debater',
    points: 1100,
    bio: 'Masters the power of persuasion and aesthetic speech delivery. A legendary Sophist orator.',
    category: 'collegiate_debate',
    teamId: 'team-sophists',
    avatarColor: 'from-blue-400 to-indigo-500',
    wins: 11,
    losses: 7
  },

  // Team B (Academicians)
  {
    id: 'p4',
    name: 'Plato of Athens',
    email: 'plato@academy.edu',
    role: 'debater',
    points: 1350,
    bio: 'Founder of the Academy. Writes dialogues, seeks absolute truths, and delivers highly structured responses.',
    category: 'collegiate_debate',
    teamId: 'team-academy',
    avatarColor: 'from-purple-400 to-pink-500',
    wins: 15,
    losses: 3
  },
  {
    id: 'p5',
    name: 'Aristotle of Stagira',
    email: 'aristotle@lyceum.edu',
    role: 'debater',
    points: 1390,
    bio: 'The father of formal logic. Masters Ethos, Pathos, and Logos in perfect equilibrium.',
    category: 'collegiate_debate',
    teamId: 'team-academy',
    avatarColor: 'from-rose-400 to-red-500',
    wins: 15,
    losses: 3
  },
  {
    id: 'p6',
    name: 'Diogenes of Sinope',
    email: 'diogenes@barrel.org',
    role: 'debater',
    points: 980,
    bio: 'Cynic street orator. Uses extreme satire, raw public speaking, and physical comedy to dismantle dogmas.',
    category: 'collegiate_debate',
    teamId: 'team-academy',
    avatarColor: 'from-gray-500 to-slate-700',
    wins: 9,
    losses: 9
  },

  // Unaffiliated Debaters & Poets
  {
    id: 'p20',
    name: 'Sappho of Lesbos',
    email: 'sappho@poetry.org',
    role: 'debater',
    points: 1450,
    bio: 'Lyrical genius and street slam poet. Rhyming schemes, deep raw emotion, and magnetic voice modulation.',
    category: 'poetry_slam',
    avatarColor: 'from-fuchsia-400 to-purple-600',
    wins: 18,
    losses: 2
  },
  {
    id: 'p21',
    name: 'Cicero of Rome',
    email: 'marcus.cicero@senate.gov',
    role: 'debater',
    points: 1400,
    bio: 'Classic public speaker. Famous for sweeping arguments, perfect cadence, and high emotional resonance.',
    category: 'public_speaking',
    avatarColor: 'from-cyan-400 to-blue-600',
    wins: 17,
    losses: 3
  },

  // Judges
  {
    id: 'p7',
    name: 'Hypatia of Alexandria',
    email: 'hypatia@museum.org',
    role: 'judge',
    points: 500,
    bio: 'Distinguished critical analyst and mathematician. Judges on absolute clarity, logic structures, and refutation accuracy.',
    category: 'collegiate_debate',
    avatarColor: 'from-yellow-400 to-amber-600'
  },
  {
    id: 'p8',
    name: 'Marcus Aurelius',
    email: 'emperor.marcus@stoic.com',
    role: 'judge',
    points: 400,
    bio: 'Philosopher of self-discipline. Evaluates style, strategic poise, emotional maturity, and clarity of intent.',
    category: 'public_speaking',
    avatarColor: 'from-violet-400 to-indigo-600'
  },

  // Admin
  {
    id: 'p9',
    name: 'Zeno of Citium',
    email: 'zenotopaz@gmail.com', // Match context's email
    role: 'admin',
    points: 1000,
    bio: 'The Founder of Stoicism. Lead Event Director of arequipe debate structures.',
    category: 'collegiate_debate',
    avatarColor: 'from-neutral-700 to-black'
  }
];

export const INITIAL_TEAMS: Team[] = [
  {
    id: 'team-sophists',
    name: 'The Sophists',
    memberIds: ['p1', 'p2', 'p3'],
    totalPoints: 3770,
    wins: 14,
    losses: 4,
    createdAt: '2026-01-15T12:00:00Z'
  },
  {
    id: 'team-academy',
    name: 'The Academicians',
    memberIds: ['p4', 'p5', 'p6'],
    totalPoints: 3720,
    wins: 15,
    losses: 3,
    createdAt: '2026-01-18T12:00:00Z'
  }
];

// Past speeches & recordings to showcase
export const INITIAL_SPEECHES: Speech[] = [
  {
    id: 's1',
    speakerId: 'p1',
    speakerName: 'Zeno of Elea',
    teamSide: 'proposition',
    title: 'The Paradox of Motion & Progression',
    durationSeconds: 118,
    transcript: 'If we analyze movement carefully, an arrow in flight is at any instant at rest. It is a series of static frames. Hence, progress is not a straight line, but a series of deliberate stillness blocks. In this debate arena, we do not leap to victory; we traverse infinite halves of our rhetorical grounds...',
    timestamp: '2026-05-19T14:30:00Z'
  },
  {
    id: 's2',
    speakerId: 'p5',
    speakerName: 'Aristotle of Stagira',
    teamSide: 'opposition',
    title: 'Countering Paradoxes with Formal Empiricism',
    durationSeconds: 120,
    transcript: 'My opponent proposes that the arrow does not move. But he confuses mathematical infinity with physical continuity. The eye perceives the continuous, the mind must synthesize logic with reality. We do not win debates with clever wordplay that denies natural laws. Let us speak of the real street, real hunger, and actual justice...',
    timestamp: '2026-05-19T14:40:00Z'
  },
  {
    id: 's3',
    speakerId: 'p20',
    speakerName: 'Sappho of Lesbos',
    title: 'Sweet Bitter Rhythm of the Street',
    durationSeconds: 88,
    transcript: 'The street knows no armor. Like wind slamming the oak branches on the slopes, love and rhetoric shake our ribs. Listen to the click-clack of footsteps on the cobblestone Zeno arena. This is where we carve our verses into the sunset, where the only crown is the absolute truth of our fragile human pulse...',
    timestamp: '2026-05-18T18:15:00Z'
  }
];

export const INITIAL_MATCH: Match = {
  id: 'match-live-1',
  title: 'Inaugural Zeno Street Duel: Motion vs Continuity',
  category: 'collegiate_debate',
  status: 'idle',
  teamPropId: 'team-sophists',
  teamOppId: 'team-academy',
  speakerSequence: [
    { id: 'p1', name: 'Zeno of Elea', teamSide: 'proposition', position: '1st Speaker', completed: false },
    { id: 'p4', name: 'Plato of Athens', teamSide: 'opposition', position: '1st Speaker', completed: false },
    { id: 'p2', name: 'Socrates of Athens', teamSide: 'proposition', position: '2nd Speaker', completed: false },
    { id: 'p5', name: 'Aristotle of Stagira', teamSide: 'opposition', position: '2nd Speaker', completed: false },
    { id: 'p3', name: 'Gorgias of Leontini', teamSide: 'proposition', position: '3rd Speaker', completed: false },
    { id: 'p6', name: 'Diogenes of Sinope', teamSide: 'opposition', position: '3rd Speaker', completed: false }
  ],
  currentSpeechIndex: 0,
  isTimerRunning: false,
  timeRemaining: 120, // matching collegiate_debate
  scores: [],
  speeches: []
};
