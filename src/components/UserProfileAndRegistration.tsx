import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { 
  User, Users, PlusCircle, UserCheck, Shield, ChevronRight, Award, 
  Flame, Mail, AwardIcon, Lock, LogIn, LogOut, KeyRound, Crown, 
  Sparkles, AlertCircle, RefreshCw, CheckCircle2, ArrowRight, Wand2, UserMinus
} from 'lucide-react';
import { Participant, Team, Role } from '../types';
import { 
  auth, 
  loginWithEmail, 
  registerWithEmail, 
  loginWithGoogle, 
  logoutFirebaseUser, 
  resetPassword,
  getOrInitAdminConfig,
  transferAdminAuthority,
  isUserSingleAdmin,
  saveParticipantToFirestore,
  saveTeamToFirestore,
  createThreePersonTeam,
  autoAssembleParliamentaryTeam,
  AdminConfig,
  PRIMARY_ADMIN_EMAIL
} from '../firebase';

interface UserProfileAndRegistrationProps {
  participants: Participant[];
  teams: Team[];
  currentUser: Participant;
  onSetCurrentUser: (user: Participant) => void;
  onRegisterUser: (user: Participant) => void;
  onCreateTeam: (team: Team) => void;
  onToast: (msg: string, type: 'success' | 'info' | 'error') => void;
}

