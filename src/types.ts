export type Role = 'debater' | 'speaker' | 'poet' | 'judge' | 'admin';

export interface Participant {
  id: string;
  name: string;
  email: string;
  role: Role;
  points: number; // For leaderboard
  bio?: string;
  category: string; // Main area of interest: e.g., 'Debate', 'Public Speaking', 'Poetry'
  teamId?: string;
  avatarColor: string;
  wins?: number;
  losses?: number;
}

export interface Team {
  id: string;
  name: string;
  memberIds: [string, string, string]; // Exactly 3 members
  totalPoints: number;
  wins: number;
  losses: number;
  createdAt: string;
}

export type CategoryKey = 'collegiate_debate' | 'public_speaking' | 'poetry_slam';

export interface DebateCategory {
  key: CategoryKey;
  name: string;
  icon: string;
  description: string;
  speechDurationSeconds: number;
  rubricCriteria: {
    name: string;
    description: string;
    maxScore: number;
  }[];
}

export interface Speech {
  id: string;
  speakerId: string;
  speakerName: string;
  teamSide?: 'proposition' | 'opposition';
  category?: CategoryKey;
  formatVariant?: string; // 'Keynote' | 'Impromptu' | 'Persuasive' | 'Spoken Word' | 'Slam Duel'
  title: string;
  durationSeconds: number;
  audioUrl?: string;
  videoUrl?: string; // If using webcam
  transcript?: string;
  tempoBpm?: number;
  cadenceScore?: number;
  snapsCount?: number;
  applauseCount?: number;
  fireCount?: number;
  timestamp: string;
}

export interface MatchScore {
  id: string;
  matchId: string;
  judgeId: string;
  judgeName: string;
  speakerId: string;
  scores: {
    [criterionName: string]: number; // e.g. Content: 8, Style: 9
  };
  feedback: string;
  totalScore: number;
  timestamp: string;
}

export interface Match {
  id: string;
  title: string;
  category: CategoryKey;
  status: 'idle' | 'warmup' | 'live' | 'scoring' | 'completed';
  teamPropId: string; // Proposition Team or Solo Speaker 1
  teamOppId: string; // Opposition Team or Solo Speaker 2 / Panel
  winner?: 'proposition' | 'opposition' | 'tie' | 'pending';
  propTotalScore?: number;
  oppTotalScore?: number;
  officialVerdict?: string;
  completedAt?: string;
  presidingJudgeId?: string;
  presidingJudgeName?: string;
  speakerSequence: {
    id: string;
    name: string;
    teamSide: 'proposition' | 'opposition';
    position: string;
    completed: boolean;
  }[];
  activeWordLimit?: number;
  currentSpeechIndex: number; // index into speakerSequence
  isTimerRunning: boolean;
  timeRemaining: number; // in seconds
  scores: MatchScore[];
  speeches: Speech[];
}

export interface IceServerConfig {
  urls: string | string[];
  username?: string;
  credential?: string;
}

export interface WebRtcConfig {
  iceServers: IceServerConfig[];
  turnHost: string;
  turnPort: string;
  stunServers: { urls: string }[];
  auth: {
    username: string;
    credential: string;
    expiresAt: string;
  };
}

export const DEBATE_CATEGORIES: Record<CategoryKey, DebateCategory> = {
  public_speaking: {
    key: 'public_speaking',
    name: 'Oratorical & Impromptu Podium',
    icon: 'Mic',
    description: 'Solo or structured persuasive speaking. Focuses on keynote storytelling, structural pacing, teleprompter delivery, and spontaneous impromptu rhetoric.',
    speechDurationSeconds: 120,
    rubricCriteria: [
      { name: 'Structure & Narrative Arc', description: 'Compelling opening hook, logical thematic progression, and climax resolution.', maxScore: 30 },
      { name: 'Delivery, Cadence & Poise', description: 'Vocal projection, deliberate pauses, body poise, eye contact, and emotional conviction.', maxScore: 40 },
      { name: 'Persuasion & Audience Impact', description: 'Human connection, psychological resonance, and a lasting call to action.', maxScore: 30 }
    ]
  },
  poetry_slam: {
    key: 'poetry_slam',
    name: 'Street Poetry & Spoken Word Slam',
    icon: 'Flame',
    description: 'Where rhythm meets raw emotion. Spoken-word and slam contests focusing on lyrical wordplay, flow state cadence, rhythm meter, and crowd energy.',
    speechDurationSeconds: 120,
    rubricCriteria: [
      { name: 'Originality & Metaphorical Depth', description: 'Linguistic inventiveness, layered metaphors, rhyme ingenuity, and imagery.', maxScore: 40 },
      { name: 'Flow State, Rhythm & Cadence', description: 'Breath control, rhythmic tempo sync, modulation between quiet vulnerability and explosive projection.', maxScore: 30 },
      { name: 'Emotional Resonance & Crowd Snaps', description: 'Authenticity, visceral impact, stage command, and audience connection.', maxScore: 30 }
    ]
  },
  collegiate_debate: {
    key: 'collegiate_debate',
    name: '3v3 Parliamentary Debate',
    icon: 'Shield',
    description: 'A structured, quick-witted clash of intellect. Teams of 3 challenge resolutions on politics, ethics, and technology in alternating speaker formats.',
    speechDurationSeconds: 120,
    rubricCriteria: [
      { name: 'Content & Logical Links', description: 'Strength of logical links, evidence validity, framing, and depth of analytical warranting.', maxScore: 30 },
      { name: 'Style & Presentation Command', description: 'Rhetorical clarity, poise, tone variance, pace control, and commanding stage presence.', maxScore: 30 },
      { name: 'Refutation & Clash Mastery', description: 'Clarity and efficacy in dismantling opponents arguments and defending core clash points.', maxScore: 40 }
    ]
  }
};
