import { initializeApp, getApps, getApp } from 'firebase/app';
import { 
  getAuth, 
  signInWithPopup, 
  signInWithRedirect,
  getRedirectResult,
  GoogleAuthProvider, 
  createUserWithEmailAndPassword, 
  signInWithEmailAndPassword, 
  signOut, 
  sendPasswordResetEmail,
  updateProfile,
  onAuthStateChanged,
  User as FirebaseUser
} from 'firebase/auth';

export { onAuthStateChanged, type FirebaseUser };
export {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  updateDoc,
  collection,
  getDocs,
  onSnapshot,
  query,
  orderBy,
  limit,
  serverTimestamp
};
import { 
  getFirestore, 
  doc, 
  setDoc, 
  getDoc, 
  updateDoc,
  collection, 
  getDocs, 
  onSnapshot,
  query,
  orderBy,
  limit,
  serverTimestamp
} from 'firebase/firestore';
import { getAnalytics } from 'firebase/analytics';
import { Participant, Role, Team, Match, Speech } from './types';
import firebaseConfigJson from '../firebase-applet-config.json';

// Prefer Vite `import.meta.env` variables when available (client-side), else fall back to the JSON config
const _env: any = typeof import.meta !== 'undefined' ? (import.meta.env as any) : {};
const localHostname = typeof window !== 'undefined' ? window.location.hostname : 'localhost';
const authDomain = _env.VITE_FIREBASE_AUTH_DOMAIN ||
  (localHostname === 'localhost' ? 'localhost' : firebaseConfigJson.authDomain) ||
  firebaseConfigJson.authDomain ||
  '';

const firebaseConfig = {
  apiKey: _env.VITE_FIREBASE_API_KEY || firebaseConfigJson.apiKey || '',
  authDomain,
  projectId: _env.VITE_FIREBASE_PROJECT_ID || firebaseConfigJson.projectId || '',
  storageBucket: _env.VITE_FIREBASE_STORAGE_BUCKET || firebaseConfigJson.storageBucket || '',
  messagingSenderId: _env.VITE_FIREBASE_MESSAGING_SENDER_ID || firebaseConfigJson.messagingSenderId || '',
  appId: _env.VITE_FIREBASE_APP_ID || firebaseConfigJson.appId || '',
  measurementId: _env.VITE_FIREBASE_MEASUREMENT_ID || firebaseConfigJson.measurementId || '',
  firestoreDatabaseId: _env.VITE_FIREBASE_FIRESTORE_DB_ID || firebaseConfigJson.firestoreDatabaseId || ''
};

// Initialize Firebase App
const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();

// Initialize Firebase Auth
export const auth = getAuth(app);

// Initialize Analytics (browser only, measurementId required)
let _analytics: any = undefined;
try {
  if (typeof window !== 'undefined' && firebaseConfig.measurementId) {
    _analytics = getAnalytics(app);
  }
} catch (err) {
  console.warn('Firebase analytics initialization skipped or failed:', err);
}
export const analytics = _analytics;

// Initialize Firestore Database (using custom Database ID)
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

// Google Auth Provider
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export interface AdminConfig {
  adminUid: string;
  adminEmail: string;
  adminName: string;
  claimedAt: string;
  judgePassword?: string;
}

// Default initial single admin email (the project owner)
export const PRIMARY_ADMIN_EMAIL = 'zenotopaz@gmail.com';

/**
 * Checks if a given user is the sole designated administrator
 */
export function isUserSingleAdmin(
  user: { email?: string | null; uid?: string } | null,
  config?: AdminConfig | null
): boolean {
  if (!user || !user.email) return false;
  
  // If config exists in Firestore, only that specific UID / email is the admin
  if (config && config.adminUid) {
    return user.uid === config.adminUid || (!!user.email && user.email.toLowerCase() === config.adminEmail?.toLowerCase());
  }

  // Fallback to primary admin email if config not yet initialized
  return user.email.toLowerCase() === PRIMARY_ADMIN_EMAIL.toLowerCase();
}

/**
 * Fetch or initialize the single admin configuration document
 */