export default function UserProfileAndRegistration({
  participants,
  teams,
  currentUser,
  onSetCurrentUser,
  onRegisterUser,
  onCreateTeam,
  onToast
}: UserProfileAndRegistrationProps) {
  
  // Auth Form State
  const [authTab, setAuthTab] = useState<'signin' | 'signup' | 'forgot'>('signin');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authName, setAuthName] = useState('');
  const [authBio, setAuthBio] = useState('');
  const [authCategory, setAuthCategory] = useState('collegiate_debate');
  const [authRole, setAuthRole] = useState<Role>('debater');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  // Admin Config & Transfer Authority State
  const [adminConfig, setAdminConfig] = useState<AdminConfig | null>(null);
  const [selectedNewAdminId, setSelectedNewAdminId] = useState('');
  const [isTransferringAdmin, setIsTransferringAdmin] = useState(false);

  // Team Formation Form State
  const [teamFormationTab, setTeamFormationTab] = useState<'create' | 'automatch' | 'join'>('create');
  const [newTeamName, setNewTeamName] = useState('');
  const [selectedTeammate1, setSelectedTeammate1] = useState('');
  const [selectedTeammate2, setSelectedTeammate2] = useState('');
  const [selectedJoinTeamId, setSelectedJoinTeamId] = useState('');
  const [isTeamActionLoading, setIsTeamActionLoading] = useState(false);

  // Bio Edit inline
  const [isEditingBio, setIsEditingBio] = useState(false);
  const [editedBio, setEditedBio] = useState(currentUser.bio || '');

  // Load Admin config
  useEffect(() => {
    getOrInitAdminConfig().then(cfg => {
      setAdminConfig(cfg);
    }).catch(err => console.error('Admin config fetch error:', err));
  }, []);

  const isCurrentSoleAdmin = isUserSingleAdmin(currentUser, adminConfig);

  // Handle Firebase Sign In
  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);

    try {
      const user = await loginWithEmail(authEmail, authPassword);
      onSetCurrentUser(user);
      onToast(`Welcome back, ${user.name}! Authenticated via Firebase.`, 'success');
      setAuthPassword('');
    } catch (err: any) {
      console.error('Sign In Error:', err);
      let msg = err.message || 'Authentication failed.';
      if (err.code === 'auth/invalid-credential' || err.code === 'auth/wrong-password' || err.code === 'auth/user-not-found') {
        msg = 'Invalid email or password. Please verify credentials.';
      }
      setAuthError(msg);
      onToast(msg, 'error');
    } finally {
      setAuthLoading(false);
    }
  };

  // Handle Firebase Registration
  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);

    try {
      if (!authName.trim()) {
        setAuthError('Please enter your full name.');
        setAuthLoading(false);
        return;
      }

      const user = await registerWithEmail(authEmail, authPassword, authName, authRole, authBio, authCategory);
      onRegisterUser(user);
      onSetCurrentUser(user);
      onToast(`Account created for ${user.name}!`, 'success');
      setAuthPassword('');
      setAuthName('');
      setAuthBio('');
    } catch (err: any) {
      console.error('Sign Up Error:', err);
      let msg = err.message || 'Registration failed.';
      if (err.code === 'auth/email-already-in-use') {
        msg = 'An account with this email already exists. Please log in.';
      } else if (err.code === 'auth/weak-password') {
        msg = 'Password should be at least 6 characters.';
      }
      setAuthError(msg);
      onToast(msg, 'error');
    } finally {
      setAuthLoading(false);
    }
  };

  // Handle Google Auth
  const handleGoogleSignIn = async () => {
    setAuthError('');
    setAuthLoading(true);
    try {
      const user = await loginWithGoogle();
      onSetCurrentUser(user);
      onRegisterUser(user);
      onToast(`Authenticated with Google as ${user.name}!`, 'success');
    } catch (err: any) {
      console.error('Google Sign In Error:', err);
      if (err.code !== 'auth/popup-closed-by-user') {
        const msg = err.message || 'Google authentication failed.';
        setAuthError(msg);
        onToast(msg, 'error');
      }
    } finally {
      setAuthLoading(false);
    }
  };

  // Handle Logout
  const handleLogout = async () => {
    try {
      await logoutFirebaseUser();
      onToast('Logged out of Firebase session.', 'info');
    } catch (err) {
      console.error('Logout error:', err);
    }
  };

  // Handle Password Reset
  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authEmail.trim()) {
      setAuthError('Please enter your email to receive a password reset link.');
      return;
    }
    setAuthLoading(true);
    try {
      await resetPassword(authEmail);
      onToast(`Password reset link sent to ${authEmail}. Check your inbox!`, 'info');
      setAuthTab('signin');
    } catch (err: any) {
      setAuthError(err.message || 'Failed to send reset link.');
    } finally {
      setAuthLoading(false);
    }
  };

  // Handle Admin Authority Transfer (Sole Admin only)
  const handleTransferAdmin = async () => {
    if (!selectedNewAdminId) {
      onToast('Please select a target registered participant to transfer administration.', 'error');
      return;
    }

    const target = participants.find(p => p.id === selectedNewAdminId);
    if (!target) return;

    if (!window.confirm(`Are you sure you want to transfer the SOLE System Administrator authority to ${target.name} (${target.email})? You will return to a standard debater role.`)) {
      return;
    }

    setIsTransferringAdmin(true);
    try {
      await transferAdminAuthority(target);
      const updatedConfig = await getOrInitAdminConfig();
      setAdminConfig(updatedConfig);
      
      // Update local state
      target.role = 'admin';
      currentUser.role = 'debater';
      onToast(`Admin Authority successfully transferred to ${target.name}.`, 'success');
      setSelectedNewAdminId('');
    } catch (err: any) {
      onToast('Failed to transfer admin authority: ' + err.message, 'error');
    } finally {
      setIsTransferringAdmin(false);
    }
  };

  // Save Bio update to Firestore
  const handleSaveBio = async () => {
    const updated = { ...currentUser, bio: editedBio };
    onSetCurrentUser(updated);
    await saveParticipantToFirestore(updated);
    setIsEditingBio(false);
    onToast('Bio updated and synced to Firestore.', 'success');
  };

  // Form a Team of Three (3 pax)
  const handleCreateTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTeamName.trim()) {
      onToast('Please provide a creative Team name.', 'error');
      return;
    }
    if (!selectedTeammate1 || !selectedTeammate2) {
      onToast('Please select exactly two other colleagues to form a 3-person team.', 'error');
      return;
    }
    if (selectedTeammate1 === selectedTeammate2 || selectedTeammate1 === currentUser.id || selectedTeammate2 === currentUser.id) {
      onToast('Teammates must be unique and cannot include yourself twice.', 'error');
      return;
    }

    if (currentUser.teamId) {
      onToast('You are already registered with a team! Leave or modify to create a new one.', 'error');
      return;
    }

    setIsTeamActionLoading(true);
    try {
      const newTeam = await createThreePersonTeam(
        newTeamName,
        currentUser.id,
        selectedTeammate1,
        selectedTeammate2,
        participants
      );

      onCreateTeam(newTeam);
      const updatedCurrent = { ...currentUser, teamId: newTeam.id };
      onSetCurrentUser(updatedCurrent);

      onToast(`Congratulations! Team "${newTeamName}" formed with 3 debaters!`, 'success');
      setNewTeamName('');
      setSelectedTeammate1('');
      setSelectedTeammate2('');
    } catch (err: any) {
      onToast('Failed to create team: ' + err.message, 'error');
    } finally {
      setIsTeamActionLoading(false);
    }
  };

  // Smart Auto-Match 3v3 Trio
  const handleSmartAutoMatch = async () => {
    if (currentUser.teamId) {
      onToast('You are already in a team.', 'info');
      return;
    }
    setIsTeamActionLoading(true);
    try {
      const { team, updatedParticipants } = await autoAssembleParliamentaryTeam(
        currentUser,
        participants
      );
      onCreateTeam(team);
      const updatedCurrent = { ...currentUser, teamId: team.id };
      onSetCurrentUser(updatedCurrent);
      onToast(`Smart matched! Team "${team.name}" created with 3 speakers.`, 'success');
    } catch (err: any) {
      onToast('Auto-match failed: ' + err.message, 'error');
    } finally {
      setIsTeamActionLoading(false);
    }
  };

  // Join Existing Open Team
  const handleJoinTeam = async () => {
    if (!selectedJoinTeamId) {
      onToast('Please select an open team from the list.', 'error');
      return;
    }
    const target = teams.find(t => t.id === selectedJoinTeamId);
    if (!target) return;
    if (target.memberIds.length >= 3) {
      onToast('This team is already full (3/3 members).', 'error');
      return;
    }

    setIsTeamActionLoading(true);
    try {
      const updatedMembers = [...target.memberIds, currentUser.id].slice(0, 3) as unknown as [string, string, string];
      const updatedTeam: Team = {
        ...target,
        memberIds: updatedMembers,
        totalPoints: target.totalPoints + (currentUser.points || 1000)
      };

      await saveTeamToFirestore(updatedTeam);
      const updatedCurrent = { ...currentUser, teamId: updatedTeam.id };
      await saveParticipantToFirestore(updatedCurrent);
      
      onCreateTeam(updatedTeam);
      onSetCurrentUser(updatedCurrent);
      onToast(`Joined team "${updatedTeam.name}" as 3rd speaker!`, 'success');
      setSelectedJoinTeamId('');
    } catch (err: any) {
      onToast('Could not join team: ' + err.message, 'error');
    } finally {
      setIsTeamActionLoading(false);
    }
  };

  // Leave / Disband Current Team
  const handleLeaveTeam = async () => {
    if (!currentUser.teamId) return;
    const currentTeam = getMyTeam();
    if (!window.confirm(`Are you sure you want to leave team "${currentTeam?.name || 'your team'}"?`)) {
      return;
    }

    setIsTeamActionLoading(true);
    try {
      if (currentTeam) {
        const remainingMembers = currentTeam.memberIds.filter(id => id !== currentUser.id);
        const updatedTeam: Team = {
          ...currentTeam,
          memberIds: remainingMembers as any,
          totalPoints: Math.max(0, currentTeam.totalPoints - (currentUser.points || 1000))
        };
        await saveTeamToFirestore(updatedTeam);
        onCreateTeam(updatedTeam);
      }

      const updatedCurrent = { ...currentUser, teamId: undefined };
      await saveParticipantToFirestore(updatedCurrent);
      onSetCurrentUser(updatedCurrent);
      onToast('You have left the team and are now an unassigned debater.', 'info');
    } catch (err: any) {
      onToast('Failed to leave team: ' + err.message, 'error');
    } finally {
      setIsTeamActionLoading(false);
    }
  };

  const eligibleTeammates = participants.filter(
    p => p.role === 'debater' && p.id !== currentUser.id && !p.teamId
  );

  const openTeams = teams.filter(t => t.memberIds.length < 3);

  const getMyTeam = () => {
    return teams.find(t => t.id === currentUser.teamId);
  };

  return (
    <div className="space-y-8" id="profile-registration-hub">
      
      {/* 1. TOP FIREBASE STATUS & SOLE ADMIN BANNER */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-950 to-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
        
        <div className="flex flex-wrap items-center justify-between gap-4 relative z-10">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-amber-400 to-yellow-600 flex items-center justify-center text-slate-950 font-black shadow-lg shadow-amber-500/20">
              <Lock className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-display font-black text-white">Firebase Authentication & Identity</h2>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 font-bold flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  Firestore Live Sync
                </span>
              </div>
              <p className="text-xs text-slate-400 font-mono mt-0.5">
                {auth.currentUser ? `Signed in as ${auth.currentUser.email} (${auth.currentUser.uid.slice(0, 10)}...)` : 'Guest / Simulated session. Sign in below for cloud persistent identity.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Single Admin Info Pill */}
            <div className="bg-slate-900/90 border border-amber-500/30 px-3.5 py-2 rounded-2xl flex items-center gap-2">
              <Crown className="w-4 h-4 text-amber-400" />
              <div className="text-left">
                <span className="text-[10px] font-mono uppercase text-slate-500 block leading-tight">Sole Admin Authority</span>
                <span className="text-xs font-bold text-amber-300 font-mono">
                  {adminConfig?.adminEmail || PRIMARY_ADMIN_EMAIL}
                </span>
              </div>
            </div>

            {auth.currentUser && (
              <button
                onClick={handleLogout}
                className="px-3 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-800 text-rose-400 rounded-xl text-xs font-mono font-bold flex items-center gap-1.5 transition-all cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        
        {/* LEFT: Active Persona, Team details, and Admin Authority Panel */}
        <div className="space-y-6">
          
          {/* Quick Persona Switcher for offline/local simulation */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5" id="profile-quick-switch">
            <div className="flex justify-between items-center mb-2">
              <label className="text-xs text-slate-400 font-mono font-bold tracking-wider uppercase">Active Arena Persona</label>
              <span className="text-[10px] text-slate-500 font-mono">Total Roster: {participants.length}</span>
            </div>
            <select
              value={currentUser.id}
              onChange={(e) => {
                const selectedObj = participants.find(p => p.id === e.target.value);
                if (selectedObj) {
                  onSetCurrentUser(selectedObj);
                  onToast(`Switched active view to ${selectedObj.name} (${selectedObj.role})`, 'info');
                }
              }}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-sm text-slate-100 focus:outline-none focus:border-amber-500/50"
            >
              {participants.map(p => (
                <option key={p.id} value={p.id}>
                  {p.name} [{p.role.toUpperCase()} {p.role === 'admin' ? '👑 SOLE ADMIN' : ''} - {p.category === 'collegiate_debate' ? 'Debate' : p.category === 'public_speaking' ? 'Speaking' : 'Poetry'}]
                </option>
              ))}
            </select>
          </div>

          {/* Current Profile Card */}
          <div className="bg-gradient-to-br from-slate-900 to-black border border-slate-800 rounded-3xl p-6 relative overflow-hidden shadow-xl" id="active-user-plate">
            <div className="flex gap-4 items-start relative z-10">
              <div className={`w-16 h-16 rounded-2xl bg-gradient-to-tr ${currentUser.avatarColor} flex items-center justify-center text-slate-950 font-display font-black text-2xl uppercase shadow-md shrink-0`}>
                {currentUser.name.split(' ').map(n=>n[0]).join('').substring(0,2).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className={`px-2.5 py-0.5 border text-[10px] font-mono rounded-full font-bold uppercase tracking-wider ${
                    isCurrentSoleAdmin 
                      ? 'bg-amber-500/20 border-amber-500/40 text-amber-300' 
                      : 'bg-purple-500/10 border-purple-500/20 text-purple-400'
                  }`}>
                    {isCurrentSoleAdmin ? '👑 SOLE ADMINISTRATOR' : currentUser.role}
                  </span>
                  <span className="text-[10px] text-slate-500 font-mono">ID: {currentUser.id.slice(0, 8)}</span>
                </div>
                <h3 className="text-xl font-display font-bold text-white mt-1.5">{currentUser.name}</h3>
                <p className="text-xs text-slate-400 font-mono flex items-center gap-1.5 mt-1">
                  <Mail className="w-3.5 h-3.5 text-slate-500" />
                  {currentUser.email}
                </p>
              </div>
            </div>

            {/* Bio Editor */}
            <div className="mt-4">
              {isEditingBio ? (
                <div className="space-y-2">
                  <textarea
                    value={editedBio}
                    onChange={(e) => setEditedBio(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-white outline-none focus:border-amber-400"
                    rows={2}
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      onClick={() => setIsEditingBio(false)}
                      className="px-3 py-1 bg-slate-900 hover:bg-slate-800 text-slate-400 rounded-lg text-xs font-mono"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleSaveBio}
                      className="px-3 py-1 bg-amber-500 hover:bg-amber-600 text-slate-950 rounded-lg text-xs font-mono font-bold"
                    >
                      Save Bio
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex justify-between items-center bg-slate-950/40 p-3.5 rounded-xl border border-slate-800/60">
                  <p className="text-xs text-slate-300 italic leading-relaxed">
                    "{currentUser.bio || 'Speaks original perspectives in Zeno\'s debate arena.'}"
                  </p>
                  <button
                    onClick={() => { setIsEditingBio(true); setEditedBio(currentUser.bio || ''); }}
                    className="text-[10px] text-amber-400 font-mono hover:underline ml-2 shrink-0 cursor-pointer"
                  >
                    Edit
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-3 gap-3 mt-4 text-center">
              <div className="bg-slate-950/80 border border-slate-900 rounded-xl p-2.5">
                <span className="text-[10px] block text-slate-500 uppercase tracking-wider">Elo Points</span>
                <strong className="text-amber-400 text-sm font-mono mt-0.5 block">{currentUser.points || 1000}</strong>
              </div>
              <div className="bg-slate-950/80 border border-slate-900 rounded-xl p-2.5">
                <span className="text-[10px] block text-slate-500 uppercase tracking-wider">Victories</span>
                <strong className="text-emerald-400 text-sm font-mono mt-0.5 block">{currentUser.wins || 0} W - {currentUser.losses || 0} L</strong>
              </div>
              <div className="bg-slate-950/80 border border-slate-900 rounded-xl p-2.5">
                <span className="text-[10px] block text-slate-500 uppercase tracking-wider">Arena Status</span>
                <strong className="text-emerald-400 text-sm tracking-tight mt-0.5 block font-mono">ACTIVE</strong>
              </div>
            </div>
          </div>

          {/* SOLE ADMIN TRANSFER OF AUTHORITY (Visible ONLY to the Single Admin) */}
          {isCurrentSoleAdmin && (
            <div className="bg-gradient-to-br from-amber-500/10 to-yellow-500/5 border border-amber-500/30 rounded-3xl p-6" id="admin-authority-manager">
              <div className="flex items-center gap-2.5 mb-3">
                <Crown className="w-5 h-5 text-amber-400" />
                <h4 className="text-white font-display font-bold text-sm uppercase tracking-wide">Sole Administrator Authority</h4>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed mb-4">
                You are currently holding the <strong>single administrator</strong> authority in Zeno's Arena. To preserve fairness, only one account can be an administrator at any time.
              </p>

              <div className="space-y-3 bg-slate-950/80 p-4 rounded-2xl border border-amber-500/20">
                <label className="text-[11px] text-slate-400 font-mono uppercase block">Transfer Administration to Another Participant</label>
                <div className="flex gap-2">
                  <select
                    value={selectedNewAdminId}
                    onChange={(e) => setSelectedNewAdminId(e.target.value)}
                    className="flex-1 bg-slate-900 border border-slate-800 rounded-xl p-2 text-xs text-white outline-none"
                  >
                    <option value="">-- Select Registered Colleague --</option>
                    {participants.filter(p => p.id !== currentUser.id).map(p => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.email}) - {p.role}
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={handleTransferAdmin}
                    disabled={isTransferringAdmin || !selectedNewAdminId}
                    className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold rounded-xl text-xs font-mono transition-all cursor-pointer disabled:opacity-50"
                  >
                    {isTransferringAdmin ? 'Transferring...' : 'Transfer Admin'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 3-Person Team Status Panel */}
          {currentUser.role === 'debater' && (
            <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-5" id="my-team-box">
              <div className="flex justify-between items-center mb-4">
                <h4 className="text-slate-200 font-display font-bold text-sm flex items-center gap-2">
                  <Shield className="w-4.5 h-4.5 text-amber-400" />
                  Your Official 3v3 Parliamentary Squad
                </h4>
                {getMyTeam() && (
                  <span className="text-[10px] font-mono font-bold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                    3/3 Roster Complete
                  </span>
                )}
              </div>

              {getMyTeam() ? (
                <div className="bg-black/40 border border-slate-800 p-4 rounded-2xl space-y-4">
                  <div className="flex justify-between items-center pb-3 border-b border-slate-800/70">
                    <div>
                      <h5 className="font-display font-black text-white text-base">{getMyTeam()?.name}</h5>
                      <span className="text-[11px] text-amber-400 font-mono font-semibold">
                        Combined Elo: {getMyTeam()?.totalPoints} pts
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-emerald-400 text-xs font-mono font-bold block">
                        {getMyTeam()?.wins}W - {getMyTeam()?.losses}L
                      </span>
                      <span className="text-[10px] text-slate-500 font-mono">
                        Winrate: {getMyTeam()?.wins && (getMyTeam()!.wins + getMyTeam()!.losses > 0) 
                          ? Math.round((getMyTeam()!.wins / (getMyTeam()!.wins + getMyTeam()!.losses)) * 100) 
                          : 0}%
                      </span>
                    </div>
                  </div>
                  
                  {/* 3 Speaker Seats */}
                  <div className="space-y-2.5">
                    <p className="text-[10px] font-mono text-slate-400 uppercase tracking-wider">
                      Parliamentary 3-Speaker Order:
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {getMyTeam()?.memberIds.map((mid, idx) => {
                        const member = participants.find(p => p.id === mid);
                        const isSelf = member?.id === currentUser.id;
                        const roleNames = ['1st Speaker (PM)', '2nd Speaker (Deputy)', '3rd Speaker (Whip)'];

                        return (
                          <div 
                            key={mid} 
                            className={`p-2.5 rounded-xl border transition-all ${
                              isSelf 
                                ? 'bg-amber-500/10 border-amber-500/40 text-white' 
                                : 'bg-slate-900 border-slate-800 text-slate-300'
                            }`}
                          >
                            <span className="text-[9px] font-mono uppercase text-slate-400 block font-bold">
                              {roleNames[idx] || `Seat ${idx + 1}`}
                            </span>
                            <strong className="text-xs truncate block mt-0.5">
                              {member?.name || 'Debater'}
                            </strong>
                            <div className="flex justify-between items-center mt-1 text-[10px] font-mono">
                              <span className="text-amber-400">{member?.points || 1000} pts</span>
                              {isSelf && <span className="text-amber-300 font-bold">(You)</span>}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Leave Team Button */}
                  <div className="pt-2 border-t border-slate-800/80 flex justify-end">
                    <button
                      onClick={handleLeaveTeam}
                      disabled={isTeamActionLoading}
                      className="px-3 py-1.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/20 rounded-xl text-xs font-mono flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
                    >
                      <UserMinus className="w-3.5 h-3.5" />
                      Leave / Re-form Team
                    </button>
                  </div>
                </div>
              ) : (
                <div className="text-center bg-black/30 border border-dashed border-slate-800 rounded-2xl p-6">
                  <div className="w-10 h-10 rounded-full bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 mx-auto mb-3">
                    <Users className="w-5 h-5" />
                  </div>
                  <h5 className="text-sm font-bold text-white mb-1">Unassigned 3v3 Parliamentary Debater</h5>
                  <p className="text-xs text-slate-400 max-w-xs mx-auto mb-4">
                    Collegiate Parliamentary matches require a registered team of exactly 3 debaters. Assemble or join your 3-person squad using the creator panel!
                  </p>
                  <div className="inline-flex items-center gap-1.5 text-xs text-amber-400 font-mono font-medium">
                    Assemble 3-Debater Squad on the right
                    <ChevronRight className="w-3.5 h-3.5" />
                  </div>
                </div>
              )}
            </div>
          )}

        </div>

        {/* RIGHT: Firebase Auth Card & Team Creator */}
        <div className="space-y-6">
          
          {/* FIREBASE AUTHENTICATION SUITE */}
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl relative" id="firebase-auth-suite">
            <div className="flex items-center justify-between mb-4">
              <h4 className="text-white font-display font-bold text-sm uppercase tracking-wide flex items-center gap-2">
                <Lock className="w-4 h-4 text-amber-400" />
                Firebase Account Management
              </h4>
              <span className="text-[10px] font-mono text-slate-400 bg-slate-950 px-2.5 py-1 rounded-lg border border-slate-800">
                Auth & Storage
              </span>
            </div>

            {/* Auth Tab Switcher */}
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-950 rounded-2xl border border-slate-850 mb-5 text-xs font-mono font-bold">
              <button
                type="button"
                onClick={() => { setAuthTab('signin'); setAuthError(''); }}
                className={`py-2 rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  authTab === 'signin' ? 'bg-amber-500 text-slate-950 shadow' : 'text-slate-400 hover:text-white'
                }`}
              >
                <LogIn className="w-3.5 h-3.5" />
                Sign In
              </button>
              <button
                type="button"
                onClick={() => { setAuthTab('signup'); setAuthError(''); }}
                className={`py-2 rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  authTab === 'signup' ? 'bg-amber-500 text-slate-950 shadow' : 'text-slate-400 hover:text-white'
                }`}
              >
                <PlusCircle className="w-3.5 h-3.5" />
                Create Account
              </button>
            </div>

            {/* Error Banner */}
            {authError && (
              <div className="bg-rose-500/10 border border-rose-500/30 text-rose-400 p-3 rounded-xl text-xs mb-4 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{authError}</span>
              </div>
            )}

            {/* Google One-Click Login */}
            <div className="space-y-3 mb-5">
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={authLoading}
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

            {/* Email Forms */}
            {authTab === 'signin' && (
              <form onSubmit={handleSignIn} className="space-y-4">
                <div>
                  <label className="text-xs text-slate-400 block mb-1 font-mono uppercase">Email Address</label>
                  <input
                    type="email"
                    required
                    value={authEmail}
                    onChange={(e) => setAuthEmail(e.target.value)}
                    placeholder="speaker@academy.edu"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-slate-200 focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="text-xs text-slate-400 font-mono uppercase">Password</label>
                    <button
                      type="button"
                      onClick={() => setAuthTab('forgot')}
                      className="text-[10px] text-amber-400 hover:underline font-mono cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <input
                    type="password"
                    required
                    value={authPassword}
                    onChange={(e) => setAuthPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-slate-200 focus:outline-none focus:border-amber-400"
                  />
                </div>

                <button
                  type="submit"
                  disabled={authLoading}
                  className="w-full py-2.5 bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-600 hover:to-yellow-600 text-slate-950 font-bold rounded-xl text-xs transition-all shadow-md cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {authLoading && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  Sign In to Arena
                </button>
              </form>
            )}

            {authTab === 'signup' && (
              <form onSubmit={handleSignUp} className="space-y-4">
                <div>
                  <label className="text-xs text-slate-400 block mb-1 font-mono uppercase">Full Name</label>
                  <input
                    type="text"
                    required
                    value={authName}
                    onChange={(e) => setAuthName(e.target.value)}
                    placeholder="e.g. Cleanthes of Orator"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-slate-200 focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-slate-400 block mb-1 font-mono uppercase">Main Passion</label>
                    <select
                      value={authCategory}
                      onChange={(e) => setAuthCategory(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-slate-200 outline-none"
                    >
                      <option value="collegiate_debate">3v3 Parliamentary</option>
                      <option value="public_speaking">Persuasive Oratory</option>
                      <option value="poetry_slam">Poetry Slam</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-xs text-slate-400 block mb-1 font-mono uppercase">System Role</label>
                    <select
                      value={authRole}
                      onChange={(e) => setAuthRole(e.target.value as Role)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-slate-200 outline-none"
                    >
                      <option value="debater">Debater (3v3)</option>
                      <option value="speaker">Solo Orator</option>
                      <option value="poet">Slam Poet</option>
                      <option value="judge">Official Judge</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="text-xs text-slate-400 block mb-1 font-mono uppercase">Email Address</label>
                  <input
                    type="email"
                    required
                    value={authEmail}
                    onChange={(e) => setAuthEmail(e.target.value)}
                    placeholder="cleanthes@civic.edu"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-slate-200 focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div>
                  <label className="text-xs text-slate-400 block mb-1 font-mono uppercase">Password (min 6 chars)</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={authPassword}
                    onChange={(e) => setAuthPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-slate-200 focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl p-3 text-[11px] text-amber-300 flex items-start gap-2">
                  <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    <strong>Single Admin Policy:</strong> Only 1 system administrator exists platform-wide.
                  </span>
                </div>

                <button
                  type="submit"
                  disabled={authLoading}
                  className="w-full py-2.5 bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-600 hover:to-yellow-600 text-slate-950 font-bold rounded-xl text-xs transition-all shadow-md cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {authLoading && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  Register & Create Account
                </button>
              </form>
            )}

            {authTab === 'forgot' && (
              <form onSubmit={handleForgotPassword} className="space-y-4">
                <div>
                  <label className="text-xs text-slate-400 block mb-1 font-mono uppercase">Registered Email Address</label>
                  <input
                    type="email"
                    required
                    value={authEmail}
                    onChange={(e) => setAuthEmail(e.target.value)}
                    placeholder="speaker@academy.edu"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-slate-200 focus:outline-none focus:border-amber-400"
                  />
                </div>

                <button
                  type="submit"
                  disabled={authLoading}
                  className="w-full py-2.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold rounded-xl text-xs transition-all cursor-pointer flex items-center justify-center gap-2"
                >
                  {authLoading && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  Send Reset Link
                </button>

                <div className="text-center mt-2">
                  <button
                    type="button"
                    onClick={() => setAuthTab('signin')}
                    className="text-xs text-amber-400 hover:underline font-mono cursor-pointer"
                  >
                    ← Back to Sign In
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* 3-Person Team Creator block */}
          {currentUser.role === 'debater' && !currentUser.teamId && (
            <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl space-y-4" id="form-three-pax-team">
              <div className="flex items-center justify-between">
                <h4 className="text-white font-display font-bold flex items-center gap-2 text-sm uppercase tracking-wide">
                  <Shield className="w-4.5 h-4.5 text-amber-400" />
                  3v3 Parliamentary Squad Hub
                </h4>
                <span className="text-[10px] font-mono text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/20">
                  Required 3 Pax
                </span>
              </div>

              {/* Mode Selector Tabs */}
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-950 rounded-2xl border border-slate-800 text-[11px] font-mono font-bold">
                <button
                  type="button"
                  onClick={() => setTeamFormationTab('create')}
                  className={`py-2 rounded-xl transition-all flex items-center justify-center gap-1 cursor-pointer ${
                    teamFormationTab === 'create' ? 'bg-amber-500 text-slate-950 shadow' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <PlusCircle className="w-3 h-3" />
                  Custom Form
                </button>
                <button
                  type="button"
                  onClick={() => setTeamFormationTab('automatch')}
                  className={`py-2 rounded-xl transition-all flex items-center justify-center gap-1 cursor-pointer ${
                    teamFormationTab === 'automatch' ? 'bg-amber-500 text-slate-950 shadow' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Wand2 className="w-3 h-3" />
                  Smart Match
                </button>
                <button
                  type="button"
                  onClick={() => setTeamFormationTab('join')}
                  className={`py-2 rounded-xl transition-all flex items-center justify-center gap-1 cursor-pointer ${
                    teamFormationTab === 'join' ? 'bg-amber-500 text-slate-950 shadow' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Users className="w-3 h-3" />
                  Join ({openTeams.length})
                </button>
              </div>

              {/* TAB 1: CUSTOM 3-PERSON TEAM ASSEMBLY */}
              {teamFormationTab === 'create' && (
                <form onSubmit={handleCreateTeam} className="space-y-4">
                  <div>
                    <label className="text-xs text-slate-400 block mb-1 font-mono uppercase">Team / Club Name</label>
                    <input
                      type="text"
                      required
                      value={newTeamName}
                      onChange={(e) => setNewTeamName(e.target.value)}
                      placeholder="e.g. Cambridge Union Alpha"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-slate-200 focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  {/* Seat 1: Leader (Self) */}
                  <div className="bg-slate-950/80 border border-slate-800 p-2.5 rounded-xl">
                    <span className="text-[10px] font-mono text-amber-400 font-bold uppercase block">
                      Seat 1: 1st Speaker / Prime Minister (Leader)
                    </span>
                    <div className="text-xs text-slate-200 mt-0.5 flex items-center gap-1.5 font-medium">
                      <span>👤 {currentUser.name}</span>
                      <span className="text-slate-500 font-mono text-[10px]">({currentUser.points || 1000} pts - Active User)</span>
                    </div>
                  </div>

                  {/* Seat 2: Deputy */}
                  <div>
                    <label className="text-xs text-slate-400 block mb-1 font-mono uppercase">
                      Seat 2: Deputy Speaker (Colleague 2)
                    </label>
                    <select
                      required
                      value={selectedTeammate1}
                      onChange={(e) => setSelectedTeammate1(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-slate-100 outline-none focus:border-amber-400"
                    >
                      <option value="">-- Choose unassigned debater --</option>
                      {eligibleTeammates.map(p => (
                        <option key={p.id} value={p.id} disabled={p.id === selectedTeammate2}>
                          {p.name} ({p.points} pts - {p.category.split('_').join(' ')})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Seat 3: Whip */}
                  <div>
                    <label className="text-xs text-slate-400 block mb-1 font-mono uppercase">
                      Seat 3: Government/Opp Whip (Colleague 3)
                    </label>
                    <select
                      required
                      value={selectedTeammate2}
                      onChange={(e) => setSelectedTeammate2(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-slate-100 outline-none focus:border-amber-400"
                    >
                      <option value="">-- Choose unassigned debater --</option>
                      {eligibleTeammates.map(p => (
                        <option key={p.id} value={p.id} disabled={p.id === selectedTeammate1}>
                          {p.name} ({p.points} pts - {p.category.split('_').join(' ')})
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="submit"
                    disabled={isTeamActionLoading || !newTeamName || !selectedTeammate1 || !selectedTeammate2}
                    className="w-full py-2.5 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-slate-950 font-bold rounded-xl transition-all shadow-md text-xs cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    {isTeamActionLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Shield className="w-3.5 h-3.5" />}
                    Assemble Team of Three (3 Pax)
                  </button>
                </form>
              )}

              {/* TAB 2: SMART AUTO-MATCH */}
              {teamFormationTab === 'automatch' && (
                <div className="bg-slate-950/80 border border-amber-500/20 rounded-2xl p-5 text-center space-y-4">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-amber-400 to-yellow-500 text-slate-950 flex items-center justify-center mx-auto shadow-lg shadow-amber-500/20 font-black">
                    <Wand2 className="w-6 h-6" />
                  </div>
                  <div>
                    <h5 className="text-white font-display font-bold text-sm">Instant 3v3 Auto-Match</h5>
                    <p className="text-xs text-slate-400 mt-1 max-w-xs mx-auto">
                      Automatically pairs you with 2 unassigned parliamentary debaters to immediately form a tournament-ready 3-person team.
                    </p>
                  </div>

                  <div className="bg-slate-900 border border-slate-800 p-3 rounded-xl text-left text-xs font-mono space-y-1">
                    <div className="text-slate-400">Available debaters in pool: <strong className="text-amber-400">{eligibleTeammates.length}</strong></div>
                    <div className="text-slate-500 text-[11px]">If pool has fewer than 2 open speakers, high-ranking academy sparring partners will be assigned.</div>
                  </div>

                  <button
                    type="button"
                    onClick={handleSmartAutoMatch}
                    disabled={isTeamActionLoading}
                    className="w-full py-2.5 bg-gradient-to-r from-amber-400 to-yellow-500 hover:from-amber-500 hover:to-yellow-600 text-slate-950 font-bold rounded-xl text-xs transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {isTeamActionLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                    ⚡ Auto-Assemble My 3-Person Team
                  </button>
                </div>
              )}

              {/* TAB 3: JOIN EXISTING OPEN TEAM */}
              {teamFormationTab === 'join' && (
                <div className="space-y-4">
                  {openTeams.length > 0 ? (
                    <div className="space-y-3">
                      <label className="text-xs text-slate-400 block font-mono uppercase">
                        Select an Open Team Needing a 3rd Speaker
                      </label>
                      <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                        {openTeams.map(t => {
                          const isSelected = selectedJoinTeamId === t.id;
                          return (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => setSelectedJoinTeamId(t.id)}
                              className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between ${
                                isSelected 
                                  ? 'bg-amber-500/10 border-amber-500/50 text-white' 
                                  : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                              }`}
                            >
                              <div>
                                <strong className="text-xs block font-display">{t.name}</strong>
                                <span className="text-[10px] text-slate-400 font-mono">
                                  Current: {t.memberIds.length}/3 debaters ({t.totalPoints} pts)
                                </span>
                              </div>
                              <span className="text-xs font-mono font-bold text-amber-400">
                                {3 - t.memberIds.length} slot open
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      <button
                        type="button"
                        onClick={handleJoinTeam}
                        disabled={isTeamActionLoading || !selectedJoinTeamId}
                        className="w-full py-2.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold rounded-xl text-xs transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                      >
                        {isTeamActionLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Users className="w-3.5 h-3.5" />}
                        Join Selected Team as 3rd Speaker
                      </button>
                    </div>
                  ) : (
                    <div className="text-center bg-slate-950 border border-slate-800 rounded-2xl p-6 text-xs text-slate-400">
                      <p className="mb-3">No teams currently have open seats (all active squads have 3/3 debaters).</p>
                      <button
                        type="button"
                        onClick={() => setTeamFormationTab('create')}
                        className="px-3 py-1.5 bg-slate-900 border border-amber-500/30 text-amber-400 rounded-xl text-xs font-mono cursor-pointer hover:bg-slate-850"
                      >
                        Create a New Team of 3 instead →
                      </button>
                    </div>
                  )}
                </div>
              )}

            </div>
          )}

        </div>

      </div>

    </div>
  );
}
