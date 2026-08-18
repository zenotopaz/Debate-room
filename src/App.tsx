import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  MessageSquare, Trophy, Shield, HelpCircle, User, Activity, 
  AlertCircle, Sparkles, CheckCircle2, Star, Flame, Radio, 
  Volume, Video, Gavel, Lock, LogIn, LogOut, Crown,
  Eye, EyeOff, Menu, X, ChevronDown, ChevronUp, PanelTopClose, PanelTopOpen
} from 'lucide-react';

// Imports
import { Participant, Team, Match, MatchScore, Speech } from './types';
import { INITIAL_PARTICIPANTS, INITIAL_TEAMS, INITIAL_SPEECHES, INITIAL_MATCH } from './defaultData';
import { 
  auth, 
  db,
  onAuthStateChanged, 
  syncFirebaseUserDoc, 
  getOrInitAdminConfig, 
  isUserSingleAdmin,
  logoutFirebaseUser,
  saveParticipantToFirestore,
  saveTeamToFirestore,
  saveMatchToFirestore,
  saveSpeechToFirestore,
  AdminConfig,
  PRIMARY_ADMIN_EMAIL,
  collection,
  onSnapshot
} from './firebase';

// Component Views
import ArenaModule from './components/ArenaModule';
import LiveDebateRoom from './components/LiveDebateRoom';
import LeaderboardAndShowcase from './components/LeaderboardAndShowcase';
import UserProfileAndRegistration from './components/UserProfileAndRegistration';
import AdminPanel from './components/AdminPanel';
import JudgesPanel from './components/JudgesPanel';
import PracticeRoom from './components/PracticeRoom';
import AuthModal from './components/AuthModal';

interface ToastMessage {
  id: string;
  text: string;
  type: 'success' | 'info' | 'error';
}

