import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  X, Lock, Mail, User, Shield, Sparkles, CheckCircle2, 
  AlertCircle, KeyRound, LogIn, UserPlus, ArrowRight, RefreshCw,
  Crown, Users, Wand2, Plus, UserCheck, Flame
} from 'lucide-react';
import { 
  auth, 
  loginWithEmail, 
  registerWithEmail, 
  loginWithGoogle, 
  resetPassword,
  createThreePersonTeam,
  autoAssembleParliamentaryTeam,
  saveParticipantToFirestore,
  saveTeamToFirestore
} from '../firebase';
import { Participant, Role, Team } from '../types';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (user: Participant) => void;
  onCreateTeam?: (team: Team) => void;
  onUpdateParticipants?: (participants: Participant[]) => void;
  onToast: (msg: string, type: 'success' | 'info' | 'error') => void;
  participants?: Participant[];
  teams?: Team[];
  initialMode?: 'login' | 'signup' | 'reset';
}

export default function AuthModal({
  isOpen,
  onClose,
  onSuccess,
  onCreateTeam,
  onUpdateParticipants,
  onToast,
  participants = [],
  teams = [],
  initialMode = 'login'
}: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'signup' | 'reset'>(initialMode);
  
  // Sign Up Form State
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<Role>('debater');
  const [category, setCategory] = useState('collegiate_debate');
  const [bio, setBio] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // 3v3 Parliamentary Team Setup on Signup/Login
  const [showTeamStep, setShowTeamStep] = useState(false);
  const [pendingUser, setPendingUser] = useState<Participant | null>(null);
  const [teamCreationMode, setTeamCreationMode] = useState<'create' | 'automatch' | 'join'>('create');
  
  // 3-Person Team Creation Fields
  const [teamName, setTeamName] = useState('');
  const [teammate2Id, setTeammate2Id] = useState('');
  const [teammate3Id, setTeammate3Id] = useState('');
  const [selectedExistingTeamId, setSelectedExistingTeamId] = useState('');

  if (!isOpen) return null;

  const isParliamentaryDebater = role === 'debater' || category === 'collegiate_debate';

  // Get debaters available for 3-person team
  const availableDebaters = participants.filter(
    p => (!p.teamId || p.teamId === '') && p.id !== pendingUser?.id && (p.role === 'debater' || p.category === 'collegiate_debate')
  );

  // Open teams with less than 3 members
  const openTeams = teams.filter(t => t.memberIds.length < 3);

  // Finalize Auth and Proceed to 3v3 Setup or Complete
  const handleAuthCompleted = (user: Participant, isNewRegistration = false) => {
    // If user chose 3v3 parliamentary and is not yet in a team of 3
    const isParl = user.role === 'debater' || user.category === 'collegiate_debate';
    const userTeam = teams.find(t => t.id === user.teamId);
    const hasCompleteTeam = userTeam && userTeam.memberIds.length === 3;

    if (isParl && !hasCompleteTeam) {
      setPendingUser(user);
      setShowTeamStep(true);
      if (!teamName) {
        setTeamName(`${user.name.split(' ')[0]}'s 3v3 Parliamentary Trio`);
      }
    } else {
      onSuccess(user);
      onClose();
    }
  };

  // Submit Sign In / Sign Up Form
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setLoading(true);

    try {
      if (mode === 'login') {
        const participant = await loginWithEmail(email, password);
        onToast(`Welcome back, ${participant.name}! Authenticated via Firebase.`, 'success');
        handleAuthCompleted(participant, false);
      } else if (mode === 'signup') {
        if (!name.trim()) {
          setErrorMsg('Please provide your full display name.');
          setLoading(false);
          return;
        }
        const participant = await registerWithEmail(email, password, name, role, bio, category);
        onToast(`Account created for ${participant.name}! Welcome to the Arena.`, 'success');
        handleAuthCompleted(participant, true);
      } else if (mode === 'reset') {
        await resetPassword(email);
        onToast(`Password reset link sent to ${email}. Check your inbox!`, 'info');
        setMode('login');
      }
    } catch (err: any) {
      console.error('Firebase Auth Error:', err);
      let msg = err.message || 'Authentication failed. Please verify credentials.';
      if (err.code === 'auth/user-not-found' || err.code === 'auth/wrong-password' || err.code === 'auth/invalid-credential') {
        msg = 'Invalid email or password. Please double check.';
      } else if (err.code === 'auth/email-already-in-use') {
        msg = 'An account with this email already exists. Please log in instead.';
      } else if (err.code === 'auth/weak-password') {
        msg = 'Password should be at least 6 characters.';
      } else if (err.code === 'auth/invalid-email') {
        msg = 'Please enter a valid email address.';
      }
      setErrorMsg(msg);
      onToast(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  // Handle Google Auth
  const handleGoogleAuth = async () => {
    setErrorMsg('');
    setLoading(true);
    try {
      const participant = await loginWithGoogle();
      onToast(`Authenticated with Google as ${participant.name}!`, 'success');
      handleAuthCompleted(participant, false);
    } catch (err: any) {
      console.error('Google Sign In Error:', err);
      if (err.code !== 'auth/popup-closed-by-user') {
        const msg = err.message || 'Google sign-in could not be completed.';
        setErrorMsg(msg);
        onToast(msg, 'error');
      }
    } finally {
      setLoading(false);
    }
  };

  // 3v3 Team Action 1: Create 3-Person Team
  const handleConfirmCreateTeam = async () => {
    if (!pendingUser) return;
    if (!teamName.trim()) {
      setErrorMsg('Please provide a name for your 3-person team.');
      return;
    }
    if (!teammate2Id || !teammate3Id) {
      setErrorMsg('Please select 2 other debaters to form a complete 3-person team.');
      return;
    }
    if (teammate2Id === teammate3Id) {
      setErrorMsg('Teammates must be two different speakers.');
      return;
    }

    setLoading(true);
    try {
      const newTeam = await createThreePersonTeam(
        teamName,
        pendingUser.id,
        teammate2Id,
        teammate3Id,
        participants
      );

      if (onCreateTeam) onCreateTeam(newTeam);
      const updatedUser: Participant = { ...pendingUser, teamId: newTeam.id };
      onSuccess(updatedUser);
      onToast(`3v3 Parliamentary Team "${newTeam.name}" successfully formed!`, 'success');
      onClose();
    } catch (err: any) {
      setErrorMsg('Failed to create team: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  // 3v3 Team Action 2: Smart Auto-Match
  const handleSmartAutoMatch = async () => {
    if (!pendingUser) return;
    setLoading(true);
    try {
      const { team, updatedParticipants } = await autoAssembleParliamentaryTeam(
        pendingUser,
        participants
      );

      if (onCreateTeam) onCreateTeam(team);
      if (onUpdateParticipants) onUpdateParticipants(updatedParticipants);

      const updatedUser: Participant = { ...pendingUser, teamId: team.id };
      onSuccess(updatedUser);
      onToast(`Smart matched! Assembled 3-person team "${team.name}".`, 'success');
      onClose();
    } catch (err: any) {
      setErrorMsg('Auto-match failed: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  // 3v3 Team Action 3: Join Open Team
  const handleJoinOpenTeam = async () => {
    if (!pendingUser || !selectedExistingTeamId) {
      setErrorMsg('Please select an open parliamentary team to join.');
      return;
    }
    setLoading(true);
    try {
      const targetTeam = teams.find(t => t.id === selectedExistingTeamId);
      if (!targetTeam) throw new Error('Team not found');

      const updatedMembers = [...targetTeam.memberIds, pendingUser.id].slice(0, 3) as unknown as [string, string, string];
      const updatedTeam: Team = {
        ...targetTeam,
        memberIds: updatedMembers,
        totalPoints: targetTeam.totalPoints + (pendingUser.points || 1000)
      };

      await saveTeamToFirestore(updatedTeam);
      const updatedUser: Participant = { ...pendingUser, teamId: updatedTeam.id };
      await saveParticipantToFirestore(updatedUser);

      if (onCreateTeam) onCreateTeam(updatedTeam);
      onSuccess(updatedUser);
      onToast(`Joined team "${updatedTeam.name}"! 3v3 roster now complete.`, 'success');
      onClose();
    } catch (err: any) {
      setErrorMsg('Could not join team: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  // Skip 3v3 formation for now
  const handleSkipTeam = () => {
    if (pendingUser) {
      onSuccess(pendingUser);
    }
    onToast('Team setup skipped. You can assemble your 3-person team anytime in Profile Hub.', 'info');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md animate-fade-in" id="firebase-auth-modal">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-lg p-6 shadow-2xl relative overflow-hidden max-h-[90vh] overflow-y-auto"
      >
        {/* Ambient Top Glow */}
        <div className="absolute top-0 right-0 w-48 h-48 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-all cursor-pointer z-10"
        >
          <X className="w-5 h-5" />
        </button>

        {/* ========================================================================= */}
        {/* VIEW 1: AUTH CREDENTIALS FORM (Sign In / Register / Reset)               */}
        {/* ========================================================================= */}
        {!showTeamStep ? (
          <div>
            {/* Header */}
            <div className="text-center mb-6">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-amber-400 to-yellow-600 flex items-center justify-center text-slate-950 mx-auto mb-3 shadow-lg shadow-amber-500/20">
                <Lock className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-display font-black text-white">
                {mode === 'login' && 'Sign in to Zeno\'s Arena'}
                {mode === 'signup' && 'Create Arena Account'}
                {mode === 'reset' && 'Reset Password'}
              </h3>
              <p className="text-xs text-slate-400 font-mono mt-1">
                Managed securely with Firebase Authentication & Firestore
              </p>
            </div>

            {/* Mode Switcher Tabs */}
            {mode !== 'reset' && (
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-950 rounded-2xl border border-slate-850 mb-5 text-xs font-mono font-bold">
                <button
                  type="button"
                  onClick={() => { setMode('login'); setErrorMsg(''); }}
                  className={`py-2 rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                    mode === 'login' ? 'bg-amber-500 text-slate-950 shadow' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <LogIn className="w-3.5 h-3.5" />
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => { setMode('signup'); setErrorMsg(''); }}
                  className={`py-2 rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                    mode === 'signup' ? 'bg-amber-500 text-slate-950 shadow' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  Register
                </button>
              </div>
            )}

            {/* Single Admin Policy Notice */}
            {mode === 'signup' && (
              <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl p-3 mb-4 text-[11px] text-amber-300 flex items-start gap-2">
                <Crown className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <span>
                  <strong>Single Admin Policy:</strong> Exactly 1 administrator exists platform-wide. Standard registration is for Debaters, Speakers, and Judges.
                </span>
              </div>
            )}

            {/* Error banner */}
            {errorMsg && (
              <div className="bg-rose-500/10 border border-rose-500/30 text-rose-400 p-3 rounded-xl text-xs mb-4 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* One-Click Google Authentication */}
            {mode !== 'reset' && (
              <div className="space-y-3 mb-5">
                <button
                  type="button"
                  onClick={handleGoogleAuth}
                  disabled={loading}
                  className="w-full py-2.5 bg-slate-950 hover:bg-slate-800 border border-slate-750 text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-2.5 transition-all shadow-sm cursor-pointer disabled:opacity-50"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24">
                    <path fill="#EA4335" d="M12 5c1.6 0 3 .6 4.1 1.7l3.1-3.1C17.3 1.8 14.8 1 12 1 7.5 1 3.7 3.6 1.9 7.3l3.7 2.9C6.5 7.3 9 5 12 5z" />
                    <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.6h6.5c-.3 1.5-1.1 2.8-2.4 3.7l3.7 2.9c2.2-2 3.7-5 3.7-8.9z" />
                    <path fill="#FBBC05" d="M5.6 14.8c-.2-.7-.4-1.5-.4-2.8 0-1.3.2-2.1.4-2.8L1.9 6.3C.7 8.7 0 10.8 0 12s.7 3.3 1.9 5.7l3.7-2.9z" />
                    <path fill="#34A853" d="M12 23c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3 0-5.5-2.3-6.4-5.2L1.9 16C3.7 19.7 7.5 23 12 23z" />
                  </svg>
                  Continue with Google Account
                </button>

                <div className="flex items-center gap-3">
                  <div className="h-px bg-slate-800 flex-1" />
                  <span className="text-[10px] text-slate-500 uppercase font-mono tracking-widest">Or with email</span>
                  <div className="h-px bg-slate-800 flex-1" />
                </div>
              </div>
            )}

            {/* Email & Password Form */}
            <form onSubmit={handleSubmit} className="space-y-3.5">
              {mode === 'signup' && (
                <div>
                  <label className="text-[11px] text-slate-400 block mb-1 font-mono uppercase">Full Name</label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Gorgias of Leontini"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="text-[11px] text-slate-400 block mb-1 font-mono uppercase">Email Address</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="speaker@academy.edu"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              {mode !== 'reset' && (
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="text-[11px] text-slate-400 font-mono uppercase">Password</label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => { setMode('reset'); setErrorMsg(''); }}
                        className="text-[10px] text-amber-400 hover:underline font-mono cursor-pointer"
                      >
                        Forgot?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      minLength={6}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>
                </div>
              )}

              {mode === 'signup' && (
                <div className="space-y-3 pt-1">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] text-slate-400 block mb-1 font-mono uppercase">Role</label>
                      <select
                        value={role}
                        onChange={(e) => setRole(e.target.value as Role)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2 text-xs text-white outline-none"
                      >
                        <option value="debater">Debater (3v3)</option>
                        <option value="speaker">Solo Orator</option>
                        <option value="poet">Slam Poet</option>
                        <option value="judge">Official Judge</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-[11px] text-slate-400 block mb-1 font-mono uppercase">Main Area</label>
                      <select
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2 text-xs text-white outline-none"
                      >
                        <option value="collegiate_debate">3v3 Parliamentary</option>
                        <option value="public_speaking">Persuasive Oratory</option>
                        <option value="poetry_slam">Poetry Slam</option>
                      </select>
                    </div>
                  </div>

                  {/* 3v3 Parliamentary Callout Pill on Registration */}
                  {isParliamentaryDebater && (
                    <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-3 text-xs text-amber-300 flex items-center gap-2.5">
                      <Users className="w-5 h-5 text-amber-400 shrink-0" />
                      <div>
                        <span className="font-bold block text-amber-200">3v3 Parliamentary Debater Selected</span>
                        <span className="text-[11px] text-amber-400/80">
                          You'll be prompted to form or join your 3-person squad right after registration!
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-600 hover:to-yellow-600 text-slate-950 font-bold rounded-xl text-xs transition-all shadow-md cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2 mt-4"
              >
                {loading && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                {mode === 'login' && 'Sign In to Arena'}
                {mode === 'signup' && 'Complete Registration'}
                {mode === 'reset' && 'Send Password Reset Email'}
              </button>
            </form>

            {/* Back to Login from Reset */}
            {mode === 'reset' && (
              <div className="mt-4 text-center">
                <button
                  type="button"
                  onClick={() => { setMode('login'); setErrorMsg(''); }}
                  className="text-xs text-amber-400 hover:underline font-mono cursor-pointer"
                >
                  ← Back to Sign In
                </button>
              </div>
            )}
          </div>
        ) : (
          /* ========================================================================= */
          /* VIEW 2: 3v3 PARLIAMENTARY TEAM FORMATION (3 PAX)                          */
          /* ========================================================================= */
          <div className="space-y-5 animate-fade-in" id="team-formation-step">
            
            {/* Header Banner */}
            <div className="text-center">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-amber-500 to-orange-600 flex items-center justify-center text-slate-950 mx-auto mb-2 shadow-lg shadow-amber-500/20">
                <Users className="w-6 h-6" />
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 uppercase tracking-wider">
                3v3 Parliamentary Roster Setup
              </span>
              <h3 className="text-lg font-display font-black text-white mt-1.5">
                Assemble Your 3-Person Team
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Parliamentary clashes require exactly 3 debaters (Prime Minister, Deputy, Whip).
              </p>
            </div>

            {/* 3-Seat Visualizer */}
            <div className="bg-slate-950/80 border border-slate-800 p-3.5 rounded-2xl">
              <div className="text-[10px] font-mono text-slate-400 uppercase tracking-wider mb-2.5 text-center">
                3-Speaker Parliamentary Lineup
              </div>
              <div className="grid grid-cols-3 gap-2 text-center">
                {/* Seat 1: User */}
                <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-2">
                  <span className="text-[9px] font-mono uppercase text-amber-400 block font-bold">Seat 1 (Leader)</span>
                  <strong className="text-xs text-white truncate block mt-0.5">{pendingUser?.name}</strong>
                  <span className="text-[10px] text-amber-300/80 font-mono">You</span>
                </div>

                {/* Seat 2 */}
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-2">
                  <span className="text-[9px] font-mono uppercase text-slate-400 block font-bold">Seat 2 (Deputy)</span>
                  <strong className="text-xs text-slate-200 truncate block mt-0.5">
                    {teamCreationMode === 'automatch' ? '⚡ Auto-Matched' : (participants.find(p => p.id === teammate2Id)?.name || 'Unassigned')}
                  </strong>
                  <span className="text-[10px] text-slate-500 font-mono">Speaker 2</span>
                </div>

                {/* Seat 3 */}
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-2">
                  <span className="text-[9px] font-mono uppercase text-slate-400 block font-bold">Seat 3 (Whip)</span>
                  <strong className="text-xs text-slate-200 truncate block mt-0.5">
                    {teamCreationMode === 'automatch' ? '⚡ Auto-Matched' : (participants.find(p => p.id === teammate3Id)?.name || 'Unassigned')}
                  </strong>
                  <span className="text-[10px] text-slate-500 font-mono">Speaker 3</span>
                </div>
              </div>
            </div>

            {/* Formation Mode Switcher */}
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-950 rounded-2xl border border-slate-850 text-[11px] font-mono font-bold">
              <button
                type="button"
                onClick={() => { setTeamCreationMode('create'); setErrorMsg(''); }}
                className={`py-2 rounded-xl transition-all text-center cursor-pointer ${
                  teamCreationMode === 'create' ? 'bg-amber-500 text-slate-950 shadow' : 'text-slate-400 hover:text-white'
                }`}
              >
                Create Team
              </button>
              <button
                type="button"
                onClick={() => { setTeamCreationMode('automatch'); setErrorMsg(''); }}
                className={`py-2 rounded-xl transition-all text-center cursor-pointer ${
                  teamCreationMode === 'automatch' ? 'bg-amber-500 text-slate-950 shadow' : 'text-slate-400 hover:text-white'
                }`}
              >
                ⚡ Auto-Match
              </button>
              <button
                type="button"
                onClick={() => { setTeamCreationMode('join'); setErrorMsg(''); }}
                className={`py-2 rounded-xl transition-all text-center cursor-pointer ${
                  teamCreationMode === 'join' ? 'bg-amber-500 text-slate-950 shadow' : 'text-slate-400 hover:text-white'
                }`}
              >
                Join Team
              </button>
            </div>

            {/* Error Message */}
            {errorMsg && (
              <div className="bg-rose-500/10 border border-rose-500/30 text-rose-400 p-2.5 rounded-xl text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* OPTION A: Create 3-Person Team */}
            {teamCreationMode === 'create' && (
              <div className="space-y-3 bg-slate-950/60 p-4 rounded-2xl border border-slate-800/80">
                <div>
                  <label className="text-[11px] text-slate-400 block mb-1 font-mono uppercase">Team Name</label>
                  <input
                    type="text"
                    value={teamName}
                    onChange={(e) => setTeamName(e.target.value)}
                    placeholder="e.g. Cambridge Union Alpha"
                    className="w-full bg-slate-900 border border-slate-800 rounded-xl p-2.5 text-xs text-white focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div>
                  <label className="text-[11px] text-slate-400 block mb-1 font-mono uppercase">Select 2nd Speaker</label>
                  <select
                    value={teammate2Id}
                    onChange={(e) => setTeammate2Id(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-800 rounded-xl p-2.5 text-xs text-white outline-none"
                  >
                    <option value="">-- Choose unassigned debater --</option>
                    {availableDebaters.map(p => (
                      <option key={p.id} value={p.id} disabled={p.id === teammate3Id}>
                        {p.name} ({p.points} Elo - {p.category.split('_').join(' ')})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[11px] text-slate-400 block mb-1 font-mono uppercase">Select 3rd Speaker</label>
                  <select
                    value={teammate3Id}
                    onChange={(e) => setTeammate3Id(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-800 rounded-xl p-2.5 text-xs text-white outline-none"
                  >
                    <option value="">-- Choose unassigned debater --</option>
                    {availableDebaters.map(p => (
                      <option key={p.id} value={p.id} disabled={p.id === teammate2Id}>
                        {p.name} ({p.points} Elo - {p.category.split('_').join(' ')})
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={handleConfirmCreateTeam}
                  disabled={loading || !teamName || !teammate2Id || !teammate3Id}
                  className="w-full py-2.5 bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-600 hover:to-yellow-600 text-slate-950 font-bold rounded-xl text-xs transition-all shadow cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2 mt-2"
                >
                  {loading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Shield className="w-3.5 h-3.5" />}
                  Confirm 3-Person Team
                </button>
              </div>
            )}

            {/* OPTION B: Smart Auto-Match */}
            {teamCreationMode === 'automatch' && (
              <div className="space-y-4 bg-slate-950/60 p-5 rounded-2xl border border-slate-800/80 text-center">
                <div className="w-10 h-10 rounded-full bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 mx-auto">
                  <Wand2 className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-white">Smart Match 3v3 Trio</h4>
                  <p className="text-xs text-slate-400 mt-1 max-w-xs mx-auto">
                    Instantly pair with 2 unassigned collegiate debaters with balanced Elo points and create your official team.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleSmartAutoMatch}
                  disabled={loading}
                  className="w-full py-2.5 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-slate-950 font-bold rounded-xl text-xs transition-all shadow cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {loading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                  Auto-Assemble 3-Debater Team
                </button>
              </div>
            )}

            {/* OPTION C: Join Existing Open Team */}
            {teamCreationMode === 'join' && (
              <div className="space-y-3 bg-slate-950/60 p-4 rounded-2xl border border-slate-800/80">
                <label className="text-[11px] text-slate-400 block font-mono uppercase">Open Teams Looking for 3rd Speaker</label>
                
                {openTeams.length === 0 ? (
                  <div className="text-center p-4 border border-dashed border-slate-800 rounded-xl text-xs text-slate-500">
                    No open teams available. Switch to "Create Team" or "Auto-Match" to form a new 3-person team.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-40 overflow-y-auto">
                    {openTeams.map(t => (
                      <div
                        key={t.id}
                        onClick={() => setSelectedExistingTeamId(t.id)}
                        className={`p-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between ${
                          selectedExistingTeamId === t.id 
                            ? 'bg-amber-500/10 border-amber-500/50 text-white' 
                            : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <div>
                          <div className="font-bold text-xs">{t.name}</div>
                          <div className="text-[10px] text-slate-400 font-mono">
                            {t.memberIds.length}/3 Members • Combined {t.totalPoints} Elo
                          </div>
                        </div>
                        <span className="text-[10px] font-mono font-bold text-amber-400 bg-amber-500/10 px-2 py-1 rounded-lg">
                          1 Open Seat
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {openTeams.length > 0 && (
                  <button
                    type="button"
                    onClick={handleJoinOpenTeam}
                    disabled={loading || !selectedExistingTeamId}
                    className="w-full py-2.5 bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-600 hover:to-yellow-600 text-slate-950 font-bold rounded-xl text-xs transition-all shadow cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2 mt-2"
                  >
                    {loading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <UserCheck className="w-3.5 h-3.5" />}
                    Join Selected Team as 3rd Speaker
                  </button>
                )}
              </div>
            )}

            {/* Skip Option Footer */}
            <div className="flex justify-between items-center pt-2 border-t border-slate-800 text-xs">
              <button
                type="button"
                onClick={() => setShowTeamStep(false)}
                className="text-slate-500 hover:text-slate-300 font-mono cursor-pointer"
              >
                ← Back to Credentials
              </button>
              <button
                type="button"
                onClick={handleSkipTeam}
                className="text-amber-400 hover:underline font-mono cursor-pointer"
              >
                Skip Team Setup for Now →
              </button>
            </div>

          </div>
        )}

      </motion.div>
    </div>
  );
}
