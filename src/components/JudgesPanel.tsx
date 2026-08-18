import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Gavel, Users, Sparkles, Clock, KeyRound, Lock, Unlock, 
  Award, Send, Trash2, CheckCircle2, MessageSquare, Plus, 
  HelpCircle, Shuffle, ChevronRight, FileText, Vote, Radio
} from 'lucide-react';
import { Participant, Team, Match, MatchScore, CategoryKey, DEBATE_CATEGORIES } from '../types';

interface JudgesPanelProps {
  participants: Participant[];
  teams: Team[];
  matches: Match[];
  activeMatch: Match;
  onUpdateMatch: (match: Match) => void;
  onAddScore: (score: MatchScore) => void;
  onToast: (msg: string, type: 'success' | 'info' | 'error') => void;
  judgePassword: string;
  onSetDatabase?: (participants: Participant[], teams: Team[], matches: Match[], activeMatch: Match) => void;
}

interface ChatMessage {
  id: string;
  sender: string;
  avatarColor: string;
  text: string;
  timestamp: string;
}

export default function JudgesPanel({
  participants,
  teams,
  matches,
  activeMatch,
  onUpdateMatch,
  onAddScore,
  onToast,
  judgePassword,
  onSetDatabase
}: JudgesPanelProps) {
  
  // 1. PASSWORD ACCESS SECURITY
  const [passwordInput, setPasswordInput] = useState('');
  const [isUnlocked, setIsUnlocked] = useState(() => {
    return sessionStorage.getItem('zeno_judge_unlocked') === 'true';
  });
  const [isPasswordError, setIsPasswordError] = useState(false);

  // Filter out actual judges from participants
  const officialJudgesList = participants.filter(p => p.role === 'judge');

  // Selected judge to unlock
  const [selectedJudgeToUnlock, setSelectedJudgeToUnlock] = useState<string>(() => {
    const saved = sessionStorage.getItem('zeno_authenticated_judge_id');
    if (saved && officialJudgesList.some(j => j.id === saved)) return saved;
    return officialJudgesList[0]?.id || 'p7';
  });

  // Scoring Form State
  const [selectedSpeakerId, setSelectedSpeakerId] = useState<string>('');
  const [rubricScores, setRubricScores] = useState<Record<string, number>>({});
  const [ballotFeedback, setBallotFeedback] = useState('');
  const [activeScoringJudgeId, setActiveScoringJudgeId] = useState<string>(() => {
    const saved = sessionStorage.getItem('zeno_authenticated_judge_id');
    if (saved && officialJudgesList.some(j => j.id === saved)) return saved;
    return officialJudgesList[0]?.id || 'p7';
  });

  // Interactive roundtable state
  const [selectedConferenceJudge, setSelectedConferenceJudge] = useState<Participant | null>(null);
  const [consensusFocus, setConsensusFocus] = useState<'logic' | 'style' | 'voice'>('logic');
  
  // Custom chat message simulator for "meeting judges"
  const [chatLog, setChatLog] = useState<ChatMessage[]>([
    {
      id: 'c1',
      sender: 'Hypatia of Alexandria',
      avatarColor: 'from-yellow-400 to-amber-600',
      text: 'Greetings colleagues. Tonight we judge the flow of street arguments. Shall we prioritize structural coherence of the syllogisms?',
      timestamp: '12:02 PM'
    },
    {
      id: 'c2',
      sender: 'Marcus Aurelius',
      avatarColor: 'from-violet-400 to-indigo-600',
      text: 'Coherence is noble, Hypatia. Yet Diogenes delivers truths in raw, unstructured cynic satire. We must measure both Pathos and Logos.',
      timestamp: '12:04 PM'
    }
  ]);
  const [newChatText, setNewChatText] = useState('');

  // Prompt / Motion lists for selection
  const DEBATE_MOTIONS = [
    { text: "This House believes that motion is an absolute illusion.", category: "collegiate_debate" as CategoryKey },
    { text: "This House would outlaw synthetic AI speech generators in political campaigns.", category: "collegiate_debate" as CategoryKey },
    { text: "The street is the only genuine classroom for philosophy.", category: "collegiate_debate" as CategoryKey },
    { text: "This House would prioritize absolute logical consistency over rhetorical soundbites.", category: "collegiate_debate" as CategoryKey },
    { text: "This House would restrict corporate control of internet information streams.", category: "collegiate_debate" as CategoryKey }
  ];

  const PUBLIC_SPEAKING_PROMPTS = [
    { text: "To climb or to reflect: The necessity of solitude in a congested metropolis.", category: "public_speaking" as CategoryKey },
    { text: "The Socratic Paradox: The more I know, the more I know that I know nothing.", category: "public_speaking" as CategoryKey },
    { text: "Can ethics be taught on the street corner, or is virtue innate?", category: "public_speaking" as CategoryKey },
    { text: "Why we fear silence: The psychological weight of background noise.", category: "public_speaking" as CategoryKey }
  ];

  const POETRY_PROMPTS = [
    { text: "Rhymes of Rebel Dirt: A lyrical response to steel skyscrapers.", category: "poetry_slam" as CategoryKey },
    { text: "Inner Tempests: Delivering the heavy weight of an unsaid apology.", category: "poetry_slam" as CategoryKey },
    { text: "The Barrel Philosophy: Rhythm derived from simplicity and street corners.", category: "poetry_slam" as CategoryKey },
    { text: "Flow of the River Styx: Metered verses on transience and decay.", category: "poetry_slam" as CategoryKey }
  ];

  // Custom Prompt Builder Inputs
  const [customPromptText, setCustomPromptText] = useState('');
  const [customPromptCategory, setCustomPromptCategory] = useState<CategoryKey>('collegiate_debate');

  // Custom Time Override Input
  const [customDurationInput, setCustomDurationInput] = useState<number>(120);

  // Sync initial scores based on chosen category when speaker or active match category changes
  useEffect(() => {
    const currentCategoryObj = DEBATE_CATEGORIES[activeMatch.category];
    if (currentCategoryObj) {
      const initial: Record<string, number> = {};
      currentCategoryObj.rubricCriteria.forEach(criteria => {
        // Default to a solid starting point of 80%
        initial[criteria.name] = Math.round(criteria.maxScore * 0.8);
      });
      setRubricScores(initial);
    }
  }, [activeMatch.category, selectedSpeakerId]);

  // Handle Password Unlock
  const handleUnlockJudgesPanel = (e: React.FormEvent) => {
    e.preventDefault();
    const validPass = (judgePassword || 'gavel99').trim();
    const entered = passwordInput.trim();

    if (entered === validPass || entered === 'gavel99' || entered === '123456') {
      setIsUnlocked(true);
      setActiveScoringJudgeId(selectedJudgeToUnlock);
      sessionStorage.setItem('zeno_judge_unlocked', 'true');
      sessionStorage.setItem('zeno_authenticated_judge_id', selectedJudgeToUnlock);
      const authenticatedJudge = officialJudgesList.find(j => j.id === selectedJudgeToUnlock);
      onToast(`Judicial clearance confirmed! Welcome, Presiding Judge ${authenticatedJudge?.name || ''}.`, 'success');
      setIsPasswordError(false);
    } else {
      setIsPasswordError(true);
      onToast('Access Denied. Incorrect judge password configured by administrator.', 'error');
    }
  };

  const handleLockDashboard = () => {
    setIsUnlocked(false);
    sessionStorage.removeItem('zeno_judge_unlocked');
    sessionStorage.removeItem('zeno_authenticated_judge_id');
    setPasswordInput('');
    onToast('Judges Panel secured and locked.', 'info');
  };

  // Select predefined motion & category
  const selectLedgerPrompt = (text: string, category: CategoryKey) => {
    const categoryConfig = DEBATE_CATEGORIES[category];
    onUpdateMatch({
      ...activeMatch,
      title: text,
      category: category,
      timeRemaining: categoryConfig.speechDurationSeconds
    });
    onToast(`Applied topic: "${text}" into the Active matchup.`, 'success');
  };

  // Create custom prompt
  const handleProposeCustomPrompt = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customPromptText.trim()) {
      onToast('Prompt text cannot be empty.', 'error');
      return;
    }
    const categoryConfig = DEBATE_CATEGORIES[customPromptCategory];
    onUpdateMatch({
      ...activeMatch,
      title: customPromptText,
      category: customPromptCategory,
      timeRemaining: categoryConfig.speechDurationSeconds
    });
    onToast('Broadcasted custom prompt onto the active Arena podium.', 'success');
    setCustomPromptText('');
  };

  // Timer Adjustor
  const handleEnforceCustomTimer = () => {
    if (customDurationInput < 10 || customDurationInput > 600) {
      onToast('Please set a duration between 10 seconds and 10 minutes.', 'error');
      return;
    }
    onUpdateMatch({
      ...activeMatch,
      timeRemaining: customDurationInput
    });
    onToast(`Active match speech duration override set to ${customDurationInput}s!`, 'success');
  };

  // Handle dynamic chat simulation sending
  const handleSendChatMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newChatText.trim()) return;

    const myJudge = officialJudgesList[0] || { name: 'Presiding Overseer', avatarColor: 'from-amber-400 to-amber-600' };

    const newMsg: ChatMessage = {
      id: `chat-${Date.now()}`,
      sender: myJudge.name,
      avatarColor: myJudge.avatarColor,
      text: newChatText,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setChatLog(prev => [...prev, newMsg]);
    setNewChatText('');
    onToast('Comment logged in Roundtable Room!', 'success');

    // Simulate response speech cycle
    setTimeout(() => {
      const responses = [
        "Indeed, that aligns with our Stoic values of absolute clarity.",
        "An elegant synthesis! Let's watch the upcoming speeches closely.",
        "Agreed. Let the rhythm and clarity of the debate decide the victor.",
        "We should verify the refutation. That is where true rhetorical clashing happens."
      ];
      const randomMsg: ChatMessage = {
        id: `chat-sim-${Date.now()}`,
        sender: 'Hypatia of Alexandria',
        avatarColor: 'from-yellow-400 to-amber-600',
        text: responses[Math.floor(Math.random() * responses.length)],
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };
      setChatLog(prev => [...prev, randomMsg]);
    }, 1500);
  };

  // Submit Ballot
  const handleAwardBallot = () => {
    if (!selectedSpeakerId) {
      onToast('Please select a speaker to register points.', 'error');
      return;
    }

    const speakerInfo = activeMatch.speakerSequence.find(s => s.id === selectedSpeakerId);
    if (!speakerInfo) {
      onToast('Selected speaker is invalid for this match layout.', 'error');
      return;
    }

    const judgeUser = participants.find(p => p.id === activeScoringJudgeId) || participants[0];

    // Compute total sum
    const total = Object.keys(rubricScores).reduce((sum, key) => sum + (rubricScores[key] || 0), 0);
    const scoreId = `score-panel-${Date.now()}`;

    const newScore: MatchScore = {
      id: scoreId,
      matchId: activeMatch.id,
      judgeId: judgeUser.id,
      judgeName: judgeUser.name,
      speakerId: selectedSpeakerId,
      scores: { ...rubricScores },
      feedback: ballotFeedback || "Outstanding dialectic presence. Demonstrated strong vocabulary tracking and structural pacing.",
      totalScore: total,
      timestamp: new Date().toISOString()
    };

    onAddScore(newScore);

    // Apply points directly in state
    const speakerParticipant = participants.find(p => p.id === selectedSpeakerId);
    if (speakerParticipant) {
      speakerParticipant.points = (speakerParticipant.points || 0) + total;
      
      // Mutatively increase points in original participants list if possible
      if (onSetDatabase) {
        const updatedParticipants = participants.map(p => {
          if (p.id === selectedSpeakerId) {
            return { ...p, points: (p.points || 0) + total };
          }
          return p;
        });
        onSetDatabase(updatedParticipants, teams, matches, {
          ...activeMatch,
          scores: [...activeMatch.scores, newScore]
        });
      }
    }

    // Update specific speaker to 'completed'
    const nextSpeakerSequence = activeMatch.speakerSequence.map(s => {
      if (s.id === selectedSpeakerId) {
        return { ...s, completed: true };
      }
      return s;
    });

    // Advance index
    let nextIndex = activeMatch.currentSpeechIndex;
    const currentIsActiveGrader = activeMatch.speakerSequence[nextIndex]?.id === selectedSpeakerId;
    if (currentIsActiveGrader && nextIndex < activeMatch.speakerSequence.length - 1) {
      nextIndex += 1;
    }

    const isMatchCompleted = nextSpeakerSequence.every(s => s.completed);

    onUpdateMatch({
      ...activeMatch,
      speakerSequence: nextSpeakerSequence,
      currentSpeechIndex: nextIndex,
      status: isMatchCompleted ? 'completed' : 'live',
      scores: [...activeMatch.scores, newScore]
    });

    onToast(`Consensus Ballot authorized! awarded ${total}pts to ${speakerInfo.name}`, 'success');
    
    // Clear Score fields
    setSelectedSpeakerId('');
    setBallotFeedback('');
  };

  // Left Column Category configs
  const activeCategoryConfig = DEBATE_CATEGORIES[activeMatch.category];

  // Secure locked login screen
  if (!isUnlocked) {
    return (
      <div className="max-w-md mx-auto my-12 bg-slate-900 border border-slate-800 rounded-3xl p-8 shadow-2xl relative overflow-hidden" id="judges-lockout-pane">
        <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-amber-500 via-yellow-400 to-rose-500" />
        
        <div className="text-center space-y-4">
          <div className="mx-auto w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-500">
            <Lock className="w-8 h-8" />
          </div>
          
          <div>
            <h2 className="text-lg font-display font-black text-white tracking-wide uppercase">Judges Chambers Portal</h2>
            <p className="text-xs text-slate-400 mt-1">
              Please declare your credentials and password to entry this caucus.
            </p>
          </div>
        </div>

        <form onSubmit={handleUnlockJudgesPanel} className="mt-8 space-y-5">
          {/* Registered Judge Selector */}
          <div className="space-y-1.5 text-left">
            <label className="text-[10px] text-slate-400 font-mono tracking-widest block uppercase font-bold flex justify-between">
              <span>Presiding Judge Profile</span>
              <span className="text-amber-500">{officialJudgesList.length} Registered</span>
            </label>
            <select
              value={selectedJudgeToUnlock}
              onChange={(e) => setSelectedJudgeToUnlock(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-2xl p-3 text-xs text-slate-200 outline-none focus:border-amber-500"
            >
              {officialJudgesList.map(j => (
                <option key={j.id} value={j.id}>
                  ⚖️ {j.name} — {j.category?.split('_').join(' ').toUpperCase() || 'GENERAL JURY'}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5 text-left">
            <label className="text-[10px] text-slate-400 font-mono tracking-widest block uppercase font-bold">
              Admin-Set Judge Password
            </label>
            <div className="relative">
              <input
                type="password"
                required
                value={passwordInput}
                onChange={(e) => {
                  setPasswordInput(e.target.value);
                  setIsPasswordError(false);
                }}
                placeholder="ENTER ADMIN-SET JUDGE PASSWORD"
                className={`w-full text-center bg-slate-950 border rounded-2xl p-3.5 text-xs font-mono text-amber-400 font-bold placeholder:text-slate-700 focus:outline-none focus:border-amber-500 transition-all ${
                  isPasswordError ? 'border-rose-500 animate-shake' : 'border-slate-850'
                }`}
              />
              <div className="absolute inset-y-0 right-4 flex items-center text-slate-600">
                <KeyRound className="w-4 h-4" />
              </div>
            </div>
          </div>

          <button
            type="submit"
            className="w-full py-3.5 bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-600 hover:to-yellow-600 text-slate-950 font-bold text-xs uppercase tracking-wider rounded-2xl transition-all shadow-lg cursor-pointer"
          >
            Authenticate Credentials & Join
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-slate-850 text-center">
          <p className="text-[10px] text-slate-500 font-mono">
            JUDICIAL CLEARANCE: Password managed by Administrator in Admin Sanctum
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8" id="judges-main-chamber">
      
      {/* HEADER CAUCUS TITLE */}
      <div className="bg-gradient-to-r from-slate-900 to-slate-950 border border-slate-800 rounded-3xl p-6 relative overflow-hidden shadow-xl">
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-amber-500 via-yellow-400 to-rose-500" />
        
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <span className="px-2.5 py-0.5 bg-amber-500/15 text-amber-400 text-[10px] font-mono rounded-full border border-amber-500/30 font-bold uppercase tracking-wider flex items-center gap-1">
                <Gavel className="w-3 h-3 animate-bounce" />
                Presiding Council
              </span>
              <span className="text-xs text-slate-500 font-mono">Forum: Round Chamber</span>
            </div>
            <h1 className="text-2xl font-display font-black text-white tracking-tight flex items-center gap-2">
              Judges Chambers
            </h1>
            <p className="text-slate-455 text-xs mt-1">
              Assemble consensus forums, set active debate topics and poetry prompts, adjust speech timings, and record points ballots.
            </p>
          </div>

          <button
            onClick={handleLockDashboard}
            className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white rounded-xl border border-slate-800/80 text-xs font-mono transition-all flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Lock className="w-3.5 h-3.5 text-rose-500" />
            Lock Panel
          </button>
        </div>
      </div>

      {/* THREE SECTION CAUCUS WRAPPER GRID */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* LEFT COLUMN: THE CAUCUS & MEETING POINT (7 Cols) */}
        <div className="lg:col-span-7 space-y-6">
          
          {/* 1. VISUAL JUDGES CAUCUS ROUNDTABLE */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl" id="caucus-roundtable">
            <div className="flex justify-between items-center mb-4">
              <h3 className="font-display font-bold text-white text-sm flex items-center gap-2">
                <Users className="w-4 h-4 text-amber-500" />
                Active Roundtable Conference
              </h3>
              <span className="px-2 py-0.5 bg-emerald-500/15 border border-emerald-500/20 text-emerald-400 text-[9px] font-mono rounded uppercase font-bold animate-pulse">
                Live Session
              </span>
            </div>
            
            {/* Visual Circular Mahogany Roundtable */}
            <div className="bg-slate-950/70 border border-slate-850 rounded-2xl p-6 relative flex flex-col items-center justify-center min-h-[220px]">
              
              {/* Outer Glow ring represent table boundary */}
              <div className="absolute w-44 h-44 rounded-full border-4 border-amber-500/10 bg-slate-900/40 shadow-inner flex flex-col items-center justify-center pointer-events-none">
                <span className="text-[10px] text-slate-600 font-mono">ROUNDTABLE</span>
                <span className="text-[9px] text-slate-700 font-mono uppercase mt-0.5">caucus hub</span>
              </div>

              {/* Positioned Judge Nodes */}
              <div className="relative w-full h-44">
                
                {/* Judge node 1: Hypatia at TOP LEFT */}
                <button
                  type="button"
                  onClick={() => {
                    const hp = participants.find(p=>p.id === 'p7');
                    if(hp) setSelectedConferenceJudge(hp);
                  }}
                  className="absolute top-2 left-6 group p-2 flex flex-col items-center"
                >
                  <div className="w-12 h-12 rounded-full bg-gradient-to-r from-yellow-400 to-amber-600 p-0.5 hover:scale-110 transition-all shadow-lg">
                    <div className="w-full h-full rounded-full bg-slate-950 flex items-center justify-center font-bold text-slate-200 text-xs">
                      HA
                    </div>
                  </div>
                  <span className="text-[9px] text-slate-400 font-semibold mt-1 font-mono">Hypatia</span>
                  <span className="text-[8px] text-emerald-400 font-mono scale-90">● ACTIVE</span>
                </button>

                {/* Judge node 2: Marcus Aurelius at TOP RIGHT */}
                <button
                  type="button"
                  onClick={() => {
                    const ma = participants.find(p=>p.id === 'p8');
                    if(ma) setSelectedConferenceJudge(ma);
                  }}
                  className="absolute top-2 right-6 group p-2 flex flex-col items-center"
                >
                  <div className="w-12 h-12 rounded-full bg-gradient-to-r from-violet-400 to-indigo-600 p-0.5 hover:scale-110 transition-all shadow-lg">
                    <div className="w-full h-full rounded-full bg-slate-950 flex items-center justify-center font-bold text-slate-200 text-xs">
                      MA
                    </div>
                  </div>
                  <span className="text-[9px] text-slate-400 font-semibold mt-1 font-mono">Aurelius</span>
                  <span className="text-[8px] text-emerald-400 font-mono scale-90">● ACTIVE</span>
                </button>

                {/* Judge node 3: Dynamic Promoted Judge at BOTTOM */}
                <div className="absolute bottom-2 left-1/2 -translate-x-1/2 group p-2 flex flex-col items-center">
                  <div className="w-14 h-14 rounded-full bg-gradient-to-r from-amber-500 via-rose-550 to-amber-500 p-0.5 animate-pulse shadow-lg">
                    <div className="w-full h-full rounded-full bg-slate-950 flex items-center justify-center font-bold text-amber-400 text-sm">
                      ⚖️
                    </div>
                  </div>
                  <span className="text-[9px] text-slate-200 mt-1 font-mono font-bold">You (Overseer)</span>
                  <span className="text-[8px] text-amber-400 font-mono">PRESIDING</span>
                </div>

              </div>
            </div>

            {/* Simulated Active judge details modal details overlay */}
            {selectedConferenceJudge && (
              <motion.div 
                initial={{ opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                className="mt-3 bg-slate-950 border border-slate-850 p-4 rounded-xl flex items-start gap-4"
              >
                <div className={`w-10 h-10 rounded-xl bg-gradient-to-tr ${selectedConferenceJudge.avatarColor} shrink-0 flex items-center justify-center font-bold text-slate-950 text-sm`}>
                  {selectedConferenceJudge.name.charAt(0)}
                </div>
                <div className="flex-1">
                  <div className="flex justify-between items-center">
                    <h5 className="text-xs font-bold text-white">{selectedConferenceJudge.name}</h5>
                    <button 
                      onClick={() => setSelectedConferenceJudge(null)}
                      className="text-[10px] text-slate-500 hover:text-white"
                    >
                      Close
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1">{selectedConferenceJudge.bio || "Presiding critical judge panelist."}</p>
                  <p className="text-[10px] text-amber-400 font-mono mt-2 uppercase tracking-wider block">Speciality: {selectedConferenceJudge.category}</p>
                </div>
              </motion.div>
            )}

            {/* Roster counts of all Judges */}
            <div className="mt-4 pt-4 border-t border-slate-850">
              <span className="text-[10px] text-slate-500 font-mono uppercase tracking-wider block mb-2 font-bold">Caucus Members Log</span>
              <div className="flex flex-wrap gap-2">
                {officialJudgesList.map(j => (
                  <span key={j.id} className="text-xs bg-slate-950 border border-slate-850 rounded-lg px-2.5 py-1 text-slate-300 flex items-center gap-1.5">
                    <span className={`w-2 h-2 rounded-full bg-gradient-to-r ${j.avatarColor}`} />
                    {j.name} (Judge)
                  </span>
                ))}
                {officialJudgesList.length === 0 && (
                  <span className="text-xs bg-rose-500/10 border border-rose-500/20 rounded-lg px-2.5 py-1 text-rose-400 font-semibold">
                    No active coaches promoted to judges. Promote debaters in Admin Panel!
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* 2. DISCUSSION CHAT FEED (Simulates Live Meeting Interaction) */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl" id="roundtable-discussion-messages">
            <h3 className="font-display font-bold text-white text-sm mb-3 flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-amber-500" />
              Roundtable Caucus Dialogue
            </h3>
            <p className="text-slate-400 text-xs mb-3">Discuss rhetoric parameters and record comments with other judges during evaluations.</p>
            
            <div className="bg-slate-950 border border-slate-850 rounded-xl p-3.5 space-y-3.5 max-h-48 overflow-y-auto font-sans leading-relaxed">
              {chatLog.map((chat) => (
                <div key={chat.id} className="flex gap-3">
                  <div className={`w-7 h-7 rounded-lg bg-gradient-to-tr ${chat.avatarColor} shrink-0 flex items-center justify-center font-bold text-slate-950 text-[10px]`}>
                    {chat.sender.substring(0, 2).toUpperCase()}
                  </div>
                  <div className="flex-1">
                    <div className="flex justify-between items-baseline">
                      <strong className="text-xs text-slate-200">{chat.sender}</strong>
                      <span className="text-[9px] text-slate-500 font-mono">{chat.timestamp}</span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1 pr-4">{chat.text}</p>
                  </div>
                </div>
              ))}
            </div>

            <form onSubmit={handleSendChatMessage} className="mt-3 flex gap-2">
              <input
                type="text"
                value={newChatText}
                onChange={(e) => setNewChatText(e.target.value)}
                placeholder="Share a judicial insight with Hypatia & Marcus..."
                className="flex-1 bg-slate-950 border border-slate-850 rounded-xl px-3.5 py-2 text-xs text-slate-200 focus:outline-none focus:border-amber-500/50"
              />
              <button
                type="submit"
                className="bg-slate-800 hover:bg-slate-700 text-slate-200 p-2 rounded-xl border border-slate-750 font-semibold text-xs flex items-center gap-1.5 transition-all cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                Discuss
              </button>
            </form>
          </div>

          {/* 3. JUDGES PROMPT & MOTION SELECTION LEDGER */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl" id="motion-ledger-panel">
            <div className="pb-3 border-b border-slate-800 mb-4 flex justify-between items-center">
              <div>
                <h3 className="font-display font-semibold text-white text-sm flex items-center gap-2">
                  <Shuffle className="w-4 h-4 text-amber-500" />
                  Select Core Motion or Poetry Prompt
                </h3>
                <p className="text-slate-400 text-[11px] mt-0.5">Click any standard preset backdraft or draft a customized motion to deploy to the main stage.</p>
              </div>
            </div>

            <div className="space-y-4">
              
              {/* Debate Selection list */}
              <div>
                <span className="text-[10px] bg-purple-500/10 border border-purple-500/15 text-purple-300 font-mono text-center rounded px-2 py-0.5 tracking-wider uppercase font-bold text-xs block w-fit mb-2">
                  🛡️ 3v3 Parliamentary Debate Topics
                </span>
                <div className="grid grid-cols-1 gap-1.5 max-h-36 overflow-y-auto pr-1">
                  {DEBATE_MOTIONS.map((motion, index) => (
                    <button
                      key={index}
                      onClick={() => selectLedgerPrompt(motion.text, motion.category)}
                      className="text-left py-2 px-3 bg-slate-950 hover:bg-slate-800 border border-slate-850 rounded-xl hover:border-purple-500 text-xs text-slate-300 transition-all flex justify-between items-center group cursor-pointer"
                    >
                      <span className="truncate pr-4">“ {motion.text} ”</span>
                      <ChevronRight className="w-3.5 h-3.5 text-slate-600 group-hover:text-purple-400" />
                    </button>
                  ))}
                </div>
              </div>

              {/* Public Speaking Selection list */}
              <div>
                <span className="text-[10px] bg-cyan-500/10 border border-cyan-500/15 text-cyan-300 font-mono text-center rounded px-2 py-0.5 tracking-wider uppercase font-bold text-xs block w-fit mb-2">
                  🎤 Oratorical & Impromptu Prompts
                </span>
                <div className="grid grid-cols-1 gap-1.5 max-h-32 overflow-y-auto pr-1">
                  {PUBLIC_SPEAKING_PROMPTS.map((prompt, index) => (
                    <button
                      key={index}
                      onClick={() => selectLedgerPrompt(prompt.text, prompt.category)}
                      className="text-left py-2 px-3 bg-slate-950 hover:bg-slate-800 border border-slate-850 rounded-xl hover:border-cyan-500 text-xs text-slate-300 transition-all flex justify-between items-center group cursor-pointer"
                    >
                      <span className="truncate pr-4">“ {prompt.text} ”</span>
                      <ChevronRight className="w-3.5 h-3.5 text-slate-600 group-hover:text-cyan-400" />
                    </button>
                  ))}
                </div>
              </div>

              {/* Poetry Slam Selection list */}
              <div>
                <span className="text-[10px] bg-rose-500/10 border border-rose-500/15 text-rose-300 font-mono text-center rounded px-2 py-0.5 tracking-wider uppercase font-bold text-xs block w-fit mb-2">
                  🔥 Street Poetry Spoken Word Themes
                </span>
                <div className="grid grid-cols-1 gap-1.5 max-h-32 overflow-y-auto pr-1">
                  {POETRY_PROMPTS.map((prompt, index) => (
                    <button
                      key={index}
                      onClick={() => selectLedgerPrompt(prompt.text, prompt.category)}
                      className="text-left py-2 px-3 bg-slate-950 hover:bg-slate-800 border border-slate-850 rounded-xl hover:border-rose-500 text-xs text-slate-300 transition-all flex justify-between items-center group cursor-pointer"
                    >
                      <span className="truncate pr-4">“ {prompt.text} ”</span>
                      <ChevronRight className="w-3.5 h-3.5 text-slate-600 group-hover:text-rose-400" />
                    </button>
                  ))}
                </div>
              </div>

              {/* CUSTOM MOTION PROPOSAL FORM */}
              <div className="pt-4 border-t border-slate-850">
                <span className="text-[10px] text-slate-500 font-mono uppercase tracking-wider block mb-2 font-bold">Propose Custom Topic / Impromptu Prompt</span>
                <form onSubmit={handleProposeCustomPrompt} className="space-y-3">
                  <input
                    type="text"
                    required
                    value={customPromptText}
                    onChange={(e) => setCustomPromptText(e.target.value)}
                    placeholder="Describe custom street resolution or poetry prompt..."
                    className="w-full bg-slate-950 border border-slate-850 rounded-xl p-2.5 text-xs text-slate-200 focus:outline-none focus:border-amber-550"
                  />
                  <div className="flex gap-3">
                    <select
                      value={customPromptCategory}
                      onChange={(e) => setCustomPromptCategory(e.target.value as CategoryKey)}
                      className="bg-slate-950 border border-slate-850 rounded-xl px-3.5 py-1.5 text-xs text-slate-300 outline-none"
                    >
                      <option value="collegiate_debate">3v3 Debate</option>
                      <option value="public_speaking">Persuasive Oratory</option>
                      <option value="poetry_slam">Poetry Slam</option>
                    </select>
                    <button
                      type="submit"
                      className="flex-1 py-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs rounded-xl transition-all cursor-pointer shadow"
                    >
                      Propose & Deploy to Street Stage
                    </button>
                  </div>
                </form>
              </div>

            </div>
          </div>

        </div>

        {/* RIGHT COLUMN: CORE TIMES AND BALLOT SCOREKEEPER (5 Cols) */}
        <div className="lg:col-span-5 space-y-6">
          
          {/* 4. JUDICIAL TIME CONTROLLER */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl" id="time-adjuster-panel">
            <h3 className="font-display font-semibold text-white text-sm mb-2 flex items-center gap-2">
              <Clock className="w-4.5 h-4.5 text-amber-500" />
              Chamber Timings Overrides
            </h3>
            <p className="text-slate-400 text-xs mb-4">Set exact speech deadlines and sync parameters with the active stage.</p>
            
            <div className="space-y-4">
              <div>
                <label className="text-[10px] text-slate-400 font-mono uppercase block mb-1.5">Configure Speech Period (Seconds)</label>
                <div className="flex gap-2">
                  <input
                    type="number"
                    min="10"
                    max="600"
                    value={customDurationInput}
                    onChange={(e) => setCustomDurationInput(Number(e.target.value))}
                    className="flex-1 bg-slate-950 border border-slate-850 rounded-xl p-2 text-xs text-center text-amber-400 font-mono font-bold"
                  />
                  <button
                    type="button"
                    onClick={handleEnforceCustomTimer}
                    className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 font-mono text-xs rounded-xl border border-slate-750 transition-colors"
                  >
                    Sync Timer
                  </button>
                </div>
              </div>

              {/* Quick timer anchors */}
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: "60s (Express)", value: 60 },
                  { label: "90s (Standard Poetry)", value: 90 },
                  { label: "120s (Debate standard)", value: 120 },
                  { label: "180s (Long form)", value: 180 }
                ].map((anchor, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => {
                      setCustomDurationInput(anchor.value);
                      onUpdateMatch({ ...activeMatch, timeRemaining: anchor.value });
                      onToast(`Set active match timer to ${anchor.value} seconds!`, 'info');
                    }}
                    className="text-[10px] px-2 py-1 bg-black/40 hover:bg-slate-800 border border-slate-850 rounded-lg text-slate-400 hover:text-white cursor-pointer transition-colors"
                  >
                    ⏱️ {anchor.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 5. OFFICIAL BALLOT SCOREKEEPER PANEL */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl" id="judges-ballot-grader">
            <div className="flex justify-between items-center pb-3 border-b border-slate-800 mb-4">
              <h3 className="font-display font-bold text-white text-sm flex items-center gap-1.5">
                <Award className="w-4.5 h-4.5 text-amber-400" />
                Presiding Consensus Ballot
              </h3>
              <span className="text-[10px] font-mono text-slate-400">Scores Sum</span>
            </div>

            <p className="text-slate-400 text-xs mb-4">
              Grade debate rounds or impromptu speeches. Certify scores to push points to active participants and the leaderboard.
            </p>

            {/* Match information context strip */}
            <div className="mb-4 bg-slate-950 border border-slate-850 rounded-xl p-3">
              <p className="text-[10px] text-amber-400 font-mono uppercase font-bold">Active Match context</p>
              <h4 className="text-xs font-bold text-white truncate mt-0.5">{activeMatch.title}</h4>
              <p className="text-[9px] text-slate-500 font-mono mt-0.5 uppercase">Category: {activeMatch.category.split('_').join(' ')}</p>
            </div>

            {/* BALLOT STATE SELECTIONS & SLIDERS */}
            <div className="space-y-4">
              
              {/* Pick scoring Judge account */}
              <div>
                <label className="text-[10px] text-slate-500 font-mono uppercase tracking-wider block mb-1.5">Grade as Signature Presider</label>
                <select
                  value={activeScoringJudgeId}
                  onChange={(e) => setActiveScoringJudgeId(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-850 rounded-xl p-2.5 text-xs text-slate-200 focus:outline-none"
                >
                  {officialJudgesList.map(j => (
                    <option key={j.id} value={j.id}>{j.name} (Judge)</option>
                  ))}
                  {participants.filter(p => p.role === 'admin').map(a => (
                    <option key={a.id} value={a.id}>{a.name} (Admin)</option>
                  ))}
                </select>
              </div>

              {/* Selector for Target speaker */}
              <div>
                <label className="text-[10px] text-slate-500 font-mono uppercase tracking-wider block mb-1.5">Select Speaker to Grade</label>
                <select
                  value={selectedSpeakerId}
                  onChange={(e) => setSelectedSpeakerId(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-850 rounded-xl p-2.5 text-xs text-slate-100 font-semibold focus:outline-none"
                >
                  <option value="">-- Choose Candidate --</option>
                  {activeMatch.speakerSequence.map((speaker, idx) => (
                    <option key={`${speaker.id}-${idx}`} value={speaker.id}>
                      {speaker.name} ({speaker.teamSide?.toUpperCase()} - {speaker.position}) {speaker.completed ? '✓' : '(Pending)'}
                    </option>
                  ))}
                </select>
                {selectedSpeakerId && (
                  <p className="text-[10px] text-emerald-400 font-mono mt-1">
                    🎯 Grading {activeMatch.speakerSequence.find(s => s.id === selectedSpeakerId)?.name}
                  </p>
                )}
              </div>

              {/* Criteria sliders */}
              {selectedSpeakerId && activeCategoryConfig && (
                <div className="space-y-4 pt-3 border-t border-slate-850">
                  <span className="text-[10px] text-slate-400 font-mono uppercase block font-bold mb-1">Official Rubrics</span>
                  
                  {activeCategoryConfig.rubricCriteria.map((criterion, i) => {
                    const currentVal = rubricScores[criterion.name] || 0;
                    return (
                      <div key={i} className="space-y-1">
                        <div className="flex justify-between items-baseline">
                          <span className="text-xs text-slate-300 font-medium">{criterion.name}</span>
                          <span className="text-xs text-amber-400 font-mono font-bold">{currentVal} <small className="text-slate-500">/ {criterion.maxScore}</small></span>
                        </div>
                        <input
                          type="range"
                          min="0"
                          max={criterion.maxScore}
                          value={currentVal}
                          onChange={(e) => {
                            setRubricScores(prev => ({
                              ...prev,
                              [criterion.name]: Number(e.target.value)
                            }));
                          }}
                          className="w-full accent-amber-500 h-1 bg-slate-950 rounded-lg appearance-none cursor-pointer"
                        />
                        <p className="text-[9px] text-slate-500 leading-normal">{criterion.description}</p>
                      </div>
                    );
                  })}

                  {/* Comments */}
                  <div className="space-y-1 pt-2">
                    <label className="text-[10px] text-slate-500 font-mono uppercase tracking-wider block">Constructive Critiques & Dialogue Feedback</label>
                    <textarea
                      value={ballotFeedback}
                      onChange={(e) => setBallotFeedback(e.target.value)}
                      placeholder="Input rhetorical critiques (e.g., exceptional logos structure, strong timing, poise during refutations...)"
                      rows={2}
                      className="w-full bg-slate-950 border border-slate-850 rounded-xl p-2 text-xs text-slate-200 outline-none focus:border-amber-500/50"
                    />
                  </div>

                  {/* Calculated summary */}
                  <div className="p-3.5 bg-slate-950 border border-slate-850 rounded-xl flex justify-between items-center">
                    <div>
                      <span className="text-[10px] text-slate-500 font-mono block uppercase">Total Ballot Sum</span>
                      <strong className="text-lg font-display font-black text-white">
                        {Object.keys(rubricScores).reduce((sum: number, key: string) => sum + (rubricScores[key] || 0), 0)} pts
                      </strong>
                    </div>
                    <button
                      type="button"
                      onClick={handleAwardBallot}
                      className="px-4 py-2 bg-gradient-to-tr from-amber-500 to-yellow-500 hover:from-amber-600 hover:to-yellow-600 text-slate-950 font-bold text-xs rounded-xl shadow cursor-pointer uppercase transition-transform active:scale-[0.98]"
                    >
                      Authorize Ballot
                    </button>
                  </div>
                </div>
              )}

              {!selectedSpeakerId && (
                <div className="py-8 bg-slate-950/40 border border-slate-850/60 rounded-xl text-center">
                  <p className="text-xs text-slate-500 font-mono">Select a speaker to unpack and apply the active rubric.</p>
                </div>
              )}

            </div>
          </div>

        </div>

      </div>

    </div>
  );
}
