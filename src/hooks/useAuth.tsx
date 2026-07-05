import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { 
  User, 
  onAuthStateChanged, 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  signOut as firebaseSignOut 
} from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';

interface Profile {
  id: string;
  full_name: string;
  role: 'teacher' | 'student';
  avatar_url?: string;
}

// Timeout helper to prevent offline/network hangs in Firebase Auth
const withTimeout = <T,>(promise: Promise<T>, ms = 10000): Promise<T> => {
  let timeoutId: any;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => {
      reject(new Error("Operation timed out (client offline)"));
    }, ms);
  });
  return Promise.race([
    promise.then((val) => {
      clearTimeout(timeoutId);
      return val;
    }),
    timeoutPromise
  ]);
};

interface AuthContextType {
  user: User | null;
  session: any | null; // Kept for compatibility but always null in Firebase
  profile: Profile | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<{ error: any }>;
  signUp: (email: string, password: string, fullName: string, role: 'teacher' | 'student') => Promise<{ error: any }>;
  signOut: () => Promise<void>;
  loadProfileForUser: (firebaseUser: User) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

interface AuthProviderProps {
  children: ReactNode;
}

export const AuthProvider = ({ children }: AuthProviderProps) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Set up Firebase auth state listener
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        try {
          // Fetch user profile from Firestore users collection
          const profileRef = doc(db, 'users', firebaseUser.uid);
          const profileSnap = await withTimeout(getDoc(profileRef), 10000);
          
          if (profileSnap.exists()) {
            const data = profileSnap.data();
            const loadedProfile: Profile = {
              id: firebaseUser.uid,
              full_name: data?.full_name || firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'User',
              role: data?.role || 'student',
              avatar_url: firebaseUser.photoURL || undefined
            };
            setProfile(loadedProfile);
            localStorage.setItem(`profile_${firebaseUser.uid}`, JSON.stringify(loadedProfile));
          } else {
            // First time registration / Google Sign-In, wait for manual select
            // Check if we have cached profile
            const cached = localStorage.getItem(`profile_${firebaseUser.uid}`);
            if (cached) {
              setProfile(JSON.parse(cached));
            } else {
              setProfile(null);
            }
          }
        } catch (error) {
          console.error("Error loading user profile from Firestore, using cached/fallback profile:", error);
          const cached = localStorage.getItem(`profile_${firebaseUser.uid}`);
          if (cached) {
            setProfile(JSON.parse(cached));
          } else {
            // If on auth page and no cached profile, don't set fallback profile,
            // so user is prompted to select their role (Student/Teacher)
            if (window.location.pathname === '/auth') {
              setProfile(null);
            } else {
              const fallbackProfile: Profile = {
                id: firebaseUser.uid,
                full_name: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'User',
                role: firebaseUser.email?.includes('teacher') ? 'teacher' : 'student',
                avatar_url: firebaseUser.photoURL || undefined
              };
              setProfile(fallbackProfile);
              localStorage.setItem(`profile_${firebaseUser.uid}`, JSON.stringify(fallbackProfile));
            }
          }
        }
      } else {
        setProfile(null);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const loadProfileForUser = async (firebaseUser: User) => {
    try {
      const profileRef = doc(db, 'users', firebaseUser.uid);
      const profileSnap = await withTimeout(getDoc(profileRef), 10000);
      if (profileSnap.exists()) {
        const data = profileSnap.data();
        const loadedProfile: Profile = {
          id: firebaseUser.uid,
          full_name: data?.full_name || firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'User',
          role: data?.role || 'student',
          avatar_url: firebaseUser.photoURL || undefined
        };
        setProfile(loadedProfile);
        localStorage.setItem(`profile_${firebaseUser.uid}`, JSON.stringify(loadedProfile));
      } else {
        // Fallback to cache/default if document doesn't exist
        const cached = localStorage.getItem(`profile_${firebaseUser.uid}`);
        if (cached) {
          setProfile(JSON.parse(cached));
        } else {
          const fallbackProfile: Profile = {
            id: firebaseUser.uid,
            full_name: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'User',
            role: firebaseUser.email?.includes('teacher') ? 'teacher' : 'student',
            avatar_url: firebaseUser.photoURL || undefined
          };
          setProfile(fallbackProfile);
          localStorage.setItem(`profile_${firebaseUser.uid}`, JSON.stringify(fallbackProfile));
        }
      }
    } catch (err) {
      console.error("loadProfileForUser failed, using cached/fallback profile:", err);
      const cached = localStorage.getItem(`profile_${firebaseUser.uid}`);
      if (cached) {
        setProfile(JSON.parse(cached));
      } else {
        const fallbackProfile: Profile = {
          id: firebaseUser.uid,
          full_name: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'User',
          role: firebaseUser.email?.includes('teacher') ? 'teacher' : 'student',
          avatar_url: firebaseUser.photoURL || undefined
        };
        setProfile(fallbackProfile);
        localStorage.setItem(`profile_${firebaseUser.uid}`, JSON.stringify(fallbackProfile));
      }
    }
  };

  const signIn = async (email: string, password: string) => {
    try {
      await signInWithEmailAndPassword(auth, email, password);
      return { error: null };
    } catch (error: any) {
      return { error };
    }
  };

  const signUp = async (email: string, password: string, fullName: string, role: 'teacher' | 'student') => {
    try {
      const userCredential = await createUserWithEmailAndPassword(auth, email, password);
      const firebaseUser = userCredential.user;

      // Create the profile document in Firestore users collection
      try {
        await withTimeout(setDoc(doc(db, 'users', firebaseUser.uid), {
          email: email,
          role: role,
          full_name: fullName
        }), 10000);
      } catch (dbErr) {
        console.warn("Database signup write failed/timed out, using local profile fallback:", dbErr);
      }

      const newProfile: Profile = {
        id: firebaseUser.uid,
        full_name: fullName,
        role: role,
        avatar_url: firebaseUser.photoURL || undefined
      };
      setProfile(newProfile);
      localStorage.setItem(`profile_${firebaseUser.uid}`, JSON.stringify(newProfile));

      return { error: null };
    } catch (error: any) {
      if (error.code === 'auth/email-already-in-use') {
        try {
          const userCredential = await signInWithEmailAndPassword(auth, email, password);
          const firebaseUser = userCredential.user;

          const userDocRef = doc(db, 'users', firebaseUser.uid);
          let userRole = role;
          let userFullName = fullName;

          try {
            const userDoc = await withTimeout(getDoc(userDocRef), 10000);
            if (!userDoc.exists()) {
              await withTimeout(setDoc(userDocRef, {
                email: email,
                role: role,
                full_name: fullName
              }), 10000);
            } else {
              const data = userDoc.data();
              userRole = data?.role || 'student';
              userFullName = data?.full_name || fullName;
            }
          } catch (dbErr) {
            console.warn("Database recovery query failed/timed out, checking local/defaults:", dbErr);
            const cached = localStorage.getItem(`profile_${firebaseUser.uid}`);
            if (cached) {
              const parsed = JSON.parse(cached);
              userRole = parsed.role;
              userFullName = parsed.full_name;
            }
          }

          const resolvedProfile: Profile = {
            id: firebaseUser.uid,
            full_name: userFullName,
            role: userRole as 'teacher' | 'student',
            avatar_url: firebaseUser.photoURL || undefined
          };
          setProfile(resolvedProfile);
          localStorage.setItem(`profile_${firebaseUser.uid}`, JSON.stringify(resolvedProfile));

          return { error: null };
        } catch (signInErr: any) {
          return { error };
        }
      }
      return { error };
    }
  };

  const signOut = async () => {
    if (auth.currentUser) {
      localStorage.removeItem(`profile_${auth.currentUser.uid}`);
    }
    await firebaseSignOut(auth);
    setUser(null);
    setProfile(null);
  };

  const value = {
    user,
    session: null, // Always null for Firebase
    profile,
    loading,
    signIn,
    signUp,
    signOut,
    loadProfileForUser,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};