export async function getOrInitAdminConfig(): Promise<AdminConfig> {
  try {
    const adminRef = doc(db, 'system', 'admin_config');
    const snap = await getDoc(adminRef);

    if (snap.exists()) {
      return snap.data() as AdminConfig;
    }

    // Initialize with primary admin email
    const initialConfig: AdminConfig = {
      adminUid: 'admin-zenotopaz',
      adminEmail: PRIMARY_ADMIN_EMAIL,
      adminName: 'Zeno of Citium (Sole Admin)',
      claimedAt: new Date().toISOString(),
      judgePassword: 'gavel99'
    };

    await setDoc(adminRef, initialConfig, { merge: true });
    return initialConfig;
  } catch (err) {
    console.warn('Could not fetch admin config from Firestore, using default primary:', err);
    return {
      adminUid: 'admin-zenotopaz',
      adminEmail: PRIMARY_ADMIN_EMAIL,
      adminName: 'Zeno of Citium (Sole Admin)',
      claimedAt: new Date().toISOString(),
      judgePassword: 'gavel99'
    };
  }
}

/**
 * Transfer Admin Authority strictly to a new user (maintains exactly ONE admin)
 */
export async function transferAdminAuthority(newAdmin: Participant): Promise<void> {
  const adminRef = doc(db, 'system', 'admin_config');
  const newConfig: AdminConfig = {
    adminUid: newAdmin.id,
    adminEmail: newAdmin.email,
    adminName: newAdmin.name,
    claimedAt: new Date().toISOString()
  };

  await setDoc(adminRef, newConfig, { merge: true });

  // Update new admin user doc
  const userRef = doc(db, 'users', newAdmin.id);
  await setDoc(userRef, { role: 'admin', isAdmin: true }, { merge: true });
}

/**
 * Register a new user with Email and Password
 * Enforces: ONLY ONE ADMIN allowed across the entire app.
 */
export async function registerWithEmail(
  email: string,
  pass: string,
  name: string,
  requestedRole: Role = 'debater',
  bio: string = '',
  category: string = 'collegiate_debate'
): Promise<Participant> {
  const adminConfig = await getOrInitAdminConfig();
  const isTargetAdmin = email.toLowerCase() === PRIMARY_ADMIN_EMAIL.toLowerCase() || 
                        (adminConfig.adminEmail && email.toLowerCase() === adminConfig.adminEmail.toLowerCase());

  // If user requested 'admin' role but is NOT the single admin, downgrade to 'debater'
  const finalRole: Role = isTargetAdmin ? 'admin' : (requestedRole === 'admin' ? 'debater' : requestedRole);

  const cred = await createUserWithEmailAndPassword(auth, email, pass);
  await updateProfile(cred.user, { displayName: name });

  const gradients = [
    'from-amber-400 to-orange-500',
    'from-emerald-400 to-teal-500',
    'from-blue-400 to-indigo-500',
    'from-purple-400 to-pink-500',
    'from-rose-400 to-red-500'
  ];
  const randomGrad = gradients[Math.floor(Math.random() * gradients.length)];

  const participant: Participant = {
    id: cred.user.uid,
    name: name || cred.user.displayName || email.split('@')[0],
    email: email,
    role: finalRole,
    points: 1000,
    bio: bio || 'Active competitive orator and debater.',
    category: category,
    avatarColor: isTargetAdmin ? 'from-amber-400 to-yellow-600' : randomGrad,
    wins: 0,
    losses: 0
  };

  // Save to Firestore users collection and participants collection
  await setDoc(doc(db, 'users', cred.user.uid), {
    ...participant,
    isAdmin: finalRole === 'admin',
    createdAt: new Date().toISOString()
  });

  await setDoc(doc(db, 'participants', cred.user.uid), participant);

  return participant;
}

/**
 * Login with Email and Password
 */
export async function loginWithEmail(email: string, pass: string): Promise<Participant> {
  const cred = await signInWithEmailAndPassword(auth, email, pass);
  return await syncFirebaseUserDoc(cred.user);
}

/**
 * Login or Sign up with Google One-Click
 */