export default function App() {
  
  // 1. STATE ENGAGEMENT WITH LOCALSTORAGE + FIREBASE
  const [participants, setParticipants] = useState<Participant[]>(() => {
    const saved = localStorage.getItem('zeno_participants');
    return saved ? JSON.parse(saved) : INITIAL_PARTICIPANTS;
  });

  const [teams, setTeams] = useState<Team[]>(() => {
    const saved = localStorage.getItem('zeno_teams');
    return saved ? JSON.parse(saved) : INITIAL_TEAMS;
  });

  const [speeches, setSpeeches] = useState<Speech[]>(() => {
    const saved = localStorage.getItem('zeno_speeches');
    return saved ? JSON.parse(saved) : INITIAL_SPEECHES;
  });

  const [matches, setMatches] = useState<Match[]>(() => {
    const saved = localStorage.getItem('zeno_matches');
    return saved ? JSON.parse(saved) : [{ ...INITIAL_MATCH }];
  });

  const [activeMatch, setActiveMatch] = useState<Match>(() => {
    const saved = localStorage.getItem('zeno_active_match');
    return saved ? JSON.parse(saved) : { ...INITIAL_MATCH };
  });

  // Default initial active user is the Admin: Zeno of Citium (p9) or synced from Firebase
  const [currentUser, setCurrentUser] = useState<Participant>(() => {
    const savedUser = localStorage.getItem('zeno_current_user');
    if (savedUser) return JSON.parse(savedUser);
    return INITIAL_PARTICIPANTS.find(p => p.id === 'p9') || INITIAL_PARTICIPANTS[0];
  });

  // Single Admin Configuration state
  const [adminConfig, setAdminConfig] = useState<AdminConfig | null>(null);

  // Judge passcode synced to localStorage
  const [judgePassword, setJudgePassword] = useState<string>(() => {
    return localStorage.getItem('zeno_judge_password') || 'gavel99';
  });

  // UI Navigation Selector
  const [activeTab, setActiveTab] = useState<'arena' | 'debate-room' | 'rankings' | 'register' | 'admin' | 'judges-panel' | 'practice-room'>('arena');

  // Navigation Bar Visibility State (Hide/Unhide toggle)
  const [isNavVisible, setIsNavVisible] = useState<boolean>(() => {
    const saved = localStorage.getItem('zeno_nav_visible');
    return saved !== null ? JSON.parse(saved) : true;
  });

  const toggleNav = () => {
    setIsNavVisible(prev => {
      const next = !prev;
      localStorage.setItem('zeno_nav_visible', JSON.stringify(next));
      return next;
    });
  };

  // Auth Modal State
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'signup'>('login');

  // Custom Toast alert queue
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Toast Trigger Helper
  const showToast = (text: string, type: 'success' | 'info' | 'error') => {
    const tid = `toast-${Date.now()}`;
    setToasts(prev => [...prev, { id: tid, text, type }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== tid));
    }, 4000);
  };

  // 2. FIREBASE AUTH STATE LISTENER & ADMIN CONFIG INITIALIZATION
  useEffect(() => {
    // Fetch Single Admin Config
    getOrInitAdminConfig().then(cfg => {
      setAdminConfig(cfg);
    }).catch(err => console.error('Admin config error:', err));

    // Listen to Firebase Auth state
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        try {
          const participant = await syncFirebaseUserDoc(fbUser);
          setCurrentUser(participant);
          
          // Ensure in participant list
          setParticipants(prev => {
            if (prev.some(p => p.id === participant.id)) {
              return prev.map(p => p.id === participant.id ? participant : p);
            }
            return [...prev, participant];
          });
        } catch (err) {
          console.error('Error syncing user on auth change:', err);
        }
      }
    });

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const unsubParticipants = onSnapshot(collection(db, 'participants'), (snapshot) => {
      if (!snapshot.empty) {
        const next = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Participant));
        setParticipants(next);
      }
    }, (error) => {
      console.warn('Firestore participants listener failed:', error);
    });

    const unsubTeams = onSnapshot(collection(db, 'teams'), (snapshot) => {
      if (!snapshot.empty) {
        const next = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Team));
        setTeams(next);
      }
    }, (error) => {
      console.warn('Firestore teams listener failed:', error);
    });

    const unsubSpeeches = onSnapshot(collection(db, 'speeches'), (snapshot) => {
      if (!snapshot.empty) {
        const next = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Speech));
        setSpeeches(next);
      }
    }, (error) => {
      console.warn('Firestore speeches listener failed:', error);
    });

    const unsubMatches = onSnapshot(collection(db, 'matches'), (snapshot) => {
      if (!snapshot.empty) {
        const next = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Match));
        setMatches(next);
        if (!next.some(m => m.id === activeMatch.id)) {
          setActiveMatch(next[0] || { ...INITIAL_MATCH });
        }
      }
    }, (error) => {
      console.warn('Firestore matches listener failed:', error);
    });

    return () => {
      unsubParticipants();
      unsubTeams();
      unsubSpeeches();
      unsubMatches();
    };
  }, [activeMatch.id]);

  // 3. SYNCHRONIZE STATE BACKWARDS ON STORAGE EFFECTS
  useEffect(() => {
    localStorage.setItem('zeno_participants', JSON.stringify(participants));
  }, [participants]);

  useEffect(() => {
    localStorage.setItem('zeno_teams', JSON.stringify(teams));
  }, [teams]);

  useEffect(() => {
    localStorage.setItem('zeno_speeches', JSON.stringify(speeches));
  }, [speeches]);

  useEffect(() => {
    localStorage.setItem('zeno_matches', JSON.stringify(matches));
  }, [matches]);

  useEffect(() => {
    localStorage.setItem('zeno_active_match', JSON.stringify(activeMatch));
  }, [activeMatch]);

  useEffect(() => {
    localStorage.setItem('zeno_current_user', JSON.stringify(currentUser));
  }, [currentUser]);

  useEffect(() => {
    localStorage.setItem('zeno_judge_password', judgePassword);
  }, [judgePassword]);

  // State Modifiers with Firestore Persistence
  const handleUpdateMatch = (updatedMatch: Match) => {
    setActiveMatch(updatedMatch);
    setMatches(prev => prev.map(m => m.id === updatedMatch.id ? updatedMatch : m));
    saveMatchToFirestore(updatedMatch).catch(console.warn);
  };

  const handleAddSpeech = (newSpeech: Speech) => {
    setSpeeches(prev => [newSpeech, ...prev]);
    saveSpeechToFirestore(newSpeech).catch(console.warn);
  };

  const handleAddScore = (newScore: MatchScore) => {
    // Score handling
  };

  const handleRegisterUser = (newUser: Participant) => {
    setParticipants(prev => {
      if (prev.some(p => p.id === newUser.id)) {
        return prev.map(p => p.id === newUser.id ? newUser : p);
      }
      return [...prev, newUser];
    });
    saveParticipantToFirestore(newUser).catch(console.warn);
  };

  const handleCreateTeam = (newTeam: Team) => {
    setTeams(prev => [...prev, newTeam]);
    setParticipants(prev => prev.map(p => {
      if (newTeam.memberIds.includes(p.id)) {
        return { ...p, teamId: newTeam.id };
      }
      return p;
    }));
    saveTeamToFirestore(newTeam).catch(console.warn);
  };

  const handleAddMatch = (newMatch: Match) => {
    setMatches(prev => [newMatch, ...prev]);
    saveMatchToFirestore(newMatch).catch(console.warn);
  };

  const handleSelectActiveMatch = (selected: Match) => {
    setActiveMatch(selected);
  };

  const handleUpdateParticipant = (updatedP: Participant) => {
    setParticipants(prev => prev.map(p => p.id === updatedP.id ? updatedP : p));
    if (currentUser.id === updatedP.id) {
      setCurrentUser(updatedP);
    }
    saveParticipantToFirestore(updatedP).catch(console.warn);
  };

  const handleDeleteParticipant = (pId: string) => {
    setParticipants(prev => prev.filter(p => p.id !== pId));
    setTeams(prev => prev.map(t => ({
      ...t,
      memberIds: t.memberIds.filter(id => id !== pId)
    })));
  };

  const handleUpdateTeam = (updatedT: Team) => {
    setTeams(prev => prev.map(t => t.id === updatedT.id ? updatedT : t));
    saveTeamToFirestore(updatedT).catch(console.warn);
  };

  const handleDeleteTeam = (tId: string) => {
    setTeams(prev => prev.filter(t => t.id !== tId));
    setParticipants(prev => prev.map(p => p.teamId === tId ? { ...p, teamId: undefined } : p));
  };

  const handleDeleteMatch = (mId: string) => {
    setMatches(prev => prev.filter(m => m.id !== mId));
    if (activeMatch.id === mId && matches.length > 1) {
      const fallback = matches.find(m => m.id !== mId) || matches[0];
      setActiveMatch(fallback);
    }
  };

  // Set the overall databases
  const handleSetDatabase = (pList: Participant[], tList: Team[], mList: Match[], activeM: Match) => {
    setParticipants(pList);
    setTeams(tList);
    setMatches(mList);
    setActiveMatch(activeM);
    
    const defaultSelector = pList.find(p => p.id === 'p9') || pList[0];
    setCurrentUser(defaultSelector);
  };

  const isSoleAdmin = isUserSingleAdmin(currentUser, adminConfig);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between font-sans selection:bg-amber-500 selection:text-slate-950">
      
      {/* GLOWING AMBIENT BACKGROUNDS */}
      <div className="fixed top-0 left-1/4 w-96 h-96 bg-amber-500/5 rounded-full blur-3xl pointer-events-none" />
      <div className="fixed bottom-0 right-1/4 w-96 h-96 bg-rose-500/5 rounded-full blur-3xl pointer-events-none" />

      {/* TOP GLOW HEADER STRIP - RESPONSIVE FOR ANDROID & DESKTOP */}
      <header className="w-full bg-slate-900/95 border-b border-slate-800 sticky top-0 z-40 backdrop-blur-md shadow-xl transition-all">
        <div className="max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-2.5 sm:py-3.5">
          
          {/* TOP BAR: LOGO (LEFT) + USER ACTIONS & UPPER RIGHT TOGGLE BUTTON (RIGHT) */}
          <div className="flex items-center justify-between gap-2 sm:gap-4">
            
            {/* Logo Branding */}
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <div className="w-9 h-9 sm:w-10 sm:h-10 bg-gradient-to-tr from-amber-500 to-orange-600 rounded-xl flex items-center justify-center font-display text-slate-950 font-black text-lg sm:text-xl shadow-lg ring-2 sm:ring-4 ring-amber-500/20 shrink-0">
                Ζ
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <h1 className="text-base sm:text-xl font-display font-black text-white tracking-tight truncate">
                    Zeno's Arena
                  </h1>
                  <span className="text-[8px] sm:text-[9px] px-1.5 py-0.5 bg-amber-500/20 text-amber-400 font-mono rounded font-bold uppercase tracking-wider border border-amber-500/30">
                    Live Stage
                  </span>
                  <span className="text-[8px] sm:text-[9px] px-1.5 py-0.5 bg-blue-500/20 text-blue-400 font-mono rounded font-bold uppercase tracking-wider border border-blue-500/30">
                    Firebase
                  </span>
                </div>
                <p className="text-[10px] sm:text-[11px] text-slate-400 truncate hidden xs:block sm:block">
                  Collegiate & Open Parliamentary Arena • Powered by Firestore
                </p>
              </div>
            </div>

            {/* UPPER RIGHT CORNER: USER AUTH + HIDE/UNHIDE NAVIGATION BUTTON */}
            <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
              
              {/* User Profile / Auth Button */}
              {auth.currentUser ? (
                <button
                  type="button" 
                  onClick={() => setActiveTab('register')}
                  className="flex items-center gap-2 bg-slate-950 hover:bg-slate-850 px-2.5 py-1.5 rounded-xl border border-slate-800 cursor-pointer transition-all min-h-[38px] sm:min-h-[42px]"
                  title="Manage Firebase Account & Profile"
                  id="user-profile-btn"
                >
                  <div className={`w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-gradient-to-tr ${currentUser.avatarColor || 'from-amber-400 to-orange-500'} flex items-center justify-center text-slate-950 font-bold text-[10px] sm:text-xs shadow shrink-0`}>
                    {currentUser.name.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="text-left font-mono text-[9px] sm:text-[10px] hidden sm:block">
                    <div className="flex items-center gap-1">
                      <span className="text-emerald-400 font-bold">🟢 VERIFIED</span>
                      {isSoleAdmin && <span className="text-amber-400 font-bold">👑 ADMIN</span>}
                    </div>
                    <span className="text-slate-200 font-display font-semibold block truncate max-w-[90px] md:max-w-[120px]">{currentUser.name}</span>
                  </div>
                </button>
              ) : (
                <div className="flex items-center gap-1 sm:gap-1.5">
                  <button
                    type="button"
                    onClick={() => { setAuthModalMode('login'); setIsAuthModalOpen(true); }}
                    className="px-2.5 sm:px-3 py-1.5 bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-200 rounded-xl text-[11px] sm:text-xs font-mono font-bold flex items-center gap-1 transition-all cursor-pointer min-h-[38px]"
                    id="signin-header-btn"
                  >
                    <LogIn className="w-3 h-3 text-amber-400" />
                    <span className="hidden xs:inline sm:inline">Sign In</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setAuthModalMode('signup'); setIsAuthModalOpen(true); }}
                    className="px-2.5 sm:px-3 py-1.5 bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-600 hover:to-yellow-600 text-slate-950 rounded-xl text-[11px] sm:text-xs font-mono font-bold flex items-center gap-1 transition-all cursor-pointer shadow-md min-h-[38px]"
                    id="register-header-btn"
                  >
                    Register
                  </button>
                </div>
              )}

              {/* DEDICATED UPPER-RIGHT CORNER BUTTON TO HIDE/UNHIDE NAVIGATION BAR */}
              <button
                type="button"
                id="toggle-nav-bar-btn"
                onClick={toggleNav}
                title={isNavVisible ? "Hide navigation bar (Maximize screen space)" : "Unhide navigation bar"}
                aria-label={isNavVisible ? "Hide navigation bar" : "Unhide navigation bar"}
                className={`flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-xl text-xs font-mono font-bold transition-all cursor-pointer border min-h-[38px] sm:min-h-[42px] shadow-sm active:scale-95 ${
                  isNavVisible 
                    ? 'bg-slate-950 hover:bg-slate-800 text-slate-300 border-slate-700 hover:text-white hover:border-slate-600' 
                    : 'bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-600 hover:to-yellow-600 text-slate-950 border-amber-400 shadow-md shadow-amber-500/20 ring-2 ring-amber-500/30 animate-pulse'
                }`}
              >
                {isNavVisible ? (
                  <>
                    <EyeOff className="w-4 h-4 text-amber-400" />
                    <span className="hidden sm:inline">Hide Nav</span>
                  </>
                ) : (
                  <>
                    <Eye className="w-4 h-4 text-slate-950" />
                    <span>Show Nav</span>
                  </>
                )}
              </button>

            </div>
          </div>

          {/* ACTIVE VIEW INDICATOR PILL (SHOWN WHEN NAV IS HIDDEN) */}
          <AnimatePresence>
            {!isNavVisible && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.2 }}
                className="overflow-hidden"
              >
                <div className="mt-2 pt-2 border-t border-slate-800/80 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono text-slate-500 uppercase tracking-wider">Current Stage:</span>
                    <span className="px-2 py-0.5 bg-amber-500/10 text-amber-400 border border-amber-500/30 rounded-lg font-mono text-[11px] font-bold flex items-center gap-1.5">
                      {activeTab === 'arena' && <Radio className="w-3 h-3 text-amber-400" />}
                      {activeTab === 'debate-room' && <Video className="w-3 h-3 text-amber-400" />}
                      {activeTab === 'practice-room' && <Sparkles className="w-3 h-3 text-amber-400" />}
                      {activeTab === 'rankings' && <Trophy className="w-3 h-3 text-amber-400" />}
                      {activeTab === 'register' && <User className="w-3 h-3 text-amber-400" />}
                      {activeTab === 'admin' && <Shield className="w-3 h-3 text-amber-400" />}
                      {activeTab === 'judges-panel' && <Gavel className="w-3 h-3 text-amber-400" />}
                      {activeTab === 'arena' && 'Arena Podium'}
                      {activeTab === 'debate-room' && 'Live Meet Room'}
                      {activeTab === 'practice-room' && 'Practice Room'}
                      {activeTab === 'rankings' && 'Leaderboard & Showcase'}
                      {activeTab === 'register' && 'Profile Hub'}
                      {activeTab === 'admin' && 'Admin Panel'}
                      {activeTab === 'judges-panel' && 'Judges Panel'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={toggleNav}
                    className="text-[11px] font-mono text-amber-400 hover:text-amber-300 underline underline-offset-2 flex items-center gap-1 cursor-pointer"
                  >
                    Expand All 7 Tabs ↓
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* MAIN PAGE LEVEL TABS (TOGGLEABLE - SMOOTH COLLAPSE / EXPAND) */}
          <AnimatePresence>
            {isNavVisible && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.22, ease: "easeInOut" }}
                className="overflow-hidden"
              >
                <nav 
                  className="mt-2.5 sm:mt-3 pt-2.5 border-t border-slate-800/80 flex items-center gap-1.5 overflow-x-auto no-scrollbar scroll-smooth py-1 px-0.5"
                  aria-label="Main Navigation"
                  id="main-nav-bar"
                >
                  <button
                    type="button"
                    onClick={() => setActiveTab('arena')}
                    className={`px-3 py-2 text-xs font-display font-semibold rounded-xl flex items-center gap-1.5 transition-all cursor-pointer shrink-0 whitespace-nowrap min-h-[40px] ${
                      activeTab === 'arena' 
                        ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40 shadow-sm font-bold' 
                        : 'text-slate-400 hover:text-white hover:bg-slate-800/60 border border-transparent'
                    }`}
                  >
                    <Radio className="w-3.5 h-3.5" />
                    Arena Podium
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('debate-room')}
                    className={`px-3 py-2 text-xs font-display font-semibold rounded-xl flex items-center gap-1.5 transition-all cursor-pointer shrink-0 whitespace-nowrap min-h-[40px] ${
                      activeTab === 'debate-room' 
                        ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40 shadow-sm font-bold' 
                        : 'text-slate-400 hover:text-white hover:bg-slate-800/60 border border-transparent'
                    }`}
                  >
                    <Video className="w-3.5 h-3.5" />
                    Live Meet Room
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('practice-room')}
                    className={`px-3 py-2 text-xs font-display font-semibold rounded-xl flex items-center gap-1.5 transition-all cursor-pointer shrink-0 whitespace-nowrap min-h-[40px] ${
                      activeTab === 'practice-room' 
                        ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40 shadow-sm font-bold' 
                        : 'text-slate-400 hover:text-white hover:bg-slate-800/60 border border-transparent'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Practice Room
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('rankings')}
                    className={`px-3 py-2 text-xs font-display font-semibold rounded-xl flex items-center gap-1.5 transition-all cursor-pointer shrink-0 whitespace-nowrap min-h-[40px] ${
                      activeTab === 'rankings' 
                        ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40 shadow-sm font-bold' 
                        : 'text-slate-400 hover:text-white hover:bg-slate-800/60 border border-transparent'
                    }`}
                  >
                    <Trophy className="w-3.5 h-3.5" />
                    Leaderboard & Showcase
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('register')}
                    className={`px-3 py-2 text-xs font-display font-semibold rounded-xl flex items-center gap-1.5 transition-all cursor-pointer shrink-0 whitespace-nowrap min-h-[40px] ${
                      activeTab === 'register' 
                        ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40 shadow-sm font-bold' 
                        : 'text-slate-400 hover:text-white hover:bg-slate-800/60 border border-transparent'
                    }`}
                  >
                    <User className="w-3.5 h-3.5" />
                    Sign Up / Profile Hub
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('admin')}
                    className={`px-3 py-2 text-xs font-display font-semibold rounded-xl flex items-center gap-1.5 transition-all cursor-pointer shrink-0 whitespace-nowrap min-h-[40px] ${
                      activeTab === 'admin' 
                        ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40 shadow-sm font-bold' 
                        : 'text-slate-400 hover:text-white hover:bg-slate-800/60 border border-transparent'
                    }`}
                  >
                    <Shield className="w-3.5 h-3.5" />
                    Admin Panel {isSoleAdmin ? '👑' : ''}
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('judges-panel')}
                    className={`px-3 py-2 text-xs font-display font-semibold rounded-xl flex items-center gap-1.5 transition-all cursor-pointer shrink-0 whitespace-nowrap min-h-[40px] ${
                      activeTab === 'judges-panel' 
                        ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40 shadow-sm font-bold' 
                        : 'text-slate-400 hover:text-white hover:bg-slate-800/60 border border-transparent'
                    }`}
                  >
                    <Gavel className="w-3.5 h-3.5" />
                    Judges Panel
                  </button>
                </nav>
              </motion.div>
            )}
          </AnimatePresence>

        </div>
      </header>

      {/* CORE CONTAINER - RESPONSIVE FOR ANDROID AND DESKTOP */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-8 overflow-x-hidden">
        
        {/* REAL-TIME TOURNAMENT STATE & LIVE UPDATE TICKER BANNER */}
        <div className="bg-gradient-to-r from-slate-900 via-slate-900 to-slate-950 border border-slate-800 rounded-2xl p-3 sm:p-4 mb-5 sm:mb-8 flex flex-col md:flex-row justify-between items-start md:items-center gap-3 shadow-inner">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className={`w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full shrink-0 ${
              activeMatch.status === 'live' ? 'bg-rose-500 animate-ping' :
              activeMatch.status === 'completed' ? 'bg-emerald-400' : 'bg-amber-400'
            }`} />
            <div className="text-[11px] sm:text-xs text-slate-300 font-mono min-w-0 leading-relaxed">
              <span className="text-slate-500 uppercase mr-1.5 font-bold">Stage Status:</span>
              {activeMatch.status === 'live' ? (
                <span className="text-rose-400 font-bold">
                  LIVE CLASH • "{activeMatch.title}" (Speaker: {activeMatch.speakerSequence[activeMatch.currentSpeechIndex]?.name || 'Current Speaker'})
                </span>
              ) : activeMatch.status === 'completed' ? (
                <span className="text-emerald-400 font-bold">
                  MATCH CONCLUDED • Winner: {activeMatch.winner ? activeMatch.winner.toUpperCase() : 'VERDICT RECORDED'} ({activeMatch.propTotalScore || 0} vs {activeMatch.oppTotalScore || 0} pts)
                </span>
              ) : (
                <span className="text-slate-400">
                  Stage Standby • {matches.length} tournament match ledger
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-[10px] sm:text-[11px] font-mono text-slate-500 shrink-0 pt-1 md:pt-0 border-t md:border-t-0 border-slate-800/60 w-full md:w-auto">
            <span>
              Admin: <strong className="text-amber-400">{adminConfig?.adminEmail || PRIMARY_ADMIN_EMAIL}</strong>
            </span>
            <span className="hidden xs:inline">•</span>
            <span>
              Judges: <strong className="text-amber-400">{participants.filter(p => p.role === 'judge').length}</strong>
            </span>
          </div>
        </div>

        {/* COMPONENT LOADING CONTROLLER WITH TRANSITIONS */}
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
          >
            {activeTab === 'arena' && (
              <ArenaModule 
                activeMatch={activeMatch}
                participants={participants}
                teams={teams}
                currentUser={currentUser}
                onUpdateMatch={handleUpdateMatch}
                onAddSpeech={handleAddSpeech}
                onAddScore={handleAddScore}
                onToast={showToast}
                judgePassword={judgePassword}
              />
            )}

            {activeTab === 'debate-room' && (
              <LiveDebateRoom 
                participants={participants}
                teams={teams}
                activeMatch={activeMatch}
                onAddScore={handleAddScore}
                onToast={showToast}
                judgePassword={judgePassword}
              />
            )}

            {activeTab === 'practice-room' && (
              <PracticeRoom 
                onToast={showToast}
                currentUser={currentUser}
              />
            )}

            {activeTab === 'rankings' && (
              <LeaderboardAndShowcase 
                participants={participants}
                teams={teams}
                speeches={speeches}
                onToast={showToast}
              />
            )}

            {activeTab === 'register' && (
              <UserProfileAndRegistration 
                participants={participants}
                teams={teams}
                currentUser={currentUser}
                onSetCurrentUser={setCurrentUser}
                onRegisterUser={handleRegisterUser}
                onCreateTeam={handleCreateTeam}
                onToast={showToast}
              />
            )}

            {activeTab === 'admin' && (
              <AdminPanel 
                participants={participants}
                teams={teams}
                matches={matches}
                activeMatch={activeMatch}
                onSetDatabase={handleSetDatabase}
                onAddMatch={handleAddMatch}
                onSelectActiveMatch={handleSelectActiveMatch}
                onToast={showToast}
                judgePassword={judgePassword}
                onSetJudgePassword={setJudgePassword}
                onUpdateParticipant={handleUpdateParticipant}
                onDeleteParticipant={handleDeleteParticipant}
                onUpdateTeam={handleUpdateTeam}
                onDeleteTeam={handleDeleteTeam}
                onUpdateMatch={handleUpdateMatch}
                onDeleteMatch={handleDeleteMatch}
              />
            )}

            {activeTab === 'judges-panel' && (
              <JudgesPanel 
                participants={participants}
                teams={teams}
                matches={matches}
                activeMatch={activeMatch}
                onUpdateMatch={handleUpdateMatch}
                onAddScore={handleAddScore}
                onToast={showToast}
                judgePassword={judgePassword}
                onSetDatabase={handleSetDatabase}
              />
            )}
          </motion.div>
        </AnimatePresence>

      </main>

      {/* FIREBASE AUTH MODAL */}
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        initialMode={authModalMode}
        participants={participants}
        teams={teams}
        onCreateTeam={handleCreateTeam}
        onUpdateParticipants={setParticipants}
        onSuccess={(user) => {
          setCurrentUser(user);
          handleRegisterUser(user);
        }}
        onToast={showToast}
      />

      {/* TOAST SYSTEM ALERTS OVERLAYS */}
      <div className="fixed bottom-6 right-6 z-50 space-y-2 pointer-events-none max-w-sm w-full">
        <AnimatePresence>
          {toasts.map(t => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: 15, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className={`p-4 rounded-xl shadow-2xl flex items-start gap-3 border ${
                t.type === 'success' ? 'bg-slate-900 border-amber-500/50 text-amber-400' :
                t.type === 'error' ? 'bg-slate-900 border-rose-500/50 text-rose-400' :
                'bg-slate-900 border-slate-700 text-slate-300'
              } pointer-events-auto`}
            >
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
              <p className="text-xs font-semibold leading-relaxed">{t.text}</p>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* FOOTER DECK */}
      <footer className="w-full bg-slate-950 border-t border-slate-900/80 py-6 mt-12 relative overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row justify-between items-center gap-4">
          <p className="text-[11px] text-slate-600 font-mono">
            &copy; 2026 ZENO'S DEBATE ROOM • FIREBASE AUTH & FIRESTORE INTEGRATED
          </p>
          <div className="flex items-center gap-3 font-mono text-[10px] text-slate-600">
            <span>DATABASE: FIRESTORE (LIVE)</span>
            <span>•</span>
            <span>SINGLE ADMIN ENFORCED</span>
          </div>
        </div>
      </footer>

    </div>
  );
}
