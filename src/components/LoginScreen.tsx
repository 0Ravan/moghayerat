
import React, { useState } from 'react';
import { LogoIcon } from './Icons';

interface LoginScreenProps {
  onLoginSuccess: () => void;
}

const SUPER_SECRET_PASSWORD = 'Recon@123';

export const LoginScreen: React.FC<LoginScreenProps> = ({ onLoginSuccess }) => {
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const handleLogin = () => {
    setError(null);
    setIsLoggingIn(true);

    // Simulate API delay for realism
    setTimeout(() => {
      if (password === SUPER_SECRET_PASSWORD) {
        onLoginSuccess();
      } else {
        setError('رمز عبور وارد شده نامعتبر است.');
        setPassword('');
      }
      setIsLoggingIn(false);
    }, 600);
  };

  const handleKeyPress = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      handleLogin();
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4 relative overflow-hidden font-[Vazirmatn]">
      {/* Abstract Background Elements */}
      <div className="absolute top-[-20%] left-[-10%] w-[50%] h-[50%] bg-cyan-500/10 blur-[150px] rounded-full animate-pulse"></div>
      <div className="absolute bottom-[-20%] right-[-10%] w-[50%] h-[50%] bg-indigo-500/10 blur-[150px] rounded-full animate-pulse delay-700"></div>

      <div className="w-full max-w-md mx-auto bg-slate-900/60 backdrop-blur-xl rounded-3xl shadow-2xl p-8 border border-white/5 relative z-10">
        <div className="flex flex-col items-center mb-10">
          <div className="w-24 h-24 bg-gradient-to-br from-cyan-400 to-indigo-600 rounded-2xl flex items-center justify-center shadow-lg shadow-cyan-500/20 mb-6 transform hover:rotate-3 transition-transform duration-500">
            <LogoIcon className="w-14 h-14 text-white" />
          </div>
          <h1 className="text-3xl font-black bg-gradient-to-r from-white via-slate-200 to-slate-400 bg-clip-text text-transparent mb-2">
            مغایرت‌گیری سازمانی
          </h1>
          <p className="text-slate-400 text-sm font-medium tracking-wide">نسخه پیشرفته ۳.۵</p>
        </div>
        
        <div className="space-y-6">
          <div className="space-y-2">
            <label htmlFor="password" className="block text-xs font-bold text-slate-400 uppercase tracking-wider mr-1">
              کلید امنیتی ورود
            </label>
            <div className="relative group">
              <input
                type="password"
                id="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyPress={handleKeyPress}
                className="w-full bg-slate-800/50 border border-slate-700 rounded-xl px-4 py-4 text-white placeholder-slate-600 focus:ring-2 focus:ring-cyan-500/50 focus:border-cyan-500 outline-none transition-all duration-300 text-center tracking-[0.5em] font-mono group-hover:bg-slate-800"
                placeholder="•••••••"
                autoFocus
              />
            </div>
          </div>
          
          {error && (
            <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-3 animate-in slide-in-from-top-2">
              <p className="text-red-400 text-xs text-center font-bold">{error}</p>
            </div>
          )}
        </div>

        <div className="mt-8">
          <button
            onClick={handleLogin}
            disabled={isLoggingIn || !password}
            className="w-full px-6 py-4 bg-gradient-to-r from-cyan-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 text-white rounded-xl disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-indigo-500/25 transition-all duration-300 font-bold text-lg active:scale-[0.98] flex items-center justify-center gap-2"
          >
            {isLoggingIn ? (
               <>
                 <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                 <span>در حال احراز هویت...</span>
               </>
            ) : 'ورود به داشبورد'}
          </button>
        </div>
        
        <div className="mt-8 pt-6 border-t border-slate-800/50 text-center">
          <p className="text-[10px] text-slate-600 font-mono uppercase tracking-widest">
            Protected by Enterprise Security
          </p>
        </div>
      </div>
    </div>
  );
};