export async function loginWithGoogle(): Promise<Participant> {
  try {
    const cred = await signInWithPopup(auth, googleProvider);
    return await syncFirebaseUserDoc(cred.user);
  } catch (error: any) {
    // If popup is blocked by iframe or browser, fallback to redirect
    if (error.code === 'auth/popup-blocked' || error.code === 'auth/popup-closed-by-user') {
      console.log('Popup blocked, attempting redirect sign-in');
      await signInWithRedirect(auth, googleProvider);
      throw error;
    }
    throw error;
  }
}

/**
 * Sign out current user
 */
export async function logoutFirebaseUser(): Promise<void> {
  await signOut(auth);
}

/**
 * Send password reset email
 */
export async function resetPassword(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email);
}

/**
 * Syncs and retrieves the Participant profile for a signed-in FirebaseUser
 */
export async function syncFirebaseUserDoc(fbUser: FirebaseUser): Promise<Participant> {
  const userRef = doc(db, 'users', fbUser.uid);
  const snap = await getDoc(userRef);
  const adminConfig = await getOrInitAdminConfig();

  const isSoleAdmin = isUserSingleAdmin(fbUser, adminConfig);

  if (snap.exists()) {
    const data = snap.data() as Participant & { isAdmin?: boolean };
    
    // Ensure role reflects single admin restriction
    const correctedRole: Role = isSoleAdmin ? 'admin' : (data.role === 'admin' ? 'debater' : data.role);
    
    const updated: Participant = {
      ...data,
      id: fbUser.uid,
      email: fbUser.email || data.email,
      name: fbUser.displayName || data.name,
      role: correctedRole
    };

    if (data.role !== correctedRole) {
      await updateDoc(userRef, { role: correctedRole, isAdmin: isSoleAdmin });
    }

    return updated;
  }

  // Create new profile doc for Google sign-in or first-time user
  const gradients = [
    'from-amber-400 to-orange-500',
    'from-emerald-400 to-teal-500',
    'from-blue-400 to-indigo-500',
    'from-purple-400 to-pink-500',
    'from-rose-400 to-red-500'
  ];
  const randomGrad = gradients[Math.floor(Math.random() * gradients.length)];

  const newParticipant: Participant = {
    id: fbUser.uid,
    name: fbUser.displayName || fbUser.email?.split('@')[0] || 'Orator',
    email: fbUser.email || '',
    role: isSoleAdmin ? 'admin' : 'debater',
    points: 1000,
    bio: isSoleAdmin ? 'Sole Presiding System Administrator of Zeno\'s Arena.' : 'Enthusiastic debater & speaker.',
    category: 'collegiate_debate',
    avatarColor: isSoleAdmin ? 'from-amber-400 to-yellow-600' : randomGrad,
    wins: 0,
    losses: 0
  };

  await setDoc(userRef, {
    ...newParticipant,
    isAdmin: isSoleAdmin,
    createdAt: new Date().toISOString()
  });

  await setDoc(doc(db, 'participants', fbUser.uid), newParticipant);

  return newParticipant;
}

/**
 * Update Participant in Firestore
 */
export async function saveParticipantToFirestore(participant: Participant): Promise<void> {
  try {
    await setDoc(doc(db, 'participants', participant.id), participant, { merge: true });
    await setDoc(doc(db, 'users', participant.id), participant, { merge: true });
  } catch (err) {
    console.warn('Firestore participant save skipped (offline/guest):', err);
  }
}

/**
 * Update Team in Firestore
 */
export async function saveTeamToFirestore(team: Team): Promise<void> {
  try {
    await setDoc(doc(db, 'teams', team.id), team, { merge: true });
  } catch (err) {
    console.warn('Firestore team save skipped:', err);
  }
}

/**
 * Update Match in Firestore
 */
export async function saveMatchToFirestore(match: Match): Promise<void> {
  try {
    await setDoc(doc(db, 'matches', match.id), match, { merge: true });
  } catch (err) {
    console.warn('Firestore match save skipped:', err);
  }
}

/**
 * Update Speech in Firestore
 */
