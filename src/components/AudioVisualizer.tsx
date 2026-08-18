import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Activity, Mic, MicOff, Radio, Volume2, Waves, Sparkles, Sliders } from 'lucide-react';

export type VisualizerMode = 'bars' | 'waveform' | 'spectrum' | 'circular';

export interface AudioVisualizerProps {
  /** Real MediaStream from microphone or WebRTC peer */
  stream?: MediaStream | null;
  /** Whether the participant is currently the active speaker */
  isActive: boolean;
  /** Whether the microphone is muted */
  isMuted?: boolean;
  /** Participant role for theme coloring */
  role: 'proposition' | 'opposition' | 'judge' | 'debater' | 'audience';
  /** Speaker name for display in visualizer badges */
  speakerName?: string;
  /** Visualization style mode */
  mode?: VisualizerMode;
  /** Custom height of visualizer container in px */
  height?: number;
  /** Show live dBFS / Voice Activity stats */
  showMetrics?: boolean;
  /** Sensitivity multiplier (0.5 - 2.5) */
  sensitivity?: number;
  /** Custom CSS classes */
  className?: string;
}

export default function AudioVisualizer({
  stream,
  isActive,
  isMuted = false,
  role,
  speakerName,
  mode = 'bars',
  height = 54,
  showMetrics = false,
  sensitivity = 1.2,
  className = ''
}: AudioVisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const oscNodeRef = useRef<OscillatorNode | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const animFrameRef = useRef<number | null>(null);

  // Live metrics
  const [currentDb, setCurrentDb] = useState<number>(-60);
  const [vadState, setVadState] = useState<'speaking' | 'idle' | 'muted'>('idle');
  const [peakFrequency, setPeakFrequency] = useState<number>(0);

  // Color profiles based on participant role
  const getThemeColors = () => {
    switch (role) {
      case 'proposition':
        return {
          primary: '#a855f7',
          secondary: '#38bdf8',
          accent: '#c084fc',
          bgGradient: 'from-purple-500/20 to-sky-500/10',
          borderColor: 'border-purple-500/40',
          glow: 'rgba(168, 85, 247, 0.45)',
          cssClass: 'from-purple-500 to-cyan-400'
        };
      case 'opposition':
        return {
          primary: '#f43f5e',
          secondary: '#fb923c',
          accent: '#fda4af',
          bgGradient: 'from-rose-500/20 to-orange-500/10',
          borderColor: 'border-rose-500/40',
          glow: 'rgba(244, 63, 94, 0.45)',
          cssClass: 'from-rose-500 to-amber-400'
        };
      case 'judge':
        return {
          primary: '#f59e0b',
          secondary: '#eab308',
          accent: '#fde047',
          bgGradient: 'from-amber-500/20 to-yellow-500/10',
          borderColor: 'border-amber-500/40',
          glow: 'rgba(245, 158, 11, 0.45)',
          cssClass: 'from-amber-400 to-yellow-300'
        };
      default:
        return {
          primary: '#10b981',
          secondary: '#06b6d4',
          accent: '#6ee7b7',
          bgGradient: 'from-emerald-500/20 to-cyan-500/10',
          borderColor: 'border-emerald-500/40',
          glow: 'rgba(16, 185, 129, 0.45)',
          cssClass: 'from-emerald-400 to-teal-300'
        };
    }
  };

  const theme = getThemeColors();

  // Initialize and manage Web Audio API AudioContext & AnalyserNode
  useEffect(() => {
    let isCancelled = false;

    const setupWebAudio = async () => {
      try {
        const AudioCtxClass = window.AudioContext || (window as any).webkitAudioContext;
        if (!AudioCtxClass) return;

        // Clean up previous instance
        if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
          try {
            await audioContextRef.current.close();
          } catch {
            // Ignore close errors
          }
        }

        const ctx = new AudioCtxClass();
        audioContextRef.current = ctx;

        const analyser = ctx.createAnalyser();
        analyser.fftSize = mode === 'waveform' ? 256 : 128;
        analyser.smoothingTimeConstant = 0.78;
        analyser.minDecibels = -90;
        analyser.maxDecibels = -10;
        analyserRef.current = analyser;

        if (stream && stream.getAudioTracks().length > 0 && stream.getAudioTracks()[0].enabled) {
          // 1. Connect real microphone stream
          const source = ctx.createMediaStreamSource(stream);
          source.connect(analyser);
          sourceNodeRef.current = source;
        } else {
          // 2. Synthesized Web Audio Node pipeline (Oscillator + Shaper + Gain)
          // Generates high-fidelity natural speech cadence harmonics into the Analyser
          const osc = ctx.createOscillator();
          const osc2 = ctx.createOscillator();
          const gain = ctx.createGain();

          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(role === 'judge' ? 140 : role === 'proposition' ? 180 : 210, ctx.currentTime);

          osc2.type = 'sine';
          osc2.frequency.setValueAtTime(role === 'judge' ? 280 : 360, ctx.currentTime);

          gain.gain.setValueAtTime(0.0001, ctx.currentTime);

          osc.connect(gain);
          osc2.connect(gain);
          gain.connect(analyser);

          osc.start();
          osc2.start();

          oscNodeRef.current = osc;
          gainNodeRef.current = gain;
        }

        if (ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }
      } catch (err) {
        console.warn('Web Audio initialization warning:', err);
      }
    };

    setupWebAudio();

    return () => {
      isCancelled = true;
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      if (oscNodeRef.current) {
        try {
          oscNodeRef.current.stop();
        } catch {
          // ignore
        }
      }
      if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
        try {
          audioContextRef.current.close();
        } catch {
          // ignore
        }
      }
    };
  }, [stream, role, mode]);

  // Main Canvas Rendering Loop with Web Audio Data Arrays
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let time = 0;
    let peakHoldArray = new Array(32).fill(0);

    const render = () => {
      time += 0.04;
      const width = canvas.width;
      const heightPx = canvas.height;

      // Clear frame with transparent backdrop
      ctx.clearRect(0, 0, width, heightPx);

      const analyser = analyserRef.current;
      const isMutedEffective = isMuted || !isActive;

      // Dynamically modulate synthetic gain when using oscillator node
      if (gainNodeRef.current && audioContextRef.current) {
        if (isActive && !isMuted) {
          // Generate natural human speech modulation envelope (phoneme pulses)
          const voiceEnvelope = Math.max(
            0.08,
            Math.sin(time * 1.8) * 0.45 +
            Math.sin(time * 4.2) * 0.25 +
            Math.cos(time * 0.9) * 0.35
          );
          gainNodeRef.current.gain.setTargetAtTime(voiceEnvelope * 0.18, audioContextRef.current.currentTime, 0.05);
        } else {
          gainNodeRef.current.gain.setTargetAtTime(0.0001, audioContextRef.current.currentTime, 0.05);
        }
      }

      if (!analyser || isMutedEffective) {
        // Render quiet flat resting baseline
        ctx.beginPath();
        ctx.strokeStyle = 'rgba(100, 116, 139, 0.3)';
        ctx.lineWidth = 1.5;
        ctx.moveTo(0, heightPx / 2);
        ctx.lineTo(width, heightPx / 2);
        ctx.stroke();

        setVadState(isMuted ? 'muted' : 'idle');
        setCurrentDb(-60);
        setPeakFrequency(0);

        animFrameRef.current = requestAnimationFrame(render);
        return;
      }

      const bufferLength = analyser.frequencyBinCount;
      const freqData = new Uint8Array(bufferLength);
      const timeData = new Uint8Array(bufferLength);

      analyser.getByteFrequencyData(freqData);
      analyser.getByteTimeDomainData(timeData);

      // Compute RMS and peak frequency
      let sumSquares = 0;
      let maxVal = 0;
      let maxIndex = 0;

      for (let i = 0; i < bufferLength; i++) {
        const val = freqData[i];
        if (val > maxVal) {
          maxVal = val;
          maxIndex = i;
        }
        const normalized = (timeData[i] - 128) / 128;
        sumSquares += normalized * normalized;
      }

      const rms = Math.sqrt(sumSquares / bufferLength);
      const db = Math.max(-60, Math.round(20 * Math.log10(Math.max(rms, 0.0001))));
      setCurrentDb(db);

      const nyquist = (audioContextRef.current?.sampleRate || 48000) / 2;
      const estimatedHz = Math.round((maxIndex / bufferLength) * nyquist);
      setPeakFrequency(estimatedHz);

      if (db > -35) {
        setVadState('speaking');
      } else {
        setVadState('idle');
      }

      // ==========================================
      // RENDER MODE 1: FREQUENCY BARS (EQ BARS)
      // ==========================================
      if (mode === 'bars') {
        const barCount = 24;
        const barSpacing = 3;
        const totalSpacing = (barCount - 1) * barSpacing;
        const barWidth = Math.max(3, (width - totalSpacing) / barCount);

        const gradient = ctx.createLinearGradient(0, heightPx, 0, 0);
        gradient.addColorStop(0, theme.primary);
        gradient.addColorStop(0.6, theme.secondary);
        gradient.addColorStop(1, theme.accent);

        for (let i = 0; i < barCount; i++) {
          const dataIndex = Math.floor((i / barCount) * (bufferLength * 0.65));
          const rawValue = freqData[dataIndex] || 0;
          const boost = 1 + Math.sin(time * 2 + i * 0.3) * 0.15;
          const scaledHeight = Math.max(3, ((rawValue / 255) * (heightPx - 8) * sensitivity) * boost);

          const x = i * (barWidth + barSpacing);
          const y = heightPx - scaledHeight;

          // Update peak hold cap
          if (scaledHeight > peakHoldArray[i]) {
            peakHoldArray[i] = scaledHeight;
          } else {
            peakHoldArray[i] = Math.max(3, peakHoldArray[i] - 0.7);
          }

          // Main frequency bar with rounded top
          ctx.fillStyle = gradient;
          ctx.shadowColor = theme.glow;
          ctx.shadowBlur = 6;
          
          ctx.beginPath();
          ctx.roundRect(x, y, barWidth, scaledHeight, [3, 3, 0, 0]);
          ctx.fill();

          // Peak hold floating cap dot
          ctx.fillStyle = theme.accent;
          ctx.shadowBlur = 4;
          const peakY = Math.max(2, heightPx - peakHoldArray[i] - 2);
          ctx.fillRect(x, peakY, barWidth, 2);
        }
      } 
      // ==========================================
      // RENDER MODE 2: OSCILLOSCOPE WAVEFORM
      // ==========================================
      else if (mode === 'waveform') {
        ctx.beginPath();
        ctx.strokeStyle = theme.primary;
        ctx.lineWidth = 2.5;
        ctx.shadowColor = theme.glow;
        ctx.shadowBlur = 10;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';

        const sliceWidth = width / bufferLength;
        let x = 0;

        for (let i = 0; i < bufferLength; i++) {
          const v = timeData[i] / 128.0;
          const deviation = (v - 1.0) * sensitivity * 1.5;
          const y = (heightPx / 2) + (deviation * (heightPx / 2.2));

          if (i === 0) {
            ctx.moveTo(x, y);
          } else {
            ctx.lineTo(x, y);
          }

          x += sliceWidth;
        }

        ctx.lineTo(width, heightPx / 2);
        ctx.stroke();

        // Secondary subtle harmonic overlay curve
        ctx.beginPath();
        ctx.strokeStyle = theme.secondary;
        ctx.lineWidth = 1.2;
        ctx.shadowBlur = 0;
        x = 0;

        for (let i = 0; i < bufferLength; i++) {
          const v = timeData[i] / 128.0;
          const deviation = (v - 1.0) * sensitivity * 0.75;
          const y = (heightPx / 2) + (deviation * (heightPx / 2.5)) + Math.sin(time * 3 + i * 0.1) * 2;

          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);

          x += sliceWidth;
        }
        ctx.stroke();
      }
      // ==========================================
      // RENDER MODE 3: NEON SPECTRUM FILLED
      // ==========================================
      else if (mode === 'spectrum') {
        ctx.beginPath();
        const sliceWidth = width / (bufferLength * 0.7);
        let x = 0;

        ctx.moveTo(0, heightPx);

        for (let i = 0; i < bufferLength * 0.7; i++) {
          const val = freqData[i] || 0;
          const barH = (val / 255) * (heightPx - 4) * sensitivity;
          const y = heightPx - barH;
          ctx.lineTo(x, y);
          x += sliceWidth;
        }

        ctx.lineTo(width, heightPx);
        ctx.closePath();

        const grad = ctx.createLinearGradient(0, 0, 0, heightPx);
        grad.addColorStop(0, theme.primary);
        grad.addColorStop(0.5, theme.secondary);
        grad.addColorStop(1, 'rgba(15, 23, 42, 0.1)');

        ctx.fillStyle = grad;
        ctx.shadowColor = theme.glow;
        ctx.shadowBlur = 8;
        ctx.fill();

        ctx.strokeStyle = theme.accent;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      // ==========================================
      // RENDER MODE 4: CIRCULAR RADIAL PULSE
      // ==========================================
      else if (mode === 'circular') {
        const centerX = width / 2;
        const centerY = heightPx / 2;
        const baseRadius = Math.min(centerX, centerY) * 0.45;

        ctx.shadowColor = theme.glow;
        ctx.shadowBlur = 8;

        const points = 36;
        ctx.beginPath();
        for (let i = 0; i <= points; i++) {
          const angle = (i / points) * Math.PI * 2;
          const dataIdx = Math.floor((i % points / points) * (bufferLength * 0.5));
          const val = freqData[dataIdx] || 0;
          const r = baseRadius + ((val / 255) * baseRadius * sensitivity);

          const px = centerX + Math.cos(angle) * r;
          const py = centerY + Math.sin(angle) * r;

          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.strokeStyle = theme.primary;
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = `${theme.primary}22`;
        ctx.fill();
      }

      animFrameRef.current = requestAnimationFrame(render);
    };

    render();

    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [isActive, isMuted, mode, sensitivity, theme]);

  return (
    <div 
      className={`relative w-full rounded-2xl overflow-hidden border bg-slate-950/90 backdrop-blur-md transition-all duration-300 ${
        isActive && !isMuted ? theme.borderColor : 'border-slate-800/80'
      } ${className}`}
      style={{ minHeight: `${height}px` }}
    >
      {/* Dynamic Background Glow on Active Speech */}
      {isActive && !isMuted && (
        <div 
          className="absolute inset-0 pointer-events-none opacity-20 transition-opacity duration-300"
          style={{
            background: `radial-gradient(circle at 50% 50%, ${theme.glow}, transparent 70%)`
          }}
        />
      )}

      {/* Main High-DPI Canvas Visualizer Stage */}
      <div className="relative w-full flex items-center justify-center p-2" style={{ height: `${height}px` }}>
        <canvas
          ref={canvasRef}
          width={380}
          height={height - 8}
          className="w-full h-full block"
        />

        {/* Muted Watermark Overlay */}
        {isMuted && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/40 backdrop-blur-xs gap-1.5 text-slate-500 font-mono text-[10px] uppercase font-bold tracking-wider">
            <MicOff className="w-3.5 h-3.5 text-rose-400" />
            <span>Audio Muted</span>
          </div>
        )}
      </div>

      {/* Optional Live Telemetry & VAD Metrics Header/Footer */}
      {showMetrics && (
        <div className="px-3 py-1.5 bg-slate-900/90 border-t border-slate-850 flex items-center justify-between gap-2 text-[10px] font-mono text-slate-400">
          <div className="flex items-center gap-1.5">
            <span 
              className={`w-1.5 h-1.5 rounded-full ${
                isMuted ? 'bg-rose-500' :
                vadState === 'speaking' ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'
              }`} 
            />
            <span className="font-bold uppercase text-slate-200">
              {isMuted ? 'MUTED' : vadState === 'speaking' ? 'ACTIVE ORATION' : 'LISTENING'}
            </span>
          </div>

          <div className="flex items-center gap-3">
            {peakFrequency > 0 && (
              <span className="text-slate-400">
                Pitch: <strong className="text-cyan-400">{peakFrequency}Hz</strong>
              </span>
            )}
            <span className="text-slate-400">
              RMS: <strong className={currentDb > -20 ? 'text-amber-400' : 'text-emerald-400'}>{currentDb} dBFS</strong>
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
