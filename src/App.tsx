
import React, { useState, useCallback, useMemo } from 'react';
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
  matchType: 'cross', // Defaulting to Cross as requested
  useDate: false,
  dateWindow: 3,
  useTracking: false,
  groupingMode: 'monthly',
};

const Signature = () => (
  <div className="fixed bottom-4 right-4 z-50 animate-bounce-slow no-print">
    <div className="glass-card px-4 py-2 rounded-2xl flex items-center gap-3 hover:bg-white/10 transition-colors cursor-default">
      <div className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse"></div>
      <div className="text-right">
        <p className="text-[10px] text-slate-400 font-bold uppercase tracking-tighter">Prepared By</p>
        <p className="text-sm font-black text-white bg-gradient-to-r from-cyan-200 to-white bg-clip-text text-transparent">تنظیم کننده مهدی روان</p>
      </div>
    </div>
  </div>
);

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
    <div className="min-h-screen relative overflow-hidden font-[Vazirmatn] text-slate-200 selection:bg-cyan-500/30">
       {/* Modern Animated Background */}
       <div className="fixed inset-0 z-0 bg-[#0B0F19]">
          <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-violet-600/20 rounded-full blur-[120px] animate-pulse"></div>
          <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-cyan-600/20 rounded-full blur-[120px] animate-pulse delay-1000"></div>
          <div className="absolute top-[40%] left-[50%] transform -translate-x-1/2 -translate-y-1/2 w-[60%] h-[60%] bg-indigo-900/10 rounded-full blur-[100px]"></div>
          <div className="absolute inset-0 bg-[url('https://grainy-gradients.vercel.app/noise.svg')] opacity-[0.03]"></div>
       </div>

      <div className="relative z-10 p-4 sm:p-6 lg:p-8 max-w-[1400px] mx-auto">
        <header className="flex flex-col md:flex-row justify-between items-center pb-6 mb-8 border-b border-white/5 bg-slate-900/40 backdrop-blur-xl rounded-3xl p-6 shadow-2xl">
          <div className="flex items-center gap-5 mb-4 md:mb-0">
            <div className="p-3 bg-gradient-to-br from-cyan-400 to-indigo-600 rounded-2xl shadow-lg shadow-cyan-500/20 transform hover:scale-105 transition-transform duration-300">
                <LogoIcon className="w-8 h-8 text-white" />
            </div>
            <div>
                 <h1 className="text-2xl md:text-4xl font-black bg-gradient-to-r from-white via-cyan-100 to-indigo-200 bg-clip-text text-transparent tracking-tight">
                  مغایرت‌گیری هوشمند
                </h1>
                <p className="text-[10px] text-cyan-400/80 font-bold uppercase tracking-[0.4em] mt-1.5 ml-1">Advanced Reconciliation System</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
             {(filesLoaded) && (
                <button
                    onClick={handleReset}
                    className="px-5 py-2.5 bg-red-500/10 hover:bg-red-500/20 text-red-300 border border-red-500/20 rounded-xl transition-all duration-300 text-sm font-bold backdrop-blur-sm active:scale-95"
                >
                    شروع مجدد
                </button>
            )}
            {filesLoaded && !results && (
                <button
                onClick={handleReconcile}
                disabled={!canReconcile}
                className="px-8 py-2.5 bg-gradient-to-r from-cyan-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 text-white rounded-xl shadow-lg shadow-cyan-500/20 transition-all duration-300 font-bold disabled:opacity-50 disabled:cursor-not-allowed active:scale-95 flex items-center gap-2"
                >
                {isReconciling ? <span className="animate-pulse">در حال پردازش...</span> : 'اجرای عملیات تطبیق'}
                </button>
            )}
          </div>
        </header>

        <main className="space-y-6 pb-20">
          {!filesLoaded ? (
            <div className="animate-in fade-in slide-in-from-bottom-8 duration-700">
              <Instructions />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mt-8">
                <FileUpload 
                  id="file-a" 
                  title="فایل اول (مرجع / بانک)" 
                  onFileParsed={(name, data) => setFileA({ name, data })}
                  fileData={fileA}
                />
                <FileUpload 
                  id="file-b" 
                  title="فایل دوم (دفاتر / سیستم)" 
                  onFileParsed={(name, data) => setFileB({ name, data })}
                  fileData={fileB}
                />
              </div>
            </div>
          ) : (
            <div className="space-y-6 animate-in fade-in zoom-in-95 duration-500">
                {/* Control Panel Grid */}
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                    <div className="glass-card rounded-3xl p-6 bg-slate-900/60 hover:bg-slate-900/80 transition-colors">
                        <BalanceInput 
                        balances={balances}
                        onBalanceChange={setBalances}
                        fileAName={fileA?.name || 'فایل اول'}
                        fileBName={fileB?.name || 'فایل دوم'}
                        />
                    </div>
                    
                    <div className="glass-card rounded-3xl p-6 bg-slate-900/60 hover:bg-slate-900/80 transition-colors flex items-center">
                        <ReconciliationOptions 
                        options={reconOptions}
                        onOptionsChange={setReconOptions}
                        onApply={results ? handleReconcile : undefined}
                        />
                    </div>
                </div>

                {(isReconciling) && (
                    <div className="flex flex-col items-center justify-center py-20 glass-card rounded-3xl border-dashed border-2 border-cyan-500/30">
                         <div className="relative w-16 h-16 mb-6">
                            <div className="absolute inset-0 border-4 border-cyan-500/20 rounded-full"></div>
                            <div className="absolute inset-0 border-4 border-cyan-400 border-t-transparent rounded-full animate-spin"></div>
                         </div>
                        <p className="text-xl text-cyan-300 font-bold animate-pulse">در حال تحلیل هوشمند داده‌ها...</p>
                        <p className="text-sm text-cyan-500/60 mt-2">لطفاً شکیبا باشید</p>
                    </div>
                )}
                {results && (
                    <div className="animate-in slide-in-from-bottom-10 duration-700">
                        <ResultsDisplay 
                        results={results} 
                        fileAName={fileA?.name || 'فایل اول'} 
                        fileBName={fileB?.name || 'فایل دوم'}
                        getAiSuggestion={suggestMatch}
                        onAdvancedReconcile={handleAdvancedReconcile}
                        isAdvancedReconciling={isAdvancedReconciling}
                        groupingMode={reconOptions.groupingMode}
                        />
                    </div>
                )}
            </div>
          )}
        </main>
      </div>
      <Signature />
    </div>
  );
}
