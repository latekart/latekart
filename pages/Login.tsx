
import React, { useState, useEffect } from 'react';
import { User, UserRole } from '../types';
import { Button, Card } from '../components/Layout';
import { ADMIN_CODE, MOON_ICON, APP_NAME } from '../constants.tsx';
import { db, doc, setDoc, collection, query, where, getDocs } from '../firebase';

interface LoginProps {
  onLogin: (user: User) => void;
}

const Login: React.FC<LoginProps> = ({ onLogin }) => {
  const [loginMode, setLoginMode] = useState<'LOGIN' | 'SIGNUP' | 'ADMIN'>('LOGIN');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [adminCode, setAdminCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  
  // Lockout State
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockoutTime, setLockoutTime] = useState<number | null>(null);
  const [timeLeft, setTimeLeft] = useState(0);

  useEffect(() => {
    let timer: number;
    if (lockoutTime) {
      timer = window.setInterval(() => {
        const now = Date.now();
        const diff = Math.ceil((lockoutTime - now) / 1000);
        if (diff <= 0) {
          setLockoutTime(null);
          setFailedAttempts(0);
          setTimeLeft(0);
        } else {
          setTimeLeft(diff);
        }
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [lockoutTime]);

  const validateKIIT = (email: string) => /^\d{7,8}@kiit\.ac\.in$/.test(email);

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError('');
    
    if (loginMode === 'ADMIN') {
      if (lockoutTime) return;

      if (adminCode !== ADMIN_CODE) {
        const newAttempts = failedAttempts + 1;
        if (newAttempts >= 3) {
          setLockoutTime(Date.now() + 30000);
          setError("Too many attempts. Locked for 30s.");
        } else {
          setFailedAttempts(newAttempts);
          setError(`Invalid Admin Code. ${3 - newAttempts} attempts left.`);
        }
        return;
      }
      
      setLoading(true);
      try {
        const adminUser: User = {
          id: "system_admin_main",
          email: "admin@latekart.com",
          name: "System Admin",
          role: UserRole.ADMIN,
          isBlocked: false
        };
        onLogin(adminUser);
      } catch (err) {
        setError("Admin access failed.");
      } finally {
        setLoading(false);
      }
      return;
    }

    if (!validateKIIT(email)) {
      setError("Enter valid 7-8 digit roll no @kiit.ac.in");
      return;
    }

    if (password.length < 4) {
      setError("Password must be at least 4 characters.");
      return;
    }

    setLoading(true);
    try {
      const q = query(collection(db, "users"), where("email", "==", email));
      const querySnapshot = await getDocs(q);
      
      if (loginMode === 'SIGNUP') {
        if (!querySnapshot.empty) {
          setError("User already exists. Please login.");
          setLoading(false);
          return;
        }

        const userId = Math.random().toString(36).substr(2, 9);
        const newUser: User = {
          id: userId,
          email,
          name: email.split('@')[0],
          role: UserRole.CONSUMER,
          password: password,
          isBlocked: false
        };

        await setDoc(doc(db, "users", userId), newUser);
        onLogin(newUser);
      } else {
        if (querySnapshot.empty) {
          setError("First you need to Sign Up.");
          setLoading(false);
          return;
        }

        const userDoc = querySnapshot.docs[0];
        const userData = userDoc.data() as User;

        if (userData.isBlocked) {
          setError("Your account has been blocked.");
          setLoading(false);
          return;
        }

        if (userData.password !== password) {
          setError("Incorrect password.");
          setLoading(false);
          return;
        }

        onLogin({ ...userData, id: userDoc.id });
      }
    } catch (err) {
      setError("Database connection failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-black flex flex-col items-center justify-center p-4">
      <div className="mb-6 flex flex-col items-center animate-in fade-in duration-700">
        <div className="p-2 bg-white/5 rounded-2xl mb-2 border border-white/10 shadow-xl shadow-yellow-500/5">
          {MOON_ICON}
        </div>
        <h1 className="text-2xl font-black tracking-tighter text-white uppercase">{APP_NAME}</h1>
        <p className="text-gray-500 text-[9px] uppercase font-bold tracking-[0.2em] mt-1">KP7 AB STUDENT ONLY</p>
      </div>

      <Card className="w-full max-w-[320px] !p-6 min-h-0 flex flex-col transition-all duration-300 relative overflow-hidden">
        <div>
          <div className="flex space-x-1 p-1 bg-white/5 rounded-xl mb-6 border border-white/5">
            {(['LOGIN', 'SIGNUP', 'ADMIN'] as const).map((mode) => (
              <button 
                key={mode}
                onClick={() => { setLoginMode(mode); setShowPassword(false); setError(''); }} 
                className={`flex-1 py-1.5 text-[8px] font-black uppercase rounded-lg transition-all ${loginMode === mode ? 'bg-white text-black shadow-lg shadow-white/5' : 'text-gray-500 hover:text-white'}`}
              >
                {mode === 'SIGNUP' ? 'Sign Up' : mode === 'LOGIN' ? 'Login' : 'Admin'}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {loginMode !== 'ADMIN' ? (
              <div className="space-y-3 animate-in slide-in-from-bottom-2 duration-300">
                <div className="space-y-1">
                  <label className="text-[8px] font-black text-gray-600 uppercase ml-1 tracking-widest">KIIT Email</label>
                  <input 
                    type="email" 
                    placeholder="2523XXXX@kiit.ac.in" 
                    required 
                    className="w-full bg-black border border-white/10 rounded-xl px-4 py-3 text-[11px] focus:outline-none focus:border-white/30 transition-all placeholder:text-gray-800" 
                    value={email} 
                    onChange={(e) => setEmail(e.target.value)} 
                  />
                </div>
                <div className="space-y-1 relative">
                  <label className="text-[8px] font-black text-gray-600 uppercase ml-1 tracking-widest">Password</label>
                  <input 
                    type={showPassword ? "text" : "password"} 
                    placeholder="Password" 
                    required 
                    className="w-full bg-black border border-white/10 rounded-xl px-4 py-3 text-[11px] focus:outline-none focus:border-white/30 transition-all placeholder:text-gray-800" 
                    value={password} 
                    onChange={(e) => setPassword(e.target.value)} 
                  />
                  <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-4 top-[28px] text-gray-600 text-xs hover:text-white transition-colors">{showPassword ? '🙈' : '👁️'}</button>
                </div>
              </div>
            ) : (
              <div className="space-y-4 py-2 animate-in slide-in-from-bottom-2 duration-300 text-center">
                 <div className="mb-4">
                   <p className="text-[10px] text-white font-black uppercase tracking-[0.2em]">Security Check</p>
                 </div>
                 <div className="relative">
                   <input 
                      disabled={!!lockoutTime}
                      type={showPassword ? "text" : "password"} 
                      placeholder={lockoutTime ? `Locked (${timeLeft}s)` : "Admin Code"} 
                      required 
                      className={`w-full bg-black border ${lockoutTime ? 'border-red-500/50' : 'border-white/10'} rounded-xl px-4 py-4 text-[11px] focus:outline-none focus:border-white/30 text-center transition-all ${!showPassword ? 'tracking-[0.8em]' : 'tracking-normal'}`} 
                      value={adminCode} 
                      onChange={(e) => setAdminCode(e.target.value)} 
                    />
                    {!lockoutTime && (
                      <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 text-xs">{showPassword ? '🙈' : '👁️'}</button>
                    )}
                 </div>
              </div>
            )}
            
            {error && <p className="text-red-500 text-[9px] text-center font-black uppercase bg-red-500/10 py-2.5 rounded-xl border border-red-500/20 animate-shake">{error}</p>}
          </form>
        </div>

        <div className="mt-6">
          <Button type="submit" onClick={() => handleSubmit()} disabled={loading || !!lockoutTime} className={`w-full py-3.5 !text-[10px] font-black uppercase tracking-[0.2em] shadow-xl transition-all ${lockoutTime ? 'opacity-30' : ''}`}>
            {loading ? "Verifying..." : lockoutTime ? `Wait ${timeLeft}s` : (loginMode === 'ADMIN' ? 'Enter Shop' : loginMode === 'SIGNUP' ? 'Create Account' : 'Welcome Back')}
          </Button>
        </div>
      </Card>
    </div>
  );
};

export default Login;
