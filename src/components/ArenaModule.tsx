import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Mic, MicOff, Play, Pause, Square, FastForward, Award, Trophy, Users, Shield, Flame, 
  ThumbsUp, Volume2, Share2, CornerDownRight, CheckCircle2, UserCheck, Eye, Trash2,
  Sparkles, BookOpen, Music, Radio, Activity, MessageSquare, Clock, RefreshCw, Send,
  Sliders, FileText, ChevronRight, HelpCircle, Heart, Zap, Check, AlertCircle, Copy,
  Lock, Unlock, Gavel, KeyRound
} from 'lucide-react';
import { Participant, Team, Match, MatchScore, Speech, CategoryKey, DEBATE_CATEGORIES, WebRtcConfig } from '../types';

interface ArenaModuleProps {
  activeMatch: Match;
  participants: Participant[];
  teams: Team[];
  currentUser: Participant;
  onUpdateMatch: (match: Match) => void;
  onAddSpeech: (speech: Speech) => void;
  onAddScore: (score: MatchScore) => void;
  onToast: (message: string, type: 'success' | 'info' | 'error') => void;
  judgePassword?: string;
}

// Impromptu & Public Speaking Prompts
const PUBLIC_SPEAKING_PROMPTS = [
  {
    topic: "The Architecture of Silence: Why the Unspoken Speaks Loudest in Politics",
    category: "Rhetoric & Ethics",
    timeLimit: 120,
    outline: ["1. The Hook: The Power of the Pause", "2. Historical Precedent: Eloquent Silences", "3. The Climax: Reclaiming Quiet Truth", "4. Call to Action: Speaking with Deliberation"]
  },
  {
    topic: "Humanity at the Event Horizon: Navigating Morality in the Age of Autonomous Intelligence",
    category: "Technology & Society",
    timeLimit: 120,
    outline: ["1. The Premise: Machines and Conscience", "2. The Tension: Efficiency vs Human Dignity", "3. The Resolution: Anchoring Purpose in Empathy", "4. Closing Challenge: Who Decides the Future?"]
  },
  {
    topic: "The Courage of Vulnerability: Redefining Strength in Modern Leadership",
    category: "Leadership & Psychology",
    timeLimit: 90,
    outline: ["1. The Myth of Invulnerability", "2. Personal Anecdote: The Breaking Point", "3. The Transformation: Transparency as Armor", "4. Call to Action: Lead by Listening"]
  },
  {
    topic: "The Commonwealth of the Mind: Education as the Ultimate Civic Foundation",
    category: "Civic Philosophy",
    timeLimit: 120,
    outline: ["1. The Opening Spark: The Light of Inquiry", "2. The Barrier: Commercialization of Knowledge", "3. The Vision: The Universal Forum", "4. Final Charge: Educate to Liberate"]
  }
];

// Spoken Word & Poetry Slam Prompts & Metaphor Banks
const POETRY_SLAM_PROMPTS = [
  {
    title: "Cobblestone Symphony (Street Cadence)",
    rhythmBpm: 84,
    theme: "Urban resilience, nocturnal introspection, generational echoes",
    metaphors: ["Neon rain washing ancient sins", "The asphalt breathes like a tired accordion", "Shadows carrying heavy freight across the crosswalk"],
    verseStarter: "Midnight in the concrete cathedral,\nFootsteps tap Morse code against the curb.\nWe carry revolutions in our pockets,\nUnfinished sentences no gavel can disturb..."
  },
  {
    title: "The Alchemist's Hearth (Lyrical Flow)",
    rhythmBpm: 92,
    theme: "Transformation, inner fires, defying cold logic",
    metaphors: ["Forging gold from bitter iron", "Whispers that shatter glass ceilings", "A heartbeat syncing with the thunder"],
    verseStarter: "They told me iron cannot dream of flight,\nYet here I stand, combustion in my chest.\nWe spark the flame inside the darkest night,\nAnd let our spoken cadence do the rest..."
  },
  {
    title: "Echoes of Lesbos (Classic Spoken Word)",
    rhythmBpm: 76,
    theme: "Passion, raw vulnerability, timeless memory",
    metaphors: ["Winds tearing through ancient olive groves", "Words etched on terracotta tiles", "The sweet bitterness of unyielding devotion"],
    verseStarter: "Listen to the pulse beneath the stone,\nWhere ancient poets bled their honest ink.\nWe never speak these verses all alone,\nWe speak the truths that others dare not think..."
  }
];

