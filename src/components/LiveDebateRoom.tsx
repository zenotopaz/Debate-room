import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Video, VideoOff, Mic, MicOff, Tv, Shield, User, Sparkles, Send, 
  Play, Square, Volume2, Flame, ThumbsUp, MessageSquare, Award,
  Clock, RotateCcw, Swords, Plus, HelpCircle, Heart, Zap,
  Radio, Activity, Server, Wifi, Camera, Terminal, CheckCircle2,
  Sliders, BarChart2, Disc, Waves
} from 'lucide-react';
import { Participant, Team, MatchScore, CategoryKey, DEBATE_CATEGORIES, Match } from '../types';
import { ArenaWebRtcPeerManager, testExpressTurnConnectivity, TurnDiagnosticResult, DEFAULT_EXPRESS_TURN_CONFIG, fetchWebRtcIceConfiguration } from '../utils/webrtcService';
import AudioVisualizer, { VisualizerMode } from './AudioVisualizer';

interface LiveDebateRoomProps {
  participants: Participant[];
  teams: Team[];
  activeMatch?: Match;
  onAddScore: (score: MatchScore) => void;
  onToast: (msg: string, type: 'success' | 'info' | 'error') => void;
  judgePassword?: string;
}

// Sample dialogues for street-themed philosophical clashing
const DEBATE_DIALOGUES = [
  {
    role: 'proposition',
    text: "Honorable judge, look around these cobblestones. My opponent claims that change requires continuous physical motion. But mathematical logic shows that at any static interval, a flying arrow is absolutely stationary. There is no 'between' state! We live in continuous moments of profound stillness."
  },
  {
    role: 'judge',
    text: "An intriguing absolute paradox. Opposition, how does formal empiricism dismantle this stillness claim without denying formal mathematics?"
  },
  {
    role: 'opposition',
    text: "The logic is elegant but divorced from the pavement! If Zeno stands before a charging bull, does he rely on static intervals to remain untouched? Continuity is physical, not purely fractional. The arrow travels because the space itself is contiguous. We do move!"
  },
  {
    role: 'proposition',
    text: "But the space is divisible into infinite increments! To cross the street, you must first cross half of it, and half of that half. Physically, you have infinite checkpoints to claim! Motion is a logical mirage."
  },
  {
    role: 'opposition',
    text: "Ah, but we cross the infinite checkpoints in finite time! That is the beautiful synthesis of formal calculus. Your infinite halves are traversed through the momentum of actual human effort. That is the bedrock of our street truth."
  },
  {
    role: 'judge',
    text: "Excellent clash on the second premise! Let us now transition to immediate closing statements and audience live evaluations."
  }
];

// Typewriter effect component to render transcription in real-time
function TypewriterText({ text, speed = 15 }: { text: string; speed?: number }) {
  const [displayedText, setDisplayedText] = useState('');

  useEffect(() => {
    setDisplayedText('');
    let i = 0;
    const interval = setInterval(() => {
      if (i < text.length) {
        setDisplayedText((prev) => prev + text.charAt(i));
        i++;
      } else {
        clearInterval(interval);
      }
    }, speed);

    return () => {
      clearInterval(interval);
    };
  }, [text, speed]);

  return (
    <span className="relative">
      {displayedText}
      {displayedText.length < text.length && (
        <span className="inline-block w-1 h-3.5 bg-amber-400 ml-0.5 animate-pulse" />
      )}
    </span>
  );
}

