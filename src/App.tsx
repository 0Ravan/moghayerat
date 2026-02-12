
import React, { useState, useCallback, useMemo, useEffect } from 'react';
import { FileUpload } from './components/FileUpload';
import { ResultsDisplay } from './components/ResultsDisplay';
import { Instructions } from './components/Instructions';
import { ReconciliationOptions } from './components/ReconciliationOptions';
import { BalanceInput } from './components/BalanceInput';
import { reconcileTransactions, performAdvancedSumMatching } from './services/reconciliationService';
import { suggestMatch } from './services/geminiService';
import type { Transaction, ReconciliationResult, ReconciliationOptions as ReconOptionsType, BalanceInfo } from './types';
import { LogoIcon } from './components/Icons';

const initialReconOptions: ReconOptionsType = {
  matchType: 'cross',
  useDate: false,
  dateWindow: 3,
  useTracking: false,
  groupingMode: 'monthly',
};

const Signature = () => (
  <div className="fixed bottom-4 right-4 z-50 animate-bounce-slow no-print pointer-events-none">
    <div className="glass-card px-3 py-1.5 rounded-full flex items-center gap-2 border border-white/5 bg-[#190F0F]/40 backdrop-blur-md">
      <div className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse shadow-[0_0_8px_#f43f5e]"></div>
      <p className="text-[10px] font-bold text-stone-300">طراحی و توسعه: مهدی روان</p>
    </div>
  </div>
);

// Particle Generator
const Particles = () => {
    const [particles, setParticles] = useState<Array<{id: number, top: string, left: string, size: string, duration: string, delay: string}>>([]);

    useEffect(() => {
        const p = Array.from({ length: 30 }).map((_, i) => ({
            id: i,
            top: `${Math.random() * 100}%`,
            left: `${Math.random() * 100}%`,
            size: `${Math.random() * 3 + 1}px`,
            duration: `${Math.random() * 10 + 10}s`,
            delay: `${Math.random() * 5}s`
        }));
        setParticles(p);
    }, []);

    return (
        <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
             {particles.map(p => (
                 <div 
                    key={p.id}
                    className="absolute bg-rose-100 rounded-full opacity-10 animate-float"
                    style={{
                        top: p.top,
                        left: p.left,
                        width: p.size,
                        height: p.size,
                        animationDuration: p.duration,
                        animationDelay: p.delay,
                        boxShadow: `0 0 ${parseInt(p.size) * 2}px rgba(244,63,94,0.5)`
                    }}
                 />
             ))}
        </div>
    );
}

export default function App() {
  const [fileA, setFileA] = useState<{ name: string; data: Transaction[] } | null>(null);
  const [fileB, setFileB] = useState<{ name: string; data: Transaction[] } | null>(null);
  const [results, setResults] = useState<ReconciliationResult | null>(null);
  const [isReconciling, setIsReconciling] = useState<boolean>(false);
  const [isAdvancedReconciling, setIsAdvancedReconciling] = useState<boolean>(false);
  const [reconOptions, setReconOptions] = useState<ReconOptionsType>(initialReconOptions);
  const [balances, setBalances] = useState<BalanceInfo>({});

  // Helper to calculate balance: Sum(Debit) - Sum(Credit)
  const calculateBalance = (data: Transaction[]) => {
      let totalDebit = 0;
      let totalCredit = 0;
      data.forEach(t => {
          totalDebit += t.debit;
          totalCredit += t.credit;
      });
      const diff = totalDebit - totalCredit;
      return {
          amount: Math.abs(diff),
          type: diff >= 0 ? 'debit' as const : 'credit' as const
      };
  };

  const handleFileA = (name: string, data: Transaction[]) => {
      setFileA({ name, data });
      const bal = calculateBalance(data);
      setBalances(prev => ({ ...prev, balanceA: bal }));
  };

  const handleFileB = (name: string, data: Transaction[]) => {
      setFileB({ name, data });
      const bal = calculateBalance(data);
      setBalances(prev => ({ ...prev, balanceB: bal }));
  };

  const handleReconcile = useCallback(() => {
    if (fileA && fileB) {
      setIsReconciling(true);
      setResults(null); 
      setTimeout(() => {
        const reconciliationResults = reconcileTransactions(fileA.data, fileB.data, reconOptions, balances);
        setResults(reconciliationResults);
        setIsReconciling(false);
      }, 600);
    }
  }, [fileA, fileB, reconOptions, balances]);

  const handleAdvancedReconcile = useCallback(() => {
    if (!results) return;

    setIsAdvancedReconciling(true);
    setTimeout(() => { 
        const { newMatches, updatedUnmatchedA, updatedUnmatchedB } = performAdvancedSumMatching(
            results.unmatchedA,
            results.unmatchedB,
            reconOptions
        );

        if (newMatches.length > 0) {
             setResults(prevResults => ({
                ...prevResults!,
                matched: [...prevResults!.matched, ...newMatches],
                unmatchedA: updatedUnmatchedA,
                unmatchedB: updatedUnmatchedB,
            }));
        }
       
        setIsAdvancedReconciling(false);
    }, 500);
  }, [results, reconOptions]);


  const handleReset = () => {
    setFileA(null);
    setFileB(null);
    setResults(null);
    setReconOptions(initialReconOptions);
    setBalances({});
  };
  
  const filesLoaded = useMemo(() => fileA && fileB, [fileA, fileB]);
  const canReconcile = useMemo(() => filesLoaded && !isReconciling && !isAdvancedReconciling, [filesLoaded, isReconciling, isAdvancedReconciling]);

  return (
    <div className="min-h-screen relative overflow-hidden font-[Vazirmatn] text-stone-200 selection:bg-rose-500/30 bg-[#190F0F] flex flex-col md:flex-row">
       
       {/* --- Dreamland Background (Modified for #190F0F) --- */}
       <div className="fixed inset-0 z-0 pointer-events-none">
          {/* Deep Space Gradient - Warmer/Reddish */}
          <div className="absolute inset-0 bg-radial-gradient from-[#2a1a1a] via-[#190F0F] to-black"></div>
          
          {/* Moving Auroras - Rose & Amber tones */}
          <div className="absolute top-[-20%] left-[-10%] w-[50vw] h-[50vw] bg-rose-900/20 rounded-full blur-[120px] animate-blob mix-blend-screen"></div>
          <div className="absolute bottom-[-20%] right-[-10%] w-[60vw] h-[60vw] bg-amber-900/10 rounded-full blur-[150px] animate-blob animation-delay-4000 mix-blend-screen"></div>
          <div className="absolute top-[30%] left-[40%] w-[30vw] h-[30vw] bg-red-900/10 rounded-full blur-[100px] animate-blob animation-delay-2000 mix-blend-screen"></div>
          
          {/* Particles */}
          <Particles />
          
          {/* Noise Texture */}
          <div className="absolute inset-0 bg-[url('https://grainy-gradients.vercel.app/noise.svg')] opacity-[0.04] mix-blend-overlay"></div>
       </div>

       {/* --- Main Content Area (Right in RTL) --- */}
       <main className="relative z-10 flex-1 p-4 md:p-8 overflow-y-auto h-screen custom-scrollbar order-1 md:order-1 transition-all duration-500">
            {/* Header */}
            <header className="flex justify-between items-center mb-8 bg-[#140c0c]/60 backdrop-blur-md p-4 rounded-2xl border border-white/5">
                <div>
                     <h1 className="text-2xl font-black text-transparent bg-clip-text bg-gradient-to-r from-stone-100 via-rose-100 to-stone-400 tracking-tight drop-shadow-[0_0_15px_rgba(244,63,94,0.3)]">
                        سامانه مغایرت‌گیری
                     </h1>
                     <p className="text-[10px] text-stone-500 font-bold tracking-[0.3em] mt-1 opacity-70">Financial Reconciliation System</p>
                </div>
            </header>

            {/* Content Switcher */}
            <div className="space-y-6 pb-20">
                {!results ? (
                    <div className="animate-in slide-in-from-bottom-6 duration-700">
                         {/* Upload Area */}
                        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 mb-8 items-start">
                            <div className="w-full">
                                <FileUpload 
                                    id="file-a" 
                                    title="فایل اول (مرجع)" 
                                    onFileParsed={handleFileA}
                                    fileData={fileA}
                                    onClear={() => { setFileA(null); setBalances(b => ({...b, balanceA: undefined})); }}
                                />
                            </div>
                            <div className="w-full">
                                <FileUpload 
                                    id="file-b" 
                                    title="فایل دوم (دفاتر)" 
                                    onFileParsed={handleFileB}
                                    fileData={fileB}
                                    onClear={() => { setFileB(null); setBalances(b => ({...b, balanceB: undefined})); }}
                                />
                            </div>
                        </div>

                         {/* Loading State */}
                        {isReconciling && (
                            <div className="flex justify-center py-12">
                                <div className="glass-card px-8 py-6 rounded-3xl flex flex-col items-center">
                                    <div className="w-12 h-12 border-4 border-rose-500/30 border-t-rose-400 rounded-full animate-spin mb-4 shadow-[0_0_15px_#fb7185]"></div>
                                    <p className="text-rose-300 font-bold animate-pulse">سیستم در حال پردازش اطلاعات...</p>
                                </div>
                            </div>
                        )}

                        {!filesLoaded && !isReconciling && (
                             <div className="opacity-70 hover:opacity-100 transition-opacity">
                                <Instructions />
                            </div>
                        )}
                    </div>
                ) : (
                    <div className="animate-in zoom-in-95 duration-500">
                        <ResultsDisplay 
                            results={results} 
                            fileAName={fileA?.name || 'فایل اول'} 
                            fileBName={fileB?.name || 'فایل دوم'}
                            getAiSuggestion={suggestMatch}
                            onAdvancedReconcile={handleAdvancedReconcile}
                            isAdvancedReconciling={isAdvancedReconciling}
                            groupingMode={reconOptions.groupingMode}
                            allRowsA={fileA?.data || []}
                            allRowsB={fileB?.data || []}
                        />
                    </div>
                )}
            </div>
       </main>

       {/* --- Settings Dock (Left in RTL) --- */}
       <aside className="relative z-20 w-full md:w-80 lg:w-96 bg-[#0a0505]/60 backdrop-blur-2xl border-t md:border-t-0 md:border-r border-white/10 p-6 flex flex-col gap-6 order-2 md:order-2 md:h-screen md:sticky md:top-0 overflow-y-auto custom-scrollbar shadow-2xl">
            <div className="flex items-center gap-3 mb-2">
                 <div className="p-2 bg-gradient-to-br from-rose-900 to-black rounded-xl border border-white/10 shadow-lg">
                    <LogoIcon className="w-6 h-6 text-rose-400" />
                 </div>
                 <h2 className="text-lg font-bold text-stone-200">پنل تنظیمات</h2>
            </div>

            <div className={`space-y-6 transition-all duration-500 ${filesLoaded ? 'opacity-100 translate-y-0' : 'opacity-40 grayscale pointer-events-none'}`}>
                {/* Balance Input Section */}
                <div className="glass-card p-4 rounded-2xl bg-[#140c0c]/40 border border-white/5">
                    <BalanceInput 
                        balances={balances}
                        onBalanceChange={setBalances}
                        fileAName={fileA?.name || 'فایل اول'}
                        fileBName={fileB?.name || 'فایل دوم'}
                    />
                </div>

                {/* Options Section */}
                <div className="glass-card p-4 rounded-2xl bg-[#140c0c]/40 border border-white/5">
                    <ReconciliationOptions 
                        options={reconOptions}
                        onOptionsChange={setReconOptions}
                        onApply={results ? handleReconcile : undefined}
                    />
                </div>

                {/* Action Buttons */}
                <div className="pt-4 border-t border-white/5 flex flex-col gap-3">
                    {filesLoaded && !results && (
                        <button 
                            onClick={handleReconcile}
                            disabled={!canReconcile}
                            className="w-full py-3 bg-gradient-to-r from-rose-700 to-red-900 hover:from-rose-600 hover:to-red-800 text-white rounded-xl shadow-[0_0_20px_rgba(225,29,72,0.3)] transition-all font-bold text-sm active:scale-95 disabled:opacity-50 disabled:shadow-none relative overflow-hidden group"
                        >
                            <span className="relative z-10">{isReconciling ? 'در حال پردازش...' : 'اجرای عملیات مغایرت‌گیری'}</span>
                            <div className="absolute inset-0 bg-white/20 translate-x-[-100%] group-hover:animate-shimmer"></div>
                        </button>
                    )}
                    
                    {filesLoaded && (
                         <button onClick={handleReset} className="w-full py-3 bg-[#1a1010] hover:bg-red-500/10 text-stone-400 hover:text-red-400 border border-white/5 hover:border-red-500/30 rounded-xl transition-all font-bold text-xs">
                            شروع مجدد / بارگذاری فایل جدید
                        </button>
                    )}
                </div>
            </div>
            
            {!filesLoaded && (
                <div className="mt-auto p-4 rounded-xl bg-rose-500/5 border border-rose-500/10 text-center">
                    <p className="text-xs text-rose-400/80 leading-relaxed">
                        برای فعال شدن تنظیمات، لطفاً فایل‌های اکسل خود را در بخش مربوطه بارگذاری نمایید.
                    </p>
                </div>
            )}
       </aside>

      <Signature />
    </div>
  );
}
