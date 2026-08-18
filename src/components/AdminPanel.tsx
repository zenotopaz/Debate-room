import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Lock, KeyRound, Shield, RefreshCw, Scale, Plus, 
  Trash2, Edit3, CheckCircle2, UserCog, Trophy, 
  Gavel, Users, Sparkles, Check, AlertCircle, Award, 
  Flame, Radio, ArrowRight, CornerDownRight, FileText,
  Server, Wifi, Terminal, Activity
} from 'lucide-react';
import { Participant, Team, Match, MatchScore, CategoryKey, DEBATE_CATEGORIES } from '../types';
import { INITIAL_PARTICIPANTS, INITIAL_TEAMS, INITIAL_MATCH } from '../defaultData';
import { testExpressTurnConnectivity, TurnDiagnosticResult, DEFAULT_EXPRESS_TURN_CONFIG } from '../utils/webrtcService';

interface AdminPanelProps {
  participants: Participant[];
  teams: Team[];
  matches: Match[];
  activeMatch: Match;
  onSetDatabase: (participants: Participant[], teams: Team[], matches: Match[], activeMatch: Match) => void;
  onAddMatch: (match: Match) => void;
  onSelectActiveMatch: (match: Match) => void;
  onToast: (msg: string, type: 'success' | 'info' | 'error') => void;
  judgePassword?: string;
  onSetJudgePassword?: (pwd: string) => void;
  onUpdateParticipant?: (participant: Participant) => void;
  onDeleteParticipant?: (participantId: string) => void;
  onUpdateTeam?: (team: Team) => void;
  onDeleteTeam?: (teamId: string) => void;
  onUpdateMatch?: (match: Match) => void;
  onDeleteMatch?: (matchId: string) => void;
}

const RESOLUTION_SUGGESTIONS = [
  "This House believes that an arrow in flight is at any given moment at rest.",
  "This House would strictly ban deepfake speech cloning in political primaries.",
  "This House believes that formal logic alone is insufficient to govern human ethics.",
  "This House would grant philosophical AI models observer status in parliamentary debates.",
  "This House believes street debate produces more resilient thinkers than elite academies."
];

