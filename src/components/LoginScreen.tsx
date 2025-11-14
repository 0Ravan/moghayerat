
import React, { useState } from 'react';
import { LogoIcon } from './Icons';

interface LoginScreenProps {
  onLoginSuccess: () => void;
}

// NOTE: This is a simple, hardcoded password for demonstration.
// For a real-world application, use a proper authentication system.
const SUPER_SECRET_PASSWORD = 'Recon@123';

export const LoginScreen: React.FC<LoginScreenProps> = ({ onLoginSuccess }) => {
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const handleLogin = () => {
    setError(null);
    setIsLoggingIn(true);

    // Simulate a small delay for UX
    setTimeout(() => {
      if (password === SUPER_SECRET_PASSWORD) {
        onLoginSuccess();
      } else {
        setError('رمز عبور اشتباه است.');
        setPassword('');
      }
      setIsLoggingIn(false);
    }, 300);
  };

  const handleKeyPress = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      handleLogin();
    }
  };

  return (
    <div className="min-h-screen bg-slate-900 text-slate-200 flex items-center justify-center p-4">
      <div className="w-full max-w-sm mx-auto bg-slate-800 rounded-lg shadow-xl p-8 border border-slate-700">
        <div className="flex flex-col items-center mb-6">
          <LogoIcon className="w-12 h-12 text-cyan-400 mb-3" />
          <h1 className="text-xl font-bold bg-gradient-to-r from-sky-400 to-cyan-300 bg-clip-text text-transparent">
            ابزار هوشمند مغایرت‌گیری
          </h1>
        </div>
        
        <div className="space-y-4">
          <div>
            <label htmlFor="password" className="block text-sm font-medium text-slate-300 mb-2">
              رمز عبور
            </label>
            <input
              type="password"
              id="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyPress={handleKeyPress}
              className="w-full bg-slate-700 border border-slate-600 rounded-md px-3 py-2 text-white placeholder-slate-400 focus:ring-2 focus:ring-cyan-500 focus:border-cyan-500"
              placeholder="••••••••"
              autoFocus
            />
          </div>
          {error && <p className="text-red-400 text-sm text-center">{error}</p>}
        </div>

        <div className="mt-6">
          <button
            onClick={handleLogin}
            disabled={isLoggingIn || !password}
            className="w-full px-6 py-2.5 bg-cyan-600 text-white rounded-md disabled:bg-slate-600 disabled:cursor-not-allowed hover:bg-cyan-700 transition-all duration-200 font-semibold"
          >
            {isLoggingIn ? 'در حال ورود...' : 'ورود'}
          </button>
        </div>
        <p className="text-xs text-slate-500 mt-4 text-center">
            رمز عبور پیش‌فرض: Recon@123
        </p>
      </div>
    </div>
  );
};