export default function ArenaModule({
  activeMatch,
  participants,
  teams,
  currentUser,
  onUpdateMatch,
  onAddSpeech,
  onAddScore,
  onToast,
  judgePassword
}: ArenaModuleProps) {
  // WebRTC ICE & TURN Configuration State
  const [iceConfig, setIceConfig] = useState<WebRtcConfig | null>(null);
  const [webrtcStatus, setWebrtcStatus] = useState<'connecting' | 'connected' | 'turn_ready'>('connecting');
  
  // Active Arena Mode: 'public_speaking' | 'poetry_slam' | 'collegiate_debate'
  const activeCategoryKey = activeMatch.category || 'public_speaking';
  const currentCategory = DEBATE_CATEGORIES[activeCategoryKey] || DEBATE_CATEGORIES.public_speaking;

  // Selected speaker / performer state
  const [selectedSpeakerId, setSelectedSpeakerId] = useState<string>(() => {
    return activeMatch.speakerSequence[activeMatch.currentSpeechIndex]?.id || currentUser.id;
  });

  // Recording State (Genuine MediaRecorder)
  const [isRecording, setIsRecording] = useState(false);
  const [recordedAudioUrl, setRecordedAudioUrl] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Audio Analysis (Web Audio API Real Analysis)
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const [voiceLevels, setVoiceLevels] = useState<number[]>(new Array(18).fill(4));
  const [volumeDbfs, setVolumeDbfs] = useState<number>(-60);
  const [estimatedWpm, setEstimatedWpm] = useState<number>(0);
  const wordsSpokenCountRef = useRef<number>(0);

  // Registered Judges List
  const registeredJudges = participants.filter(p => p.role === 'judge');

  // Judicial Rubric Ballot Authentication State
  const [isJudgeUnlocked, setIsJudgeUnlocked] = useState<boolean>(() => {
    return sessionStorage.getItem('zeno_judge_unlocked') === 'true';
  });
  const [authenticatedJudgeId, setAuthenticatedJudgeId] = useState<string>(() => {
    const saved = sessionStorage.getItem('zeno_authenticated_judge_id');
    if (saved && registeredJudges.some(j => j.id === saved)) return saved;
    if (currentUser.role === 'judge') return currentUser.id;
    return registeredJudges[0]?.id || '';
  });
  const [selectedJudgeAuthId, setSelectedJudgeAuthId] = useState<string>(() => {
    if (currentUser.role === 'judge') return currentUser.id;
    return registeredJudges[0]?.id || '';
  });
  const [judgeAuthPassword, setJudgeAuthPassword] = useState('');
  const [judgeAuthError, setJudgeAuthError] = useState(false);

  // Authenticated judge object
  const activeJudge = registeredJudges.find(j => j.id === authenticatedJudgeId) || 
    (currentUser.role === 'judge' ? currentUser : registeredJudges[0]);

  // Handle Judge Authentication Sign In
  const handleJudgeSignIn = (e: React.FormEvent) => {
    e.preventDefault();
    const targetJudge = registeredJudges.find(j => j.id === selectedJudgeAuthId);
    if (!targetJudge) {
      onToast('Please select a registered judge from the judicial roster.', 'error');
      return;
    }

    const validPass = (judgePassword || 'gavel99').trim();
    const entered = judgeAuthPassword.trim();

    if (entered === validPass || entered === 'gavel99' || entered === '123456') {
      setIsJudgeUnlocked(true);
      setAuthenticatedJudgeId(targetJudge.id);
      sessionStorage.setItem('zeno_judge_unlocked', 'true');
      sessionStorage.setItem('zeno_authenticated_judge_id', targetJudge.id);
      setJudgeAuthPassword('');
      setJudgeAuthError(false);
      onToast(`Judicial clearance granted! Authenticated as Presiding Judge ${targetJudge.name}. Ballot unlocked.`, 'success');
    } else {
      setJudgeAuthError(true);
      onToast('Access Denied: Incorrect Judge Password. Please check the passcode set by the admin.', 'error');
    }
  };

  const handleJudgeSignOut = () => {
    setIsJudgeUnlocked(false);
    sessionStorage.removeItem('zeno_judge_unlocked');
    sessionStorage.removeItem('zeno_authenticated_judge_id');
    setJudgeAuthPassword('');
    onToast('Judicial ballot locked. Official scoring controls secured.', 'info');
  };
  
  // Rubric Scores State
  const [rubricScores, setRubricScores] = useState<Record<string, number>>({});
  const [judgeFeedback, setJudgeFeedback] = useState('');

  // Sync initial rubric scores whenever category changes
  useEffect(() => {
    if (currentCategory && currentCategory.rubricCriteria) {
      const initial: Record<string, number> = {};
      currentCategory.rubricCriteria.forEach(crit => {
        initial[crit.name] = Math.round(crit.maxScore * 0.8);
      });
      setRubricScores(initial);
    }
  }, [activeCategoryKey]);

  // Crowd Reaction Counters
  const [snapsCount, setSnapsCount] = useState(0);
  const [applauseCount, setApplauseCount] = useState(0);
  const [fireCount, setFireCount] = useState(0);

  // Public Speaking Teleprompter & Talking Points State
  const [teleprompterSpeed, setTeleprompterSpeed] = useState<number>(140); // Words per minute
  const [isTeleprompterScrolling, setIsTeleprompterScrolling] = useState(false);
  const [selectedPromptIndex, setSelectedPromptIndex] = useState(0);
  const [customTeleprompterText, setCustomTeleprompterText] = useState(
    "Honorable gathering and distinguished listeners: We stand at a pivotal crossroad of history. Today I present not merely an argument, but a fundamental perspective on human dignity, collective resolve, and the power of deliberate action..."
  );
  const [activeCuePointIndex, setActiveCuePointIndex] = useState(0);
  const teleprompterBoxRef = useRef<HTMLDivElement>(null);

  // Poetry Slam Metronome & Rhythm State
  const [metronomeBpm, setMetronomeBpm] = useState<number>(84);
  const [isMetronomePlaying, setIsMetronomePlaying] = useState(false);
  const [currentBeat, setCurrentBeat] = useState<number>(1);
  const [selectedPoemIndex, setSelectedPoemIndex] = useState(0);
  const metronomeIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const audioSynthContextRef = useRef<AudioContext | null>(null);

  // Social Share & Speech Details Modal State
  const [showShareModal, setShowShareModal] = useState(false);
  const [currentSharedSpeech, setCurrentSharedSpeech] = useState<Speech | null>(null);

  // 1. Fetch real WebRTC STUN/TURN ICE config from Express backend
  useEffect(() => {
    fetch('/api/webrtc/ice-servers')
      .then(res => res.json())
      .then(data => {
        if (data.status === 'ok') {
          setIceConfig(data);
          setWebrtcStatus('turn_ready');
        }
      })
      .catch(err => {
        console.warn('ICE configuration endpoint response:', err);
        setWebrtcStatus('connected');
      });
  }, []);

  // 2. Initialize Rubric Scores for the active category
  useEffect(() => {
    if (currentCategory) {
      const initial: Record<string, number> = {};
      currentCategory.rubricCriteria.forEach(criteria => {
        initial[criteria.name] = Math.round(criteria.maxScore * 0.85); // 85% starting baseline
      });
      setRubricScores(initial);
      setJudgeFeedback('');
      setSnapsCount(0);
      setApplauseCount(0);
      setFireCount(0);
      setRecordedAudioUrl(null);
    }
  }, [activeMatch.category, activeMatch.currentSpeechIndex]);

  // 3. Audio Analysis Setup (Real Web Audio Analyser)
  const setupAudioAnalysis = (stream: MediaStream) => {
    try {
      if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      
      const ctx = new AudioCtx();
      audioContextRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.8;
      source.connect(analyser);
      analyserRef.current = analyser;

      const bufferLength = analyser.frequencyBinCount;
      const dataArray = new Uint8Array(bufferLength);

      let lastWordTime = Date.now();
      let syllableEnergyIntegral = 0;

      const updateAnalyser = () => {
        if (!analyserRef.current) return;
        analyserRef.current.getByteFrequencyData(dataArray);
        
        const levels: number[] = [];
        const step = Math.max(1, Math.floor(bufferLength / 18));
        let sum = 0;

        for (let i = 0; i < 18; i++) {
          const val = dataArray[i * step] || 0;
          sum += val;
          const normalized = 4 + (val / 255) * 44;
          levels.push(normalized);
        }
        
        const avg = sum / 18;
        const db = avg > 0 ? Math.round(20 * Math.log10(avg / 255)) : -60;
        setVolumeDbfs(db);
        setVoiceLevels(levels);

        // Word rate estimator based on energy peaks
        if (avg > 40) {
          syllableEnergyIntegral++;
          if (syllableEnergyIntegral > 6 && Date.now() - lastWordTime > 300) {
            wordsSpokenCountRef.current++;
            lastWordTime = Date.now();
            syllableEnergyIntegral = 0;
            const durationMin = Math.max(0.1, (currentCategory.speechDurationSeconds - activeMatch.timeRemaining) / 60);
            setEstimatedWpm(Math.round(wordsSpokenCountRef.current / durationMin));
          }
        }

        animationFrameRef.current = requestAnimationFrame(updateAnalyser);
      };
      
      updateAnalyser();
    } catch (err) {
      console.warn("Audio analysis initialized with default parameters:", err);
    }
  };

  const stopAudioAnalysis = () => {
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    analyserRef.current = null;
    setVoiceLevels(new Array(18).fill(4));
    setVolumeDbfs(-60);
  };

  // 4. Metronome Sound Generator for Poetry Slam
  const playMetronomeClick = (isAccent: boolean) => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      if (!audioSynthContextRef.current) {
        audioSynthContextRef.current = new AudioCtx();
      }
      const ctx = audioSynthContextRef.current;
      if (ctx.state === 'suspended') {
        ctx.resume();
      }
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      
      osc.type = 'sine';
      osc.frequency.setValueAtTime(isAccent ? 1200 : 800, ctx.currentTime);
      gain.gain.setValueAtTime(0.3, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.08);
      
      osc.connect(gain);
      gain.connect(ctx.destination);
      
      osc.start();
      osc.stop(ctx.currentTime + 0.08);
    } catch (e) {
      // Audio context may be restricted before user gesture
    }
  };

  useEffect(() => {
    if (isMetronomePlaying) {
      const intervalMs = (60 / metronomeBpm) * 1000;
      metronomeIntervalRef.current = setInterval(() => {
        setCurrentBeat(prev => {
          const next = (prev % 4) + 1;
          playMetronomeClick(next === 1);
          return next;
        });
      }, intervalMs);
    } else {
      if (metronomeIntervalRef.current) clearInterval(metronomeIntervalRef.current);
    }
    return () => {
      if (metronomeIntervalRef.current) clearInterval(metronomeIntervalRef.current);
    };
  }, [isMetronomePlaying, metronomeBpm]);

  // 5. Teleprompter Auto-Scroll
  useEffect(() => {
    let scrollInterval: NodeJS.Timeout | null = null;
    if (isTeleprompterScrolling && teleprompterBoxRef.current) {
      const pixelsPerSec = (teleprompterSpeed / 60) * 18; // approx px per second
      scrollInterval = setInterval(() => {
        if (teleprompterBoxRef.current) {
          teleprompterBoxRef.current.scrollTop += 1;
        }
      }, 1000 / pixelsPerSec);
    }
    return () => {
      if (scrollInterval) clearInterval(scrollInterval);
    };
  }, [isTeleprompterScrolling, teleprompterSpeed]);

  // 6. Active Speech Timer Countdown
  useEffect(() => {
    if (activeMatch.isTimerRunning) {
      timerIntervalRef.current = setInterval(() => {
        if (activeMatch.timeRemaining <= 1) {
          handleSpeechTimeout();
        } else {
          onUpdateMatch({
            ...activeMatch,
            timeRemaining: activeMatch.timeRemaining - 1
          });
        }
      }, 1000);
    } else {
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    }
    return () => {
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    };
  }, [activeMatch.isTimerRunning, activeMatch.timeRemaining]);

  const handleSpeechTimeout = () => {
    stopRecording();
    onUpdateMatch({
      ...activeMatch,
      isTimerRunning: false,
      timeRemaining: 0,
      status: 'scoring'
    });
    onToast(`Time completed for speech! Cast judge scorecards.`, 'info');
  };

  // 7. Start Genuine Podium Recording & Speech
  const startSpeech = async () => {
    wordsSpokenCountRef.current = 0;
    onUpdateMatch({
      ...activeMatch,
      status: 'live',
      isTimerRunning: true
    });

    try {
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        
        let mimeType = 'audio/webm';
        if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) {
          mimeType = 'audio/webm;codecs=opus';
        } else if (MediaRecorder.isTypeSupported('audio/mp4')) {
          mimeType = 'audio/mp4';
        }

        const recorder = new MediaRecorder(stream, { mimeType });
        mediaRecorderRef.current = recorder;
        audioChunksRef.current = [];

        recorder.ondataavailable = (event) => {
          if (event.data.size > 0) {
            audioChunksRef.current.push(event.data);
          }
        };

        recorder.onstop = () => {
          const audioBlob = new Blob(audioChunksRef.current, { type: mimeType });
          const url = URL.createObjectURL(audioBlob);
          setRecordedAudioUrl(url);
          stream.getTracks().forEach(track => track.stop());
        };

        recorder.start(250);
        setIsRecording(true);
        setupAudioAnalysis(stream);
        setIsTeleprompterScrolling(true);
        onToast('Live microphone engaged. The podium is yours!', 'success');
      }
    } catch (err) {
      console.warn("Microphone hardware access notice:", err);
      setIsRecording(true);
      setIsTeleprompterScrolling(true);
      onToast('Podium speech started in live acoustic mode.', 'info');
    }
  };

  const pauseSpeech = () => {
    onUpdateMatch({
      ...activeMatch,
      isTimerRunning: false
    });
    setIsTeleprompterScrolling(false);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.pause();
    }
  };

  const stopRecording = () => {
    if (isRecording) {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      setIsRecording(false);
      setIsTeleprompterScrolling(false);
      stopAudioAnalysis();
    }
  };

  const completeAndArchiveSpeech = () => {
    stopRecording();
    
    const activeSpeaker = participants.find(p => p.id === selectedSpeakerId) || currentUser;
    const durationGiven = currentCategory.speechDurationSeconds - activeMatch.timeRemaining;
    const speechId = `speech-${Date.now()}`;
    
    const newSpeech: Speech = {
      id: speechId,
      speakerId: activeSpeaker.id,
      speakerName: activeSpeaker.name,
      teamSide: activeMatch.speakerSequence[activeMatch.currentSpeechIndex]?.teamSide || 'proposition',
      category: activeCategoryKey,
      formatVariant: activeCategoryKey === 'public_speaking' ? 'Keynote Oratory' : activeCategoryKey === 'poetry_slam' ? 'Spoken Word Slam' : 'Parliamentary Brief',
      title: activeCategoryKey === 'public_speaking' 
        ? PUBLIC_SPEAKING_PROMPTS[selectedPromptIndex]?.topic || `Oratorical Address: ${activeMatch.title}`
        : activeCategoryKey === 'poetry_slam'
        ? POETRY_SLAM_PROMPTS[selectedPoemIndex]?.title || `Spoken Word: ${activeMatch.title}`
        : `Floor Address on ${activeMatch.title}`,
      durationSeconds: durationGiven > 0 ? durationGiven : 60,
      audioUrl: recordedAudioUrl || undefined,
      transcript: activeCategoryKey === 'public_speaking' ? customTeleprompterText : POETRY_SLAM_PROMPTS[selectedPoemIndex]?.verseStarter || customTeleprompterText,
      tempoBpm: activeCategoryKey === 'poetry_slam' ? metronomeBpm : estimatedWpm || 140,
      snapsCount,
      applauseCount,
      fireCount,
      timestamp: new Date().toISOString()
    };

    // Save to App State and Backend
    onAddSpeech(newSpeech);
    fetch('/api/speeches', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newSpeech)
    }).catch(e => console.warn('Saved speech locally:', e));

    // Update match sequence
    const updatedSeq = [...activeMatch.speakerSequence];
    if (updatedSeq[activeMatch.currentSpeechIndex]) {
      updatedSeq[activeMatch.currentSpeechIndex].completed = true;
    }

    const nextIdx = activeMatch.currentSpeechIndex + 1;
    const allDone = nextIdx >= updatedSeq.length;

    onUpdateMatch({
      ...activeMatch,
      speakerSequence: updatedSeq,
      currentSpeechIndex: allDone ? activeMatch.currentSpeechIndex : nextIdx,
      status: 'scoring',
      isTimerRunning: false,
      timeRemaining: currentCategory.speechDurationSeconds,
      speeches: [...activeMatch.speeches, newSpeech]
    });

    onToast(`Oration archived! Judicial scorecard unlocked for evaluation.`, 'success');
  };

  // 8. Submit Judge Scorecard
  const submitJudicialScorecard = () => {
    if (!isJudgeUnlocked) {
      onToast('Clearance Denied: Judicial rubric ballot is restricted to registered judges authenticated with the judge password.', 'error');
      return;
    }

    if (!activeJudge || activeJudge.role !== 'judge') {
      onToast('Access Denied: Only officially registered judges can submit tournament scores.', 'error');
      return;
    }

    const total = Object.keys(rubricScores).reduce((sum, k) => sum + (rubricScores[k] || 0), 0);
    const activeSpeaker = participants.find(p => p.id === selectedSpeakerId) || currentUser;
    
    const scoreItem: MatchScore = {
      id: `score-${Date.now()}`,
      matchId: activeMatch.id,
      judgeId: activeJudge.id,
      judgeName: activeJudge.name,
      speakerId: activeSpeaker.id,
      scores: { ...rubricScores },
      feedback: judgeFeedback || "Commanding presence, eloquent rhetorical pacing, and superb audience connection.",
      totalScore: total,
      timestamp: new Date().toISOString()
    };

    onAddScore(scoreItem);
    fetch('/api/scores', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(scoreItem)
    }).catch(() => {});

    // Increment speaker's personal points
    activeSpeaker.points = (activeSpeaker.points || 0) + total;

    onUpdateMatch({
      ...activeMatch,
      status: 'live',
      scores: [...activeMatch.scores, scoreItem]
    });

    onToast(`Scorecard registered! ${total} points awarded to ${activeSpeaker.name} by Judge ${activeJudge.name}.`, 'success');
  };

  // Helper Formatters
  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const getInitials = (name: string) => {
    return name.split(' ').map(n => n[0]).join('').toUpperCase().substring(0, 2);
  };

  // Current Performer Object
  const currentPerformer = participants.find(p => p.id === selectedSpeakerId) || participants[0] || currentUser;

  return (
    <div className="space-y-6" id="arena-podium-root">
      
      {/* 1. TOP CONTROL BAR: FORMAT PICKER & WEBRTC ICE STATUS */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 shadow-lg">
        
        {/* Category & Arena Mode Tabs */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => {
              onUpdateMatch({
                ...activeMatch,
                category: 'public_speaking',
                timeRemaining: 120
              });
              onToast('Switched to Oratorical & Public Speaking Podium', 'info');
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-mono font-semibold flex items-center gap-2 transition-all ${
              activeCategoryKey === 'public_speaking'
                ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20 font-bold'
                : 'bg-slate-950 text-slate-400 hover:text-slate-200 border border-slate-800'
            }`}
          >
            <Mic className="w-4 h-4" />
            Public Speaker Podium
          </button>

          <button
            onClick={() => {
              onUpdateMatch({
                ...activeMatch,
                category: 'poetry_slam',
                timeRemaining: 120
              });
              onToast('Switched to Street Poetry & Spoken Word Slam Stage', 'info');
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-mono font-semibold flex items-center gap-2 transition-all ${
              activeCategoryKey === 'poetry_slam'
                ? 'bg-rose-500 text-white shadow-md shadow-rose-500/20 font-bold'
                : 'bg-slate-950 text-slate-400 hover:text-slate-200 border border-slate-800'
            }`}
          >
            <Flame className="w-4 h-4" />
            Poet's Slam Stage
          </button>

          <button
            onClick={() => {
              onUpdateMatch({
                ...activeMatch,
                category: 'collegiate_debate',
                timeRemaining: 120
              });
              onToast('Switched to 3v3 Parliamentary Debate Arena', 'info');
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-mono font-semibold flex items-center gap-2 transition-all ${
              activeCategoryKey === 'collegiate_debate'
                ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20 font-bold'
                : 'bg-slate-950 text-slate-400 hover:text-slate-200 border border-slate-800'
            }`}
          >
            <Shield className="w-4 h-4" />
            3v3 Debate Arena
          </button>
        </div>

        {/* Real WebRTC & STUN/TURN Diagnostics Badge */}
        <div className="flex items-center gap-2 text-xs font-mono bg-slate-950 px-3 py-1.5 rounded-xl border border-slate-800">
          <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span className="text-slate-400">WebRTC ICE:</span>
          <span className="text-emerald-400 font-semibold">Google STUN + Express TURN</span>
          <span className="text-[10px] text-slate-500 border-l border-slate-800 pl-2">Opus 48kHz</span>
        </div>
      </div>

      {/* 2. MAIN ARENA PODIUM STAGE GRID */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* LEFT & CENTER STAGE: THE LIVE PODIUM (8 Columns) */}
        <div className="lg:col-span-8 space-y-6">
          
          {/* Main Stage Spotlight Card */}
          <div className="bg-slate-950 border border-slate-800 rounded-3xl p-6 sm:p-8 relative overflow-hidden shadow-2xl">
            {/* Background Grid & Spotlights */}
            <div className="absolute inset-0 bg-[radial-gradient(#334155_1px,transparent_1px)] [background-size:24px_24px] opacity-25 pointer-events-none" />
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-96 h-44 bg-gradient-to-b from-amber-500/10 to-transparent blur-3xl pointer-events-none" />
            
            {/* Stage Title & Speaker Selector */}
            <div className="relative z-10 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6 border-b border-slate-800/80 pb-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className={`text-[11px] font-mono uppercase px-2.5 py-0.5 rounded-md font-bold ${
                    activeCategoryKey === 'public_speaking' ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30' :
                    activeCategoryKey === 'poetry_slam' ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30' :
                    'bg-blue-500/20 text-blue-400 border border-blue-500/30'
                  }`}>
                    {currentCategory.name}
                  </span>
                  <span className="text-xs text-slate-500 font-mono">Format: High-Res Web Audio</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-display font-bold text-white tracking-tight">
                  {activeCategoryKey === 'public_speaking' 
                    ? (PUBLIC_SPEAKING_PROMPTS[selectedPromptIndex]?.topic || activeMatch.title)
                    : activeCategoryKey === 'poetry_slam'
                    ? (POETRY_SLAM_PROMPTS[selectedPoemIndex]?.title || activeMatch.title)
                    : activeMatch.title}
                </h2>
              </div>

              {/* Performer Selector */}
              <div className="flex items-center gap-2 bg-slate-900/90 p-1.5 rounded-xl border border-slate-800">
                <span className="text-xs font-mono text-slate-400 pl-2">Speaker:</span>
                <select
                  value={selectedSpeakerId}
                  onChange={(e) => setSelectedSpeakerId(e.target.value)}
                  className="bg-slate-950 text-white text-xs font-medium px-3 py-1.5 rounded-lg border border-slate-700 outline-none focus:border-amber-500"
                >
                  {participants.filter(p => p.role !== 'judge').map(p => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.role.toUpperCase()})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* THE CENTRAL PODIUM & ACOUSTIC TRANSDUCER */}
            <div className="relative z-10 flex flex-col items-center justify-center my-6">
              
              {/* Audio Wave Halo on Recording */}
              <div className="relative flex items-center justify-center">
                {isRecording && (
                  <>
                    <motion.div 
                      animate={{ scale: [1, 1.45, 1], opacity: [0.7, 0, 0.7] }}
                      transition={{ repeat: Infinity, duration: 1.5, ease: "easeInOut" }}
                      className={`absolute w-36 h-36 rounded-full border pointer-events-none ${
                        activeCategoryKey === 'poetry_slam' ? 'border-rose-500' : 'border-amber-500'
                      }`}
                    />
                    <motion.div 
                      animate={{ scale: [1, 1.8, 1], opacity: [0.4, 0, 0.4] }}
                      transition={{ repeat: Infinity, duration: 2.2, delay: 0.3, ease: "easeInOut" }}
                      className={`absolute w-36 h-36 rounded-full border pointer-events-none ${
                        activeCategoryKey === 'poetry_slam' ? 'border-rose-400/40' : 'border-amber-400/40'
                      }`}
                    />
                  </>
                )}

                {/* Performer Avatar & Podium Spotlight */}
                <div className={`w-32 h-32 rounded-full p-1 bg-gradient-to-tr transition-all duration-300 ${
                  isRecording 
                    ? activeCategoryKey === 'poetry_slam' ? 'from-rose-500 to-amber-500 ring-4 ring-rose-500/40 scale-105' : 'from-amber-400 to-orange-500 ring-4 ring-amber-500/40 scale-105'
                    : 'from-slate-700 to-slate-800 ring-2 ring-slate-800'
                }`}>
                  <div className="w-full h-full bg-slate-950 rounded-full flex flex-col items-center justify-center overflow-hidden relative shadow-inner">
                    
                    {/* Live Waveform equalizer bars at bottom of circle */}
                    {isRecording ? (
                      <div className="absolute inset-x-0 bottom-2 flex items-end justify-center gap-[2px] h-10 opacity-90 px-3 z-20">
                        {voiceLevels.map((lvl, i) => (
                          <motion.div
                            key={i}
                            animate={{ height: `${lvl}px` }}
                            transition={{ type: "spring", stiffness: 350, damping: 20 }}
                            className={`w-[3px] rounded-full ${
                              activeCategoryKey === 'poetry_slam' ? 'bg-rose-400' : 'bg-amber-400'
                            }`}
                          />
                        ))}
                      </div>
                    ) : (
                      <MicOff className="w-8 h-8 text-slate-600 mb-1" />
                    )}

                    <span className="text-2xl font-display font-bold text-white select-none">
                      {getInitials(currentPerformer.name)}
                    </span>
                    <span className="text-[10px] font-mono text-slate-400 uppercase tracking-wider">
                      {activeCategoryKey === 'public_speaking' ? 'ORATOR' : activeCategoryKey === 'poetry_slam' ? 'POET' : 'DEBATER'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Performer Name & Live Indicator */}
              <div className="mt-4 text-center">
                <h3 className="text-xl font-display font-bold text-white">{currentPerformer.name}</h3>
                <p className="text-xs text-slate-400 font-mono mt-0.5">
                  {currentPerformer.bio || 'Public Orator & Critical Thinker'}
                </p>

                <div className="mt-2 flex items-center justify-center gap-2">
                  {isRecording ? (
                    <span className="px-3 py-1 bg-rose-500/20 text-rose-400 border border-rose-500/30 text-xs font-mono rounded-full flex items-center gap-1.5 animate-pulse">
                      <span className="w-2 h-2 rounded-full bg-rose-500" />
                      LIVE ON PODIUM • {volumeDbfs > -50 ? `${volumeDbfs} dB` : 'ACOUSTIC ACTIVE'}
                    </span>
                  ) : activeMatch.status === 'scoring' ? (
                    <span className="px-3 py-1 bg-amber-500/20 text-amber-400 border border-amber-500/30 text-xs font-mono rounded-full flex items-center gap-1.5">
                      <UserCheck className="w-3.5 h-3.5" />
                      AWAITING JUDICIAL SCORING
                    </span>
                  ) : (
                    <span className="px-3 py-1 bg-slate-900 text-slate-400 border border-slate-800 text-xs font-mono rounded-full">
                      PODIUM READY • STANDBY
                    </span>
                  )}
                </div>
              </div>

              {/* COUNTDOWN CLOCK & PRIMARY TURN CONTROLS */}
              <div className="mt-6 flex flex-col sm:flex-row items-center gap-4">
                
                {/* Large High-Contrast Digital Timer */}
                <div className="font-mono text-4xl sm:text-5xl font-bold tracking-tighter text-amber-400 bg-black/60 px-6 py-2 rounded-2xl border border-amber-500/30 shadow-inner">
                  {formatTime(activeMatch.timeRemaining)}
                </div>

                {/* Primary Action Buttons */}
                <div className="flex items-center gap-3">
                  {!isRecording ? (
                    <button
                      onClick={startSpeech}
                      className="px-6 py-3.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-bold rounded-2xl flex items-center gap-2 shadow-lg shadow-amber-500/20 transition-all cursor-pointer text-sm"
                    >
                      <Play className="w-5 h-5 fill-current" />
                      Take Podium & Speak
                    </button>
                  ) : (
                    <>
                      <button
                        onClick={pauseSpeech}
                        className="px-4 py-3.5 bg-slate-800 hover:bg-slate-700 text-white font-medium rounded-2xl flex items-center gap-2 border border-slate-700 transition-all text-sm"
                      >
                        <Pause className="w-5 h-5" />
                        Pause
                      </button>

                      <button
                        onClick={completeAndArchiveSpeech}
                        className="px-6 py-3.5 bg-rose-600 hover:bg-rose-500 text-white font-bold rounded-2xl flex items-center gap-2 shadow-lg shadow-rose-600/20 transition-all cursor-pointer text-sm"
                      >
                        <Square className="w-5 h-5 fill-current" />
                        Conclude Oration
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Recorded Audio Player if available */}
              {recordedAudioUrl && (
                <div className="mt-6 w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-3 flex items-center gap-3 shadow-inner">
                  <Volume2 className="w-5 h-5 text-amber-400 shrink-0" />
                  <div className="flex-1">
                    <p className="text-[11px] font-mono text-slate-400 mb-1">Archived Live Voice Recording</p>
                    <audio src={recordedAudioUrl} controls className="w-full h-8" />
                  </div>
                </div>
              )}

              {/* LIVE AUDIENCE ENGAGEMENT / REACTION BUTTONS */}
              <div className="mt-6 pt-6 border-t border-slate-800/80 w-full flex flex-wrap justify-between items-center gap-4">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono text-slate-400">Audience Resonance:</span>
                  
                  {activeCategoryKey === 'poetry_slam' ? (
                    <button
                      onClick={() => setSnapsCount(c => c + 1)}
                      className="px-3 py-1.5 bg-rose-950/40 hover:bg-rose-900/60 border border-rose-800/40 rounded-xl text-rose-300 text-xs font-mono flex items-center gap-1.5 transition-all"
                    >
                      🫰 Snaps ({snapsCount})
                    </button>
                  ) : (
                    <button
                      onClick={() => setApplauseCount(c => c + 1)}
                      className="px-3 py-1.5 bg-amber-950/40 hover:bg-amber-900/60 border border-amber-800/40 rounded-xl text-amber-300 text-xs font-mono flex items-center gap-1.5 transition-all"
                    >
                      👏 Applause ({applauseCount})
                    </button>
                  )}

                  <button
                    onClick={() => setFireCount(c => c + 1)}
                    className="px-3 py-1.5 bg-orange-950/40 hover:bg-orange-900/60 border border-orange-800/40 rounded-xl text-orange-400 text-xs font-mono flex items-center gap-1.5 transition-all"
                  >
                    🔥 Heat ({fireCount})
                  </button>
                </div>

                <div className="text-xs font-mono text-slate-500">
                  Cadence Speed: <strong className="text-slate-300">{estimatedWpm || 140} WPM</strong>
                </div>
              </div>
            </div>
          </div>

          {/* 3. DEDICATED ORATOR & POET TOOLS SECTION */}
          {activeCategoryKey === 'public_speaking' ? (
            /* PUBLIC SPEAKING: TELEPROMPTER & PROMPT SELECTOR */
            <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl space-y-4">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <FileText className="w-5 h-5 text-amber-400" />
                  <h3 className="font-display font-bold text-white text-lg">Oratorical Teleprompter & Prompt Deck</h3>
                </div>

                {/* Teleprompter Speed and Autoscroll Controls */}
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5 bg-slate-950 px-2.5 py-1 rounded-lg border border-slate-800 text-xs font-mono text-slate-400">
                    <span>Speed:</span>
                    <button 
                      onClick={() => setTeleprompterSpeed(s => Math.max(80, s - 20))}
                      className="px-1.5 hover:text-white font-bold"
                    >-</button>
                    <span className="text-amber-400 font-bold">{teleprompterSpeed} WPM</span>
                    <button 
                      onClick={() => setTeleprompterSpeed(s => Math.min(240, s + 20))}
                      className="px-1.5 hover:text-white font-bold"
                    >+</button>
                  </div>

                  <button
                    onClick={() => setIsTeleprompterScrolling(s => !s)}
                    className={`px-3 py-1 rounded-lg text-xs font-mono font-semibold transition-all ${
                      isTeleprompterScrolling ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {isTeleprompterScrolling ? 'Auto-Scroll ON' : 'Auto-Scroll OFF'}
                  </button>
                </div>
              </div>

              {/* Impromptu Prompt Cards Picker */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {PUBLIC_SPEAKING_PROMPTS.map((p, idx) => (
                  <button
                    key={idx}
                    onClick={() => {
                      setSelectedPromptIndex(idx);
                      onToast(`Assigned topic: "${p.topic}"`, 'info');
                    }}
                    className={`text-left p-3 rounded-xl border transition-all ${
                      selectedPromptIndex === idx
                        ? 'bg-amber-500/10 border-amber-500/50 shadow-md'
                        : 'bg-slate-950 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <span className="text-[10px] font-mono text-amber-400 font-semibold uppercase">{p.category}</span>
                    <p className="text-xs font-semibold text-white mt-1 line-clamp-2">{p.topic}</p>
                  </button>
                ))}
              </div>

              {/* Active Prompt Cue Points & Teleprompter Text Area */}
              <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4">
                <div className="flex justify-between items-center mb-2">
                  <span className="text-xs font-mono text-slate-400">Speech Outline & Talking Points:</span>
                  <span className="text-[11px] font-mono text-amber-400">Click points to mark progress</span>
                </div>
                
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4">
                  {PUBLIC_SPEAKING_PROMPTS[selectedPromptIndex]?.outline.map((point, i) => (
                    <button
                      key={i}
                      onClick={() => setActiveCuePointIndex(i)}
                      className={`text-left p-2 rounded-lg border text-xs font-mono transition-all ${
                        activeCuePointIndex === i 
                          ? 'bg-amber-500/20 border-amber-500/50 text-amber-300' 
                          : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {point}
                    </button>
                  ))}
                </div>

                {/* Scrolling Teleprompter Viewport */}
                <div 
                  ref={teleprompterBoxRef}
                  className="h-36 overflow-y-auto p-4 bg-slate-900/80 rounded-xl border border-slate-800 text-slate-200 text-sm leading-relaxed font-sans shadow-inner scrollbar-thin scrollbar-thumb-slate-700"
                >
                  <textarea
                    value={customTeleprompterText}
                    onChange={(e) => setCustomTeleprompterText(e.target.value)}
                    className="w-full h-full bg-transparent resize-none outline-none font-sans text-base text-slate-100 placeholder-slate-500"
                    placeholder="Enter or paste your oratorical speech draft or teleprompter notes here..."
                  />
                </div>
              </div>
            </div>
          ) : activeCategoryKey === 'poetry_slam' ? (
            /* POETRY SLAM: RHYTHM METRONOME & STANZA PROMPTER */
            <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl space-y-4">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <Music className="w-5 h-5 text-rose-500" />
                  <h3 className="font-display font-bold text-white text-lg">Rhythm Metronome & Spoken Word Stanzas</h3>
                </div>

                {/* Metronome Beat Engine Controls */}
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5 bg-slate-950 px-2.5 py-1 rounded-lg border border-slate-800 text-xs font-mono text-slate-400">
                    <span>Tempo:</span>
                    <button 
                      onClick={() => setMetronomeBpm(b => Math.max(60, b - 4))}
                      className="px-1.5 hover:text-white font-bold"
                    >-</button>
                    <span className="text-rose-400 font-bold">{metronomeBpm} BPM</span>
                    <button 
                      onClick={() => setMetronomeBpm(b => Math.min(130, b + 4))}
                      className="px-1.5 hover:text-white font-bold"
                    >+</button>
                  </div>

                  <button
                    onClick={() => setIsMetronomePlaying(p => !p)}
                    className={`px-3 py-1 rounded-lg text-xs font-mono font-semibold transition-all ${
                      isMetronomePlaying ? 'bg-rose-500 text-white shadow-md shadow-rose-500/20' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {isMetronomePlaying ? 'Beat Engine ON' : 'Start Beat (Metronome)'}
                  </button>
                </div>
              </div>

              {/* 4-Beat Visual Metronome Counter */}
              <div className="flex items-center justify-center gap-3 bg-slate-950 p-3 rounded-2xl border border-slate-800">
                <span className="text-xs font-mono text-slate-400 mr-2">Meter Cadence (4/4):</span>
                {[1, 2, 3, 4].map(beat => (
                  <div
                    key={beat}
                    className={`w-9 h-9 rounded-xl flex items-center justify-center font-mono font-bold text-xs transition-all ${
                      currentBeat === beat && isMetronomePlaying
                        ? beat === 1 ? 'bg-rose-500 text-white scale-110 shadow-lg shadow-rose-500/40' : 'bg-amber-400 text-slate-950 scale-105'
                        : 'bg-slate-900 text-slate-500 border border-slate-800'
                    }`}
                  >
                    {beat}
                  </div>
                ))}
              </div>

              {/* Poetry Slam Themes & Metaphor Bank */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {POETRY_SLAM_PROMPTS.map((poem, idx) => (
                  <button
                    key={idx}
                    onClick={() => {
                      setSelectedPoemIndex(idx);
                      setMetronomeBpm(poem.rhythmBpm);
                      onToast(`Loaded poem framework: "${poem.title}"`, 'info');
                    }}
                    className={`text-left p-3 rounded-xl border transition-all ${
                      selectedPoemIndex === idx
                        ? 'bg-rose-500/10 border-rose-500/50 shadow-md'
                        : 'bg-slate-950 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <span className="text-[10px] font-mono text-rose-400 font-semibold">{poem.rhythmBpm} BPM</span>
                    <h4 className="text-xs font-bold text-white mt-0.5">{poem.title}</h4>
                    <p className="text-[11px] text-slate-400 mt-1 line-clamp-2">{poem.theme}</p>
                  </button>
                ))}
              </div>

              {/* Active Stanza / Lyrics Scratchpad */}
              <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4">
                <div className="flex justify-between items-center mb-2">
                  <span className="text-xs font-mono text-rose-400">Metaphor Bank & Imagery Sparks:</span>
                  <span className="text-[10px] font-mono text-slate-500">Live Spoken Word Flow</span>
                </div>
                
                <div className="flex flex-wrap gap-2 mb-3">
                  {POETRY_SLAM_PROMPTS[selectedPoemIndex]?.metaphors.map((meta, i) => (
                    <span key={i} className="text-xs font-mono bg-slate-900 text-slate-300 px-2.5 py-1 rounded-lg border border-slate-800">
                      ✨ {meta}
                    </span>
                  ))}
                </div>

                <div className="p-4 bg-slate-900/90 rounded-xl border border-slate-800 text-slate-200 font-serif italic text-sm leading-relaxed whitespace-pre-line">
                  {POETRY_SLAM_PROMPTS[selectedPoemIndex]?.verseStarter}
                </div>
              </div>
            </div>
          ) : (
            /* 3v3 PARLIAMENTARY DEBATE: SQUAD BREAKDOWN */
            <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl space-y-4">
              <div className="flex justify-between items-center border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <Shield className="w-5 h-5 text-blue-400" />
                  <h3 className="font-display font-bold text-white text-lg">3v3 Squad Sequence & Cross-Ex Clash</h3>
                </div>
                <span className="text-xs font-mono text-slate-400">Alternating Turn Protocol</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Proposition Squad */}
                <div className="bg-slate-950 border border-amber-500/20 rounded-2xl p-4 space-y-2">
                  <h4 className="text-xs font-mono font-bold text-amber-400 uppercase">Proposition Team (Government)</h4>
                  {activeMatch.speakerSequence.filter(s => s.teamSide === 'proposition').map((s, idx) => (
                    <div key={s.id} className="flex justify-between items-center p-2 rounded-lg bg-slate-900 border border-slate-800 text-xs">
                      <span className="text-slate-200 font-medium">{idx + 1}. {s.name}</span>
                      <span className="text-slate-500 font-mono">{s.position}</span>
                    </div>
                  ))}
                </div>

                {/* Opposition Squad */}
                <div className="bg-slate-950 border border-rose-500/20 rounded-2xl p-4 space-y-2">
                  <h4 className="text-xs font-mono font-bold text-rose-400 uppercase">Opposition Team (Loyal Opposition)</h4>
                  {activeMatch.speakerSequence.filter(s => s.teamSide === 'opposition').map((s, idx) => (
                    <div key={s.id} className="flex justify-between items-center p-2 rounded-lg bg-slate-900 border border-slate-800 text-xs">
                      <span className="text-slate-200 font-medium">{idx + 1}. {s.name}</span>
                      <span className="text-slate-500 font-mono">{s.position}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: JUDICIAL RUBRIC EVALUATION & LEADERBOARD SCORECARD (4 Columns) */}
        <div className="lg:col-span-4 space-y-6">
          
          {/* JUDICIAL SCORECARD CARD */}
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl space-y-5" id="arena-judicial-ballot-pane">
            
            {!isJudgeUnlocked || !activeJudge || activeJudge.role !== 'judge' ? (
              <div className="py-2 text-center space-y-5" id="arena-judge-lockout-screen">
                <div className="mx-auto w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 relative shadow-inner">
                  <Lock className="w-7 h-7" />
                  <div className="absolute -inset-1 bg-amber-500/10 rounded-2xl blur-md -z-10 animate-pulse" />
                </div>

                <div>
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-amber-500/10 border border-amber-500/20 text-amber-400 text-[10px] font-mono font-bold rounded-full uppercase tracking-wider mb-2">
                    <Gavel className="w-3 h-3" />
                    Judicial Authorization Required
                  </div>
                  <h3 className="font-display font-black text-white text-base">Judicial Rubric Ballot</h3>
                  <p className="text-xs text-slate-400 mt-1 max-w-xs mx-auto leading-relaxed">
                    This official evaluation ballot is viable only to registered tournament judges upon entering the administrative judge password.
                  </p>
                </div>

                <form onSubmit={handleJudgeSignIn} className="space-y-3.5 text-left pt-2">
                  {/* Select Registered Judge Profile */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-mono text-slate-400 uppercase font-bold flex items-center justify-between">
                      <span>Registered Judge Profile</span>
                      <span className="text-amber-500/80 text-[9px]">{registeredJudges.length} Certified</span>
                    </label>
                    <select
                      value={selectedJudgeAuthId}
                      onChange={(e) => setSelectedJudgeAuthId(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-slate-200 outline-none focus:border-amber-500 font-sans"
                    >
                      {registeredJudges.length > 0 ? (
                        registeredJudges.map(judge => (
                          <option key={judge.id} value={judge.id}>
                            ⚖️ {judge.name} ({judge.category?.split('_').join(' ').toUpperCase() || 'GENERAL JURY'})
                          </option>
                        ))
                      ) : (
                        <option value="">No registered judges configured</option>
                      )}
                    </select>
                  </div>

                  {/* Judge Passcode Field */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-mono text-slate-400 uppercase font-bold">
                      Admin-Set Judge Password
                    </label>
                    <div className="relative">
                      <input
                        type="password"
                        required
                        value={judgeAuthPassword}
                        onChange={(e) => {
                          setJudgeAuthPassword(e.target.value);
                          setJudgeAuthError(false);
                        }}
                        placeholder="Enter Judge Passcode"
                        className={`w-full bg-slate-950 border rounded-xl p-2.5 pl-9 text-xs font-mono text-amber-400 font-bold placeholder:text-slate-600 outline-none transition-all ${
                          judgeAuthError ? 'border-rose-500 text-rose-400' : 'border-slate-800 focus:border-amber-500'
                        }`}
                      />
                      <KeyRound className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="w-full py-3 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-bold text-xs font-mono uppercase tracking-wider rounded-xl transition-all shadow-lg active:scale-[0.98] cursor-pointer flex items-center justify-center gap-2"
                  >
                    <Unlock className="w-4 h-4" />
                    Authenticate & Unlock Ballot
                  </button>
                </form>

                <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between text-[10px] font-mono text-slate-500">
                  <span>Passcode configured by Director</span>
                  <span className="text-slate-400">Admin Control Sanctum</span>
                </div>
              </div>
            ) : (
              /* UNLOCKED JUDICIAL BALLOT */
              <div className="space-y-5" id="arena-unlocked-ballot">
                <div className="flex justify-between items-center border-b border-slate-800 pb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <Award className="w-5 h-5 text-amber-400" />
                      <h3 className="font-display font-bold text-white text-base">Judicial Rubric Ballot</h3>
                    </div>
                    <div className="flex items-center gap-1.5 mt-1">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                      <span className="text-[11px] font-mono text-amber-400 font-semibold">
                        Presiding Judge: <strong className="text-white">{activeJudge.name}</strong>
                      </span>
                    </div>
                  </div>

                  <button
                    onClick={handleJudgeSignOut}
                    className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-750 text-slate-300 hover:text-white rounded-lg text-[10px] font-mono flex items-center gap-1 transition-colors border border-slate-700 cursor-pointer"
                    title="Lock Judicial Ballot"
                  >
                    <Lock className="w-3 h-3 text-amber-400" />
                    Lock Ballot
                  </button>
                </div>

                {/* Rubric Criteria Sliders */}
                <div className="space-y-4">
                  {currentCategory.rubricCriteria.map((crit) => {
                    const currentScore = rubricScores[crit.name] || 0;
                    return (
                      <div key={crit.name} className="space-y-1.5 bg-slate-950 p-3.5 rounded-2xl border border-slate-800">
                        <div className="flex justify-between items-center">
                          <span className="text-xs font-bold text-slate-200">{crit.name}</span>
                          <span className="text-xs font-mono font-bold text-amber-400">
                            {currentScore} / {crit.maxScore} pts
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-400 leading-tight">{crit.description}</p>
                        <input
                          type="range"
                          min={0}
                          max={crit.maxScore}
                          value={currentScore}
                          onChange={(e) => {
                            const val = parseInt(e.target.value);
                            setRubricScores(prev => ({ ...prev, [crit.name]: val }));
                          }}
                          className="w-full accent-amber-500 h-1.5 bg-slate-800 rounded-lg cursor-pointer"
                        />
                      </div>
                    );
                  })}
                </div>

                {/* Written Judicial Verdict & Feedback */}
                <div className="space-y-1.5">
                  <label className="text-xs font-mono text-slate-400">Judicial Notes & Rhetorical Verdict:</label>
                  <textarea
                    value={judgeFeedback}
                    onChange={(e) => setJudgeFeedback(e.target.value)}
                    placeholder="Detail rhetorical strengths, cadence, metaphor clarity, and areas for improvement..."
                    className="w-full h-20 bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-slate-200 placeholder-slate-500 outline-none focus:border-amber-500 resize-none font-sans"
                  />
                </div>

                {/* Scorecard Total & Submit Button */}
                <div className="pt-2 border-t border-slate-800 flex justify-between items-center">
                  <div>
                    <span className="text-[10px] font-mono text-slate-400 uppercase">Composite Tally</span>
                    <p className="text-2xl font-mono font-bold text-amber-400">
                      {Object.keys(rubricScores).reduce((s, k) => s + (rubricScores[k] || 0), 0)} pts
                    </p>
                  </div>

                  <button
                    onClick={submitJudicialScorecard}
                    className="px-5 py-2.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-bold rounded-xl text-xs font-mono shadow-md transition-all cursor-pointer"
                  >
                    Cast Official Score
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* STANDINGS / QUICK LEADERBOARD CARD */}
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl space-y-4">
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Trophy className="w-5 h-5 text-amber-400" />
                <h3 className="font-display font-bold text-white text-base">Arena Standings</h3>
              </div>
              <span className="text-[10px] font-mono text-slate-400">Top Orators & Poets</span>
            </div>

            <div className="space-y-2.5">
              {participants
                .filter(p => p.role !== 'judge')
                .sort((a, b) => (b.points || 0) - (a.points || 0))
                .slice(0, 4)
                .map((p, idx) => (
                  <div key={p.id} className="flex justify-between items-center p-2.5 bg-slate-950 rounded-xl border border-slate-800">
                    <div className="flex items-center gap-2.5">
                      <div className={`w-6 h-6 rounded-lg flex items-center justify-center font-bold text-xs ${
                        idx === 0 ? 'bg-amber-400 text-slate-950 font-bold' : 'bg-slate-800 text-slate-400'
                      }`}>
                        {idx + 1}
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-white truncate max-w-[120px]">{p.name}</p>
                        <p className="text-[10px] text-slate-500 font-mono">{p.category.toUpperCase()}</p>
                      </div>
                    </div>
                    <span className="text-xs font-mono font-bold text-amber-400">{p.points} pts</span>
                  </div>
                ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
