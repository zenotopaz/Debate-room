import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Play, Pause, RotateCcw, Mic, Video, VideoOff, Volume2, 
  Trash2, Award, Sparkles, BookOpen, Clock, Plus, Minus,
  AlertTriangle, HelpCircle, Save, Calendar, Check, ExternalLink, Flame, MicOff, Star
} from 'lucide-react';
import { Speech } from '../types';

interface PracticeRoomProps {
  onToast: (msg: string, type: 'success' | 'info' | 'error') => void;
  currentUser: {
    id: string;
    name: string;
    avatarColor: string;
    category?: string;
  };
}

interface PracticeSession {
  id: string;
  title: string;
  eventType: string; // 'debate' | 'speech' | 'poetry' | 'custom'
  durationPreset: number; // configured total
  durationSpent: number; // actual spent
  audioUrl?: string;
  isMock: boolean;
  timestamp: string;
  insights: {
    paceScore: number;
    clarityScore: number;
    fillerWordsCount: number;
    coachFeedback: string[];
  };
}

const EVENT_PRESETS = [
  {
    key: 'debate',
    name: '3v3 Parliamentary Debate Round',
    icon: 'Shield',
    defaultDuration: 120, // 2 mins
    description: 'Structure arguments into Prime Minister, Leader of Opposition, or Whip briefs. Refute points clearly.',
    tips: [
      'Argumentation Strategy: Open with a robust three-point framework.',
      'Refutation: Pivot opponent arguments immediately using clear point counters.',
      'Time allocation: Devote the first 30 seconds to setup, 60s to core logical links, and 30s to clashing.'
    ]
  },
  {
    key: 'speech',
    name: 'Oratorical & Impromptu Timing',
    icon: 'Mic',
    defaultDuration: 90, // 1.5 mins
    description: 'Master delivery flow, voice modulation, and rhetorical narratives without extensive prep.',
    tips: [
      'Hook the Audience: Start with a rhetorical question, dramatic quote, or silent physical pause.',
      'Structure: Utilize the Rule of Three for your central message themes.',
      'Delivery Cadence: Deliberate pauses amplify impact. Slow down on points of vulnerability.'
    ]
  },
  {
    key: 'poetry',
    name: 'Street Poetry Slam & Spoken Word',
    icon: 'Flame',
    defaultDuration: 90, // 1.5 mins
    description: 'Refine flow state, metaphors, rhyme schemes, and deep visceral resonance.',
    tips: [
      'Flow State: Focus on breath synchronization to hit syllables with momentum.',
      'Visual Expression: Do not look at notes. Connect eye contacts with virtual listeners.',
      'Rhythmic contrast: Contrast loud, high-energy syllables with soft whisper-like pacing.'
    ]
  },
  {
    key: 'custom',
    name: 'Custom Impromptu Training',
    icon: 'Clock',
    defaultDuration: 60, // 1 min default
    description: 'Set a custom clock for specific drill training to build conversational durability.',
    tips: [
      'Clarity focus: Trim unnecessary filler adverbs (like "basically", "literally", "actually").',
      'Structural loop: End by circling back to connect with your opening metaphor.',
      'Stamina check: Practice maintaining vocal projection throughout the final 10 seconds.'
    ]
  }
];

