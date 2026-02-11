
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
  <div className="fixed bottom-4 right-4 z-50 animate-bounce-slow no-print">
    <div className="glass-card px-3 py-1.5 rounded-full flex items-center gap-2 hover:bg-white/10 transition-colors cursor-default border border-white/5">
      <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse shadow-[0_0_8px_cyan]"></div>
      <p className="text-[10px] font-bold text-white/70">Engineered by Mehdi Ravan</p>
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
                    className="absolute bg-white rounded-full opacity-20 animate-float"
                    style={{
                        top: p.top,
                        left: p.left,
                        width: p.size,
                        height: p.size,
                        animationDuration: p.duration,
                        animationDelay: p.delay,
                        boxShadow: `0 0 ${parseInt(p.size) * 2}px white`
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
    <div className="min-h-screen relative overflow-x-hidden font-[Vazirmatn] text-slate-200 selection:bg-cyan-500/30 bg-[#050B14]">
       
       {/* --- Dreamland Background --- */}
       <div className="fixed inset-0 z-0">
          {/* Deep Space Gradient */}
          <div className="absolute inset-0 bg-radial-gradient from-[#0f172a] via-[#020617] to-black"></div>
          
          {/* Moving Auroras */}
          <div className="absolute top-[-20%] left-[-10%] w-[50vw] h-[50vw] bg-violet-600/10 rounded-full blur-[120px] animate-blob mix-blend-screen"></div>
          <div className="absolute bottom-[-20%] right-[-10%] w-[60vw] h-[60vw] bg-cyan-600/10 rounded-full blur-[150px] animate-blob animation-delay-4000 mix-blend-screen"></div>
          <div className="absolute top-[30%] left-[40%] w-[30vw] h-[30vw] bg-indigo-500/10 rounded-full blur-[100px] animate-blob animation-delay-2000 mix-blend-screen"></div>
          
          {/* Particles */}
          <Particles />
          
          {/* Noise Texture */}
          <div className="absolute inset-0 bg-[url('https://grainy-gradients.vercel.app/noise.svg')] opacity-[0.04] mix-blend-overlay"></div>
       </div>

      <div className="relative z-10 p-4 sm:p-6 max-w-[1600px] mx-auto">
        
        {/* Header */}
        <header className="flex justify-between items-center mb-6">
            <div className="flex items-center gap-4">
                 <div className="relative group">
                    <div className="absolute inset-0 bg-cyan-500/40 blur-xl rounded-full opacity-0 group-hover:opacity-100 transition-opacity duration-500"></div>
                    <div className="relative p-2 bg-gradient-to-br from-slate-800 to-slate-900 rounded-2xl border border-white/10 shadow-2xl">
                        <LogoIcon className="w-8 h-8 text-cyan-400" />
                    </div>
                 </div>
                 <div>
                     <h1 className="text-2xl font-black text-transparent bg-clip-text bg-gradient-to-r from-white via-cyan-100 to-slate-300 tracking-tight drop-shadow-[0_0_15px_rgba(255,255,255,0.3)]">
                        مغایرت‌گیری هوشمند
                     </h1>
                 </div>
            </div>
            
             <div className="flex gap-3">
                 {filesLoaded && (
                    <button onClick={handleReset} className="glass-card px-4 py-2 rounded-xl text-xs font-bold text-red-300 hover:bg-red-500/10 hover:border-red-500/30 transition-all">
                        شروع مجدد
                    </button>
                 )}
                 {filesLoaded && !results && (
                     <button 
                        onClick={handleReconcile}
                        disabled={!canReconcile}
                        className="relative overflow-hidden px-6 py-2 rounded-xl font-bold text-white bg-cyan-600 hover:bg-cyan-500 transition-all shadow-[0_0_20px_rgba(6,182,212,0.4)] hover:shadow-[0_0_30px_rgba(6,182,212,0.6)] active:scale-95 disabled:opacity-50 disabled:shadow-none"
                     >
                        <span className="relative z-10">{isReconciling ? 'در حال پردازش...' : 'اجرای عملیات'}</span>
                        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent translate-x-[-100%] animate-shimmer"></div>
                     </button>
                 )}
             </div>
        </header>

        <main className="grid grid-cols-12 gap-6 pb-20">
            {/* Top Row: File Uploads & Settings */}
            {!results && (
                <div className="col-span-12 grid grid-cols-1 lg:grid-cols-12 gap-6 animate-in slide-in-from-bottom-6 duration-700">
                    {/* Left: Files */}
                    <div className="lg:col-span-7 xl:col-span-8 grid grid-cols-1 md:grid-cols-2 gap-4 h-full min-h-[220px]">
                        <FileUpload 
                            id="file-a" 
                            title="فایل اول" 
                            onFileParsed={(name, data) => setFileA({ name, data })}
                            fileData={fileA}
                        />
                        <FileUpload 
                            id="file-b" 
                            title="فایل دوم" 
                            onFileParsed={(name, data) => setFileB({ name, data })}
                            fileData={fileB}
                        />
                    </div>
                    
                    {/* Right: Controls (Only visible if files loaded or for layout balance) */}
                    <div className="lg:col-span-5 xl:col-span-4 glass-card rounded-3xl p-5 grid grid-cols-2 gap-4 h-full min-h-[220px]">
                         <div className="col-span-1 border-l border-white/5 pl-4">
                             <BalanceInput 
                                balances={balances}
                                onBalanceChange={setBalances}
                                fileAName={fileA?.name || 'فایل اول'}
                                fileBName={fileB?.name || 'فایل دوم'}
                             />
                         </div>
                         <div className="col-span-1">
                             <ReconciliationOptions 
                                options={reconOptions}
                                onOptionsChange={setReconOptions}
                                onApply={undefined}
                             />
                         </div>
                         {!filesLoaded && (
                             <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-[2px] rounded-3xl z-10 flex items-center justify-center">
                                 <p className="text-sm text-slate-400 bg-slate-900 px-4 py-2 rounded-full border border-white/10">منتظر بارگذاری فایل‌ها...</p>
                             </div>
                         )}
                    </div>
                </div>
            )}

            {/* Loading State */}
            {isReconciling && (
                 <div className="col-span-12 flex justify-center py-12">
                     <div className="glass-card px-8 py-6 rounded-3xl flex flex-col items-center">
                         <div className="w-12 h-12 border-4 border-cyan-500/30 border-t-cyan-400 rounded-full animate-spin mb-4 shadow-[0_0_15px_cyan]"></div>
                         <p className="text-cyan-300 font-bold animate-pulse">هوش مصنوعی در حال تحلیل...</p>
                     </div>
                 </div>
            )}

            {/* Results Area */}
            {results && (
                <div className="col-span-12 animate-in zoom-in-95 duration-500">
                    <ResultsDisplay 
                        results={results} 
                        fileAName={fileA?.name || 'فایل اول'} 
                        fileBName={fileB?.name || 'فایل دوم'}
                        getAiSuggestion={suggestMatch}
                        onAdvancedReconcile={handleAdvancedReconcile}
                        isAdvancedReconciling={isAdvancedReconciling}
                        groupingMode={reconOptions.groupingMode}
                    />
                    
                    {/* Floating Settings Trigger if needed, or inline controls */}
                    <div className="mt-6 glass-card p-4 rounded-2xl flex justify-center lg:justify-start max-w-fit mx-auto lg:mx-0">
                         <div className="flex gap-4 items-center">
                             <span className="text-xs font-bold text-slate-400 ml-2">تغییر پارامترها:</span>
                             <ReconciliationOptions 
                                options={reconOptions}
                                onOptionsChange={setReconOptions}
                                onApply={handleReconcile}
                             />
                         </div>
                    </div>
                </div>
            )}

            {/* Instructions (Bottom if files not loaded) */}
            {!filesLoaded && (
                <div className="col-span-12 mt-4 opacity-70 hover:opacity-100 transition-opacity">
                    <Instructions />
                </div>
            )}
        </main>
      </div>
      <Signature />
    </div>
  );
}
