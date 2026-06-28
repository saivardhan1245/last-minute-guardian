import React, { useState } from "react";
import { 
  createUserWithEmailAndPassword, 
  signInWithEmailAndPassword 
} from "firebase/auth";
import { Shield, Loader2 } from "lucide-react";
import { auth } from "../lib/firebase";
import { wipeAllUserData } from "../lib/db";

export function AuthScreen() {
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      if (isSignUp) {
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        await wipeAllUserData(userCredential.user.uid);
      } else {
        await signInWithEmailAndPassword(auth, email, password);
      }
    } catch (err: any) {
      console.error(err);
      setError(err.message || "An authentication error occurred.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0c0c0e] text-slate-150 flex flex-col justify-center items-center p-6 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-zinc-900 via-[#0c0c0e] to-black">
      <div className="w-full max-w-sm card-brutal-dark p-8 md:p-10 relative overflow-hidden bg-gradient-to-br from-[#121215] to-[#1a1a20]">
        
        {/* Header Block */}
        <div className="relative z-10 flex flex-col items-center mb-6">
          <div className="w-16 h-16 rounded-2xl bg-amber-500 text-black border-4 border-black flex items-center justify-center font-black text-3xl shadow-[4px_4px_0px_#000000] mb-5">
            📅
          </div>
          <span className="text-[10px] font-black bg-black text-amber-500 border border-amber-500/40 px-3 py-1 rounded-full uppercase tracking-widest font-mono shadow-[2px_2px_0px_rgba(0,0,0,0.5)]">
            Sign In
          </span>
          <h2 className="text-3xl font-black font-display tracking-tight text-white mt-3 uppercase italic text-center text-shadow-sm">
            {isSignUp ? "Create Account" : "Welcome Back"}
          </h2>
          <p className="text-xs text-slate-400 mt-2 text-center max-w-xs font-sans leading-relaxed">
            {isSignUp 
              ? "Sign up to organize your tasks, deadlines, and schedule."
              : "Welcome back. Sign in to view your deadlines and calendar."}
          </p>
        </div>

        {error && (
          <div className="bg-red-500 border-3 border-black text-white text-xs p-3.5 rounded-xl mb-5 text-center font-mono font-bold shadow-[3px_3px_0px_#000000]">
            ⚠️ {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 relative z-10 font-mono">
          <div>
            <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5 font-mono">
              Email Address
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="e.g. you@domain.com"
              className="w-full bg-black border-2 border-slate-700 focus:border-amber-500 p-4 rounded-xl text-slate-100 placeholder-slate-700 focus:outline-none text-sm transition-all shadow-[inner_0_2px_4px_rgba(0,0,0,0.4)]"
            />
          </div>

          <div>
            <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5 font-mono">
              Password
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full bg-black border-2 border-slate-700 focus:border-amber-500 p-4 rounded-xl text-slate-100 placeholder-slate-700 focus:outline-none text-xs transition-all shadow-[inner_0_2px_4px_rgba(0,0,0,0.4)]"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full btn-brutal-orange py-4 rounded-xl flex items-center justify-center gap-2 text-sm tracking-wide cursor-pointer mt-6"
          >
            {loading ? (
              <>
                <Loader2 size={14} className="animate-spin" />
                <span>Processing...</span>
              </>
            ) : (
              <span>{isSignUp ? "Sign Up" : "Sign In"}</span>
            )}
          </button>
        </form>

        <div className="relative z-10 text-center mt-6">
          <button
            onClick={() => {
              setIsSignUp(!isSignUp);
              setError("");
            }}
            className="text-xs text-slate-400 hover:text-amber-500 font-bold tracking-wider font-mono uppercase underline transition cursor-pointer"
          >
            {isSignUp ? "Already have an account? Sign in" : "Need an account? Sign up"}
          </button>
        </div>
      </div>
    </div>
  );
}