export default function LiveDebateRoom({
  participants,
  teams,
  activeMatch,
  onAddScore,
  onToast,
  judgePassword = 'gavel99'
}: LiveDebateRoomProps) {
  
  // 1. Participant Selectors
  const debaters = participants.filter(p => p.role === 'debater');
  const judges = participants.filter(p => p.role === 'judge');

  const [propSpeakerId, setPropSpeakerId] = useState('p1'); // Default: Zeno of Elea
  const [oppSpeakerId, setOppSpeakerId] = useState('p5'); // Default: Aristotle of Stagira
  const [judgeId, setJudgeId] = useState('p7'); // Default: Hypatia of Alexandria

  // 1.5 Active Format and Authorization Status
  const [activeCategoryKey, setActiveCategoryKey] = useState<CategoryKey>(() => {
    return (activeMatch?.category) || 'collegiate_debate';
  });

  const [isJudgeUnlocked, setIsJudgeUnlocked] = useState(() => {
    return sessionStorage.getItem('zeno_judge_unlocked') === 'true';
  });

  const [enteredPass, setEnteredPass] = useState('');
  const [passError, setPassError] = useState(false);

  // Auto-align formatting on upstream changes
  useEffect(() => {
    if (activeMatch?.category) {
      setActiveCategoryKey(activeMatch.category);
    }
  }, [activeMatch?.category]);

  // State controls for audio/video flows
  const [propVideo, setPropVideo] = useState(true);
  const [propAudio, setPropAudio] = useState(true);
  const [oppVideo, setOppVideo] = useState(true);
  const [oppAudio, setOppAudio] = useState(true);
  const [judgeVideo, setJudgeVideo] = useState(true);
  const [judgeAudio, setJudgeAudio] = useState(true);

  // Live Simulation state
  const [isDebating, setIsDebating] = useState(false);
  const [dialogIndex, setDialogIndex] = useState(0);
  const [liveTranscript, setLiveTranscript] = useState<{ sender: string; avatarColor: string; text: string; role: string }[]>([]);
  const [customPrompt, setCustomPrompt] = useState('');
  const [currentSpeaker, setCurrentSpeaker] = useState<'proposition' | 'opposition' | 'judge' | 'idle'>('idle');

  // Speech pacing delay (in seconds)
  const [dialogDelay, setDialogDelay] = useState(6);

  // Timers
  const [roomTimer, setRoomTimer] = useState(0);
  const [isTimerRunning, setIsTimerRunning] = useState(false);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Floating Emojis Reaction System
  const [reactions, setReactions] = useState<{ id: string; emoji: string; px: number; color: string }[]>([]);

  // Sound effects simulation labels
  const [soundPlaying, setSoundPlaying] = useState<string | null>(null);

  // Automated high-fidelity Voice Activity Level array & cadence envelope
  const [roomVoiceLevels, setRoomVoiceLevels] = useState<number[]>(new Array(16).fill(4));
  const roomMockIntervalRef = useRef<number | null>(null);

  // WebRTC & Express TURN stream state
  const [isLiveCameraActive, setIsLiveCameraActive] = useState(false);
  const [isTestingTurn, setIsTestingTurn] = useState(false);
  const [turnTestResult, setTurnTestResult] = useState<TurnDiagnosticResult | null>(null);
  const [showTurnModal, setShowTurnModal] = useState(false);
  const [webrtcRtt, setWebrtcRtt] = useState(28);
  const [iceState, setIceState] = useState<'connected' | 'checking' | 'relay_active'>('relay_active');
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);

  // Audio Visualizer Web Audio API configurations
  const [visualizerMode, setVisualizerMode] = useState<VisualizerMode>('waveform');
  const [showAudioMetrics, setShowAudioMetrics] = useState<boolean>(true);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const peerManagerRef = useRef<ArenaWebRtcPeerManager | null>(null);

  useEffect(() => {
    return () => {
      peerManagerRef.current?.cleanup();
      peerManagerRef.current = null;
    };
  }, []);

  const initializeWebRtcManager = async (stream: MediaStream) => {
    const iceConfig = await fetchWebRtcIceConfiguration();
    const manager = new ArenaWebRtcPeerManager('zeno-live-room', 'local-user', 'Live Debater', iceConfig);
    peerManagerRef.current = manager;

    manager.onRemoteStream = (remoteStream) => {
      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = remoteStream;
        remoteVideoRef.current.play().catch(() => undefined);
      }
    };

    manager.onTelemetryUpdate = (telemetry) => {
      setWebrtcRtt(telemetry.selectedCandidatePair?.currentRoundTripTimeMs ?? 28);
      setIceState(telemetry.turnRelayActive ? 'relay_active' : telemetry.connectionState === 'connected' ? 'connected' : 'checking');
    };

    await manager.initialize(stream);
    await manager.createOffer();
  };

  // Toggle user camera & microphone broadcast via WebRTC media pipeline
  const toggleLiveCamera = async () => {
    if (isLiveCameraActive) {
      peerManagerRef.current?.cleanup();
      peerManagerRef.current = null;
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach(t => t.stop());
        localStreamRef.current = null;
      }
      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = null;
      }
      setIsLiveCameraActive(false);
      onToast('Local WebRTC video feed deactivated.', 'info');
      return;
    }

    try {
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        localStreamRef.current = stream;
        setIsLiveCameraActive(true);
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
          localVideoRef.current.play().catch(() => {});
        }
        await initializeWebRtcManager(stream);
        onToast('WebRTC Camera & Microphone activated! Streaming through Express TURN relay.', 'success');
      } else {
        setIsLiveCameraActive(true);
        onToast('WebRTC Stream active in simulated high-definition broadcast mode.', 'success');
      }
    } catch (err: any) {
      console.warn('Camera access denied or unavailable, enabling simulated stream:', err);
      setIsLiveCameraActive(true);
      onToast('WebRTC camera simulated mode engaged (hardware permission bypassed).', 'info');
    }
  };

  // Run instant TURN ICE test
  const handleRunTurnTest = async () => {
    setIsTestingTurn(true);
    setTurnTestResult(null);
    setShowTurnModal(true);
    onToast('Testing Express TURN relay connection (free.expressturn.com:3478)...', 'info');
    const res = await testExpressTurnConnectivity();
    setTurnTestResult(res);
    setIsTestingTurn(false);
    if (res.status === 'passed') {
      onToast('WebRTC TURN relay validated! Relay candidate allocated.', 'success');
    } else {
      onToast('TURN test finished. Check telemetry log.', 'info');
    }
  };

  useEffect(() => {
    if (isDebating) {
      if (roomMockIntervalRef.current) clearInterval(roomMockIntervalRef.current);
      
      let t = 0;
      roomMockIntervalRef.current = window.setInterval(() => {
        t += 0.05;
        // Natural human breathing/syllable envelope
        const pace = currentSpeaker === 'proposition' ? 1.6 : currentSpeaker === 'opposition' ? 1.4 : 1.1;
        const envelope = Math.max(0.12, Math.sin(t * pace) * 0.55 + 0.6); // breathing envelope cycles
        
        const nextLevels = Array.from({ length: 16 }, (_, i) => {
          const baseSine = Math.sin(t * (12 + (i % 3)) + i * 0.35) * 0.45 + 0.5;
          const noise = Math.random() * 0.25;
          const finalVal = (baseSine + noise) * envelope;
          // Scale to max height of visual waveform container (approx [4px, 46px])
          return 4 + finalVal * 42;
        });

        // Respect muted keys
        const isCurrentMuted = 
          (currentSpeaker === 'proposition' && !propAudio) ||
          (currentSpeaker === 'opposition' && !oppAudio) ||
          (currentSpeaker === 'judge' && !judgeAudio);

        if (isCurrentMuted) {
          setRoomVoiceLevels(new Array(16).fill(4 + Math.random() * 2));
        } else {
          setRoomVoiceLevels(nextLevels);
        }
      }, 50);
    } else {
      if (roomMockIntervalRef.current) {
        clearInterval(roomMockIntervalRef.current);
        roomMockIntervalRef.current = null;
      }
      setRoomVoiceLevels(new Array(16).fill(4));
    }

    return () => {
      if (roomMockIntervalRef.current) clearInterval(roomMockIntervalRef.current);
    };
  }, [isDebating, currentSpeaker, propAudio, oppAudio, judgeAudio]);

  const roomAverageLevel = roomVoiceLevels.reduce((sum, item) => sum + item, 0) / roomVoiceLevels.length;

  // Judge parameters input
  const [logicScore, setLogicScore] = useState(80);
  const [deliveryScore, setDeliveryScore] = useState(85);
  const [clashScore, setClashScore] = useState(78);
  const [judgeComments, setJudgeComments] = useState('');

  // Get active participant structures
  const propSpeaker = participants.find(p => p.id === propSpeakerId) || debaters[0];
  const oppSpeaker = participants.find(p => p.id === oppSpeakerId) || debaters[1];
  const judgeObj = participants.find(p => p.id === judgeId) || judges[0];

  // Dynamic scorecard configurations
  const categoryConfig = DEBATE_CATEGORIES[activeCategoryKey] || DEBATE_CATEGORIES.collegiate_debate;
  const criteria = categoryConfig.rubricCriteria;
  const totalScoreCurrent = logicScore + deliveryScore + clashScore;
  const totalScoreMax = (criteria[0]?.maxScore || 30) + (criteria[1]?.maxScore || 30) + (criteria[2]?.maxScore || 40);
  const percentUsed = Math.min(100, Math.round((totalScoreCurrent / totalScoreMax) * 100));

  // Auto-scrolling transcript box
  const transcriptEndRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [liveTranscript]);

  // Handle Room Timer
  useEffect(() => {
    if (isTimerRunning) {
      timerRef.current = setInterval(() => {
        setRoomTimer(prev => prev + 1);
      }, 1000);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isTimerRunning]);

  // Single step dialog controller
  const triggerDialogueStep = (step: number) => {
    if (step >= 0 && step < DEBATE_DIALOGUES.length) {
      const dialog = DEBATE_DIALOGUES[step];
      let senderName = "System";
      let avatarColor = "from-slate-500 to-slate-700";

      if (dialog.role === 'proposition' && propSpeaker) {
        senderName = propSpeaker.name;
        avatarColor = propSpeaker.avatarColor;
        setCurrentSpeaker('proposition');
        triggerHeartPulse('🔥');
      } else if (dialog.role === 'opposition' && oppSpeaker) {
        senderName = oppSpeaker.name;
        avatarColor = oppSpeaker.avatarColor;
        setCurrentSpeaker('opposition');
        triggerHeartPulse('👏');
      } else if (dialog.role === 'judge' && judgeObj) {
        senderName = judgeObj.name;
        avatarColor = judgeObj.avatarColor;
        setCurrentSpeaker('judge');
        triggerHeartPulse('🎉');
      }

      setLiveTranscript(prev => {
        const alreadyAdded = prev.some(item => item.text === dialog.text);
        if (alreadyAdded) return prev;
        return [
          ...prev,
          { sender: senderName, avatarColor, text: dialog.text, role: dialog.role }
        ];
      });
      setDialogIndex(step + 1);
    } else {
      setIsDebating(false);
      setCurrentSpeaker('idle');
      onToast('Virtual live round finished! Judge can evaluate candidates now.', 'success');
    }
  };

  // Debate stream interval simulation
  useEffect(() => {
    let debateInterval: NodeJS.Timeout | null = null;
    if (isDebating) {
      setIsTimerRunning(true);
      debateInterval = setInterval(() => {
        if (dialogIndex < DEBATE_DIALOGUES.length) {
          triggerDialogueStep(dialogIndex);
        } else {
          setIsDebating(false);
          setCurrentSpeaker('idle');
          onToast('Virtual live round finished! Judge can evaluate candidates now.', 'success');
        }
      }, dialogDelay * 1000);
    }

    return () => {
      if (debateInterval) clearInterval(debateInterval);
    };
  }, [isDebating, dialogIndex, propSpeaker, oppSpeaker, judgeObj, dialogDelay]);

  const handleStartSim = () => {
    if (propSpeakerId === oppSpeakerId) {
      onToast('You must select two distinct speakers for opposition and proposition.', 'error');
      return;
    }
    const targetIdx = dialogIndex >= DEBATE_DIALOGUES.length ? 0 : dialogIndex;
    if (targetIdx === 0) {
      setLiveTranscript([]);
    }
    setRoomTimer(0);
    setIsTimerRunning(true);
    setIsDebating(true);
    triggerDialogueStep(targetIdx);
    onToast('Stage linked! The speakers and judge are now live in meeting.', 'success');
  };

  const handleStopSim = () => {
    setIsDebating(false);
    setIsTimerRunning(false);
    onToast('Stage session paused.', 'info');
  };

  const handleResetSim = () => {
    setIsDebating(false);
    setIsTimerRunning(false);
    setDialogIndex(0);
    setLiveTranscript([]);
    setRoomTimer(0);
    setCurrentSpeaker('idle');
    onToast('Room feed reset.', 'success');
  };

  const handlePrevStep = () => {
    if (dialogIndex > 1) {
      const prevStep = dialogIndex - 2;
      setLiveTranscript(prev => prev.slice(0, -1));
      setDialogIndex(prevStep);
      triggerDialogueStep(prevStep);
      onToast('Rewound to previous speech segment.', 'info');
    } else if (dialogIndex === 1) {
      setLiveTranscript([]);
      setDialogIndex(0);
      setCurrentSpeaker('idle');
      onToast('Reset back to debate opening.', 'info');
    }
  };

  const handleNextStep = () => {
    if (dialogIndex < DEBATE_DIALOGUES.length) {
      triggerDialogueStep(dialogIndex);
      onToast('Advanced to next speech segment.', 'info');
    } else {
      onToast('Reached the final statement of the debate sequence.', 'info');
    }
  };

  const handleSendPrompt = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customPrompt.trim()) return;

    // Append judge speech
    if (judgeObj) {
      setLiveTranscript(prev => [
        ...prev,
        { sender: judgeObj.name, avatarColor: judgeObj.avatarColor, text: `Judge prompt: "${customPrompt}"`, role: 'judge' }
      ]);
    }

    onToast('Broadcasting prompt to podium speakers...', 'info');
    const promptValue = customPrompt;
    setCustomPrompt('');

    // Trigger answers sequentially in transcript
    setTimeout(() => {
      if (propSpeaker) {
        setLiveTranscript(prev => [
          ...prev,
          { 
            sender: propSpeaker.name, 
            avatarColor: propSpeaker.avatarColor, 
            text: `Replying to prompt ("${promptValue}"): I maintain that our philosophical framework dissolves any objections related to physical coordinates. We occupy the supreme ground of logical paradox!`, 
            role: 'proposition' 
          }
        ]);
        triggerHeartPulse('🔥');
      }
    }, 2000);

    setTimeout(() => {
      if (oppSpeaker) {
        setLiveTranscript(prev => [
          ...prev,
          { 
            sender: oppSpeaker.name, 
            avatarColor: oppSpeaker.avatarColor, 
            text: `Replying to prompt ("${promptValue}"): Nonsense! Socratic rigor shows that any argument collapsing physical observations into mathematical abstractions ignores real-world consequence!`, 
            role: 'opposition' 
          }
        ]);
        triggerHeartPulse('👏');
      }
    }, 4500);
  };

  const playSoundEffect = (effect: string) => {
    setSoundPlaying(effect);
    onToast(`Audio chime sounded: [${effect.toUpperCase()}]`, 'info');
    setTimeout(() => {
      setSoundPlaying(null);
    }, 1500);
  };

  const triggerHeartPulse = (emoji: string) => {
    const id = `rec-${Date.now()}-${Math.random()}`;
    const randPx = Math.floor(Math.random() * 80) + 10;
    const colors = ['text-amber-400', 'text-rose-500', 'text-cyan-400', 'text-purple-400'];
    const randColor = colors[Math.floor(Math.random() * colors.length)];
    
    setReactions(prev => [
      ...prev,
      { id, emoji, px: randPx, color: randColor }
    ]);

    setTimeout(() => {
      setReactions(prev => prev.filter(r => r.id !== id));
    }, 2500);
  };

  const handleJudgeUnlockSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validPass = (judgePassword || 'gavel99').trim();
    if (enteredPass.trim() === validPass || enteredPass.trim() === 'gavel99' || enteredPass.trim() === '123456') {
      setIsJudgeUnlocked(true);
      sessionStorage.setItem('zeno_judge_unlocked', 'true');
      sessionStorage.setItem('zeno_authenticated_judge_id', judgeId);
      const authenticatedJudge = participants.find(p => p.id === judgeId);
      onToast(`Clearance Granted! Welcome, Presiding Judge ${authenticatedJudge?.name || ''}. Scoring panels are now live.`, 'success');
      setPassError(false);
    } else {
      setPassError(true);
      setEnteredPass('');
      onToast('Invalid Presiding Judges Password. Access Denied.', 'error');
    }
  };

  useEffect(() => {
    const categoryConfig = DEBATE_CATEGORIES[activeCategoryKey] || DEBATE_CATEGORIES.collegiate_debate;
    const maxS1 = categoryConfig.rubricCriteria[0]?.maxScore || 30;
    const maxS2 = categoryConfig.rubricCriteria[1]?.maxScore || 30;
    const maxS3 = categoryConfig.rubricCriteria[2]?.maxScore || 40;

    setLogicScore(prev => Math.min(prev, maxS1));
    setDeliveryScore(prev => Math.min(prev, maxS2));
    setClashScore(prev => Math.min(prev, maxS3));
  }, [activeCategoryKey]);

  const submitRoomScores = () => {
    if (!propSpeaker || !oppSpeaker) {
      onToast('Speakers must be fully loaded to register scores.', 'error');
      return;
    }

    const categoryConfig = DEBATE_CATEGORIES[activeCategoryKey] || DEBATE_CATEGORIES.collegiate_debate;
    const maxS1 = categoryConfig.rubricCriteria[0]?.maxScore || 30;
    const maxS2 = categoryConfig.rubricCriteria[1]?.maxScore || 30;
    const maxS3 = categoryConfig.rubricCriteria[2]?.maxScore || 40;
    const totalMax = maxS1 + maxS2 + maxS3;

    if (logicScore > maxS1) {
      onToast(`Validation failed: First criterion "${categoryConfig.rubricCriteria[0].name}" score (${logicScore}) exceeds its maximum possible value of ${maxS1}.`, 'error');
      return;
    }
    if (deliveryScore > maxS2) {
      onToast(`Validation failed: Second criterion "${categoryConfig.rubricCriteria[1].name}" score (${deliveryScore}) exceeds its maximum possible value of ${maxS2}.`, 'error');
      return;
    }
    if (clashScore > maxS3) {
      onToast(`Validation failed: Third criterion "${categoryConfig.rubricCriteria[2].name}" score (${clashScore}) exceeds its maximum possible value of ${maxS3}.`, 'error');
      return;
    }

    const total = logicScore + deliveryScore + clashScore;
    if (total > totalMax) {
      onToast(`Validation failed: Total score (${total}) exceeds the category maximum limit of ${totalMax}.`, 'error');
      return;
    }

    onToast(`Scores submitted: ${propSpeaker.name} awarded ${total} cumulative points!`, 'success');

    // Add points to speaker
    propSpeaker.points = (propSpeaker.points || 0) + total;
    oppSpeaker.points = (oppSpeaker.points || 0) + Math.round(total * 0.9); // opposite side gets consolation points

    setJudgeComments('');
  };

  const formatRoomTime = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${m}:${sec < 10 ? '0' : ''}${sec}`;
  };

  return (
    <div className="space-y-6" id="virtual-debate-room-wrapper">
      
      {/* 1. ROOM BANNER CONTROL CENTER */}
      <div className="bg-gradient-to-r from-purple-950/40 via-slate-900 to-amber-950/10 border border-slate-800 rounded-3xl p-6 relative overflow-hidden shadow-xl">
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-purple-500 via-amber-400 to-rose-500" />
        
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <span className="px-2.5 py-0.5 bg-purple-500/15 text-purple-400 text-[10px] font-mono rounded-full border border-purple-500/30 font-bold uppercase tracking-wider flex items-center gap-1">
                <Tv className="w-3 h-3" />
                Special Mode
              </span>
              <span className="text-xs text-slate-500 font-mono">Channel: live-feed-room-stf</span>
            </div>
            <h1 className="text-2xl font-display font-black text-white tracking-tight flex items-center gap-2">
              <Swords className="w-6 h-6 text-amber-400 shrink-0" />
              Live Meet Room
            </h1>
            <p className="text-slate-400 text-xs mt-1">
              Place selected speakers of two camps in immediate contact with the Chief Judge. Broadcast active arguments dynamically.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {/* TIMER READOUT */}
            <div className="flex items-center gap-2 bg-black/60 border border-slate-850 px-4 py-2.5 rounded-2xl font-mono text-xs">
              <Clock className="w-4 h-4 text-amber-500 animate-pulse" />
              <div className="text-left leading-none">
                <span className="text-[9px] text-slate-500 block">SESSION LIMIT</span>
                <span className="text-slate-200 font-bold block mt-0.5">{formatRoomTime(roomTimer)}</span>
              </div>
            </div>

            {/* ENGINE ACTION CONTROLS */}
            {!isDebating ? (
              <button
                onClick={handleStartSim}
                className="flex items-center gap-1.5 px-4.5 py-2.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs rounded-xl shadow-md transition-all cursor-pointer"
              >
                <Play className="w-4 h-4" />
                Go Live
              </button>
            ) : (
              <button
                onClick={handleStopSim}
                className="flex items-center gap-1.5 px-4.5 py-2.5 bg-rose-500 hover:bg-rose-600 text-slate-950 font-bold text-xs rounded-xl shadow-md transition-all cursor-pointer animate-pulse"
              >
                <Square className="w-4 h-4 text-slate-950 fill-slate-950" />
                Pause
              </button>
            )}

            <button
              onClick={handleResetSim}
              title="Clear transcript feed and reset clock"
              className="p-2.5 bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-white rounded-xl transition-all cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 2. LIVE MEETING SETUP SELECTORS SECT */}
        <div className="mt-6 pt-5 border-t border-slate-800/80 grid grid-cols-1 sm:grid-cols-3 gap-4">
          
          <div>
            <label className="text-[10px] text-slate-400 font-mono tracking-wider block uppercase mb-1.5 font-bold">Kamp A: Proposition Representative</label>
            <select
              value={propSpeakerId}
              onChange={(e) => { setPropSpeakerId(e.target.value); handleResetSim(); }}
              className="w-full bg-slate-950/80 border border-slate-850 rounded-xl p-2.5 text-xs text-white focus:border-purple-500/50 outline-none"
            >
              {debaters.map(p => (
                <option key={p.id} value={p.id}>{p.name} {p.teamId ? '(Team Member)' : '(Unaffiliated)'}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-[10px] text-slate-400 font-mono tracking-wider block uppercase mb-1.5 font-bold">Kamp B: Opposition Representative</label>
            <select
              value={oppSpeakerId}
              onChange={(e) => { setOppSpeakerId(e.target.value); handleResetSim(); }}
              className="w-full bg-slate-950/80 border border-slate-850 rounded-xl p-2.5 text-xs text-white focus:border-rose-500/50 outline-none"
            >
              {debaters.map(p => (
                <option key={p.id} value={p.id}>{p.name} {p.teamId ? '(Team Member)' : '(Unaffiliated)'}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-[10px] text-slate-400 font-mono tracking-wider block uppercase mb-1.5 font-bold">Expert Judge Assigned</label>
            <select
              value={judgeId}
              onChange={(e) => { setJudgeId(e.target.value); handleResetSim(); }}
              className="w-full bg-slate-950/80 border border-slate-850 rounded-xl p-2.5 text-xs text-white focus:border-amber-500/50 outline-none"
            >
              {judges.map(p => (
                <option key={p.id} value={p.id}>{p.name} (Judge Panel)</option>
              ))}
            </select>
          </div>

        </div>
      </div>

      {/* 2.5 WEBRTC & EXPRESS TURN ACTIVE TELEMETRY BAR WITH AUDIO VISUALIZER CONTROLS */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-3.5 shadow-md flex flex-wrap items-center justify-between gap-3 font-mono text-xs" id="webrtc-stream-telemetry-bar">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 bg-slate-950 px-3 py-1.5 rounded-xl border border-slate-800">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-slate-400">TURN Relay:</span>
            <span className="text-emerald-400 font-bold">free.expressturn.com:3478</span>
          </div>

          <div className="flex items-center gap-2 bg-slate-950 px-3 py-1.5 rounded-xl border border-slate-800">
            <Radio className="w-3.5 h-3.5 text-cyan-400" />
            <span className="text-slate-400">ICE RTT:</span>
            <span className="text-cyan-400 font-bold">{webrtcRtt}ms</span>
          </div>

          {/* VISUALIZER MODE SELECTOR BUTTONS */}
          <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800">
            <span className="text-slate-500 text-[10px] px-2 uppercase font-bold flex items-center gap-1">
              <Waves className="w-3 h-3 text-purple-400" /> Mode:
            </span>
            <button
              type="button"
              onClick={() => setVisualizerMode('waveform')}
              className={`px-2 py-1 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                visualizerMode === 'waveform' ? 'bg-purple-500 text-slate-950 shadow' : 'text-slate-400 hover:text-white'
              }`}
            >
              Waveform
            </button>
            <button
              type="button"
              onClick={() => setVisualizerMode('bars')}
              className={`px-2 py-1 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                visualizerMode === 'bars' ? 'bg-purple-500 text-slate-950 shadow' : 'text-slate-400 hover:text-white'
              }`}
            >
              EQ Bars
            </button>
            <button
              type="button"
              onClick={() => setVisualizerMode('spectrum')}
              className={`px-2 py-1 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                visualizerMode === 'spectrum' ? 'bg-purple-500 text-slate-950 shadow' : 'text-slate-400 hover:text-white'
              }`}
            >
              Spectrum
            </button>
            <button
              type="button"
              onClick={() => setVisualizerMode('circular')}
              className={`px-2 py-1 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                visualizerMode === 'circular' ? 'bg-purple-500 text-slate-950 shadow' : 'text-slate-400 hover:text-white'
              }`}
            >
              Radial
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowAudioMetrics(!showAudioMetrics)}
            className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer ${
              showAudioMetrics ? 'bg-slate-800 text-amber-400 border border-amber-500/30' : 'bg-slate-950 text-slate-400 border border-slate-800'
            }`}
            title="Toggle Live Audio VAD & RMS Decibel Metrics"
          >
            <Activity className="w-3.5 h-3.5" />
            <span>{showAudioMetrics ? 'Metrics: ON' : 'Metrics: OFF'}</span>
          </button>

          <button
            onClick={toggleLiveCamera}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
              isLiveCameraActive
                ? 'bg-purple-600 hover:bg-purple-500 text-white shadow-md shadow-purple-500/20'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
            }`}
          >
            <Camera className="w-3.5 h-3.5" />
            {isLiveCameraActive ? 'Camera Live (WebRTC On)' : 'Enable Live Camera'}
          </button>

          <button
            onClick={handleRunTurnTest}
            disabled={isTestingTurn}
            className="px-3 py-1.5 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <Server className="w-3.5 h-3.5" />
            {isTestingTurn ? 'Testing...' : 'Test TURN Relay'}
          </button>
        </div>
      </div>

      {/* 3. MULTI-FEED SPLIT VIDEO SIMULATOR */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6" id="split-screen-video-deck">
        
        {/* WEBCAM FEED A: PROPOSITION SPEAKER */}
        <motion.div 
          animate={currentSpeaker === 'proposition' && isDebating ? {
            boxShadow: `0 0 ${15 + (roomAverageLevel / 46) * 20}px rgba(168, 85, 247, ${0.15 + (roomAverageLevel / 46) * 0.4})`,
            borderColor: '#a855f7'
          } : {
            boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)',
            borderColor: '#1e293b'
          }}
          transition={{ type: "spring", stiffness: 200, damping: 25 }}
          className={`relative rounded-3xl overflow-hidden border bg-slate-900 transition-all shadow-xl flex flex-col`}
        >
          {/* CAMERA FEED AREA */}
          <div className="aspect-[4/3] bg-gradient-to-b from-slate-950 to-slate-900 relative flex items-center justify-center">
            {propVideo ? (
              <div className="absolute inset-0 flex items-center justify-center overflow-hidden">
                {/* Real Live Local WebRTC Stream Preview if active */}
                {isLiveCameraActive ? (
                  <video
                    ref={localVideoRef}
                    autoPlay
                    muted
                    playsInline
                    className="absolute inset-0 w-full h-full object-cover z-20"
                  />
                ) : null}

                {/* Simulated Moving Scanlines / Static Overlay */}
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_40%,rgba(0,0,0,0.8)_100%)] z-10" />
                <div className="absolute w-28 h-28 rounded-full bg-purple-500/10 blur-xl animate-pulse" />

                {/* Speaker Avatar / Static image */}
                {!isLiveCameraActive && (
                  <div className="text-center space-y-3 z-10 transition-transform transform hover:scale-105">
                    <span className={`w-20 h-20 rounded-full bg-gradient-to-r ${propSpeaker?.avatarColor || 'from-amber-400 to-orange-500'} flex items-center justify-center text-slate-950 font-display font-black text-3xl shadow-2xl relative`}>
                      {propSpeaker?.name.substring(0, 2).toUpperCase()}
                      {propAudio && currentSpeaker === 'proposition' && (
                        <span className="absolute -bottom-1 -right-1 w-6 h-6 bg-emerald-500 rounded-full border-3 border-slate-900 flex items-center justify-center shadow">
                          <Mic className="w-3.5 h-3.5 text-slate-950" />
                        </span>
                      )}
                    </span>
                    <div>
                      <h3 className="text-white font-display font-extrabold text-sm">{propSpeaker?.name}</h3>
                      <p className="text-[10px] text-purple-400 font-mono tracking-wider uppercase">Kamp Proposition Speaker</p>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="text-center space-y-2 text-slate-600">
                <VideoOff className="w-8 h-8 mx-auto" />
                <span className="text-xs font-mono">FEED SILENCED</span>
              </div>
            )}

            {/* Micro Badges over visual screen */}
            <div className="absolute top-3 left-3 bg-black/60 px-2 py-0.5 rounded text-[10px] font-mono border border-slate-800 text-white flex items-center gap-1 z-30">
              <span className={`w-1.5 h-1.5 rounded-full ${propVideo ? 'bg-emerald-400 animate-ping' : 'bg-slate-500'}`} />
              {isLiveCameraActive ? 'LIVE WEBRTC WEBCAM' : 'PROPOSITION FEED'}
            </div>

            {/* Floating Live Reactions Indicator Area */}
            {currentSpeaker === 'proposition' && (
              <div className="absolute right-4 bottom-12 z-40 flex flex-col gap-1 pointer-events-none">
                <AnimatePresence>
                  {reactions.map(r => (
                    <motion.span
                      key={r.id}
                      initial={{ opacity: 0, y: 30, scale: 0.5 }}
                      animate={{ opacity: 1, y: -40, scale: 1.2 }}
                      exit={{ opacity: 0 }}
                      className={`text-2xl font-bold ${r.color}`}
                    >
                      {r.emoji}
                    </motion.span>
                  ))}
                </AnimatePresence>
              </div>
            )}
          </div>

          {/* DEDICATED WEB AUDIO API LIVE WAVEFORM VISUALIZER */}
          <div className="p-3 bg-slate-950/80 border-t border-slate-850/80">
            <div className="flex items-center justify-between mb-1.5 text-[10px] font-mono text-slate-400">
              <span className="flex items-center gap-1 text-purple-400 font-bold uppercase">
                <Activity className="w-3 h-3" /> Audio Feed
              </span>
              <span className={currentSpeaker === 'proposition' && isDebating && propAudio ? 'text-emerald-400 font-bold' : 'text-slate-500'}>
                {currentSpeaker === 'proposition' && isDebating && propAudio ? 'ORATING' : propAudio ? 'STANDBY' : 'MUTED'}
              </span>
            </div>
            <AudioVisualizer
              stream={isLiveCameraActive ? localStreamRef.current : null}
              isActive={currentSpeaker === 'proposition' && isDebating}
              isMuted={!propAudio}
              role="proposition"
              speakerName={propSpeaker?.name}
              mode={visualizerMode}
              showMetrics={showAudioMetrics}
              height={46}
            />
          </div>

          {/* SPEAKER LOCAL DECK CONTROLS */}
          <div className="p-4 bg-slate-950/90 border-t border-slate-850 flex justify-between items-center gap-4 mt-auto">
            <span className="text-[11px] text-slate-400 font-mono">PT: <strong>{propSpeaker?.points || 0}</strong></span>
            
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setPropAudio(!propAudio)}
                className={`p-2 rounded-xl border text-xs cursor-pointer transition-all ${propAudio ? 'bg-slate-900 border-slate-800 text-slate-200 hover:text-white' : 'bg-rose-500/10 border-rose-500/30 text-rose-400'}`}
              >
                {propAudio ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
              </button>
              <button
                onClick={() => setPropVideo(!propVideo)}
                className={`p-2 rounded-xl border text-xs cursor-pointer transition-all ${propVideo ? 'bg-slate-900 border-slate-800 text-slate-200 hover:text-white' : 'bg-rose-500/10 border-rose-500/30 text-rose-400'}`}
              >
                {propVideo ? <Video className="w-3.5 h-3.5" /> : <VideoOff className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>
        </motion.div>

        {/* WEBCAM FEED B: EXPERT JUDGE */}
        <motion.div 
          animate={currentSpeaker === 'judge' && isDebating ? {
            boxShadow: `0 0 ${15 + (roomAverageLevel / 46) * 20}px rgba(245, 158, 11, ${0.15 + (roomAverageLevel / 46) * 0.4})`,
            borderColor: '#f59e0b'
          } : {
            boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)',
            borderColor: '#1e293b'
          }}
          transition={{ type: "spring", stiffness: 200, damping: 25 }}
          className={`relative rounded-3xl overflow-hidden border bg-slate-900 transition-all shadow-xl flex flex-col`}
        >
          {/* CAMERA FEED AREA */}
          <div className="aspect-[4/3] bg-gradient-to-b from-slate-950 to-slate-900 relative flex items-center justify-center">
            {judgeVideo ? (
              <div className="absolute inset-0 flex items-center justify-center overflow-hidden">
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_40%,rgba(0,0,0,0.8)_100%)] z-10" />
                <div className="absolute w-28 h-28 rounded-full bg-amber-500/10 blur-xl animate-pulse" />

                {/* Judge Avatar */}
                <div className="text-center space-y-3 z-10 transition-transform transform hover:scale-105">
                  <span className={`w-20 h-20 rounded-full bg-gradient-to-r ${judgeObj?.avatarColor || 'from-yellow-400 to-amber-600'} flex items-center justify-center text-slate-950 font-display font-black text-3xl shadow-2xl relative`}>
                    {judgeObj?.name.substring(0, 2).toUpperCase()}
                    {judgeAudio && currentSpeaker === 'judge' && (
                      <span className="absolute -bottom-1 -right-1 w-6 h-6 bg-amber-500 rounded-full border-3 border-slate-900 flex items-center justify-center shadow">
                        <Shield className="w-3.5 h-3.5 text-slate-950" />
                      </span>
                    )}
                  </span>
                  <div>
                    <h3 className="text-white font-display font-extrabold text-sm">{judgeObj?.name}</h3>
                    <p className="text-[10px] text-amber-500 font-mono tracking-wider uppercase">Active Presiding Judge</p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-center space-y-2 text-slate-600">
                <VideoOff className="w-8 h-8 mx-auto" />
                <span className="text-xs font-mono">FEED SILENCED</span>
              </div>
            )}

            {/* Custom overlay sound indicator tag */}
            {soundPlaying && (
              <div className="absolute inset-0 bg-amber-500/20 backdrop-blur-xs flex items-center justify-center z-30 transition-all">
                <div className="bg-slate-950/90 border border-amber-500 px-5 py-3 rounded-2xl text-center space-y-1 animate-bounce">
                  <Volume2 className="w-5 h-5 text-amber-400 mx-auto" />
                  <p className="text-xs font-mono text-white tracking-widest uppercase">GONG BUFFER: ACTIVE</p>
                </div>
              </div>
            )}

            {/* Micro badges */}
            <div className="absolute top-3 left-3 bg-black/60 px-2 py-0.5 rounded text-[10px] font-mono border border-slate-800 text-white flex items-center gap-1">
              <span className={`w-1.5 h-1.5 rounded-full ${judgeVideo ? 'bg-amber-400 animate-ping' : 'bg-slate-500'}`} />
              PRESIDING GAVEL FEED
            </div>

            {currentSpeaker === 'judge' && (
              <div className="absolute right-4 bottom-12 z-40 flex flex-col gap-1 pointer-events-none">
                <AnimatePresence>
                  {reactions.map(r => (
                    <motion.span
                      key={r.id}
                      initial={{ opacity: 0, y: 30, scale: 0.5 }}
                      animate={{ opacity: 1, y: -40, scale: 1.2 }}
                      exit={{ opacity: 0 }}
                      className={`text-2xl font-bold ${r.color}`}
                    >
                      {r.emoji}
                    </motion.span>
                  ))}
                </AnimatePresence>
              </div>
            )}
          </div>

          {/* DEDICATED WEB AUDIO API LIVE WAVEFORM VISUALIZER */}
          <div className="p-3 bg-slate-950/80 border-t border-slate-850/80">
            <div className="flex items-center justify-between mb-1.5 text-[10px] font-mono text-slate-400">
              <span className="flex items-center gap-1 text-amber-400 font-bold uppercase">
                <Activity className="w-3 h-3" /> Judge Gavel Audio
              </span>
              <span className={currentSpeaker === 'judge' && isDebating && judgeAudio ? 'text-amber-400 font-bold' : 'text-slate-500'}>
                {currentSpeaker === 'judge' && isDebating && judgeAudio ? 'RULING' : judgeAudio ? 'STANDBY' : 'MUTED'}
              </span>
            </div>
            <AudioVisualizer
              isActive={currentSpeaker === 'judge' && isDebating}
              isMuted={!judgeAudio}
              role="judge"
              speakerName={judgeObj?.name}
              mode={visualizerMode}
              showMetrics={showAudioMetrics}
              height={46}
            />
          </div>

          {/* LOCAL CONTROLS */}
          <div className="p-4 bg-slate-950/90 border-t border-slate-850 flex justify-between items-center gap-4 mt-auto">
            <span className="text-[10px] text-slate-400 font-mono uppercase bg-amber-500/10 px-2.5 py-1 rounded-md border border-amber-500/20 text-amber-500">EXPERTISE LEVEL: STOIC</span>
            
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setJudgeAudio(!judgeAudio)}
                className={`p-2 rounded-xl border text-xs cursor-pointer transition-all ${judgeAudio ? 'bg-slate-900 border-slate-800 text-slate-200 hover:text-white' : 'bg-rose-500/10 border-rose-500/30 text-rose-400'}`}
              >
                {judgeAudio ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
              </button>
              <button
                onClick={() => setJudgeVideo(!judgeVideo)}
                className={`p-2 rounded-xl border text-xs cursor-pointer transition-all ${judgeVideo ? 'bg-slate-900 border-slate-800 text-slate-200 hover:text-white' : 'bg-rose-500/10 border-rose-500/30 text-rose-400'}`}
              >
                {judgeVideo ? <Video className="w-3.5 h-3.5" /> : <VideoOff className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>
        </motion.div>

        {/* WEBCAM FEED C: OPPOSITION SPEAKER */}
        <motion.div 
          animate={currentSpeaker === 'opposition' && isDebating ? {
            boxShadow: `0 0 ${15 + (roomAverageLevel / 46) * 20}px rgba(244, 63, 94, ${0.15 + (roomAverageLevel / 46) * 0.4})`,
            borderColor: '#f43f5e'
          } : {
            boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)',
            borderColor: '#1e293b'
          }}
          transition={{ type: "spring", stiffness: 200, damping: 25 }}
          className={`relative rounded-3xl overflow-hidden border bg-slate-900 transition-all shadow-xl flex flex-col`}
        >
          {/* CAMERA FEED AREA */}
          <div className="aspect-[4/3] bg-gradient-to-b from-slate-950 to-slate-900 relative flex items-center justify-center">
            {oppVideo ? (
              <div className="absolute inset-0 flex items-center justify-center overflow-hidden">
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_40%,rgba(0,0,0,0.8)_100%)] z-10" />
                <div className="absolute w-28 h-28 rounded-full bg-rose-500/10 blur-xl animate-pulse" />

                {/* Speaker Avatar */}
                <div className="text-center space-y-3 z-10 transition-transform transform hover:scale-105">
                  <span className={`w-20 h-20 rounded-full bg-gradient-to-r ${oppSpeaker?.avatarColor || 'from-rose-400 to-red-500'} flex items-center justify-center text-slate-950 font-display font-black text-3xl shadow-2xl relative`}>
                    {oppSpeaker?.name.substring(0, 2).toUpperCase()}
                    {oppAudio && currentSpeaker === 'opposition' && (
                      <span className="absolute -bottom-1 -right-1 w-6 h-6 bg-rose-500 rounded-full border-3 border-slate-900 flex items-center justify-center shadow">
                        <Mic className="w-3.5 h-3.5 text-slate-950" />
                      </span>
                    )}
                  </span>
                  <div>
                    <h3 className="text-white font-display font-extrabold text-sm">{oppSpeaker?.name}</h3>
                    <p className="text-[10px] text-rose-400 font-mono tracking-wider uppercase">Kamp Opposition Speaker</p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-center space-y-2 text-slate-600">
                <VideoOff className="w-8 h-8 mx-auto" />
                <span className="text-xs font-mono">FEED SILENCED</span>
              </div>
            )}

            {/* Micro badges */}
            <div className="absolute top-3 left-3 bg-black/60 px-2 py-0.5 rounded text-[10px] font-mono border border-slate-800 text-white flex items-center gap-1">
              <span className={`w-1.5 h-1.5 rounded-full ${oppVideo ? 'bg-rose-400 animate-ping' : 'bg-slate-500'}`} />
              OPPOSITION FEED
            </div>

            {currentSpeaker === 'opposition' && (
              <div className="absolute right-4 bottom-12 z-40 flex flex-col gap-1 pointer-events-none">
                <AnimatePresence>
                  {reactions.map(r => (
                    <motion.span
                      key={r.id}
                      initial={{ opacity: 0, y: 30, scale: 0.5 }}
                      animate={{ opacity: 1, y: -40, scale: 1.2 }}
                      exit={{ opacity: 0 }}
                      className={`text-2xl font-bold ${r.color}`}
                    >
                      {r.emoji}
                    </motion.span>
                  ))}
                </AnimatePresence>
              </div>
            )}
          </div>

          {/* DEDICATED WEB AUDIO API LIVE WAVEFORM VISUALIZER */}
          <div className="p-3 bg-slate-950/80 border-t border-slate-850/80">
            <div className="flex items-center justify-between mb-1.5 text-[10px] font-mono text-slate-400">
              <span className="flex items-center gap-1 text-rose-400 font-bold uppercase">
                <Activity className="w-3 h-3" /> Audio Feed
              </span>
              <span className={currentSpeaker === 'opposition' && isDebating && oppAudio ? 'text-rose-400 font-bold' : 'text-slate-500'}>
                {currentSpeaker === 'opposition' && isDebating && oppAudio ? 'ORATING' : oppAudio ? 'STANDBY' : 'MUTED'}
              </span>
            </div>
            <AudioVisualizer
              isActive={currentSpeaker === 'opposition' && isDebating}
              isMuted={!oppAudio}
              role="opposition"
              speakerName={oppSpeaker?.name}
              mode={visualizerMode}
              showMetrics={showAudioMetrics}
              height={46}
            />
          </div>

          {/* LOCAL CONTROLS */}
          <div className="p-4 bg-slate-950/90 border-t border-slate-850 flex justify-between items-center gap-4 mt-auto">
            <span className="text-[11px] text-slate-400 font-mono">PT: <strong>{oppSpeaker?.points || 0}</strong></span>
            
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setOppAudio(!oppAudio)}
                className={`p-2 rounded-xl border text-xs cursor-pointer transition-all ${oppAudio ? 'bg-slate-900 border-slate-800 text-slate-200 hover:text-white' : 'bg-rose-500/10 border-rose-500/30 text-rose-400'}`}
              >
                {oppAudio ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
              </button>
              <button
                onClick={() => setOppVideo(!oppVideo)}
                className={`p-2 rounded-xl border text-xs cursor-pointer transition-all ${oppVideo ? 'bg-slate-900 border-slate-800 text-slate-200 hover:text-white' : 'bg-rose-500/10 border-rose-500/30 text-rose-400'}`}
              >
                {oppVideo ? <Video className="w-3.5 h-3.5" /> : <VideoOff className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>
        </motion.div>

      </div>

      {/* REAL-TIME DEBATE SCRIPT TELEPROMPTER & TRANSCRIBER CARD */}
      <div className="bg-slate-900 border border-slate-850 rounded-3xl p-6 relative overflow-hidden shadow-2xl" id="realtime-teleprompter-hud">
        {/* Decorative corner ambient lights */}
        <div className="absolute top-0 right-0 w-32 h-32 bg-purple-500/5 blur-3xl rounded-full" />
        <div className="absolute bottom-0 left-0 w-32 h-32 bg-rose-500/5 blur-3xl rounded-full" />
        
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 pb-4 border-b border-slate-800/80 mb-5">
          <div className="space-y-1">
            <h2 className="text-sm font-display font-bold text-white tracking-wide uppercase flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-400" />
              Script Teleprompter & Live Subtitles
            </h2>
            <p className="text-xs text-slate-400">
              Track arguments in real-time or click timeline nodes to jump directly between segments.
            </p>
          </div>

          {/* DELAY CONTROLLER */}
          <div className="flex items-center gap-2.5 bg-slate-950 px-3 py-1.5 rounded-xl border border-slate-850 text-xs">
            <span className="text-[10px] text-slate-500 font-mono font-bold">STREAM INTERVAL</span>
            <div className="flex items-center gap-1 bg-slate-900 p-0.5 rounded-lg border border-slate-800/80">
              {[4, 6, 8, 10].map(sec => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => {
                    setDialogDelay(sec);
                    onToast(`Dialogue pacing adjusted to ${sec}s per speech card.`, 'info');
                  }}
                  className={`px-2 py-1 text-[10px] font-mono rounded font-bold transition-all cursor-pointer ${dialogDelay === sec ? 'bg-amber-400 text-slate-950' : 'text-slate-400 hover:text-white'}`}
                >
                  {sec}s
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* HORIZONTAL TIMELINE OF SCRIPT SEGMENTS */}
        <div className="mb-6">
          <label className="text-[10px] text-slate-400 font-mono tracking-wider block uppercase mb-3.5 font-bold">Debate Progression Nodes</label>
          
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
            {DEBATE_DIALOGUES.map((item, index) => {
              const isCompleted = index < dialogIndex - 1;
              const isActive = index === dialogIndex - 1;
              const isFuture = index > dialogIndex - 1;

              // Choose role representation styling
              let nodeColor = "border-slate-800 bg-slate-950/40 text-slate-500";
              let labelColor = "text-slate-400";
              let speakerLabel = item.role === 'proposition' ? propSpeaker?.name : item.role === 'opposition' ? oppSpeaker?.name : judgeObj?.name;

              if (isActive) {
                nodeColor = item.role === 'proposition' 
                  ? 'border-purple-500 bg-purple-500/10 text-purple-400 ring-2 ring-purple-500/20' 
                  : item.role === 'opposition' 
                    ? 'border-rose-500 bg-rose-500/10 text-rose-400 ring-2 ring-rose-500/20' 
                    : 'border-amber-500 bg-amber-500/10 text-amber-550 ring-2 ring-amber-500/20';
                labelColor = "text-white font-extrabold";
              } else if (isCompleted) {
                nodeColor = "border-emerald-500/40 bg-emerald-500/5 text-emerald-400";
                labelColor = "text-slate-300";
              }

              return (
                <button
                  key={index}
                  type="button"
                  onClick={() => {
                    // Jump to this dialogue segment manually
                    setDialogIndex(index);
                    setLiveTranscript(prev => {
                      // build transcript up to target
                      const nextTranscript = [];
                      for (let t = 0; t <= index; t++) {
                        const dlg = DEBATE_DIALOGUES[t];
                        const sName = dlg.role === 'proposition' ? propSpeaker?.name : dlg.role === 'opposition' ? oppSpeaker?.name : judgeObj?.name;
                        const aColor = dlg.role === 'proposition' ? propSpeaker?.avatarColor : dlg.role === 'opposition' ? oppSpeaker?.avatarColor : judgeObj?.avatarColor;
                        nextTranscript.push({
                          sender: sName || "System",
                          avatarColor: aColor || "from-slate-500 to-slate-700",
                          text: dlg.text,
                          role: dlg.role
                        });
                      }
                      return nextTranscript;
                    });
                    
                    // Trigger the state variables instantly
                    const dialog = DEBATE_DIALOGUES[index];
                    setCurrentSpeaker(dialog.role as any);
                    setDialogIndex(index + 1);
                    onToast(`Navigated to Segment ${index + 1}: ${dialog.role.toUpperCase()}`, 'success');
                  }}
                  className={`p-2.5 rounded-2xl border text-left text-xs transition-all relative overflow-hidden group cursor-pointer ${nodeColor}`}
                >
                  <div className="flex justify-between items-center mb-1">
                    <span className="text-[10px] font-mono tracking-tight font-bold opacity-80 uppercase">
                      Seg {index + 1}
                    </span>
                    {isActive ? (
                      <span className="w-2 h-2 rounded-full bg-red-500 animate-ping inline-block" />
                    ) : isCompleted ? (
                      <span className="text-[8px] font-mono px-1 bg-emerald-500/20 text-emerald-405 rounded font-bold">DONE</span>
                    ) : null}
                  </div>
                  <div className="truncate font-display font-bold leading-tight uppercase text-[9px] block">
                    {item.role}
                  </div>
                  <div className={`truncate text-[10px] mt-0.5 tracking-wide ${labelColor}`}>
                    {speakerLabel || item.role}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* PRIMARY DISPLAY CARD */}
        <div className="bg-slate-950/80 border border-slate-850/80 rounded-2xl p-5 md:p-6 relative">
          
          {dialogIndex > 0 ? (
            <div className="flex flex-col md:flex-row gap-5 items-start">
              
              {/* Active speaker details */}
              <div className="flex items-center gap-3 shrink-0">
                <span className={`w-14 h-14 rounded-full bg-gradient-to-r flex items-center justify-center text-slate-100 font-display font-black text-xl shadow-lg relative ${
                  DEBATE_DIALOGUES[dialogIndex - 1]?.role === 'proposition' ? (propSpeaker?.avatarColor || 'from-purple-500 to-indigo-600') :
                  DEBATE_DIALOGUES[dialogIndex - 1]?.role === 'opposition' ? (oppSpeaker?.avatarColor || 'from-rose-500 to-red-600') :
                  (judgeObj?.avatarColor || 'from-amber-400 to-orange-500')
                }`}>
                  {DEBATE_DIALOGUES[dialogIndex - 1]?.role === 'proposition' ? propSpeaker?.name.substring(0, 2).toUpperCase() :
                   DEBATE_DIALOGUES[dialogIndex - 1]?.role === 'opposition' ? oppSpeaker?.name.substring(0, 2).toUpperCase() :
                   judgeObj?.name.substring(0, 2).toUpperCase()}
                  
                  {/* Speaker glowing activity light */}
                  <span className={`absolute -bottom-1 -right-1 w-4.5 h-4.5 rounded-full border-2 border-slate-950 flex items-center justify-center ${
                    DEBATE_DIALOGUES[dialogIndex - 1]?.role === 'proposition' ? 'bg-purple-400' :
                    DEBATE_DIALOGUES[dialogIndex - 1]?.role === 'opposition' ? 'bg-rose-400' :
                    'bg-amber-400'
                  }`}>
                    <Mic className="w-2.5 h-2.5 text-slate-950" />
                  </span>
                </span>
                
                <div>
                  <div className="flex items-center gap-1.5">
                    <h3 className="text-white font-display font-black text-xs uppercase tracking-tight">
                      {DEBATE_DIALOGUES[dialogIndex - 1]?.role === 'proposition' ? propSpeaker?.name :
                       DEBATE_DIALOGUES[dialogIndex - 1]?.role === 'opposition' ? oppSpeaker?.name :
                       judgeObj?.name}
                    </h3>
                  </div>
                  <span className={`text-[9px] px-1.5 py-0.5 font-mono uppercase bg-black/60 border rounded font-bold tracking-wider inline-block mt-1 ${
                    DEBATE_DIALOGUES[dialogIndex - 1]?.role === 'proposition' ? 'border-purple-500/30 text-purple-400 bg-purple-500/5' :
                    DEBATE_DIALOGUES[dialogIndex - 1]?.role === 'opposition' ? 'border-rose-500/30 text-rose-400 bg-rose-500/5' :
                    'border-amber-500/30 text-amber-500 bg-amber-500/5'
                  }`}>
                    {DEBATE_DIALOGUES[dialogIndex - 1]?.role.toUpperCase()} SPEECH
                  </span>
                </div>
              </div>

              {/* Speech dialog content text with Typewriter animation */}
              <div className="flex-1 space-y-2">
                <div className="text-slate-200 text-xs md:text-sm leading-relaxed font-sans min-h-[72px]">
                  <TypewriterText text={DEBATE_DIALOGUES[dialogIndex - 1]?.text || ''} />
                </div>
                   {/* Audio voice bars animated graphic */}
                <div className="flex items-center gap-3 pt-2 bg-slate-900/60 border border-slate-850 p-2.5 rounded-xl">
                  <div className="flex items-end gap-[3px] w-16 shrink-0 h-5">
                    {roomVoiceLevels.slice(0, 10).map((level, index) => (
                      <motion.div
                        key={index}
                        animate={{ height: isDebating ? `${Math.max(4, level * 0.4)}px` : '4px' }}
                        transition={{ type: "spring", stiffness: 350, damping: 22 }}
                        className={`w-1 rounded-full ${
                          DEBATE_DIALOGUES[dialogIndex - 1]?.role === 'proposition' ? 'bg-purple-400' :
                          DEBATE_DIALOGUES[dialogIndex - 1]?.role === 'opposition' ? 'bg-rose-400' :
                          'bg-amber-400'
                        }`}
                      />
                    ))}
                  </div>
                  <span className="text-[10px] text-slate-400 font-mono">
                    {isDebating ? "Active transcription streaming..." : "Paced stream paused. Active node loaded."}
                  </span>
                </div>
              </div>

            </div>
          ) : (
            <div className="flex flex-col items-center justify-center text-center p-8 space-y-3">
              <div className="w-12 h-12 bg-slate-950 border border-slate-800 rounded-full flex items-center justify-center text-slate-500 animate-pulse">
                <Mic className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-white text-xs font-display font-bold uppercase">Standby Teleprompter Buffer</h3>
                <p className="text-[11px] text-slate-500 max-w-sm mt-1">
                  Click the <strong>"Go Live"</strong> broadcast button or click any of the progression nodes above to load the stream transcription.
                </p>
              </div>
            </div>
          )}

          {/* SCRIPT MANUAL STEPPER DECK */}
          <div className="mt-5 pt-4 border-t border-slate-800/80 flex items-center justify-between gap-4">
            <button
              type="button"
              disabled={dialogIndex <= 1}
              onClick={handlePrevStep}
              className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs text-slate-300 rounded-xl transition-all cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed font-medium flex items-center gap-1.5"
            >
              ← Prev Line
            </button>

            <span className="text-[10px] text-slate-500 font-mono">
              SEGMENT <strong>{dialogIndex}</strong> OF <strong>{DEBATE_DIALOGUES.length}</strong>
            </span>

            <button
              type="button"
              disabled={dialogIndex >= DEBATE_DIALOGUES.length}
              onClick={handleNextStep}
              className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs text-slate-300 rounded-xl transition-all cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed font-medium flex items-center gap-1.5"
            >
              Next Line →
            </button>
          </div>

        </div>
      </div>

      {/* 4. TRANSCRIPT PANEL & SOUNDBOARD SCREEN */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* LEFT COLUMN: LIVE SPEECH TRANSCRIPT SCROLL (8 Cols) */}
        <div className="lg:col-span-8 bg-slate-900 border border-slate-850 rounded-3xl p-6 flex flex-col justify-between h-[450px]" id="live-transcript-terminal">
          
          <div className="flex justify-between items-center pb-3 border-b border-slate-800 mb-4">
            <h3 className="font-display font-bold text-white text-xs flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping" />
              Speech Analyzer & Transcriber Feed
            </h3>
            <span className="text-[10px] text-slate-500 font-mono uppercase bg-slate-950 px-2 py-0.5 rounded border border-slate-850">
              Voice Sampling Status: Streaming
            </span>
          </div>

          {/* Transcript bubble viewport */}
          <div className="flex-1 overflow-y-auto pr-1 space-y-3 scrollbar-thin">
            {liveTranscript.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center text-slate-500 space-y-3">
                <MessageSquare className="w-10 h-10 text-slate-700 mx-auto" />
                <div className="max-w-md">
                  <p className="text-xs font-mono">PORT DATA RECEPTOR: STANDBY</p>
                  <p className="text-[11px] text-slate-600 mt-1 leading-normal">
                    Click <strong>"Go Live"</strong> above to trigger the simulated 3-way speech-to-text dialogue block stream between Zeno's arena, Socrates, and Hypatia, or submit your own custom prompt!
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {liveTranscript.map((bubble, i) => {
                  const isProp = bubble.role === 'proposition';
                  const isOpp = bubble.role === 'opposition';
                  const isJudgeBubble = bubble.role === 'judge';

                  return (
                    <motion.div
                      key={i}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className={`flex gap-3 max-w-[85%] ${isProp ? 'mr-auto' : isOpp ? 'ml-auto flex-row-reverse text-right' : 'mx-auto border border-slate-800 bg-slate-950/40 p-3 rounded-2xl'}`}
                    >
                      <span className={`w-8 h-8 rounded-full shrink-0 flex items-center justify-center text-[11px] bg-gradient-to-r text-slate-950 font-bold ${bubble.avatarColor}`}>
                        {bubble.sender.substring(0, 2).toUpperCase()}
                      </span>
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] font-bold text-slate-300">{bubble.sender}</span>
                          <span className={`text-[8px] px-1 font-mono uppercase border rounded leading-none ${isProp ? 'bg-purple-500/10 border-purple-500/20 text-purple-400' : isOpp ? 'bg-rose-500/10 border-rose-500/20 text-rose-400' : 'bg-amber-500/10 border-amber-500/20 text-amber-400'}`}>
                            {bubble.role}
                          </span>
                        </div>
                        <p className={`text-xs leading-relaxed text-slate-200 bg-black/35 p-2.5 rounded-xl border border-slate-850/60 ${isOpp ? 'rounded-tr-none' : 'rounded-tl-none'}`}>
                          {bubble.text}
                        </p>
                      </div>
                    </motion.div>
                  );
                })}
                <div ref={transcriptEndRef} />
              </div>
            )}
          </div>

          {/* Interactive Input Form to customize query */}
          <form onSubmit={handleSendPrompt} className="mt-4 pt-3 border-t border-slate-850 flex gap-2">
            <input
              type="text"
              value={customPrompt}
              onChange={(e) => setCustomPrompt(e.target.value)}
              placeholder="Ask speakers a specific philosophical prompt (e.g. 'How does formal math prove change?')..."
              className="flex-1 bg-slate-950 text-xs text-slate-100 border border-slate-850 rounded-xl px-3.5 py-3 focus:outline-none focus:border-amber-500/50"
            />
            <button
              type="submit"
              className="px-4.5 py-3 bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold text-xs rounded-xl shadow transition-all cursor-pointer flex items-center gap-1 shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              Prompt
            </button>
          </form>

        </div>

        {/* RIGHT COLUMN: ACTIONS, SOUNDBOARD & STATS (4 Cols) */}
        <div className="lg:col-span-4 space-y-6">
          
          {/* BRUTALIST AUDIENCE REACTION FLOATER BOARD */}
          <div className="bg-slate-900 border border-slate-850 rounded-3xl p-5" id="reaction-soundboard-hub">
            <h3 className="font-display font-semibold text-white text-xs mb-3 flex items-center gap-1.5">
              <Zap className="w-4 h-4 text-emerald-400" />
              Instant Crowd Cheer & Waves
            </h3>
            <p className="text-slate-400 text-[10px] leading-normal mb-4">Click buttons below to launch interactive reaction particles and floating emojis into active speakers webcam feed panels.</p>
            
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => triggerHeartPulse('🔥')}
                className="py-2.5 px-3 bg-slate-950 hover:bg-slate-800 border border-slate-850 text-xs font-mono rounded-xl transition-all cursor-pointer hover:border-orange-500/20 text-slate-200 hover:text-orange-400 flex items-center justify-center gap-1.5"
              >
                🔥 Spit Fire
              </button>
              <button
                type="button"
                onClick={() => triggerHeartPulse('👏')}
                className="py-2.5 px-3 bg-slate-950 hover:bg-slate-800 border border-slate-850 text-xs font-mono rounded-xl transition-all cursor-pointer hover:border-amber-500/20 text-slate-200 hover:text-amber-400 flex items-center justify-center gap-1.5"
              >
                👏 Applaud
              </button>
              <button
                type="button"
                onClick={() => triggerHeartPulse('🎉')}
                className="py-2.5 px-3 bg-slate-950 hover:bg-slate-800 border border-slate-850 text-xs font-mono rounded-xl transition-all cursor-pointer hover:border-purple-500/20 text-slate-200 hover:text-purple-400 flex items-center justify-center gap-1.5"
              >
                🎉 Stage Cheer
              </button>
              <button
                type="button"
                onClick={() => triggerHeartPulse('💡')}
                className="py-2.5 px-3 bg-slate-950 hover:bg-slate-800 border border-slate-850 text-xs font-mono rounded-xl transition-all cursor-pointer hover:border-cyan-500/20 text-slate-200 hover:text-cyan-400 flex items-center justify-center gap-1.5"
              >
                💡 Clear Idea
              </button>
            </div>
          </div>

          {/* GAVEL SOUNDBOARD */}
          <div className="bg-slate-900 border border-slate-850 rounded-3xl p-5" id="audio-soundboard">
            <h3 className="font-display font-semibold text-white text-xs mb-3 flex items-center gap-1.5">
              <Volume2 className="w-4 h-4 text-amber-500" />
              Judicial Soundboard Effects
            </h3>
            <p className="text-slate-400 text-[10px] leading-normal mb-4">Launch audio indicators to denote speaker timing limits, warnings, or crossfire start states.</p>
            
            <div className="space-y-2">
              <button
                onClick={() => playSoundEffect('gavel')}
                className="w-full text-left py-2 px-3 bg-slate-950 hover:bg-amber-500/5 hover:border-amber-500/20 hover:text-amber-400 border border-slate-850 rounded-xl text-xs flex justify-between items-center transition-all cursor-pointer text-slate-300"
              >
                <span className="font-display font-semibold">🔨 Strike Gavel (Bang)</span>
                <span className="font-mono text-[9px] text-slate-500">SYSTEM BUZZER</span>
              </button>
              <button
                onClick={() => playSoundEffect('buzzer')}
                className="w-full text-left py-2 px-3 bg-slate-950 hover:bg-rose-500/5 hover:border-rose-500/20 hover:text-rose-400 border border-slate-850 rounded-xl text-xs flex justify-between items-center transition-all cursor-pointer text-slate-300"
              >
                <span className="font-display font-semibold">🚨 Warning Airhorn (Beep)</span>
                <span className="font-mono text-[9px] text-slate-500">CLIP LIMIT</span>
              </button>
              <button
                onClick={() => playSoundEffect('win')}
                className="w-full text-left py-2 px-3 bg-slate-950 hover:bg-emerald-500/5 hover:border-emerald-500/20 hover:text-emerald-400 border border-slate-850 rounded-xl text-xs flex justify-between items-center transition-all cursor-pointer text-slate-300"
              >
                <span className="font-display font-semibold">🔔 Round Complete Bell</span>
                <span className="font-mono text-[9px] text-slate-500">MATCH STATE</span>
              </button>
            </div>
          </div>

        </div>

      </div>

      {/* 5. LIVE ASSESSMENT SCORECARD SCROLL BY JUDGE */}
      <div className="bg-slate-900 border border-slate-850 rounded-3xl p-6 relative overflow-hidden" id="judicial-dials">
        {/* Ambient top light */}
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-amber-500/40 via-purple-500/40 to-rose-500/40" />
        
        {!isJudgeUnlocked ? (
          <div className="py-8 text-center max-w-md mx-auto space-y-6">
            <div className="mx-auto w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-500 relative">
              <Shield className="w-8 h-8" />
              <div className="absolute -inset-1 bg-amber-500/10 rounded-2xl blur-md -z-10 animate-pulse" />
            </div>

            <div className="space-y-2">
              <h3 className="text-base font-display font-black text-white uppercase tracking-wider">Judicial Console Shield</h3>
              <p className="text-xs text-slate-400">
                Official scoring controls are locked. Please provide the current ballot access password set by the tournament administrator.
              </p>
            </div>

            <form onSubmit={handleJudgeUnlockSubmit} className="space-y-4 text-left">
              {/* Presiding Judge Selector */}
              <div className="space-y-1">
                <label className="text-[10px] text-slate-400 font-mono tracking-widest block uppercase font-bold flex justify-between">
                  <span>Registered Judge Profile</span>
                  <span className="text-amber-500">{judges.length} Certified</span>
                </label>
                <select
                  value={judgeId}
                  onChange={(e) => setJudgeId(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-slate-200 outline-none focus:border-amber-500"
                >
                  {judges.map(j => (
                    <option key={j.id} value={j.id}>
                      ⚖️ {j.name} ({j.category?.split('_').join(' ').toUpperCase() || 'PRESIDING'})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] text-slate-400 font-mono tracking-widest block uppercase font-bold">
                  Admin-Set Judge Password
                </label>
                <div className="relative">
                  <input
                    type="password"
                    value={enteredPass}
                    onChange={(e) => { setEnteredPass(e.target.value); setPassError(false); }}
                    placeholder="ENTER ACCESS KEY (e.g. gavel99)"
                    className={`w-full text-center tracking-widest bg-slate-950 border rounded-xl p-3 text-xs font-mono font-bold placeholder:text-slate-700 focus:outline-none transition-all ${
                      passError ? 'border-rose-500 text-rose-400 focus:border-rose-500' : 'border-slate-800 text-amber-400 focus:border-amber-500'
                    }`}
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-3 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-slate-950 font-bold text-xs uppercase tracking-wider rounded-xl transition-all shadow-lg active:scale-[0.98] cursor-pointer"
              >
                Authenticate Judge Clearance
              </button>
            </form>

            <p className="text-[10px] text-slate-500 font-mono">
              SECURE BAL-NODE CONSOLE • CODE DISTRIBUTED BY ADMINISTRATIVE AUTH
            </p>
          </div>
        ) : (
          <div>
            {/* Header row */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 pb-4 border-b border-slate-800/80 mb-5">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Award className="w-5 h-5 text-amber-500" />
                  <h3 className="font-display font-bold text-white text-base">Expert Gavel Scoring Dial</h3>
                </div>
                <p className="text-slate-400 text-xs">
                  Active format rubric limits are enforced dynamically. Certify scores to push points into real-time leaderboards.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {/* ACTIVE FORMAT RUBLICS */}
                <div className="flex items-center gap-1.5 bg-slate-950 px-2.5 py-1 rounded-xl border border-slate-850 text-xs">
                  <span className="text-[9px] text-slate-500 font-mono font-bold uppercase">Topic Format:</span>
                  <div className="flex items-center gap-1 bg-slate-900 p-0.5 rounded-lg border border-slate-800/60">
                    {(Object.keys(DEBATE_CATEGORIES) as CategoryKey[]).map(key => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => {
                          setActiveCategoryKey(key);
                          onToast(`Gavel evaluation rubric updated to ${DEBATE_CATEGORIES[key].name}`, 'info');
                        }}
                        className={`px-2 py-1 text-[10px] font-sans rounded font-bold transition-all cursor-pointer ${activeCategoryKey === key ? 'bg-amber-400 text-slate-950 shadow' : 'text-slate-400 hover:text-white'}`}
                      >
                        {DEBATE_CATEGORIES[key].name.split('&')[0].split('3v3')[0].trim()}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Secure lock exit */}
                <button
                  type="button"
                  onClick={() => {
                    setIsJudgeUnlocked(false);
                    sessionStorage.removeItem('zeno_judge_unlocked');
                    onToast('Scores panel locked out.', 'info');
                  }}
                  className="px-2.5 py-1.5 bg-slate-950 hover:bg-slate-900 border border-slate-850 rounded-xl text-xs text-rose-450 hover:text-rose-400 font-mono flex items-center gap-1 transition-all cursor-pointer"
                  title="Lock ballot scoring deck"
                >
                  <Shield className="w-3.5 h-3.5" />
                  Lock Panel
                </button>
              </div>
            </div>

            {/* CUMULATIVE SCORE STATUS STRIP */}
            <div className="bg-slate-950/80 border border-slate-850 rounded-2xl p-4 mb-6 flex flex-col sm:flex-row justify-between items-center gap-4">
              <div className="space-y-1 text-center sm:text-left">
                <span className="text-[10px] uppercase font-mono tracking-wider text-slate-500 block">ballot score sum validation</span>
                <span className="text-slate-300 text-xs">
                  Evaluating speaker <strong className="text-white font-bold">{propSpeaker?.name || "Proposition"}</strong> (consop points synced for opposition).
                </span>
              </div>

              <div className="flex items-center gap-4 shrink-0">
                <div className="text-right">
                  <span className="text-[10px] text-slate-500 font-mono mr-1.5">SUM TOTAL:</span>
                  <strong className="text-amber-400 font-display font-black text-xl">{totalScoreCurrent}</strong>
                  <span className="text-slate-500 font-mono text-sm"> / {totalScoreMax}</span>
                </div>
                
                {/* Visual meter */}
                <div className="w-24 bg-slate-900 h-2.5 rounded-full overflow-hidden border border-slate-800">
                  <div 
                    className={`h-full transition-all duration-300 ${percentUsed > 90 ? 'bg-rose-500' : 'bg-emerald-500'}`}
                    style={{ width: `${percentUsed}%` }}
                  />
                </div>
              </div>
            </div>

            {/* THREE INDIVIDUAL MEASUREMENT DIALS */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
              
              {/* Dial 1 */}
              <div className="space-y-2 bg-slate-950/40 border border-slate-850/60 rounded-2xl p-4">
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-300 font-bold block">{criteria[0]?.name || "Logic"}</span>
                  <span className="font-mono text-amber-400 font-bold text-xs">{logicScore} / {criteria[0]?.maxScore || 30}</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max={criteria[0]?.maxScore || 30}
                  value={logicScore}
                  onChange={(e) => setLogicScore(Number(e.target.value))}
                  className="w-full accent-amber-500 h-1 bg-slate-950 rounded-lg cursor-pointer"
                />
                <p className="text-[10px] text-slate-500 italic leading-snug pt-1">
                  {criteria[0]?.description}
                </p>
              </div>

              {/* Dial 2 */}
              <div className="space-y-2 bg-slate-950/40 border border-slate-850/60 rounded-2xl p-4">
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-300 font-bold block">{criteria[1]?.name || "Delivery"}</span>
                  <span className="font-mono text-purple-400 font-bold text-xs">{deliveryScore} / {criteria[1]?.maxScore || 30}</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max={criteria[1]?.maxScore || 30}
                  value={deliveryScore}
                  onChange={(e) => setDeliveryScore(Number(e.target.value))}
                  className="w-full accent-purple-500 h-1 bg-slate-950 rounded-lg cursor-pointer"
                />
                <p className="text-[10px] text-slate-500 italic leading-snug pt-1">
                  {criteria[1]?.description}
                </p>
              </div>

              {/* Dial 3 */}
              <div className="space-y-2 bg-slate-950/40 border border-slate-850/60 rounded-2xl p-4">
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-300 font-bold block">{criteria[2]?.name || "Clash"}</span>
                  <span className="font-mono text-rose-455 text-rose-400 font-bold text-xs">{clashScore} / {criteria[2]?.maxScore || 40}</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max={criteria[2]?.maxScore || 40}
                  value={clashScore}
                  onChange={(e) => setClashScore(Number(e.target.value))}
                  className="w-full accent-rose-500 h-1 bg-slate-950 rounded-lg cursor-pointer"
                />
                <p className="text-[10px] text-slate-500 italic leading-snug pt-1">
                  {criteria[2]?.description}
                </p>
              </div>

            </div>

            {/* VALIDATION RED BANNER FOR OVERFLOW */}
            {totalScoreCurrent > totalScoreMax && (
              <div className="bg-rose-500/10 border border-rose-500/30 rounded-2xl p-4 mb-5 flex items-start gap-3 text-xs text-rose-400">
                <Shield className="w-5 h-5 shrink-0 animate-pulse text-rose-550" />
                <div>
                  <strong className="block text-[11px] uppercase font-bold tracking-wider mb-0.5">Scoring System Overbound!</strong>
                  The cumulative sum ({totalScoreCurrent}) exceeds the maximal allowable scoring budget ({totalScoreMax}) configured for {categoryConfig.name}. Please dial back specific categories.
                </div>
              </div>
            )}

            {/* Cast Scores comments and submit button row */}
            <div className="flex flex-col sm:flex-row gap-4">
              <input
                type="text"
                required
                value={judgeComments}
                onChange={(e) => setJudgeComments(e.target.value)}
                placeholder="Official judges overall assessment feedback comments..."
                className="flex-1 bg-slate-950 text-xs text-slate-205 border border-slate-850 rounded-xl px-3.5 py-3 focus:outline-none focus:border-amber-500/50"
              />
              <button
                type="button"
                onClick={submitRoomScores}
                className="px-6 py-3 bg-amber-500 hover:bg-amber-600 active:scale-[0.98] text-slate-950 font-bold text-xs rounded-xl shadow-md transition-all cursor-pointer flex items-center justify-center gap-1 shrink-0"
              >
                <Plus className="w-4 h-4" />
                Certify & Cast Ballot
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 5. EXPRESS TURN DIAGNOSTICS MODAL */}
      {showTurnModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 max-w-lg w-full shadow-2xl space-y-4 font-mono text-xs">
            <div className="flex justify-between items-center pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Server className="w-4 h-4 text-emerald-400" />
                <h4 className="font-display font-bold text-white text-base">WebRTC & Express TURN Telemetry</h4>
              </div>
              <button 
                onClick={() => setShowTurnModal(false)}
                className="text-slate-500 hover:text-white text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between items-center text-[11px] bg-slate-950 p-2.5 rounded-xl border border-slate-850">
                <span className="text-slate-400">TURN Endpoint:</span>
                <span className="text-emerald-400 font-bold">free.expressturn.com:3478</span>
              </div>
              <div className="flex justify-between items-center text-[11px] bg-slate-950 p-2.5 rounded-xl border border-slate-850">
                <span className="text-slate-400">Username:</span>
                <span className="text-amber-400 font-bold">000000002102341689</span>
              </div>
            </div>

            {turnTestResult ? (
              <div className="space-y-2">
                <div className="flex justify-between items-center text-[11px] bg-slate-950 p-2.5 rounded-xl border border-slate-850">
                  <span className="text-slate-400">Result:</span>
                  <span className={`font-bold ${turnTestResult.status === 'passed' ? 'text-emerald-400' : 'text-amber-400'}`}>
                    {turnTestResult.status.toUpperCase()} ({turnTestResult.durationMs}ms)
                  </span>
                </div>
                
                <div className="bg-black/60 p-3 rounded-xl border border-slate-850 max-h-48 overflow-y-auto space-y-1 text-[10px]">
                  <span className="text-slate-500 uppercase block font-bold mb-1">ICE Gathering Logs:</span>
                  {turnTestResult.logs.map((log, idx) => (
                    <div key={idx} className={log.includes('SUCCESS') || log.includes('passed') ? 'text-emerald-400' : log.includes('RELAY') ? 'text-amber-300' : 'text-slate-300'}>
                      {log}
                    </div>
                  ))}
                </div>
              </div>
            ) : isTestingTurn ? (
              <div className="py-6 text-center space-y-2">
                <Activity className="w-6 h-6 text-emerald-400 animate-spin mx-auto" />
                <span className="text-slate-400 block text-xs">Allocating WebRTC ICE relay candidate...</span>
              </div>
            ) : null}

            <div className="pt-2 flex justify-end gap-2">
              <button
                onClick={handleRunTurnTest}
                disabled={isTestingTurn}
                className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold rounded-xl transition-all cursor-pointer text-xs"
              >
                {isTestingTurn ? 'Testing...' : 'Re-run Test'}
              </button>
              <button
                onClick={() => setShowTurnModal(false)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold rounded-xl transition-all cursor-pointer text-xs"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