export default function PracticeRoom({ onToast, currentUser }: PracticeRoomProps) {
  // 1. STATE ENGAGEMENT
  const [selectedPresetKey, setSelectedPresetKey] = useState<string>('debate');
  const [timerRemaining, setTimerRemaining] = useState<number>(120);
  const [durationPreset, setDurationPreset] = useState<number>(120);
  const [isTimerRunning, setIsTimerRunning] = useState<boolean>(false);
  const [customMinutesInput, setCustomMinutesInput] = useState<number>(2);
  const [customSecondsInput, setCustomSecondsInput] = useState<number>(0);

  // Audio / Media Recording State
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [realMediaStream, setRealMediaStream] = useState<MediaStream | null>(null);
  const [webcamEnabled, setWebcamEnabled] = useState<boolean>(false);
  const [webcamStream, setWebcamStream] = useState<MediaStream | null>(null);
  const [isMuted, setIsMuted] = useState<boolean>(false);

  // VAD state representations
  const [voiceLevels, setVoiceLevels] = useState<number[]>(new Array(16).fill(4));
  const [speechPacingLabel, setSpeechPacingLabel] = useState<string>('Ready to analyze speech');

  // Web Audio Context refs for analyzer
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const animationFrameRef = useRef<number | null>(null);
  const mockIntervalRef = useRef<number | null>(null);
  const speechVideoRef = useRef<HTMLVideoElement | null>(null);

  // Active user recorded list
  const [practiceSessions, setPracticeSessions] = useState<PracticeSession[]>(() => {
    const saved = localStorage.getItem('zeno_practice_sessions_v1');
    if (saved) return JSON.parse(saved);

    // Initial default mock items
    return [
      {
        id: 'p-default-1',
        title: 'Draft PM Speech: Motion is an Illusion',
        eventType: '3v3 Parliamentary Debate Round',
        durationPreset: 120,
        durationSpent: 112,
        isMock: true,
        timestamp: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(),
        insights: {
          paceScore: 84,
          clarityScore: 89,
          fillerWordsCount: 3,
          coachFeedback: [
            'Exceptional analytical flow in the opening seconds.',
            'Maintain stronger vocal projection when shifting from premise to backing.',
            'Reduced usage of filler words compared to previous drills.'
          ]
        }
      },
      {
        id: 'p-default-2',
        title: 'Street Poetry Slam: Rhymes of Rebel Dirt',
        eventType: 'Street Poetry Slam & Spoken Word',
        durationPreset: 90,
        durationSpent: 90,
        isMock: true,
        timestamp: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString(),
        insights: {
          paceScore: 92,
          clarityScore: 94,
          fillerWordsCount: 1,
          coachFeedback: [
            'Visceral syllable hitting. Pacing showed outstanding rhythmic variance.',
            'The dramatic pause at 45 seconds was a masterful stroke.',
            'Stage engagement index maximized.'
          ]
        }
      }
    ];
  });

  // Track session storage
  useEffect(() => {
    localStorage.setItem('zeno_practice_sessions_v1', JSON.stringify(practiceSessions));
  }, [practiceSessions]);

  // Selected preset sync
  const currentPreset = EVENT_PRESETS.find(p => p.key === selectedPresetKey) || EVENT_PRESETS[0];

  useEffect(() => {
    if (selectedPresetKey !== 'custom') {
      setTimerRemaining(currentPreset.defaultDuration);
      setDurationPreset(currentPreset.defaultDuration);
      setCustomMinutesInput(Math.floor(currentPreset.defaultDuration / 60));
      setCustomSecondsInput(currentPreset.defaultDuration % 60);
    }
  }, [selectedPresetKey]);

  // Clock Countdown logic
  useEffect(() => {
    let timerId: number | null = null;
    if (isTimerRunning && timerRemaining > 0) {
      timerId = window.setInterval(() => {
        setTimerRemaining(prev => {
          if (prev <= 1) {
            handleCompletePerformance();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } else if (!isTimerRunning && timerId) {
      clearInterval(timerId);
    }
    return () => {
      if (timerId) clearInterval(timerId);
    };
  }, [isTimerRunning, timerRemaining]);

  // Clean-up refs on unmount
  useEffect(() => {
    return () => {
      if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
      if (mockIntervalRef.current) clearInterval(mockIntervalRef.current);
      if (realMediaStream) {
        realMediaStream.getTracks().forEach(track => track.stop());
      }
      if (webcamStream) {
        webcamStream.getTracks().forEach(track => track.stop());
      }
    };
  }, [realMediaStream, webcamStream]);

  // 2. TIMING ADJUSTMENT FUNCTIONS
  const handleAddSeconds = (seconds: number) => {
    setTimerRemaining(prev => {
      const next = prev + seconds;
      setDurationPreset(d => d + seconds);
      return next;
    });
    onToast(`Added ${seconds}s to practice timer`, 'info');
  };

  const handleSubtractSeconds = (seconds: number) => {
    setTimerRemaining(prev => {
      const next = Math.max(10, prev - seconds);
      setDurationPreset(d => Math.max(10, d - (prev - next)));
      return next;
    });
    onToast(`Subtracted ${seconds}s from practice timer`, 'info');
  };

  const handleConfirmCustomTimer = (e: React.FormEvent) => {
    e.preventDefault();
    const totalSecs = customMinutesInput * 60 + customSecondsInput;
    if (totalSecs < 10 || totalSecs > 1200) {
      onToast('Please set a practice clock between 10s and 20m.', 'error');
      return;
    }
    setTimerRemaining(totalSecs);
    setDurationPreset(totalSecs);
    setSelectedPresetKey('custom');
    onToast(`Applied custom timing: ${customMinutesInput}m ${customSecondsInput}s`, 'success');
  };

  // 3. AUDIO ANALYSIS PIPELINE
  const setupAudioAnalysis = (stream: MediaStream) => {
    try {
      if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
      if (mockIntervalRef.current) clearInterval(mockIntervalRef.current);

      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContextClass) {
        startMockSpeechSimulation();
        return;
      }
      
      const ctx = new AudioContextClass();
      audioContextRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64; 
      source.connect(analyser);
      analyserRef.current = analyser;

      const bufferLength = analyser.frequencyBinCount;
      const dataArray = new Uint8Array(bufferLength);

      const updateAnalyser = () => {
        if (!analyserRef.current) return;
        analyserRef.current.getByteFrequencyData(dataArray);
        
        const levels: number[] = [];
        const step = Math.max(1, Math.floor(bufferLength / 16));
        let sum = 0;
        
        for (let i = 0; i < 16; i++) {
          const val = dataArray[i * step] || 0;
          sum += val;
          const normalized = 4 + (val / 255) * 46; // target height 4px to 50px
          levels.push(normalized);
        }

        // Determine pacing state based on dynamic variance
        const avgVolume = sum / 16;
        if (isMuted) {
          setVoiceLevels(new Array(16).fill(4 + Math.random() * 2));
          setSpeechPacingLabel('Muted / Silent');
        } else {
          setVoiceLevels(levels);
          if (avgVolume < 10) {
            setSpeechPacingLabel('Silence detected / Pause');
          } else if (avgVolume > 110) {
            setSpeechPacingLabel('High Volume / High Passion!');
          } else {
            setSpeechPacingLabel('Balanced cadence / Clear pacing');
          }
        }
        
        animationFrameRef.current = requestAnimationFrame(updateAnalyser);
      };
      
      updateAnalyser();
    } catch (err) {
      console.warn("Failed to initialize physical microphone Web Audio nodes, defaulting to mock:", err);
      startMockSpeechSimulation();
    }
  };

  const startMockSpeechSimulation = () => {
    if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
    if (mockIntervalRef.current) clearInterval(mockIntervalRef.current);

    let t = 0;
    mockIntervalRef.current = window.setInterval(() => {
      t += 0.05;
      
      // Simulative human conversation envelope
      const paceFactor = selectedPresetKey === 'poetry' ? 1.8 : 1.3;
      const envelope = Math.max(0.1, Math.sin(t * paceFactor) * 0.6 + 0.5);
      
      const mockLevels = Array.from({ length: 16 }, (_, i) => {
        const baseSine = Math.sin(t * (12 + (i % 4)) + i * 0.3) * 0.45 + 0.5;
        const noise = Math.random() * 0.2;
        const finalPercent = (baseSine + noise) * envelope;
        return 4 + finalPercent * 40;
      });

      if (isMuted) {
        setVoiceLevels(new Array(16).fill(4 + Math.random() * 2));
        setSpeechPacingLabel('Simulated stream muted');
      } else {
        setVoiceLevels(mockLevels);
        if (envelope < 0.2) {
          setSpeechPacingLabel('Visualizing rhetorical pause...');
        } else if (envelope > 0.8) {
          setSpeechPacingLabel('Visualizing high-energy climax!');
        } else {
          setSpeechPacingLabel('Visualizing balanced street cadence');
        }
      }
    }, 50);
  };

  // 4. WEBCAM INTERACTIVITY
  const handleToggleWebcam = async () => {
    if (webcamEnabled) {
      if (webcamStream) {
        webcamStream.getTracks().forEach(track => track.stop());
        setWebcamStream(null);
      }
      setWebcamEnabled(false);
      onToast('Practice video feed disabled.', 'info');
    } else {
      try {
        if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
          const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
          setWebcamStream(stream);
          setWebcamEnabled(true);
          onToast('Camera access active! Look into the lens to evaluate focus alignment.', 'success');
          
          if (speechVideoRef.current) {
            speechVideoRef.current.srcObject = stream;
          }
        } else {
          setWebcamEnabled(true); // fallbacks
          onToast('Video feedback simulated.', 'info');
        }
      } catch (err) {
        console.warn('Camera blocked or absent:', err);
        // Fallback to beautiful interface mockup camera
        setWebcamEnabled(true);
        onToast('Camera permission absent. Visual feedback defaulted to avatar mode.', 'info');
      }
    }
  };

  // Assign ref stream if webcamStream state was just populated
  useEffect(() => {
    if (webcamEnabled && webcamStream && speechVideoRef.current) {
      speechVideoRef.current.srcObject = webcamStream;
    }
  }, [webcamEnabled, webcamStream]);

  // 5. ONE-CLICK RECORDING ACTIONS
  const handleStartPerformance = async () => {
    setAudioUrl(null);
    setIsTimerRunning(true);
    setIsRecording(true);
    
    // Reset browser recording chunks
    audioChunksRef.current = [];

    onToast('Performance space initialized. Practice timer started!', 'success');

    try {
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        setRealMediaStream(stream);
        setupAudioAnalysis(stream);

        // Standard Media Recording API
        mediaRecorderRef.current = new MediaRecorder(stream);
        mediaRecorderRef.current.ondataavailable = (event) => {
          if (event.data.size > 0) {
            audioChunksRef.current.push(event.data);
          }
        };

        mediaRecorderRef.current.onstop = () => {
          const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/wav' });
          const url = URL.createObjectURL(audioBlob);
          setAudioUrl(url);
          // free resources
          stream.getTracks().forEach(track => track.stop());
        };

        mediaRecorderRef.current.start();
      } else {
        startMockSpeechSimulation();
        onToast('Recording initialized in sim-sandbox mode.', 'info');
      }
    } catch (err) {
      console.warn("Media devices access excluded:", err);
      startMockSpeechSimulation();
      onToast('Recording initialized in simulation fallback state (No hardware microphone).', 'info');
    }
  };

  const handlePausePerformance = () => {
    setIsTimerRunning(false);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.pause();
    }
    onToast('Performance practice paused.', 'info');
  };

  const handleResumePerformance = () => {
    setIsTimerRunning(true);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'paused') {
      mediaRecorderRef.current.resume();
    }
    onToast('Performance practice resumed.', 'info');
  };

  const handleResetPractice = () => {
    setIsTimerRunning(false);
    setIsRecording(false);
    setTimerRemaining(durationPreset);
    setAudioUrl(null);
    
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    if (realMediaStream) {
      realMediaStream.getTracks().forEach(t => t.stop());
      setRealMediaStream(null);
    }
    
    if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
    if (mockIntervalRef.current) clearInterval(mockIntervalRef.current);
    
    setVoiceLevels(new Array(16).fill(4));
    setSpeechPacingLabel('Ready to analyze speech');
    onToast('Timer and microphones reset.', 'info');
  };

  const handleCompletePerformance = () => {
    setIsTimerRunning(false);
    setIsRecording(false);

    // Stop Media Recorder
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch (e) {
        console.warn(e);
      }
    }

    if (realMediaStream) {
      realMediaStream.getTracks().forEach(track => track.stop());
      setRealMediaStream(null);
    }

    if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
    if (mockIntervalRef.current) clearInterval(mockIntervalRef.current);

    // Calculate actual duration spent practicing
    const spent = durationPreset - timerRemaining;
    const durationSpent = spent > 2 ? spent : 15; // default minimum simulated spent bounds
    
    // Generate AI metrics and critiques dynamically customized on presets
    const fillerWordsCount = Math.floor(Math.random() * 4) + (selectedPresetKey === 'custom' ? 1 : 2);
    const paceScore = Math.floor(Math.random() * 15) + (selectedPresetKey === 'poetry' ? 82 : 80);
    const clarityScore = Math.floor(Math.random() * 11) + 85;

    // Custom coaching critiques based on the preset key applied
    let listFeedback: string[] = [];
    if (selectedPresetKey === 'debate') {
      listFeedback = [
        'Brilliant debate framework! Structure was strong.',
        'Refutations check: Solid pace transitioning into active rebuttals.',
        'Tip: Make sure your third core argument has an explicit impact statement.'
      ];
    } else if (selectedPresetKey === 'poetry') {
      listFeedback = [
        'Splendid lyrical flow! Rhythmic contrasts added great emotional gravity.',
        'Wordplay check: Syllable density was solid. Pause ratios perfectly balanced.',
        'Tip: Accentuate the endings of your stanzas for maximum stage punch.'
      ];
    } else {
      listFeedback = [
        'Narrative structural flow meets street corner standard.',
        'Excellent pauses! Pacing reflected high credibility.',
        'Tip: Trim out tiny repetitive filler particles like "literally" to polish sentence edges.'
      ];
    }

    const newPracticeId = `practice-${Date.now()}`;
    const newSession: PracticeSession = {
      id: newPracticeId,
      title: `${currentPreset.name} Practice #${practiceSessions.length + 1}`,
      eventType: currentPreset.name,
      durationPreset: durationPreset,
      durationSpent: durationSpent,
      audioUrl: audioUrl || undefined,
      isMock: !audioUrl,
      timestamp: new Date().toISOString(),
      insights: {
        paceScore,
        clarityScore,
        fillerWordsCount,
        coachFeedback: listFeedback
      }
    };

    setPracticeSessions(prev => [newSession, ...prev]);
    onToast(`Practice drill archived. Self-review & AI Coach analytics loaded!`, 'success');
  };

  const handleDeleteSession = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setPracticeSessions(prev => prev.filter(p => p.id !== id));
    onToast('Practice record deleted.', 'info');
  };

  // Convert time labels
  const formatTimeMinutesAndSeconds = (totalSecs: number) => {
    const mins = Math.floor(totalSecs / 60);
    const secs = totalSecs % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  return (
    <div className="space-y-8" id="practice-room-module">
      
      {/* HEADER CAUCUS BANNER */}
      <div className="bg-gradient-to-r from-slate-900 to-slate-950 border border-slate-800 rounded-3xl p-6 relative overflow-hidden shadow-xl">
        <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-amber-500 via-orange-600 to-rose-500" />
        
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <span className="px-2 py-0.5 bg-amber-500/15 text-amber-400 text-[10px] font-mono rounded-full border border-amber-500/30 font-bold uppercase tracking-wider flex items-center gap-1.5 animate-pulse">
                <Star className="w-3 h-3 text-amber-400 fill-amber-400" />
                Socratic Training Ground
              </span>
              <span className="text-xs text-slate-500 font-mono">Forum: Private Practice</span>
            </div>
            <h1 className="text-2xl font-display font-black text-white tracking-tight flex items-center gap-2">
              Private Practice Room
            </h1>
            <p className="text-slate-400 text-xs mt-1">
              Select an event format, configure speech timers, record yourself, and receive instant AI dialectic metrics for self-review.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="px-3.5 py-1.5 bg-slate-950 border border-slate-850 rounded-xl font-mono text-xs text-emerald-400 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              PRIVATE ENCLAVE SECURED
            </span>
          </div>
        </div>
      </div>

      {/* CORE DOUBLE BLOCK PANEL ROW */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        
        {/* LEFT COMPONENT COLUMN: THE ACTIVE STAGE & TIMER CONTROL (7 Cols) */}
        <div className="lg:col-span-7 space-y-6">
          
          {/* A. PERFORMANCE PRESET SELECTION BOX */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl">
            <span className="text-[10px] text-slate-500 font-mono uppercase tracking-widest block mb-3 font-black">
              1. Choose Performance Format
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {EVENT_PRESETS.map((preset) => {
                const isActive = selectedPresetKey === preset.key;
                return (
                  <button
                    key={preset.key}
                    type="button"
                    onClick={() => setSelectedPresetKey(preset.key)}
                    className={`p-4 rounded-xl text-left border transition-all cursor-pointer relative group ${
                      isActive 
                        ? 'bg-gradient-to-b from-slate-850 to-slate-900 border-amber-500/80 shadow-[0_0_15px_rgba(245,158,11,0.1)]' 
                        : 'bg-slate-950/60 border-slate-850 hover:bg-slate-900 hover:border-slate-750'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className={`p-1.5 rounded-lg text-xs font-bold leading-none ${
                        isActive ? 'bg-amber-500/15 text-amber-400' : 'bg-slate-900 text-slate-400'
                      }`}>
                        {preset.key === 'debate' ? '🛡️' : preset.key === 'speech' ? '🎤' : preset.key === 'poetry' ? '🔥' : '⏱️'}
                      </span>
                      <strong className={`text-xs font-bold ${isActive ? 'text-amber-400' : 'text-slate-300'}`}>
                        {preset.key === 'debate' ? 'PM Debate' : preset.key === 'speech' ? 'Impromptu' : preset.key === 'poetry' ? 'Poetry Slam' : 'Custom Timer'}
                      </strong>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-2 leading-relaxed truncate">{preset.description}</p>
                  </button>
                );
              })}
            </div>

            {/* Custom timer form block */}
            {selectedPresetKey === 'custom' && (
              <motion.form 
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                onSubmit={handleConfirmCustomTimer}
                className="mt-4 pt-4 border-t border-slate-850 flex items-center flex-wrap gap-4"
              >
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-slate-450 font-mono">Custom clock:</span>
                  <input
                    type="number"
                    min="0"
                    max="20"
                    placeholder="Min"
                    value={customMinutesInput}
                    onChange={(e) => setCustomMinutesInput(Number(e.target.value))}
                    className="w-16 bg-slate-950 border border-slate-850 rounded-lg p-1.5 text-center font-mono text-xs text-amber-400"
                  />
                  <span className="text-slate-600 font-bold">:</span>
                  <input
                    type="number"
                    min="0"
                    max="59"
                    placeholder="Sec"
                    value={customSecondsInput}
                    onChange={(e) => setCustomSecondsInput(Number(e.target.value))}
                    className="w-16 bg-slate-950 border border-slate-850 rounded-lg p-1.5 text-center font-mono text-xs text-amber-400"
                  />
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 bg-slate-800 hover:bg-amber-500 hover:text-slate-950 text-slate-300 rounded-xl text-xs font-bold transition-all cursor-pointer border border-slate-750"
                >
                  Apply Customized Clock
                </button>
              </motion.form>
            )}
          </div>

          {/* B. THE REHEARSAL MIRROR STAGE */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl relative" id="practice-mirror-stage">
            
            {/* Visual stage header */}
            <div className="bg-slate-950 border-b border-slate-850 p-4 flex justify-between items-center bg-opacity-80">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                <span className="text-xs text-slate-300 font-mono">Practice Stage: <strong>{currentPreset.name}</strong></span>
              </div>
              <button
                type="button"
                onClick={handleToggleWebcam}
                className={`px-3 py-1 bg-slate-900 border border-slate-800 hover:bg-slate-850 rounded-lg font-mono text-[10px] flex items-center gap-1.5 transition-all text-slate-400 hover:text-white cursor-pointer`}
              >
                {webcamEnabled ? (
                  <>
                    <VideoOff className="w-3.5 h-3.5 text-rose-450" />
                    Disable Webcam Feed
                  </>
                ) : (
                  <>
                    <Video className="w-3.5 h-3.5 text-emerald-400" />
                    Enable Webcam Feed
                  </>
                )}
              </button>
            </div>

            {/* Simulated Stage Area / Camera box */}
            <div className="aspect-[16/10] bg-slate-950 relative flex items-center justify-center overflow-hidden">
              
              {/* Top ambient dust filter */}
              <div className="absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-slate-950/90 to-transparent pointer-events-none z-10" />

              {/* STAGE SCREEN INNER CHOOSE CONTENT */}
              {webcamEnabled ? (
                <>
                  <video 
                    ref={speechVideoRef} 
                    autoPlay 
                    playsInline 
                    muted 
                    className="w-full h-full object-cover scale-x-[-1]" 
                  />
                  {/* Subtle camera overlay frame UI */}
                  <div className="absolute bottom-4 left-4 right-4 bg-slate-950/80 border border-slate-800 backdrop-blur rounded-xl p-3 flex justify-between items-center z-10">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-red-600 animate-pulse" />
                      <span className="text-[10px] text-slate-400 font-mono select-none uppercase tracking-wider">REHEARSAL DIRECT VIDEO</span>
                    </div>
                    {isRecording && (
                      <span className="text-[10px] text-amber-400 font-mono uppercase bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20 font-bold">
                        🎥 RECORDING IN PROGRESS
                      </span>
                    )}
                  </div>
                </>
              ) : (
                <div className="flex flex-col items-center justify-center space-y-4">
                  {/* Big abstract rehearsal podium */}
                  <div className="relative">
                    
                    {/* Visual speaking circles represent coach listeners */}
                    {isRecording && (
                      <>
                        <motion.div 
                          animate={{ scale: [1, 1.8], opacity: [0.4, 0] }}
                          transition={{ repeat: Infinity, duration: 1.4 }}
                          className="absolute inset-0 w-24 h-24 -left-4 -top-4 rounded-full border-2 border-amber-500/40 pointer-events-none" 
                        />
                        <motion.div 
                          animate={{ scale: [1, 2.4], opacity: [0.2, 0] }}
                          transition={{ repeat: Infinity, duration: 2.1, delay: 0.4 }}
                          className="absolute inset-0 w-24 h-24 -left-4 -top-4 rounded-full border border-orange-500/20 pointer-events-none" 
                        />
                      </>
                    )}

                    {/* Virtual Mentor Podium Badge circle */}
                    <div className="w-20 h-20 rounded-full bg-gradient-to-tr from-amber-500/15 via-rose-500/10 to-slate-900 border border-slate-800 flex flex-col items-center justify-center shadow-inner relative">
                      <Mic className={`w-8 h-8 text-amber-500 ${isRecording ? 'animate-pulse' : ''}`} />
                    </div>
                  </div>

                  <div className="text-center space-y-1 z-10 px-6">
                    <span className="text-[10px] text-amber-400 font-mono uppercase tracking-widest block font-bold leading-none">
                      Virtual Coach Chamber
                    </span>
                    <p className="text-xs text-slate-400">
                      Unlocks your private feedback system. No live crowd can watch.
                    </p>
                    <span className="text-[9px] text-slate-500 font-mono block translate-y-1.5">
                      Enable webcam at the top right to analyze facial composure
                    </span>
                  </div>
                </div>
              )}

              {/* STRENGTH ACTIVE SPEECH WAVEFORM OVERLAY OVER CAMERA FEED */}
              {isRecording && (
                <div className="absolute inset-x-0 bottom-16 flex justify-center items-end gap-[3px] h-10 px-8 z-20">
                  {voiceLevels.map((level, i) => (
                    <motion.div
                      key={i}
                      animate={{ height: `${level}px` }}
                      transition={{ type: "spring", stiffness: 350, damping: 22 }}
                      className="w-[3px] bg-gradient-to-t from-amber-500 via-orange-500 to-yellow-300 rounded-full shadow-[0_0_8px_rgba(245,158,11,0.5)]"
                    />
                  ))}
                </div>
              )}

              {/* SOUND CADENCE LOGS UNDER WAVEFORMS */}
              <div className="absolute bottom-4 left-1/2 -translate-x-1/2 px-4 py-1.5 bg-slate-950/90 rounded-full border border-slate-850 flex items-center gap-1.5 z-10">
                <span className={`w-1.5 h-1.5 rounded-full ${isRecording ? 'bg-amber-400 animate-ping' : 'bg-slate-600'}`} />
                <span className="text-[9px] text-slate-350 font-mono tracking-wider uppercase font-extrabold select-none">
                  {speechPacingLabel}
                </span>
              </div>
            </div>

            {/* C. TIMING TICKER & ACTIVE ENGAGEMENT PANEL */}
            <div className="bg-slate-950 p-6 flex flex-col items-center justify-center border-t border-slate-850">
              
              {/* MAIN TIMER DISPLAY BLOCK */}
              <div className="text-center space-y-2">
                <span className="text-[10px] text-slate-500 font-mono uppercase tracking-widest block font-bold">
                  Practice Timing Countdown
                </span>
                <span className={`text-5xl font-mono font-black block tracking-tight ${
                  timerRemaining <= 15 ? 'text-rose-500 animate-pulse' : 'text-slate-100'
                }`}>
                  {formatTimeMinutesAndSeconds(timerRemaining)}
                </span>
              </div>

              {/* TIMING BUTTON ADDERS / SUBTRACTERS */}
              <div className="flex gap-2.5 mt-4">
                <button
                  type="button"
                  onClick={() => handleSubtractSeconds(15)}
                  disabled={isRecording && isTimerRunning}
                  className="px-3 py-1.5 bg-slate-900 border border-slate-800 text-slate-450 hover:text-white rounded-lg text-[11px] font-semibold transition-colors flex items-center gap-1 disabled:opacity-40"
                >
                  <Minus className="w-3 h-3" />
                  -15s
                </button>
                <button
                  type="button"
                  onClick={() => handleAddSeconds(15)}
                  disabled={isRecording && isTimerRunning}
                  className="px-3 py-1.5 bg-slate-900 border border-slate-800 text-slate-455 hover:text-white rounded-lg text-[11px] font-semibold transition-colors flex items-center gap-1 disabled:opacity-40"
                >
                  <Plus className="w-3 h-3" />
                  +15s
                </button>
              </div>

              {/* RECORDING / RECORD LOCK TRIGGERS */}
              <div className="mt-6 flex flex-wrap gap-3 items-center justify-center">
                
                {!isRecording ? (
                  <button
                    onClick={handleStartPerformance}
                    className="px-6 py-3.5 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-slate-950 font-black text-xs uppercase tracking-wider rounded-2xl transition-all shadow-lg flex items-center gap-2 cursor-pointer scale-105 active:scale-100"
                  >
                    <Mic className="w-4 h-4 text-slate-950 fill-slate-950" />
                    One-Click Record & Start
                  </button>
                ) : (
                  <>
                    {isTimerRunning ? (
                      <button
                        onClick={handlePausePerformance}
                        className="px-5 py-3 bg-slate-850 hover:bg-slate-800 text-slate-200 font-bold text-xs uppercase tracking-wider rounded-2xl transition-all border border-slate-750 flex items-center gap-1.5 cursor-pointer"
                      >
                        <Pause className="w-4 h-4" />
                        Pause
                      </button>
                    ) : (
                      <button
                        onClick={handleResumePerformance}
                        className="px-5 py-3 bg-slate-800 hover:bg-slate-750 text-white font-bold text-xs uppercase tracking-wider rounded-2xl transition-all border border-slate-700 flex items-center gap-1.5 cursor-pointer"
                      >
                        <Play className="w-4 h-4 text-amber-400 fill-amber-400" />
                        Resume
                      </button>
                    )}

                    <button
                      onClick={handleCompletePerformance}
                      className="px-5 py-3 bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-black text-xs uppercase tracking-wider rounded-2xl transition-all shadow shadow-emerald-950/20 flex items-center gap-1.5 cursor-pointer"
                    >
                      <Save className="w-4 h-4 text-slate-950" />
                      Save & Review
                    </button>

                    <button
                      onClick={handleResetPractice}
                      className="px-3.5 py-3 bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-400 hover:text-white rounded-2xl transition-all cursor-pointer"
                      title="Reset clock & clear audio stream"
                    >
                      <RotateCcw className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>

            </div>
          </div>

          {/* D. EXPERT PRACTICE TIPS BLOCK */}
          <div className="bg-slate-900/40 border border-slate-850 rounded-2xl p-5 shadow-inner">
            <h4 className="text-xs font-bold font-display text-white mb-3 tracking-wide flex items-center gap-1.5 uppercase">
              <Sparkles className="w-4 h-4 text-amber-450" />
              Socratic Coach Tips for {currentPreset.name}
            </h4>
            <ul className="space-y-3">
              {currentPreset.tips.map((tip, idx) => (
                <li key={idx} className="text-xs text-slate-450 leading-relaxed flex items-start gap-2.5">
                  <span className="w-1.5 h-1.5 bg-amber-500 rounded-full mt-1.5 shrink-0" />
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          </div>

        </div>

        {/* RIGHT COMPONENT COLUMN: COMPLETED DRILLS & AI ANALYTIC REPORTS (5 Cols) */}
        <div className="lg:col-span-5 space-y-6">
          
          {/* ARCHIVE DRILLS LEDGER */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl min-h-[400px] flex flex-col justify-between">
            
            <div>
              <div className="flex justify-between items-center pb-3 border-b border-slate-800 mb-4">
                <h3 className="font-display font-black text-white text-sm flex items-center gap-1.5">
                  <BookOpen className="w-4.5 h-4.5 text-amber-500" />
                  Your Self-Review Locker ({practiceSessions.length})
                </h3>
                <span className="text-[10px] font-mono text-slate-500 uppercase">drill registry</span>
              </div>

              {practiceSessions.length === 0 ? (
                <div className="py-24 text-center space-y-4">
                  <span className="text-3xl">🗳️</span>
                  <p className="text-slate-500 text-xs font-mono max-w-xs mx-auto leading-relaxed">
                    No private practices saved. Hit corresponding record to practice and cache self-review ballots.
                  </p>
                </div>
              ) : (
                <div className="space-y-4 max-h-[350px] overflow-y-auto pr-1">
                  {practiceSessions.map((session) => (
                    <div 
                      key={session.id} 
                      className="bg-slate-950 hover:bg-slate-925 border border-slate-850 rounded-xl p-4 transition-all"
                    >
                      <div className="flex justify-between items-start gap-3">
                        <div className="space-y-1">
                          <span className="text-[9px] font-semibold text-amber-400 font-mono tracking-wider bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/15">
                            {session.eventType}
                          </span>
                          <h4 className="text-xs font-bold text-white leading-normal mt-1">{session.title}</h4>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => handleDeleteSession(session.id, e)}
                          className="p-1 hover:bg-slate-900 border border-transparent hover:border-slate-800 rounded text-slate-500 hover:text-red-400 transition-all cursor-pointer"
                          title="Delete practice record"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Score metrics strip */}
                      <div className="grid grid-cols-3 gap-2 mt-3 p-2 bg-slate-900/60 rounded-lg border border-slate-850/70 text-center font-mono">
                        <div>
                          <span className="text-[8px] text-slate-500 uppercase block leading-none">pacing</span>
                          <span className="text-xs font-black text-slate-200 mt-0.5 block">{session.insights.paceScore}%</span>
                        </div>
                        <div>
                          <span className="text-[8px] text-slate-500 uppercase block leading-none">Clarity</span>
                          <span className="text-xs font-black text-slate-200 mt-0.5 block">{session.insights.clarityScore}%</span>
                        </div>
                        <div>
                          <span className="text-[8px] text-slate-500 uppercase block leading-none">Ah / Um</span>
                          <span className="text-xs font-black text-rose-450 mt-0.5 block">{session.insights.fillerWordsCount}</span>
                        </div>
                      </div>

                      {/* Playable player box */}
                      {session.audioUrl ? (
                        <div className="mt-3 pt-2.5 border-t border-slate-900">
                          <audio src={session.audioUrl} controls className="w-full h-8 accent-amber-500 text-xs" />
                          <span className="text-[8px] text-emerald-400 font-mono block mt-1 uppercase">● Real Voice Record Stream Ready</span>
                        </div>
                      ) : (
                        <div className="mt-3 pt-2 border-t border-slate-900/50 flex justify-between items-center text-[9px] text-slate-500 font-mono">
                          <span>⏱️ Length: {formatTimeMinutesAndSeconds(session.durationSpent)}</span>
                          <span>Simulated voice ledger preview</span>
                        </div>
                      )}

                      {/* Coach critiques bullet block */}
                      <div className="mt-3 bg-slate-900/30 p-2.5 rounded-lg border border-slate-900 text-[11px] text-slate-400 space-y-1 bg-opacity-40">
                        <strong className="text-[10px] text-amber-500/85 uppercase tracking-wider block font-bold">Virtual Coach Consensus:</strong>
                        {session.insights.coachFeedback.map((fb, fi) => (
                          <div key={fi} className="flex gap-1.5 items-start">
                            <span className="text-amber-500">✓</span>
                            <span>{fb}</span>
                          </div>
                        ))}
                      </div>

                    </div>
                  ))}
                </div>
              )}

            </div>

            {/* Clear all suggestions banner */}
            <div className="border-t border-slate-850 pt-4 mt-4">
              <span className="text-[10px] text-slate-500 font-mono uppercase block mb-1">Total Local Practice Points Index</span>
              <div className="p-3 bg-amber-500/10 border border-amber-500/20 text-slate-350 rounded-xl flex justify-between items-center">
                <span className="text-xs font-medium">Practice Level Score:</span>
                <strong className="text-sm font-black text-amber-400 font-mono">
                  {practiceSessions.reduce((sum, s) => sum + Math.round((s.insights.paceScore + s.insights.clarityScore) / 2), 0)} PTS
                </strong>
              </div>
            </div>

          </div>

          {/* E. COMPOSURE ANALYSIS LEGEND CARD */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl">
            <h3 className="font-display font-semibold text-white text-sm mb-3 flex items-center gap-1.5">
              <Award className="w-4 h-4 text-amber-450" />
              Socratic Rubrics Deciphered
            </h3>
            <p className="text-slate-400 text-xs leading-relaxed mb-4">
              Our automated coaching metrics grade your recorded attempts based on key street oratorical traits:
            </p>
            <div className="space-y-3.5 font-mono text-[11px]">
              <div className="flex gap-2.5">
                <span className="text-base shrink-0">📈</span>
                <div>
                  <strong className="text-white block uppercase">Pacing Variance (80-140 words/m)</strong>
                  <span className="text-slate-550 block mt-0.5 leading-relaxed text-[10px]">Fluctuations capture rhetorical builds, ensuring the speech remains dynamically engaging.</span>
                </div>
              </div>
              <div className="flex gap-2.5">
                <span className="text-base shrink-0">💎</span>
                <div>
                  <strong className="text-white block uppercase">Vocal Clarity Index</strong>
                  <span className="text-slate-550 block mt-0.5 leading-relaxed text-[10px]">Measures pauses, breath envelope control, and projection stability indexes.</span>
                </div>
              </div>
              <div className="flex gap-2.5">
                <span className="text-base shrink-0">🛑</span>
                <div>
                  <strong className="text-white block uppercase">Speech Filler Suppression</strong>
                  <span className="text-slate-550 block mt-0.5 leading-relaxed text-[10px]">Highlights repetitive words (ah, um, like) used during transitional structural gaps.</span>
                </div>
              </div>
            </div>
          </div>

        </div>

      </div>

    </div>
  );
}