export default function AdminPanel({
  participants,
  teams,
  matches,
  activeMatch,
  onSetDatabase,
  onAddMatch,
  onSelectActiveMatch,
  onToast,
  judgePassword = 'gavel99',
  onSetJudgePassword,
  onUpdateParticipant,
  onDeleteParticipant,
  onUpdateTeam,
  onDeleteTeam,
  onUpdateMatch,
  onDeleteMatch
}: AdminPanelProps) {
  // Passcode security state
  const [isAuthenticated, setIsAuthenticated] = useState(() => {
    return sessionStorage.getItem('zeno_admin_unlocked') === 'true';
  });
  const [passcode, setPasscode] = useState('');
  const [isPasscodeError, setIsPasscodeError] = useState(false);

  // Active Admin Sub-tab
  const [adminTab, setAdminTab] = useState<'judges' | 'results' | 'leaderboard' | 'duel_creator' | 'system'>('judges');

  // ===================== 1. JUDGES MANAGEMENT STATE =====================
  const [showAddJudgeModal, setShowAddJudgeModal] = useState(false);
  const [newJudgeName, setNewJudgeName] = useState('');
  const [newJudgeEmail, setNewJudgeEmail] = useState('');
  const [newJudgeBio, setNewJudgeBio] = useState('');
  const [newJudgeCategory, setNewJudgeCategory] = useState<CategoryKey>('collegiate_debate');
  const [newJudgeAvatar, setNewJudgeAvatar] = useState('from-amber-400 to-orange-500');

  // Editing existing judge
  const [editingJudge, setEditingJudge] = useState<Participant | null>(null);

  // Promote debater to judge picker
  const [selectedDebaterToPromote, setSelectedDebaterToPromote] = useState('');

  // ===================== 2. COMPETITION RESULTS STATE =====================
  const [editingMatchId, setEditingMatchId] = useState<string | null>(null);
  const [matchWinner, setMatchWinner] = useState<'proposition' | 'opposition' | 'tie' | 'pending'>('pending');
  const [matchPropScore, setMatchPropScore] = useState<number>(0);
  const [matchOppScore, setMatchOppScore] = useState<number>(0);
  const [matchVerdict, setMatchVerdict] = useState('');
  const [matchStatus, setMatchStatus] = useState<Match['status']>('completed');

  // ===================== 3. LEADERBOARD OVERRIDE STATE =====================
  const [editingDebater, setEditingDebater] = useState<Participant | null>(null);
  const [editingTeam, setEditingTeam] = useState<Team | null>(null);
  const [leaderboardSearch, setLeaderboardSearch] = useState('');

  // ===================== 4. MATCH DUEL CREATION FORM =====================
  const [matchTitle, setMatchTitle] = useState('');
  const [matchCategory, setMatchCategory] = useState<CategoryKey>('collegiate_debate');
  const [propTeamId, setPropTeamId] = useState(teams[0]?.id || '');
  const [oppTeamId, setOppTeamId] = useState(teams[1]?.id || '');

  // ===================== 5. WEBRTC TURN TEST STATE =====================
  const [isTestingTurn, setIsTestingTurn] = useState(false);
  const [turnTestResult, setTurnTestResult] = useState<TurnDiagnosticResult | null>(null);

  // ------------------- PASSCODE HANDLERS -------------------
  const handlePasscodeSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (passcode === '123456' || passcode === 'admin123') {
      setIsAuthenticated(true);
      sessionStorage.setItem('zeno_admin_unlocked', 'true');
      onToast('Access Granted. Welcome, Tournament Director.', 'success');
      setIsPasscodeError(false);
    } else {
      setIsPasscodeError(true);
      setPasscode('');
      onToast('Invalid Administrative Passcode. Clearance Denied.', 'error');
    }
  };

  const handleKeyPress = (num: string) => {
    setIsPasscodeError(false);
    if (passcode.length < 8) {
      const newCode = passcode + num;
      setPasscode(newCode);
      if (newCode === '123456' || newCode === 'admin123') {
        setIsAuthenticated(true);
        sessionStorage.setItem('zeno_admin_unlocked', 'true');
        onToast('Access Granted. Welcome, Tournament Director.', 'success');
        setIsPasscodeError(false);
        setPasscode('');
      }
    }
  };

  // ------------------- 1. JUDGES MANAGEMENT LOGIC -------------------
  const handleCreateJudge = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newJudgeName.trim()) return;

    const newJudge: Participant = {
      id: `judge-${Date.now()}`,
      name: newJudgeName.trim(),
      email: newJudgeEmail.trim() || `judge.${Date.now()}@zenodebate.org`,
      role: 'judge',
      points: 500,
      bio: newJudgeBio.trim() || 'Official Judicial Board Member & Evaluator.',
      category: newJudgeCategory,
      avatarColor: newJudgeAvatar
    };

    const updatedParticipants = [newJudge, ...participants];
    onSetDatabase(updatedParticipants, teams, matches, activeMatch);
    setShowAddJudgeModal(false);
    setNewJudgeName('');
    setNewJudgeEmail('');
    setNewJudgeBio('');
    onToast(`Judge "${newJudge.name}" added to the official judicial board!`, 'success');
  };

  const handleSaveEditJudge = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingJudge) return;

    const updated = participants.map(p => p.id === editingJudge.id ? editingJudge : p);
    onSetDatabase(updated, teams, matches, activeMatch);
    setEditingJudge(null);
    onToast(`Judge profile for "${editingJudge.name}" successfully updated.`, 'success');
  };

  const handleDemoteJudge = (judgeId: string) => {
    const judge = participants.find(p => p.id === judgeId);
    const updated = participants.map(p => {
      if (p.id === judgeId) {
        return {
          ...p,
          role: 'debater' as const,
          bio: `${p.bio ? p.bio + ' ' : ''}(Reassigned to Debater status)`
        };
      }
      return p;
    });
    onSetDatabase(updated, teams, matches, activeMatch);
    onToast(`Judge "${judge?.name}" reassigned to Debater roster.`, 'info');
  };

  const handleDeleteJudge = (judgeId: string) => {
    const judge = participants.find(p => p.id === judgeId);
    const updated = participants.filter(p => p.id !== judgeId);
    onSetDatabase(updated, teams, matches, activeMatch);
    onToast(`Judge "${judge?.name}" removed from the system.`, 'info');
  };

  const handlePromoteDebater = () => {
    if (!selectedDebaterToPromote) return;
    const target = participants.find(p => p.id === selectedDebaterToPromote);
    if (!target) return;

    const updated = participants.map(p => {
      if (p.id === selectedDebaterToPromote) {
        return {
          ...p,
          role: 'judge' as const,
          bio: `${p.bio ? p.bio + ' ' : ''}Promoted to Official Judicial Board.`
        };
      }
      return p;
    });

    onSetDatabase(updated, teams, matches, activeMatch);
    setSelectedDebaterToPromote('');
    onToast(`Debater "${target.name}" promoted to Official Judge!`, 'success');
  };

  // ------------------- 2. COMPETITION RESULTS LOGIC -------------------
  const handleOpenEditMatch = (m: Match) => {
    setEditingMatchId(m.id);
    setMatchWinner(m.winner || 'pending');
    setMatchPropScore(m.propTotalScore || 0);
    setMatchOppScore(m.oppTotalScore || 0);
    setMatchVerdict(m.officialVerdict || '');
    setMatchStatus(m.status);
  };

  const handleSaveMatchResult = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMatchId) return;

    const targetMatch = matches.find(m => m.id === editingMatchId);
    if (!targetMatch) return;

    const updatedMatch: Match = {
      ...targetMatch,
      status: matchStatus,
      winner: matchWinner,
      propTotalScore: Number(matchPropScore),
      oppTotalScore: Number(matchOppScore),
      officialVerdict: matchVerdict.trim(),
      completedAt: matchStatus === 'completed' ? (targetMatch.completedAt || new Date().toISOString()) : undefined
    };

    const updatedMatches = matches.map(m => m.id === editingMatchId ? updatedMatch : m);
    const updatedActiveMatch = activeMatch.id === editingMatchId ? updatedMatch : activeMatch;

    onSetDatabase(participants, teams, updatedMatches, updatedActiveMatch);
    setEditingMatchId(null);
    onToast(`Competition result for "${targetMatch.title}" successfully updated!`, 'success');
  };

  // Sync Match Outcome to Leaderboard (Wins, Losses, Team Points)
  const handleApplyMatchToLeaderboard = (match: Match) => {
    if (!match.winner || match.winner === 'pending') {
      onToast('Please declare a definitive winner (Proposition or Opposition) first.', 'error');
      return;
    }

    const propTeam = teams.find(t => t.id === match.teamPropId);
    const oppTeam = teams.find(t => t.id === match.teamOppId);

    if (!propTeam || !oppTeam) {
      onToast('Teams associated with this match could not be found.', 'error');
      return;
    }

    const isPropWin = match.winner === 'proposition';
    const isOppWin = match.winner === 'opposition';

    const propPointsGain = match.propTotalScore || 100;
    const oppPointsGain = match.oppTotalScore || 80;

    // 1. Update Teams
    const updatedTeams = teams.map(t => {
      if (t.id === propTeam.id) {
        return {
          ...t,
          wins: t.wins + (isPropWin ? 1 : 0),
          losses: t.losses + (isPropWin ? 0 : 1),
          totalPoints: t.totalPoints + propPointsGain
        };
      }
      if (t.id === oppTeam.id) {
        return {
          ...t,
          wins: t.wins + (isOppWin ? 1 : 0),
          losses: t.losses + (isOppWin ? 0 : 1),
          totalPoints: t.totalPoints + oppPointsGain
        };
      }
      return t;
    });

    // 2. Update Participants on both teams
    const updatedParticipants = participants.map(p => {
      if (propTeam.memberIds.includes(p.id)) {
        return {
          ...p,
          wins: (p.wins || 0) + (isPropWin ? 1 : 0),
          losses: (p.losses || 0) + (isPropWin ? 0 : 1),
          points: p.points + Math.round(propPointsGain / 3)
        };
      }
      if (oppTeam.memberIds.includes(p.id)) {
        return {
          ...p,
          wins: (p.wins || 0) + (isOppWin ? 1 : 0),
          losses: (p.losses || 0) + (isOppWin ? 0 : 1),
          points: p.points + Math.round(oppPointsGain / 3)
        };
      }
      return p;
    });

    onSetDatabase(updatedParticipants, updatedTeams, matches, activeMatch);
    onToast(`Leaderboard officially synced with match verdict! Team standings & points updated.`, 'success');
  };

  const handleDeleteMatchItem = (matchId: string) => {
    if (matches.length <= 1) {
      onToast('Cannot delete the last remaining match in the tournament.', 'error');
      return;
    }
    const updatedMatches = matches.filter(m => m.id !== matchId);
    const newActive = activeMatch.id === matchId ? updatedMatches[0] : activeMatch;
    onSetDatabase(participants, teams, updatedMatches, newActive);
    onToast('Match record deleted from competition ledger.', 'info');
  };

  // ------------------- 3. LEADERBOARD OVERRIDES LOGIC -------------------
  const handleQuickAdjustPoints = (participantId: string, delta: number) => {
    const updated = participants.map(p => {
      if (p.id === participantId) {
        const newPts = Math.max(0, p.points + delta);
        return { ...p, points: newPts };
      }
      return p;
    });
    onSetDatabase(updated, teams, matches, activeMatch);
    onToast(`Adjusted points (${delta > 0 ? `+${delta}` : delta}) for debater.`, 'success');
  };

  const handleQuickAdjustWins = (participantId: string, winDelta: number, lossDelta: number) => {
    const updated = participants.map(p => {
      if (p.id === participantId) {
        return {
          ...p,
          wins: Math.max(0, (p.wins || 0) + winDelta),
          losses: Math.max(0, (p.losses || 0) + lossDelta)
        };
      }
      return p;
    });
    onSetDatabase(updated, teams, matches, activeMatch);
    onToast(`Updated win/loss record for debater.`, 'success');
  };

  const handleSaveEditDebater = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDebater) return;

    const updated = participants.map(p => p.id === editingDebater.id ? editingDebater : p);
    onSetDatabase(updated, teams, matches, activeMatch);
    setEditingDebater(null);
    onToast(`Leaderboard debater record "${editingDebater.name}" updated!`, 'success');
  };

  const handleSaveEditTeam = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTeam) return;

    const updatedTeams = teams.map(t => t.id === editingTeam.id ? editingTeam : t);
    onSetDatabase(participants, updatedTeams, matches, activeMatch);
    setEditingTeam(null);
    onToast(`Leaderboard team "${editingTeam.name}" updated!`, 'success');
  };

  const handleQuickAdjustTeam = (teamId: string, pointDelta: number, winDelta: number, lossDelta: number) => {
    const updatedTeams = teams.map(t => {
      if (t.id === teamId) {
        return {
          ...t,
          totalPoints: Math.max(0, t.totalPoints + pointDelta),
          wins: Math.max(0, t.wins + winDelta),
          losses: Math.max(0, t.losses + lossDelta)
        };
      }
      return t;
    });
    onSetDatabase(participants, updatedTeams, matches, activeMatch);
    onToast(`Team standings modified directly on leaderboard.`, 'success');
  };

  // ------------------- 4. DUEL CREATOR LOGIC -------------------
  const handleCreateMatch = (e: React.FormEvent) => {
    e.preventDefault();

    if (!matchTitle.trim()) {
      onToast('Please enter a valid debate title / motion statement.', 'error');
      return;
    }

    if (propTeamId === oppTeamId) {
      onToast('Proposition and Opposition teams cannot be the same.', 'error');
      return;
    }

    const propT = teams.find(t => t.id === propTeamId);
    const oppT = teams.find(t => t.id === oppTeamId);

    if (!propT || !oppT) {
      onToast('Selected debate teams could not be found.', 'error');
      return;
    }

    const pMembers = propT.memberIds.map(mid => participants.find(p => p.id === mid)).filter(Boolean) as Participant[];
    const oMembers = oppT.memberIds.map(mid => participants.find(p => p.id === mid)).filter(Boolean) as Participant[];

    const seq: Match['speakerSequence'] = [
      { id: pMembers[0]?.id || 'p1', name: pMembers[0]?.name || 'Prop 1', teamSide: 'proposition', position: '1st Speaker', completed: false },
      { id: oMembers[0]?.id || 'p4', name: oMembers[0]?.name || 'Opp 1', teamSide: 'opposition', position: '1st Speaker', completed: false },
      { id: pMembers[1]?.id || 'p2', name: pMembers[1]?.name || 'Prop 2', teamSide: 'proposition', position: '2nd Speaker', completed: false },
      { id: oMembers[1]?.id || 'p5', name: oMembers[1]?.name || 'Opp 2', teamSide: 'opposition', position: '2nd Speaker', completed: false },
      { id: pMembers[2]?.id || 'p3', name: pMembers[2]?.name || 'Prop 3', teamSide: 'proposition', position: '3rd Speaker', completed: false },
      { id: oMembers[2]?.id || 'p6', name: oMembers[2]?.name || 'Opp 3', teamSide: 'opposition', position: '3rd Speaker', completed: false }
    ];

    const newMatch: Match = {
      id: `match-${Date.now()}`,
      title: matchTitle.trim(),
      category: matchCategory,
      status: 'idle',
      teamPropId: propTeamId,
      teamOppId: oppTeamId,
      speakerSequence: seq,
      currentSpeechIndex: 0,
      isTimerRunning: false,
      timeRemaining: DEBATE_CATEGORIES[matchCategory].speechDurationSeconds,
      scores: [],
      speeches: []
    };

    onAddMatch(newMatch);
    onSelectActiveMatch(newMatch);
    setMatchTitle('');
    onToast(`Match "${newMatch.title}" launched and deployed to live arena!`, 'success');
  };

  // ------------------- 5. SYSTEM RESET -------------------
  const handleResetTournament = () => {
    if (window.confirm("WARNING: This will reset all participants, teams, scores, and active matches back to classical default settings. Proceed?")) {
      onSetDatabase(
        [...INITIAL_PARTICIPANTS],
        [...INITIAL_TEAMS],
        [{ ...INITIAL_MATCH }],
        { ...INITIAL_MATCH }
      );
      onToast('System restored to default classical tournament configuration.', 'success');
    }
  };

  // ===================== LOCK SCREEN =====================
  if (!isAuthenticated) {
    return (
      <div className="max-w-md mx-auto my-12 bg-slate-900 border border-slate-800 rounded-3xl p-8 shadow-2xl relative overflow-hidden" id="admin-lockout-pane">
        <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-amber-500 via-rose-500 to-amber-500" />
        
        <div className="text-center space-y-4">
          <div className="mx-auto w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-500">
            <Lock className="w-8 h-8" />
          </div>
          
          <div>
            <h2 className="text-lg font-display font-black text-white tracking-wide uppercase">Admin Sanctum Portal</h2>
            <p className="text-xs text-slate-400 mt-1">Full tournament director clearance: update judges, edit competition results, and adjust leaderboard rankings.</p>
          </div>
        </div>

        <form onSubmit={handlePasscodeSubmit} className="mt-8 space-y-6">
          <div className="flex justify-center gap-3 py-2">
            {[...Array(6)].map((_, i) => {
              const active = passcode.length > i;
              return (
                <div
                  key={i}
                  className={`w-3.5 h-3.5 rounded-full border transition-all duration-150 ${
                    isPasscodeError 
                      ? 'bg-rose-500 border-rose-400 animate-bounce' 
                      : active 
                        ? 'bg-amber-400 border-amber-300 scale-110 shadow-lg shadow-amber-400/30' 
                        : 'bg-slate-950 border-slate-800'
                  }`}
                />
              );
            })}
          </div>

          <div className="relative">
            <input
              type="password"
              readOnly
              value={passcode}
              placeholder="ENTER ADMINISTRATIVE CODE"
              className="w-full text-center tracking-widest bg-slate-950 border border-slate-800 rounded-2xl p-4 text-sm font-mono text-amber-400 font-bold placeholder:text-slate-700 focus:outline-none"
            />
            <div className="absolute inset-y-0 right-4 flex items-center text-slate-600">
              <KeyRound className="w-4 h-4" />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 max-w-[280px] mx-auto">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((num) => (
              <button
                key={num}
                type="button"
                onClick={() => handleKeyPress(num)}
                className="h-14 font-display font-semibold text-lg text-slate-100 bg-slate-950/60 hover:bg-slate-800/80 active:bg-amber-500 active:text-slate-950 border border-slate-800 rounded-xl transition-all cursor-pointer flex items-center justify-center"
              >
                {num}
              </button>
            ))}
            
            <button
              type="button"
              onClick={() => { setIsPasscodeError(false); setPasscode(''); }}
              className="h-14 font-mono text-xs text-rose-400 hover:text-rose-300 bg-rose-500/5 hover:bg-rose-500/10 active:bg-rose-500 active:text-slate-950 border border-rose-500/15 rounded-xl transition-all cursor-pointer flex items-center justify-center"
            >
              Reset
            </button>
            <button
              type="button"
              onClick={() => handleKeyPress('0')}
              className="h-14 font-display font-semibold text-lg text-slate-100 bg-slate-950/60 hover:bg-slate-800/80 active:bg-amber-500 active:text-slate-950 border border-slate-800 rounded-xl transition-all cursor-pointer flex items-center justify-center"
            >
              0
            </button>
            <button
              type="button"
              onClick={() => { setIsPasscodeError(false); setPasscode(prev => prev.slice(0, -1)); }}
              className="h-14 font-mono text-xs text-slate-400 hover:text-white bg-slate-950/60 hover:bg-slate-800/80 active:bg-slate-100 active:text-slate-950 border border-slate-800 rounded-xl transition-all cursor-pointer flex items-center justify-center"
            >
              Del
            </button>
          </div>

          <button
            type="submit"
            className="w-full py-3.5 bg-gradient-to-r from-amber-500 to-orange-400 hover:from-amber-600 hover:to-orange-500 text-slate-950 font-bold text-xs uppercase tracking-wider rounded-2xl transition-all shadow-lg active:scale-[0.98] cursor-pointer"
          >
            Authorize Entry
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-slate-800 text-center">
          <p className="text-[10px] text-slate-500 font-mono">
            ADMIN CLEARANCE PIN: 6-DIGITS • HINT: 123456
          </p>
        </div>
      </div>
    );
  }

  // Filtered participants
  const judgesList = participants.filter(p => p.role === 'judge');
  const debatersList = participants.filter(p => p.role === 'debater');

  const filteredDebaters = debatersList.filter(d => 
    d.name.toLowerCase().includes(leaderboardSearch.toLowerCase()) ||
    (d.category && d.category.toLowerCase().includes(leaderboardSearch.toLowerCase()))
  );

  return (
    <div className="space-y-8" id="admin-sanctum-deck">
      
      {/* UPPER ADMIN HEADER & SUB-NAVIGATION */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl relative overflow-hidden">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 pb-5 border-b border-slate-800">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 bg-amber-500/10 text-amber-400 border border-amber-500/20 text-[10px] font-mono font-bold rounded uppercase">
                Director Authority
              </span>
              <span className="text-xs text-slate-500 font-mono">Zeno League Control Center</span>
            </div>
            <h2 className="text-2xl font-display font-black text-white mt-1">Admin Command & Override Hub</h2>
          </div>

          {/* Quick Stats Summary */}
          <div className="flex items-center gap-4 text-xs font-mono">
            <div className="bg-slate-950 px-3 py-2 rounded-xl border border-slate-800">
              <span className="text-slate-500 block text-[10px]">JUDGES BOARD</span>
              <span className="text-amber-400 font-bold">{judgesList.length} Presiding</span>
            </div>
            <div className="bg-slate-950 px-3 py-2 rounded-xl border border-slate-800">
              <span className="text-slate-500 block text-[10px]">COMPETITIONS</span>
              <span className="text-emerald-400 font-bold">{matches.length} Matches</span>
            </div>
            <div className="bg-slate-950 px-3 py-2 rounded-xl border border-slate-800">
              <span className="text-slate-500 block text-[10px]">DEBATERS</span>
              <span className="text-white font-bold">{debatersList.length} Enrolled</span>
            </div>
          </div>
        </div>

        {/* SUB-TABS SELECTOR */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 mt-5" id="admin-sub-tabs">
          <button
            onClick={() => setAdminTab('judges')}
            className={`py-2.5 px-3 rounded-xl text-xs font-display font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
              adminTab === 'judges' 
                ? 'bg-amber-500 text-slate-950 shadow-md font-bold' 
                : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-850'
            }`}
          >
            <Gavel className="w-4 h-4" />
            Judges Panel Control
          </button>

          <button
            onClick={() => setAdminTab('results')}
            className={`py-2.5 px-3 rounded-xl text-xs font-display font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
              adminTab === 'results' 
                ? 'bg-amber-500 text-slate-950 shadow-md font-bold' 
                : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-850'
            }`}
          >
            <Award className="w-4 h-4" />
            Competition Results
          </button>

          <button
            onClick={() => setAdminTab('leaderboard')}
            className={`py-2.5 px-3 rounded-xl text-xs font-display font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
              adminTab === 'leaderboard' 
                ? 'bg-amber-500 text-slate-950 shadow-md font-bold' 
                : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-850'
            }`}
          >
            <Trophy className="w-4 h-4" />
            Leaderboard Overrides
          </button>

          <button
            onClick={() => setAdminTab('duel_creator')}
            className={`py-2.5 px-3 rounded-xl text-xs font-display font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
              adminTab === 'duel_creator' 
                ? 'bg-amber-500 text-slate-950 shadow-md font-bold' 
                : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-850'
            }`}
          >
            <Scale className="w-4 h-4" />
            Launch 3v3 Matchup
          </button>

          <button
            onClick={() => setAdminTab('system')}
            className={`py-2.5 px-3 rounded-xl text-xs font-display font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
              adminTab === 'system' 
                ? 'bg-amber-500 text-slate-950 shadow-md font-bold' 
                : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-850'
            }`}
          >
            <RefreshCw className="w-4 h-4" />
            System & Reset
          </button>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 1. TAB: JUDGES MANAGEMENT */}
      {/* ========================================================================= */}
      {adminTab === 'judges' && (
        <div className="space-y-6" id="tab-judges-management">
          
          {/* Action Bar */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-slate-900 border border-slate-800 p-5 rounded-2xl">
            <div>
              <h3 className="text-base font-display font-bold text-white flex items-center gap-2">
                <Gavel className="w-5 h-5 text-amber-500" />
                Judicial Board Administration
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Add certified judges, edit credentials, assign categories, promote debaters, and configure judicial shield passwords.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => setShowAddJudgeModal(true)}
                className="px-3.5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold font-display rounded-xl flex items-center gap-1.5 transition-all shadow cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Add New Judge
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            
            {/* LEFT: Judges List (8 cols) */}
            <div className="lg:col-span-8 space-y-4">
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
                <div className="flex justify-between items-center pb-3 border-b border-slate-800 mb-4">
                  <h4 className="text-sm font-display font-semibold text-white">Active Judicial Roster ({judgesList.length})</h4>
                  <span className="text-[10px] text-slate-500 font-mono uppercase">Official Presiding Evaluators</span>
                </div>

                {judgesList.length > 0 ? (
                  <div className="space-y-3">
                    {judgesList.map((judge) => (
                      <div 
                        key={judge.id}
                        className="bg-black/30 border border-slate-800 hover:border-slate-700 p-4 rounded-xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 transition-all"
                      >
                        <div className="flex items-center gap-3">
                          <div className={`w-10 h-10 rounded-xl bg-gradient-to-tr ${judge.avatarColor || 'from-yellow-400 to-amber-600'} flex items-center justify-center text-slate-950 font-bold text-sm shrink-0`}>
                            {judge.name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <h5 className="text-sm font-bold text-white font-display">{judge.name}</h5>
                              <span className="px-2 py-0.5 bg-amber-500/10 text-amber-400 text-[10px] font-mono rounded border border-amber-500/20 font-semibold">
                                Certified Judge
                              </span>
                            </div>
                            <p className="text-xs text-slate-400 mt-0.5">{judge.bio || 'Presiding Evaluator on Street & Formal Debate.'}</p>
                            <p className="text-[10px] text-slate-500 font-mono mt-1">
                              Specialty: {judge.category?.split('_').join(' ').toUpperCase()} • Email: {judge.email}
                            </p>
                          </div>
                        </div>

                        {/* Judge Actions */}
                        <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                          <button
                            onClick={() => setEditingJudge(judge)}
                            className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-mono rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                            title="Edit Judge Details"
                          >
                            <Edit3 className="w-3.5 h-3.5 text-amber-400" />
                            Edit
                          </button>
                          <button
                            onClick={() => handleDemoteJudge(judge.id)}
                            className="px-2.5 py-1.5 bg-slate-850 hover:bg-slate-800 text-slate-400 hover:text-slate-200 text-xs font-mono rounded-lg transition-colors cursor-pointer"
                            title="Reassign back to debater"
                          >
                            Demote
                          </button>
                          <button
                            onClick={() => handleDeleteJudge(judge.id)}
                            className="p-1.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 rounded-lg transition-colors cursor-pointer"
                            title="Remove Judge"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-8 text-center bg-black/20 rounded-xl border border-dashed border-slate-800">
                    <p className="text-xs text-slate-400">No active judges configured. Promote debaters or click "Add New Judge".</p>
                  </div>
                )}
              </div>
            </div>

            {/* RIGHT: Promote Debater + Judge Password Authority (4 cols) */}
            <div className="lg:col-span-4 space-y-6">
              
              {/* Quick Promote Debater Box */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
                <h4 className="text-sm font-display font-semibold text-white flex items-center gap-2 mb-2">
                  <UserCog className="w-4 h-4 text-amber-400" />
                  Elevate Debater to Judge
                </h4>
                <p className="text-xs text-slate-400 mb-4">
                  Select any registered debater from the roster to grant immediate judging clearance.
                </p>

                <div className="space-y-3">
                  <select
                    value={selectedDebaterToPromote}
                    onChange={(e) => setSelectedDebaterToPromote(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-slate-200 outline-none focus:border-amber-500"
                  >
                    <option value="">-- Choose Debater to Promote --</option>
                    {debatersList.map(d => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.points} pts - {d.category?.split('_').join(' ')})
                      </option>
                    ))}
                  </select>

                  <button
                    onClick={handlePromoteDebater}
                    disabled={!selectedDebaterToPromote}
                    className="w-full py-2 bg-gradient-to-r from-amber-500 to-orange-500 disabled:opacity-40 text-slate-950 text-xs font-bold rounded-xl transition-all shadow cursor-pointer"
                  >
                    Promote to Judicial Board
                  </button>
                </div>
              </div>

              {/* Judicial Password Authority Box */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
                <h4 className="text-sm font-display font-semibold text-white flex items-center gap-2 mb-2">
                  <KeyRound className="w-4 h-4 text-amber-500" />
                  Judicial Shield Password Control
                </h4>
                <p className="text-xs text-slate-400 mb-3">
                  Key code required by judges to unlock the Live Debate Room scoring console and submit ballots.
                </p>

                <div className="space-y-3">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={judgePassword}
                      onChange={(e) => onSetJudgePassword && onSetJudgePassword(e.target.value)}
                      placeholder="e.g. gavel123"
                      className="flex-1 bg-slate-950 border border-slate-800 rounded-xl p-2 text-xs font-mono font-bold text-amber-400 outline-none focus:border-amber-500"
                    />
                    <button
                      type="button"
                      onClick={() => onToast(`Judicial key confirmed: "${judgePassword}" is live.`, 'success')}
                      className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-xs font-mono text-slate-200 rounded-xl transition-colors cursor-pointer"
                    >
                      Update
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(`Welcome, Presiding Judge!\nTo evaluate tonight's clashing arguments in the Live Meet Room, please unlock using code: "${judgePassword}"`);
                      onToast('Judge invitation credentials copied to clipboard!', 'success');
                    }}
                    className="w-full py-2 bg-slate-950 hover:bg-slate-850 text-slate-300 border border-slate-800 text-[10px] font-mono rounded-xl transition-colors uppercase cursor-pointer"
                  >
                    📋 Copy Judge Invitation Message
                  </button>
                </div>
              </div>

            </div>

          </div>

          {/* ADD JUDGE MODAL */}
          {showAddJudgeModal && (
            <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
              <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4">
                <div className="flex justify-between items-center pb-3 border-b border-slate-800">
                  <h4 className="font-display font-bold text-white text-base flex items-center gap-2">
                    <Gavel className="w-5 h-5 text-amber-500" />
                    Register Official Judge
                  </h4>
                  <button onClick={() => setShowAddJudgeModal(false)} className="text-slate-500 hover:text-white text-sm">✕</button>
                </div>

                <form onSubmit={handleCreateJudge} className="space-y-3">
                  <div>
                    <label className="text-[11px] font-mono text-slate-400 block mb-1">Judge Full Name</label>
                    <input
                      type="text"
                      required
                      value={newJudgeName}
                      onChange={(e) => setNewJudgeName(e.target.value)}
                      placeholder="e.g. Hypatia of Alexandria"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-white outline-none focus:border-amber-500"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-mono text-slate-400 block mb-1">Official Email / ID</label>
                    <input
                      type="email"
                      value={newJudgeEmail}
                      onChange={(e) => setNewJudgeEmail(e.target.value)}
                      placeholder="e.g. hypatia@zenodebate.org"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-white outline-none focus:border-amber-500"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-mono text-slate-400 block mb-1">Specialization Format</label>
                    <select
                      value={newJudgeCategory}
                      onChange={(e) => setNewJudgeCategory(e.target.value as CategoryKey)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-white outline-none"
                    >
                      <option value="collegiate_debate">3v3 Parliamentary Debate</option>
                      <option value="public_speaking">Persuasive Oratory</option>
                      <option value="poetry_slam">Street Poetry Slam</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-[11px] font-mono text-slate-400 block mb-1">Judicial Bio & Rubric Focus</label>
                    <textarea
                      rows={2}
                      value={newJudgeBio}
                      onChange={(e) => setNewJudgeBio(e.target.value)}
                      placeholder="e.g. Expert in syllogisms, fallacy deconstruction, and speaker poise."
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-white outline-none focus:border-amber-500 resize-none"
                    />
                  </div>

                  <div className="flex gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowAddJudgeModal(false)}
                      className="flex-1 py-2.5 bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-300 rounded-xl transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="flex-1 py-2.5 bg-amber-500 hover:bg-amber-400 text-xs font-bold text-slate-950 rounded-xl transition-colors cursor-pointer"
                    >
                      Save & Appoint
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* EDIT JUDGE MODAL */}
          {editingJudge && (
            <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
              <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4">
                <div className="flex justify-between items-center pb-3 border-b border-slate-800">
                  <h4 className="font-display font-bold text-white text-base flex items-center gap-2">
                    <Edit3 className="w-4 h-4 text-amber-500" />
                    Edit Judge: {editingJudge.name}
                  </h4>
                  <button onClick={() => setEditingJudge(null)} className="text-slate-500 hover:text-white text-sm">✕</button>
                </div>

                <form onSubmit={handleSaveEditJudge} className="space-y-3">
                  <div>
                    <label className="text-[11px] font-mono text-slate-400 block mb-1">Judge Name</label>
                    <input
                      type="text"
                      required
                      value={editingJudge.name}
                      onChange={(e) => setEditingJudge({ ...editingJudge, name: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-white outline-none focus:border-amber-500"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-mono text-slate-400 block mb-1">Email</label>
                    <input
                      type="email"
                      value={editingJudge.email}
                      onChange={(e) => setEditingJudge({ ...editingJudge, email: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-white outline-none focus:border-amber-500"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-mono text-slate-400 block mb-1">Category Area</label>
                    <select
                      value={editingJudge.category}
                      onChange={(e) => setEditingJudge({ ...editingJudge, category: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-white outline-none"
                    >
                      <option value="collegiate_debate">3v3 Parliamentary Debate</option>
                      <option value="public_speaking">Persuasive Oratory</option>
                      <option value="poetry_slam">Street Poetry Slam</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-[11px] font-mono text-slate-400 block mb-1">Bio / Judicial Criteria</label>
                    <textarea
                      rows={3}
                      value={editingJudge.bio || ''}
                      onChange={(e) => setEditingJudge({ ...editingJudge, bio: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-white outline-none focus:border-amber-500 resize-none"
                    />
                  </div>

                  <div className="flex gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setEditingJudge(null)}
                      className="flex-1 py-2.5 bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-300 rounded-xl transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="flex-1 py-2.5 bg-amber-500 hover:bg-amber-400 text-xs font-bold text-slate-950 rounded-xl transition-colors cursor-pointer"
                    >
                      Save Changes
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

        </div>
      )}

      {/* ========================================================================= */}
      {/* 2. TAB: COMPETITION RESULTS & OUTCOMES */}
      {/* ========================================================================= */}
      {adminTab === 'results' && (
        <div className="space-y-6" id="tab-results-management">
          
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-slate-900 border border-slate-800 p-5 rounded-2xl">
            <div>
              <h3 className="text-base font-display font-bold text-white flex items-center gap-2">
                <Award className="w-5 h-5 text-amber-500" />
                Competition Results & Verdict Ledger
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Update match outcomes, override team point totals, declare winners, submit official verdicts, and sync with the global leaderboard.
              </p>
            </div>
          </div>

          {/* Matches Ledger Cards */}
          <div className="space-y-4">
            {matches.map((m) => {
              const propTeam = teams.find(t => t.id === m.teamPropId);
              const oppTeam = teams.find(t => t.id === m.teamOppId);
              const isActiveNow = activeMatch.id === m.id;
              const hasWinner = m.winner && m.winner !== 'pending';

              return (
                <div 
                  key={m.id}
                  className={`bg-slate-900 border rounded-2xl p-6 transition-all ${
                    isActiveNow ? 'border-amber-500 ring-1 ring-amber-500/20' : 'border-slate-800'
                  }`}
                >
                  <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 pb-4 border-b border-slate-800">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        <span className={`px-2.5 py-0.5 text-[10px] font-mono font-bold rounded uppercase ${
                          m.status === 'completed' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' :
                          m.status === 'live' ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20 animate-pulse' :
                          'bg-slate-800 text-slate-400'
                        }`}>
                          STATUS: {m.status}
                        </span>

                        <span className="text-xs text-slate-500 font-mono">
                          Format: {m.category?.split('_').join(' ').toUpperCase()}
                        </span>

                        {isActiveNow && (
                          <span className="px-2 py-0.5 bg-amber-500/20 text-amber-400 text-[10px] font-mono font-bold rounded">
                            CURRENT ACTIVE STAGE
                          </span>
                        )}
                      </div>

                      <h4 className="text-lg font-display font-bold text-white">
                        "{m.title}"
                      </h4>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        onClick={() => handleOpenEditMatch(m)}
                        className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        Update Results
                      </button>

                      <button
                        onClick={() => {
                          onSelectActiveMatch(m);
                          onToast(`Loaded match onto active live arena!`, 'success');
                        }}
                        disabled={isActiveNow}
                        className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-300 text-xs font-mono rounded-xl transition-colors cursor-pointer"
                      >
                        {isActiveNow ? 'Active on Stage' : 'Load onto Stage'}
                      </button>

                      <button
                        onClick={() => handleDeleteMatchItem(m.id)}
                        className="p-2 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 rounded-xl transition-colors cursor-pointer"
                        title="Delete Match"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Clash Sides & Scores Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 my-4">
                    {/* Proposition Box */}
                    <div className={`p-4 rounded-xl border ${
                      m.winner === 'proposition' ? 'bg-amber-500/10 border-amber-500/40' : 'bg-black/30 border-slate-850'
                    }`}>
                      <div className="flex justify-between items-center mb-1">
                        <span className="text-[10px] font-mono text-amber-400 uppercase font-bold tracking-wider">
                          PROPOSITION SIDE
                        </span>
                        {m.winner === 'proposition' && (
                          <span className="px-2 py-0.5 bg-amber-400 text-slate-950 text-[10px] font-bold rounded font-display flex items-center gap-1">
                            <Trophy className="w-3 h-3" /> WINNER
                          </span>
                        )}
                      </div>
                      <h5 className="font-display font-bold text-white text-base">{propTeam?.name || 'Proposition Squad'}</h5>
                      <div className="mt-2 flex items-baseline gap-2">
                        <span className="text-2xl font-mono font-bold text-amber-400">{m.propTotalScore || 0}</span>
                        <span className="text-[10px] text-slate-500 font-mono">TOTAL JUDICIAL POINTS</span>
                      </div>
                    </div>

                    {/* Opposition Box */}
                    <div className={`p-4 rounded-xl border ${
                      m.winner === 'opposition' ? 'bg-rose-500/10 border-rose-500/40' : 'bg-black/30 border-slate-850'
                    }`}>
                      <div className="flex justify-between items-center mb-1">
                        <span className="text-[10px] font-mono text-rose-400 uppercase font-bold tracking-wider">
                          OPPOSITION SIDE
                        </span>
                        {m.winner === 'opposition' && (
                          <span className="px-2 py-0.5 bg-rose-500 text-white text-[10px] font-bold rounded font-display flex items-center gap-1">
                            <Trophy className="w-3 h-3" /> WINNER
                          </span>
                        )}
                      </div>
                      <h5 className="font-display font-bold text-white text-base">{oppTeam?.name || 'Opposition Squad'}</h5>
                      <div className="mt-2 flex items-baseline gap-2">
                        <span className="text-2xl font-mono font-bold text-rose-400">{m.oppTotalScore || 0}</span>
                        <span className="text-[10px] text-slate-500 font-mono">TOTAL JUDICIAL POINTS</span>
                      </div>
                    </div>
                  </div>

                  {/* Verdict & Synchronizer Footer */}
                  <div className="pt-3 border-t border-slate-850 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                    <div className="text-xs text-slate-400">
                      {m.officialVerdict ? (
                        <p className="italic">
                          <strong className="text-slate-300 not-italic font-mono uppercase text-[10px] mr-1.5">Official Verdict:</strong>
                          "{m.officialVerdict}"
                        </p>
                      ) : (
                        <p className="text-slate-500 font-mono text-[11px]">No official written verdict entered yet.</p>
                      )}
                    </div>

                    {hasWinner && (
                      <button
                        onClick={() => handleApplyMatchToLeaderboard(m)}
                        className="px-3.5 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold rounded-xl flex items-center gap-1.5 transition-all shadow cursor-pointer shrink-0"
                      >
                        <Trophy className="w-3.5 h-3.5" />
                        Apply Outcome to Leaderboard
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* EDIT MATCH MODAL */}
          {editingMatchId && (
            <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
              <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 max-w-lg w-full shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
                <div className="flex justify-between items-center pb-3 border-b border-slate-800">
                  <h4 className="font-display font-bold text-white text-base flex items-center gap-2">
                    <Award className="w-5 h-5 text-amber-500" />
                    Update Competition Result
                  </h4>
                  <button onClick={() => setEditingMatchId(null)} className="text-slate-500 hover:text-white text-sm">✕</button>
                </div>

                <form onSubmit={handleSaveMatchResult} className="space-y-4">
                  <div>
                    <label className="text-[11px] font-mono text-slate-400 block mb-1">Match Status</label>
                    <select
                      value={matchStatus}
                      onChange={(e) => setMatchStatus(e.target.value as any)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-white outline-none"
                    >
                      <option value="idle">Idle / Scheduled</option>
                      <option value="warmup">Warmup / Check-in</option>
                      <option value="live">Live in Progress</option>
                      <option value="scoring">Scoring & Deliberation</option>
                      <option value="completed">Completed / Official Verdict</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-[11px] font-mono text-slate-400 block mb-1">Declared Winner</label>
                    <select
                      value={matchWinner}
                      onChange={(e) => setMatchWinner(e.target.value as any)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-amber-400 font-bold outline-none"
                    >
                      <option value="pending">-- Pending / No Verdict Yet --</option>
                      <option value="proposition">🏆 Proposition Team Victorious</option>
                      <option value="opposition">🏆 Opposition Team Victorious</option>
                      <option value="tie">⚖️ Equal Clash / Official Tie</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] font-mono text-slate-400 block mb-1">Proposition Total Score</label>
                      <input
                        type="number"
                        value={matchPropScore}
                        onChange={(e) => setMatchPropScore(Number(e.target.value))}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs font-mono font-bold text-amber-400 outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-mono text-slate-400 block mb-1">Opposition Total Score</label>
                      <input
                        type="number"
                        value={matchOppScore}
                        onChange={(e) => setMatchOppScore(Number(e.target.value))}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs font-mono font-bold text-rose-400 outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-mono text-slate-400 block mb-1">Official Judicial Verdict & Summary</label>
                    <textarea
                      rows={3}
                      value={matchVerdict}
                      onChange={(e) => setMatchVerdict(e.target.value)}
                      placeholder="e.g. Proposition successfully dismantled the paradox premise in the 2nd cross-examination rebuttal."
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-white outline-none focus:border-amber-500 resize-none"
                    />
                  </div>

                  <div className="flex gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setEditingMatchId(null)}
                      className="flex-1 py-2.5 bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-300 rounded-xl transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="flex-1 py-2.5 bg-amber-500 hover:bg-amber-400 text-xs font-bold text-slate-950 rounded-xl transition-colors cursor-pointer"
                    >
                      Save Competition Outcome
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

        </div>
      )}

      {/* ========================================================================= */}
      {/* 3. TAB: LEADERBOARD OVERRIDES */}
      {/* ========================================================================= */}
      {adminTab === 'leaderboard' && (
        <div className="space-y-6" id="tab-leaderboard-management">
          
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-slate-900 border border-slate-800 p-5 rounded-2xl">
            <div>
              <h3 className="text-base font-display font-bold text-white flex items-center gap-2">
                <Trophy className="w-5 h-5 text-amber-500" />
                Direct Leaderboard & Points Override
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Adjust points, wins, and losses for individual debaters and triple teams. Award bonuses or penalize infractions.
              </p>
            </div>

            <div className="w-full sm:w-64">
              <input
                type="text"
                value={leaderboardSearch}
                onChange={(e) => setLeaderboardSearch(e.target.value)}
                placeholder="Search debaters..."
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            
            {/* INDIVIDUAL DEBATERS TABLE (7 cols) */}
            <div className="lg:col-span-7 space-y-4">
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
                <div className="flex justify-between items-center pb-3 border-b border-slate-800 mb-4">
                  <h4 className="text-sm font-display font-semibold text-white">
                    Individual Debater Standings ({filteredDebaters.length})
                  </h4>
                  <span className="text-[10px] text-slate-500 font-mono">Real-time point sync</span>
                </div>

                <div className="space-y-3 max-h-[480px] overflow-y-auto pr-1">
                  {filteredDebaters.map((debater, idx) => (
                    <div 
                      key={debater.id}
                      className="bg-black/30 border border-slate-800 hover:border-slate-700 p-3.5 rounded-xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 transition-all"
                    >
                      <div className="flex items-center gap-3">
                        <span className="w-6 h-6 rounded bg-slate-800 text-slate-300 flex items-center justify-center text-xs font-mono font-bold">
                          #{idx + 1}
                        </span>
                        <div className={`w-8 h-8 rounded-lg bg-gradient-to-tr ${debater.avatarColor || 'from-amber-400 to-orange-500'} flex items-center justify-center text-slate-950 font-bold text-xs shrink-0`}>
                          {debater.name.substring(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <p className="text-xs font-bold text-white">{debater.name}</p>
                          <p className="text-[10px] text-slate-400 font-mono">
                            {debater.points} pts • {debater.wins || 0}W / {debater.losses || 0}L
                          </p>
                        </div>
                      </div>

                      {/* Quick Modifiers */}
                      <div className="flex items-center gap-1.5 self-end sm:self-center">
                        <button
                          onClick={() => handleQuickAdjustPoints(debater.id, 50)}
                          className="px-2 py-1 bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 text-[10px] font-mono font-bold rounded-lg border border-amber-500/20 transition-colors cursor-pointer"
                          title="Award +50 points"
                        >
                          +50 pts
                        </button>
                        <button
                          onClick={() => handleQuickAdjustPoints(debater.id, -25)}
                          className="px-2 py-1 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 text-[10px] font-mono font-bold rounded-lg border border-rose-500/20 transition-colors cursor-pointer"
                          title="Deduct 25 points"
                        >
                          -25 pts
                        </button>
                        <button
                          onClick={() => setEditingDebater(debater)}
                          className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg transition-colors cursor-pointer"
                          title="Edit Debater Details"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* TRIPLE TEAMS (3v3) TABLE (5 cols) */}
            <div className="lg:col-span-5 space-y-4">
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
                <div className="flex justify-between items-center pb-3 border-b border-slate-800 mb-4">
                  <h4 className="text-sm font-display font-semibold text-white">
                    Triple Teams Standings (3v3)
                  </h4>
                  <span className="text-[10px] text-slate-500 font-mono">Teams of 3</span>
                </div>

                <div className="space-y-3">
                  {teams.map((team, idx) => (
                    <div 
                      key={team.id}
                      className="bg-black/30 border border-slate-800 hover:border-slate-700 p-4 rounded-xl space-y-3"
                    >
                      <div className="flex justify-between items-start">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-mono font-bold text-amber-400">#{idx + 1}</span>
                            <h5 className="font-display font-bold text-white text-sm">{team.name}</h5>
                          </div>
                          <p className="text-[10px] text-slate-400 font-mono mt-0.5">
                            Record: <strong className="text-emerald-400">{team.wins}W</strong> / <strong className="text-rose-400">{team.losses}L</strong>
                          </p>
                        </div>

                        <div className="text-right">
                          <span className="text-lg font-mono font-bold text-amber-400">{team.totalPoints}</span>
                          <span className="text-[9px] text-slate-500 block font-mono">CUMULATIVE PTS</span>
                        </div>
                      </div>

                      {/* Team Actions */}
                      <div className="pt-2 border-t border-slate-850 flex justify-between items-center">
                        <div className="flex gap-1.5">
                          <button
                            onClick={() => handleQuickAdjustTeam(team.id, 50, 0, 0)}
                            className="px-2 py-1 bg-amber-500/10 text-amber-400 text-[10px] font-mono rounded border border-amber-500/20 cursor-pointer"
                          >
                            +50 pts
                          </button>
                          <button
                            onClick={() => handleQuickAdjustTeam(team.id, 0, 1, 0)}
                            className="px-2 py-1 bg-emerald-500/10 text-emerald-400 text-[10px] font-mono rounded border border-emerald-500/20 cursor-pointer"
                          >
                            +1 Win
                          </button>
                        </div>

                        <button
                          onClick={() => setEditingTeam(team)}
                          className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-mono rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3 text-amber-400" />
                          Edit Team
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

          </div>

          {/* EDIT DEBATER MODAL */}
          {editingDebater && (
            <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
              <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4">
                <div className="flex justify-between items-center pb-3 border-b border-slate-800">
                  <h4 className="font-display font-bold text-white text-base flex items-center gap-2">
                    <Edit3 className="w-4 h-4 text-amber-500" />
                    Edit Leaderboard: {editingDebater.name}
                  </h4>
                  <button onClick={() => setEditingDebater(null)} className="text-slate-500 hover:text-white text-sm">✕</button>
                </div>

                <form onSubmit={handleSaveEditDebater} className="space-y-3">
                  <div>
                    <label className="text-[11px] font-mono text-slate-400 block mb-1">Debater Name</label>
                    <input
                      type="text"
                      required
                      value={editingDebater.name}
                      onChange={(e) => setEditingDebater({ ...editingDebater, name: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-white outline-none focus:border-amber-500"
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="text-[11px] font-mono text-slate-400 block mb-1">Points</label>
                      <input
                        type="number"
                        value={editingDebater.points}
                        onChange={(e) => setEditingDebater({ ...editingDebater, points: Number(e.target.value) })}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2 text-xs font-mono font-bold text-amber-400 outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-mono text-slate-400 block mb-1">Wins</label>
                      <input
                        type="number"
                        value={editingDebater.wins || 0}
                        onChange={(e) => setEditingDebater({ ...editingDebater, wins: Number(e.target.value) })}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2 text-xs font-mono font-bold text-emerald-400 outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-mono text-slate-400 block mb-1">Losses</label>
                      <input
                        type="number"
                        value={editingDebater.losses || 0}
                        onChange={(e) => setEditingDebater({ ...editingDebater, losses: Number(e.target.value) })}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2 text-xs font-mono font-bold text-rose-400 outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-mono text-slate-400 block mb-1">Bio / Rhetorical Style</label>
                    <textarea
                      rows={2}
                      value={editingDebater.bio || ''}
                      onChange={(e) => setEditingDebater({ ...editingDebater, bio: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-white outline-none focus:border-amber-500 resize-none"
                    />
                  </div>

                  <div className="flex gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setEditingDebater(null)}
                      className="flex-1 py-2.5 bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-300 rounded-xl transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="flex-1 py-2.5 bg-amber-500 hover:bg-amber-400 text-xs font-bold text-slate-950 rounded-xl transition-colors cursor-pointer"
                    >
                      Save Standings
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* EDIT TEAM MODAL */}
          {editingTeam && (
            <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
              <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4">
                <div className="flex justify-between items-center pb-3 border-b border-slate-800">
                  <h4 className="font-display font-bold text-white text-base flex items-center gap-2">
                    <Users className="w-4 h-4 text-amber-500" />
                    Edit Team: {editingTeam.name}
                  </h4>
                  <button onClick={() => setEditingTeam(null)} className="text-slate-500 hover:text-white text-sm">✕</button>
                </div>

                <form onSubmit={handleSaveEditTeam} className="space-y-3">
                  <div>
                    <label className="text-[11px] font-mono text-slate-400 block mb-1">Team Name</label>
                    <input
                      type="text"
                      required
                      value={editingTeam.name}
                      onChange={(e) => setEditingTeam({ ...editingTeam, name: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-white outline-none focus:border-amber-500"
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="text-[11px] font-mono text-slate-400 block mb-1">Total Points</label>
                      <input
                        type="number"
                        value={editingTeam.totalPoints}
                        onChange={(e) => setEditingTeam({ ...editingTeam, totalPoints: Number(e.target.value) })}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2 text-xs font-mono font-bold text-amber-400 outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-mono text-slate-400 block mb-1">Wins</label>
                      <input
                        type="number"
                        value={editingTeam.wins}
                        onChange={(e) => setEditingTeam({ ...editingTeam, wins: Number(e.target.value) })}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2 text-xs font-mono font-bold text-emerald-400 outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-mono text-slate-400 block mb-1">Losses</label>
                      <input
                        type="number"
                        value={editingTeam.losses}
                        onChange={(e) => setEditingTeam({ ...editingTeam, losses: Number(e.target.value) })}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2 text-xs font-mono font-bold text-rose-400 outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setEditingTeam(null)}
                      className="flex-1 py-2.5 bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-300 rounded-xl transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="flex-1 py-2.5 bg-amber-500 hover:bg-amber-400 text-xs font-bold text-slate-950 rounded-xl transition-colors cursor-pointer"
                    >
                      Save Team
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

        </div>
      )}

      {/* ========================================================================= */}
      {/* 4. TAB: LAUNCH 3v3 MATCHUP */}
      {/* ========================================================================= */}
      {adminTab === 'duel_creator' && (
        <div className="space-y-6" id="tab-duel-creator">
          
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
            <div className="flex items-center gap-2 mb-4">
              <Scale className="w-5 h-5 text-amber-500" />
              <h3 className="font-display font-bold text-white text-base">Launch Live Tournament Duel (3v3 Arena)</h3>
            </div>

            <form onSubmit={handleCreateMatch} className="space-y-4">
              <div>
                <label className="text-xs text-slate-400 block mb-1">Debate Topic / Resolution Statement</label>
                <input
                  type="text"
                  required
                  value={matchTitle}
                  onChange={(e) => setMatchTitle(e.target.value)}
                  placeholder="e.g. This House believes that the arrow is always at rest..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-slate-200 focus:outline-none focus:border-amber-500/50"
                />
                
                {/* Suggestions pool */}
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {RESOLUTION_SUGGESTIONS.map((res, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => { setMatchTitle(res); onToast("Resolution suggestion cloned!", "info"); }}
                      className="text-[10px] px-2 py-1 bg-black/40 hover:bg-slate-800 border border-slate-800 rounded-lg text-slate-400 hover:text-white text-left truncate max-w-xs transition-colors cursor-pointer"
                    >
                      💡 {res}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="text-xs text-slate-400 block mb-1">Speech Format / Rubric</label>
                  <select
                    value={matchCategory}
                    onChange={(e) => setMatchCategory(e.target.value as CategoryKey)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-slate-100 outline-none"
                  >
                    <option value="collegiate_debate">3v3 Parliamentary</option>
                    <option value="public_speaking">Persuasive Oratory</option>
                    <option value="poetry_slam">Street Poetry Slam</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs text-slate-400 block mb-1">Proposition Side (3-pax Team)</label>
                  <select
                    required
                    value={propTeamId}
                    onChange={(e) => setPropTeamId(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-slate-100 outline-none"
                  >
                    <option value="">-- Choose Proposition Team --</option>
                    {teams.map(t => (
                      <option key={t.id} value={t.id}>
                        {t.name} (Ratio: {t.wins}W / {t.losses}L)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs text-slate-400 block mb-1">Opposition Side (3-pax Team)</label>
                  <select
                    required
                    value={oppTeamId}
                    onChange={(e) => setOppTeamId(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-slate-100 outline-none"
                  >
                    <option value="">-- Choose Opposition Team --</option>
                    {teams.map(t => (
                      <option key={t.id} value={t.id}>
                        {t.name} (Ratio: {t.wins}W / {t.losses}L)
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl transition-all shadow-md text-xs uppercase tracking-wider cursor-pointer"
              >
                Launch Matchup & Deploy to Active Stage
              </button>
            </form>
          </div>

        </div>
      )}

      {/* ========================================================================= */}
      {/* 5. TAB: SYSTEM & RESET */}
      {/* ========================================================================= */}
      {adminTab === 'system' && (
        <div className="space-y-6" id="tab-system-diagnostics">
          
          {/* WebRTC & Express TURN Relay Diagnostic Panel */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-5" id="webrtc-turn-status-card">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pb-4 border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                  <Server className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-display font-bold text-white text-base">WebRTC & Express TURN Relay Hub</h3>
                    <span className="px-2 py-0.5 bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-[10px] font-mono font-bold rounded uppercase flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      TURN Authenticated
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Real-time media relay infrastructure powered by Express TURN and Google STUN Fleet.
                  </p>
                </div>
              </div>

              <button
                onClick={async () => {
                  setIsTestingTurn(true);
                  setTurnTestResult(null);
                  onToast('Initiating WebRTC ICE gathering & Express TURN relay allocation test...', 'info');
                  const res = await testExpressTurnConnectivity();
                  setTurnTestResult(res);
                  setIsTestingTurn(false);
                  if (res.status === 'passed') {
                    onToast('TURN test passed! Relay candidates gathered successfully via free.expressturn.com:3478.', 'success');
                  } else {
                    onToast('TURN test completed with diagnostic logs available below.', 'info');
                  }
                }}
                disabled={isTestingTurn}
                className={`px-4 py-2.5 rounded-xl text-xs font-mono font-bold flex items-center gap-2 transition-all cursor-pointer shadow-lg ${
                  isTestingTurn 
                    ? 'bg-slate-800 text-slate-400 border border-slate-700' 
                    : 'bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 shadow-emerald-500/20'
                }`}
              >
                <Activity className={`w-4 h-4 ${isTestingTurn ? 'animate-spin' : ''}`} />
                {isTestingTurn ? 'Testing ICE Allocation...' : 'Run TURN ICE Test'}
              </button>
            </div>

            {/* Configured Credentials Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono">
              <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 space-y-1">
                <span className="text-[10px] text-slate-500 uppercase font-bold block">TURN Host & Ports</span>
                <span className="text-emerald-400 font-bold block truncate">free.expressturn.com:3478</span>
                <span className="text-[10px] text-slate-400 block">TLS Port: 5349 (TURNS)</span>
              </div>

              <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 space-y-1">
                <span className="text-[10px] text-slate-500 uppercase font-bold block">Authenticated Username</span>
                <span className="text-amber-400 font-bold block truncate">000000002102341689</span>
                <span className="text-[10px] text-slate-400 block">Password: sD/G6...Th+4o=</span>
              </div>

              <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 space-y-1">
                <span className="text-[10px] text-slate-500 uppercase font-bold block">Google STUN Fleet</span>
                <span className="text-cyan-400 font-bold block truncate">stun.l.google.com:19302</span>
                <span className="text-[10px] text-slate-400 block">5 Active Endpoints</span>
              </div>
            </div>

            {/* Test Results Output */}
            {turnTestResult && (
              <div className="p-4 bg-slate-950 border border-slate-800 rounded-xl space-y-3 font-mono text-xs">
                <div className="flex justify-between items-center pb-2 border-b border-slate-850">
                  <div className="flex items-center gap-2">
                    <span className={`w-2.5 h-2.5 rounded-full ${turnTestResult.status === 'passed' ? 'bg-emerald-400' : 'bg-amber-400'}`} />
                    <span className="font-bold text-white">
                      ICE Diagnostic Status: <strong className={turnTestResult.status === 'passed' ? 'text-emerald-400' : 'text-amber-400'}>{turnTestResult.status.toUpperCase()}</strong>
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-500">Duration: {turnTestResult.durationMs}ms</span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                  <div className="bg-slate-900/80 p-2 rounded-lg border border-slate-800/80">
                    <span className="text-slate-500 block text-[9px]">CANDIDATE TYPES</span>
                    <span className="text-slate-200 font-bold">{turnTestResult.gatheredCandidateTypes.join(', ').toUpperCase() || 'NONE'}</span>
                  </div>
                  <div className="bg-slate-900/80 p-2 rounded-lg border border-slate-800/80">
                    <span className="text-slate-500 block text-[9px]">RELAY GATHERED</span>
                    <span className={`font-bold ${turnTestResult.relayCandidateGathered ? 'text-emerald-400' : 'text-amber-400'}`}>
                      {turnTestResult.relayCandidateGathered ? 'YES (ALLOCATED)' : 'STUN ONLY'}
                    </span>
                  </div>
                  <div className="bg-slate-900/80 p-2 rounded-lg border border-slate-800/80">
                    <span className="text-slate-500 block text-[9px]">RELAY NODE</span>
                    <span className="text-emerald-400 font-bold truncate block">{turnTestResult.turnHost}</span>
                  </div>
                  <div className="bg-slate-900/80 p-2 rounded-lg border border-slate-800/80">
                    <span className="text-slate-500 block text-[9px]">DATA CHANNEL</span>
                    <span className="text-cyan-400 font-bold">READY (SCTP)</span>
                  </div>
                </div>

                <div className="mt-2 space-y-1">
                  <span className="text-[10px] text-slate-500 uppercase font-bold flex items-center gap-1">
                    <Terminal className="w-3 h-3 text-slate-400" />
                    Diagnostics & Gathering Telemetry Log
                  </span>
                  <div className="bg-black/60 p-2.5 rounded-lg border border-slate-850 max-h-32 overflow-y-auto space-y-1 text-[10px] text-slate-300">
                    {turnTestResult.logs.map((log, idx) => (
                      <div key={idx} className="leading-tight">
                        <span className="text-slate-600 mr-2">{idx + 1}.</span>
                        <span className={log.includes('SUCCESS') || log.includes('passed') ? 'text-emerald-400 font-semibold' : log.includes('RELAY') ? 'text-amber-300' : 'text-slate-300'}>
                          {log}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
            <h3 className="font-display font-bold text-white text-base flex items-center gap-2">
              <RefreshCw className="w-5 h-5 text-amber-500" />
              Database Diagnostics & Classical Reset
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Reset simulation state, clean custom test entries, or restore standard classical philosophers (Zeno, Socrates, Plato, Aristotle, Hypatia, and Marcus Aurelius).
            </p>

            <div className="p-4 bg-black/40 border border-slate-850 rounded-xl space-y-2 font-mono text-xs text-slate-300">
              <div>ACTIVE ENROLLED PARTICIPANTS: <strong className="text-amber-400">{participants.length}</strong></div>
              <div>OFFICIAL 3v3 TEAMS: <strong className="text-amber-400">{teams.length}</strong></div>
              <div>RECORDED MATCHES IN LEDGER: <strong className="text-amber-400">{matches.length}</strong></div>
              <div>CURRENT ACTIVE STAGE ID: <strong className="text-emerald-400">{activeMatch.id}</strong></div>
            </div>

            <div className="pt-3 flex justify-between items-center">
              <span className="text-[11px] text-slate-500 font-mono">
                Storage: Local persistent engine with instant reactivity
              </span>
              <button
                onClick={handleResetTournament}
                className="px-4 py-2 bg-rose-500 hover:bg-rose-600 text-slate-950 font-bold text-xs rounded-xl flex items-center gap-2 transition-all cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Reset Tournament to Defaults
              </button>
            </div>
          </div>

        </div>
      )}

    </div>
  );
}
