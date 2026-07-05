import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { auth, db } from '../lib/firebase';
import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { BookOpen, BrainCircuit, LineChart, Landmark, ShieldCheck, Mail, Lock, User, UserCheck } from 'lucide-react';

// Timeout helper to prevent offline hangs in Auth component queries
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

export default function AuthPage() {
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<'student' | 'teacher'>('student');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showGoogleRoleSelection, setShowGoogleRoleSelection] = useState(false);
  const [tempGoogleUser, setTempGoogleUser] = useState<any>(null);
  
  const { signIn, signUp, loadProfileForUser } = useAuth();
  const navigate = useNavigate();

  // 1. Email and Password Login / Signup
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    
    if (!email || !password) {
      setError('Please fill in all fields.');
      return;
    }
    
    if (isSignUp && !fullName.trim()) {
      setError('Please enter your full name.');
      return;
    }

    setLoading(true);
    try {
      let resolvedRole: 'teacher' | 'student' = role;

      if (isSignUp) {
        const { error: signUpError } = await signUp(email, password, fullName, role);
        if (signUpError) throw signUpError;
        resolvedRole = role;
      } else {
        const { error: signInError } = await signIn(email, password);
        if (signInError) throw signInError;
        
        // Fetch user profile from Firestore users collection
        const firebaseUser = auth.currentUser;
        if (firebaseUser) {
          try {
            const userDoc = await withTimeout(getDoc(doc(db, "users", firebaseUser.uid)), 10000);
            resolvedRole = userDoc.exists() ? (userDoc.data().role as 'teacher' | 'student') : 'student';
          } catch (dbErr) {
            console.warn("Direct profile query failed/timed out, using email defaults/local cache:", dbErr);
            const cached = localStorage.getItem(`profile_${firebaseUser.uid}`);
            if (cached) {
              resolvedRole = JSON.parse(cached).role;
            } else {
              resolvedRole = firebaseUser.email?.includes('teacher') ? 'teacher' : 'student';
            }
          }
        }
      }
      
      // Route based on fetched role
      navigate('/');
    } catch (err: any) {
      setError(err.message?.replace("Firebase: ", "") || 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  // 2. Google Sign-In Method
  const handleGoogleSignIn = async () => {
    setError('');
    setLoading(true);
    const provider = new GoogleAuthProvider();
    try {
      const result = await signInWithPopup(auth, provider);
      const firebaseUser = result.user;

      try {
        // Check if user document exists in users collection
        const userDocRef = doc(db, "users", firebaseUser.uid);
        const userDoc = await withTimeout(getDoc(userDocRef), 10000);

        if (!userDoc.exists()) {
          const cached = localStorage.getItem(`profile_${firebaseUser.uid}`);
          if (cached) {
            await loadProfileForUser(firebaseUser);
            navigate('/');
          } else {
            setTempGoogleUser(firebaseUser);
            setShowGoogleRoleSelection(true);
            setLoading(false);
          }
        } else {
          await loadProfileForUser(firebaseUser);
          navigate('/');
        }
      } catch (dbErr) {
        console.warn("Google sign-in profile query failed/timed out, checking cache or asking role:", dbErr);
        const cached = localStorage.getItem(`profile_${firebaseUser.uid}`);
        if (cached) {
          await loadProfileForUser(firebaseUser);
          navigate('/');
        } else {
          setTempGoogleUser(firebaseUser);
          setShowGoogleRoleSelection(true);
          setLoading(false);
        }
      }
    } catch (err: any) {
      setError(err.message?.replace("Firebase: ", "") || 'Google sign-in failed');
      setLoading(false);
    }
  };

  const handleGoogleRoleSelect = async (selectedRole: 'teacher' | 'student') => {
    const userToUse = tempGoogleUser || auth.currentUser;
    if (!userToUse) return;
    setLoading(true);
    try {
      const userDocRef = doc(db, "users", userToUse.uid);
      const dataToWrite: any = {
        email: userToUse.email || '',
        role: selectedRole,
        full_name: userToUse.displayName || userToUse.email?.split('@')[0] || 'User'
      };
      if (userToUse.photoURL) {
        dataToWrite.avatar_url = userToUse.photoURL;
      }
      try {
        await withTimeout(setDoc(userDocRef, dataToWrite), 10000);
      } catch (dbErr) {
        console.warn("Database google role write failed/timed out, setting local profile fallback:", dbErr);
      }
      
      const localProfile = {
        id: userToUse.uid,
        full_name: dataToWrite.full_name,
        role: selectedRole,
        avatar_url: userToUse.photoURL || undefined
      };
      localStorage.setItem(`profile_${userToUse.uid}`, JSON.stringify(localProfile));
      
      await loadProfileForUser(userToUse);
      setShowGoogleRoleSelection(false);
      navigate('/');
    } catch (err: any) {
      setError(err.message?.replace("Firebase: ", "") || 'Failed to complete Google registration');
    } finally {
      setLoading(false);
    }
  };

  if (showGoogleRoleSelection) {
    return (
      <div style={{ display: 'flex', minHeight: '100vh', backgroundColor: '#f8fafc', alignItems: 'center', justifyContent: 'center', fontFamily: 'system-ui, -apple-system, sans-serif', padding: '20px' }}>
        <div style={{ width: '100%', maxWidth: '450px', backgroundColor: '#ffffff', padding: '40px', borderRadius: '16px', border: '1px solid #e2e8f0', boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.05)', textAlign: 'center' }}>
          <Landmark style={{ width: '48px', height: '48px', color: '#2563eb', margin: '0 auto 16px auto' }} />
          <h2 style={{ fontSize: '24px', fontWeight: '700', color: '#1e293b', margin: '0 0 10px 0' }}>Select Your Role</h2>
          <p style={{ fontSize: '14px', color: '#64748b', margin: '0 0 28px 0', lineHeight: '1.5' }}>
            Are you registering at NexStep as a Teacher or a Student? This will configure your learning dashboard layout.
          </p>
          
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <button 
              onClick={() => handleGoogleRoleSelect('student')}
              disabled={loading}
              style={{ 
                width: '100%', 
                padding: '14px', 
                background: '#ffffff', 
                color: '#1e293b', 
                border: '2px solid #cbd5e1', 
                borderRadius: '8px', 
                fontWeight: '600', 
                fontSize: '15px',
                cursor: 'pointer',
                transition: 'all 0.2s',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px'
              }}
            >
              <User style={{ width: '18px', height: '18px' }} />
              I am a Student
            </button>
            
            <button 
              onClick={() => handleGoogleRoleSelect('teacher')}
              disabled={loading}
              style={{ 
                width: '100%', 
                padding: '14px', 
                background: '#ffffff', 
                color: '#1e293b', 
                border: '2px solid #cbd5e1', 
                borderRadius: '8px', 
                fontWeight: '600', 
                fontSize: '15px',
                cursor: 'pointer',
                transition: 'all 0.2s',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px'
              }}
            >
              <UserCheck style={{ width: '18px', height: '18px' }} />
              I am a Teacher
            </button>
          </div>
          
          <button
            onClick={() => {
              setShowGoogleRoleSelection(false);
              setTempGoogleUser(null);
            }}
            style={{ marginTop: '24px', background: 'none', border: 'none', color: '#64748b', fontSize: '13px', cursor: 'pointer', textDecoration: 'underline' }}
          >
            Cancel Registration
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', minHeight: '100vh', backgroundColor: '#f8fafc', fontFamily: 'system-ui, -apple-system, sans-serif' }}>
      
      {/* Left Panel - Feature Presentation (hidden on small screens) */}
      <div className="hidden lg:flex" style={{ flex: 1.2, background: 'linear-gradient(135deg, #0f172a 0%, #1e1b4b 100%)', padding: '60px', color: '#ffffff', flexDirection: 'column', justifyContent: 'space-between', position: 'relative', overflow: 'hidden' }}>
        {/* Subtle ambient gradients */}
        <div style={{ position: 'absolute', top: '-10%', right: '-10%', width: '400px', height: '400px', background: '#312e81', filter: 'blur(120px)', borderRadius: '50%', opacity: 0.4 }}></div>
        <div style={{ position: 'absolute', bottom: '-10%', left: '-10%', width: '400px', height: '400px', background: '#581c87', filter: 'blur(120px)', borderRadius: '50%', opacity: 0.3 }}></div>
        
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Landmark style={{ width: '32px', height: '32px', color: '#818cf8' }} />
            <h1 style={{ fontSize: '32px', fontWeight: '800', letterSpacing: '-0.5px', margin: '0', background: 'linear-gradient(to right, #818cf8, #c084fc)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>NexStep</h1>
          </div>
          <p style={{ fontSize: '14px', color: '#94a3b8', margin: '8px 0 0 0' }}>NexStep — Next-Gen AI Learning Management System</p>
        </div>

        <div style={{ margin: '40px 0', zIndex: 1 }}>
          <h2 style={{ fontSize: '26px', fontWeight: '700', marginBottom: '28px', color: '#f8fafc', letterSpacing: '-0.3px' }}>Unlock Your Academic Potential</h2>
          
          <div style={{ display: 'flex', flexDirection: 'column', gap: '30px' }}>
            {/* Feature 1 */}
            <div style={{ display: 'flex', gap: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '46px', height: '46px', borderRadius: '12px', background: 'rgba(129, 140, 248, 0.15)', color: '#818cf8', flexShrink: 0 }}>
                <BookOpen style={{ width: '22px', height: '22px' }} />
              </div>
              <div>
                <h4 style={{ margin: '0 0 4px 0', fontSize: '16px', fontWeight: '600', color: '#f1f5f9' }}>Interactive Course Rooms</h4>
                <p style={{ margin: '0', fontSize: '14px', color: '#94a3b8', lineHeight: '1.5' }}>Students browse and self-enroll in courses, view uploaded reading materials, and launch curriculum-linked quiz engines.</p>
              </div>
            </div>

            {/* Feature 2 */}
            <div style={{ display: 'flex', gap: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '46px', height: '46px', borderRadius: '12px', background: 'rgba(192, 132, 252, 0.15)', color: '#c084fc', flexShrink: 0 }}>
                <BrainCircuit style={{ width: '22px', height: '22px' }} />
              </div>
              <div>
                <h4 style={{ margin: '0 0 4px 0', fontSize: '16px', fontWeight: '600', color: '#f1f5f9' }}>AI Quiz Generator & MCQ Workspace</h4>
                <p style={{ margin: '0', fontSize: '14px', color: '#94a3b8', lineHeight: '1.5' }}>Teachers upload modules and generate multi-choice quizzes instantly using mock AI prompts. Complete question editor controls pointing weights and choices.</p>
              </div>
            </div>

            {/* Feature 3 */}
            <div style={{ display: 'flex', gap: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '46px', height: '46px', borderRadius: '12px', background: 'rgba(244, 114, 182, 0.15)', color: '#f472b6', flexShrink: 0 }}>
                <LineChart style={{ width: '22px', height: '22px' }} />
              </div>
              <div>
                <h4 style={{ margin: '0 0 4px 0', fontSize: '16px', fontWeight: '600', color: '#f1f5f9' }}>Visual Grade Scoreboards</h4>
                <p style={{ margin: '0', fontSize: '14px', color: '#94a3b8', lineHeight: '1.5' }}>Taking a quiz automatically writes percentages to Firestore. Real-time class charts populate teacher statistics, and score histories display on student pages.</p>
              </div>
            </div>
          </div>
        </div>

        <div style={{ fontSize: '12px', color: '#64748b', borderTop: '1px solid #1e293b', paddingTop: '20px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <ShieldCheck style={{ width: '16px', height: '16px', color: '#34d399' }} />
          <span>Secured with Firebase Authentication & Firestore Security.</span>
        </div>
      </div>

      {/* Right Panel - Login Card Container */}
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '40px' }}>
        <div style={{ width: '100%', maxWidth: '400px', backgroundColor: '#ffffff', padding: '40px', borderRadius: '16px', border: '1px solid #e2e8f0', boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.05)' }}>
          <div style={{ textAlign: 'center', marginBottom: '28px' }}>
            <Landmark style={{ width: '40px', height: '40px', color: '#2563eb', margin: '0 auto 12px auto' }} />
            <h2 style={{ fontSize: '24px', fontWeight: '700', color: '#1e293b', margin: '0 0 6px 0' }}>
              {isSignUp ? 'Create your Account' : 'Welcome Back'}
            </h2>
            <p style={{ fontSize: '14px', color: '#64748b', margin: '0' }}>
              {isSignUp ? 'Start your educational pathway today' : 'Log in to access your dashboard'}
            </p>
          </div>
          
          {error && (
            <p style={{ color: '#ef4444', fontSize: '13px', backgroundColor: '#fef2f2', padding: '10px 12px', borderRadius: '8px', border: '1px solid #fee2e2', marginTop: '0', marginBottom: '20px', lineHeight: '1.4' }}>
              {error}
            </p>
          )}
          
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {isSignUp && (
              <>
                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: '#475569', marginBottom: '6px' }}>Full Name</label>
                  <div style={{ position: 'relative' }}>
                    <User style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', width: '16px', height: '16px', color: '#94a3b8' }} />
                    <input 
                      type="text" 
                      placeholder="Mohanapriya K"
                      value={fullName} 
                      onChange={(e) => setFullName(e.target.value)} 
                      style={{ width: '100%', padding: '10px 10px 10px 38px', border: '1px solid #cbd5e1', borderRadius: '8px', boxSizing: 'border-box', fontSize: '14px', outline: 'none' }}
                    />
                  </div>
                </div>
                
                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: '#475569', marginBottom: '8px' }}>Select Account Type</label>
                  <div style={{ display: 'flex', gap: '12px' }}>
                    <button 
                      type="button"
                      onClick={() => setRole('student')}
                      style={{ 
                        flex: 1, 
                        padding: '10px', 
                        background: role === 'student' ? '#2563eb' : '#ffffff', 
                        color: role === 'student' ? '#ffffff' : '#475569', 
                        border: '1px solid ' + (role === 'student' ? '#2563eb' : '#cbd5e1'), 
                        borderRadius: '8px', 
                        fontWeight: '600', 
                        fontSize: '13px',
                        cursor: 'pointer',
                        transition: 'all 0.15s ease',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '6px'
                      }}
                    >
                      <User style={{ width: '15px', height: '15px' }} />
                      Student
                    </button>
                    <button 
                      type="button"
                      onClick={() => setRole('teacher')}
                      style={{ 
                        flex: 1, 
                        padding: '10px', 
                        background: role === 'teacher' ? '#2563eb' : '#ffffff', 
                        color: role === 'teacher' ? '#ffffff' : '#475569', 
                        border: '1px solid ' + (role === 'teacher' ? '#2563eb' : '#cbd5e1'), 
                        borderRadius: '8px', 
                        fontWeight: '600', 
                        fontSize: '13px',
                        cursor: 'pointer',
                        transition: 'all 0.15s ease',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '6px'
                      }}
                    >
                      <UserCheck style={{ width: '15px', height: '15px' }} />
                      Teacher
                    </button>
                  </div>
                </div>
              </>
            )}

            <div>
              <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: '#475569', marginBottom: '6px' }}>Email Address</label>
              <div style={{ position: 'relative' }}>
                <Mail style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', width: '16px', height: '16px', color: '#94a3b8' }} />
                <input 
                  type="email" 
                  placeholder="you@university.edu"
                  value={email} 
                  onChange={(e) => setEmail(e.target.value)} 
                  style={{ width: '100%', padding: '10px 10px 10px 38px', border: '1px solid #cbd5e1', borderRadius: '8px', boxSizing: 'border-box', fontSize: '14px', outline: 'none' }}
                />
              </div>
            </div>
            
            <div>
              <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: '#475569', marginBottom: '6px' }}>Password</label>
              <div style={{ position: 'relative' }}>
                <Lock style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', width: '16px', height: '16px', color: '#94a3b8' }} />
                <input 
                  type="password" 
                  placeholder="••••••••"
                  value={password} 
                  onChange={(e) => setPassword(e.target.value)} 
                  style={{ width: '100%', padding: '10px 10px 10px 38px', border: '1px solid #cbd5e1', borderRadius: '8px', boxSizing: 'border-box', fontSize: '14px', outline: 'none' }}
                />
              </div>
            </div>

            <button 
              type="submit" 
              disabled={loading}
              style={{ 
                width: '100%', 
                padding: '12px', 
                background: '#2563eb', 
                color: '#fff', 
                border: 'none', 
                borderRadius: '8px', 
                fontWeight: '600', 
                fontSize: '14px',
                cursor: 'pointer',
                opacity: loading ? 0.7 : 1,
                marginTop: '8px',
                transition: 'background 0.2s'
              }}
            >
              {loading ? 'Processing...' : (isSignUp ? 'Sign Up' : 'Sign In')}
            </button>
          </form>

          <p style={{ textAlign: 'center', fontSize: '14px', color: '#64748b', margin: '20px 0 0 0' }}>
            {isSignUp ? 'Already have an account? ' : "Don't have an account? "}
            <span 
              onClick={() => { setIsSignUp(!isSignUp); setError(''); }} 
              style={{ color: '#2563eb', fontWeight: '600', cursor: 'pointer', textDecoration: 'none' }}
            >
              {isSignUp ? 'Sign In' : 'Sign Up'}
            </span>
          </p>

          <div style={{ display: 'flex', alignItems: 'center', margin: '24px 0', color: '#cbd5e1' }}>
            <div style={{ flex: 1, height: '1px', backgroundColor: '#e2e8f0' }}></div>
            <span style={{ padding: '0 12px', color: '#94a3b8', fontSize: '11px', fontWeight: '600' }}>OR</span>
            <div style={{ flex: 1, height: '1px', backgroundColor: '#e2e8f0' }}></div>
          </div>

          {/* Google Button */}
          <button 
            onClick={handleGoogleSignIn} 
            disabled={loading}
            style={{ 
              width: '100%', 
              padding: '10px 12px', 
              background: '#ffffff', 
              color: '#334155', 
              border: '1px solid #cbd5e1', 
              borderRadius: '8px', 
              fontWeight: '600', 
              fontSize: '14px',
              display: 'flex', 
              alignItems: 'center', 
              justifyContent: 'center', 
              gap: '8px', 
              cursor: 'pointer',
              opacity: loading ? 0.7 : 1,
              transition: 'background 0.2s'
            }}
          >
            <svg width="18" height="18" viewBox="0 0 18 18" style={{ display: 'block' }}>
              <path fill="#4285F4" d="M17.64 9.2c0-.63-.06-1.25-.16-1.84H9v3.47h4.84c-.21 1.12-.84 2.07-1.79 2.7v2.24h2.9c1.69-1.55 2.69-3.85 2.69-6.57z"/>
              <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.9-2.24c-.8.54-1.84.87-3.06.87-2.35 0-4.34-1.58-5.05-3.72H.95v2.3A9 9 0 0 0 9 18z"/>
              <path fill="#FBBC05" d="M3.95 10.73A5.4 5.4 0 0 1 3.6 9c0-.6.12-1.17.35-1.73V4.96H.95A9 9 0 0 0 0 9c0 1.45.34 2.84.95 4.07l3-2.34z"/>
              <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35L15 2.1A9 9 0 0 0 .95 4.96l3 2.34c.71-2.14 2.7-3.72 5.05-3.72z"/>
            </svg>
            Continue with Google
          </button>
        </div>
      </div>
    </div>
  );
}