export async function saveSpeechToFirestore(speech: Speech): Promise<void> {
  try {
    await setDoc(doc(db, 'speeches', speech.id), speech, { merge: true });
  } catch (err) {
    console.warn('Firestore speech save skipped:', err);
  }
}

/**
 * Creates a new 3-person parliamentary team and links all 3 members in Firestore
 */
export async function createThreePersonTeam(
  teamName: string,
  member1Id: string,
  member2Id: string,
  member3Id: string,
  participantsList: Participant[]
): Promise<Team> {
  const p1 = participantsList.find(p => p.id === member1Id);
  const p2 = participantsList.find(p => p.id === member2Id);
  const p3 = participantsList.find(p => p.id === member3Id);

  const teamId = `team-${Date.now()}`;
  const totalElo = ((p1?.points || 1000) + (p2?.points || 1000) + (p3?.points || 1000));

  const newTeam: Team = {
    id: teamId,
    name: teamName.trim() || `Triumvirate ${teamId.slice(-4)}`,
    memberIds: [member1Id, member2Id, member3Id] as [string, string, string],
    totalPoints: totalElo,
    wins: 0,
    losses: 0,
    createdAt: new Date().toISOString()
  };

  await saveTeamToFirestore(newTeam);

  // Update participants in Firestore
  const members = [p1, p2, p3];
  for (const m of members) {
    if (m) {
      const updated = { ...m, teamId: teamId };
      await saveParticipantToFirestore(updated);
    }
  }

  return newTeam;
}

/**
 * Auto-assemble a 3-person Parliamentary team from unassigned debaters
 */
export async function autoAssembleParliamentaryTeam(
  currentUser: Participant,
  allParticipants: Participant[]
): Promise<{ team: Team; updatedParticipants: Participant[] }> {
  // Find other unassigned debaters
  const unassigned = allParticipants.filter(
    p => p.id !== currentUser.id && (!p.teamId || p.teamId === '') && (p.role === 'debater' || p.category === 'collegiate_debate')
  );

  let m2Id = unassigned[0]?.id;
  let m3Id = unassigned[1]?.id;

  // If not enough unassigned in roster, create mock debate colleagues
  let createdParticipants: Participant[] = [];
  if (!m2Id) {
    const p2: Participant = {
      id: `debater-auto-${Date.now()}-1`,
      name: 'Thrasymachus of Chalcedon',
      email: 'thrasymachus@academy.edu',
      role: 'debater',
      points: 1050,
      bio: 'Fierce parliamentary orator specializing in cross-examinations.',
      category: 'collegiate_debate',
      avatarColor: 'from-amber-400 to-orange-500',
      wins: 4,
      losses: 2
    };
    createdParticipants.push(p2);
    m2Id = p2.id;
  }

  if (!m3Id) {
    const p3: Participant = {
      id: `debater-auto-${Date.now()}-2`,
      name: 'Lysias the Orator',
      email: 'lysias@agora.org',
      role: 'debater',
      points: 1120,
      bio: 'Eloquence and forensic debate specialist.',
      category: 'collegiate_debate',
      avatarColor: 'from-blue-400 to-indigo-500',
      wins: 5,
      losses: 1
    };
    createdParticipants.push(p3);
    m3Id = p3.id;
  }

  const allMerged = [...allParticipants, ...createdParticipants];
  const teamNames = [
    `${currentUser.name.split(' ')[0]}'s Coalition`,
    'The Athenian Syndicate',
    'Agora Vanguard 3v3',
    'Corinthian Dialectic',
    'Lyceum Parliamentary Prime'
  ];
  const pickedName = teamNames[Math.floor(Math.random() * teamNames.length)];

  const team = await createThreePersonTeam(
    pickedName,
    currentUser.id,
    m2Id,
    m3Id,
    allMerged
  );

  const updatedParticipants = allMerged.map(p => {
    if (p.id === currentUser.id || p.id === m2Id || p.id === m3Id) {
      return { ...p, teamId: team.id };
    }
    return p;
  });

  return { team, updatedParticipants };
}

