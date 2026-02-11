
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
  matchType: 'cross',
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
    <div className="min-h-screen relative overflow-hidden font-[Vazirmatn]">
       {/* Animated Background */}
       <div className="fixed inset-0 z-0 bg-slate-950">
          <div className="absolute top-0 -left-4 w-72 h-72 bg-purple-500 rounded-full mix-blend-multiply filter blur-xl opacity-20 animate-blob"></div>
          <div className="absolute top-0 -right-4 w-72 h-72 bg-yellow-500 rounded-full mix-blend-multiply filter blur-xl opacity-20 animate-blob animation-delay-2000"></div>
          <div className="absolute -bottom-8 left-20 w-72 h-72 bg-cyan-500 rounded-full mix-blend-multiply filter blur-xl opacity-20 animate-blob animation-delay-4000"></div>
          <div className="absolute inset-0 bg-[url('https://grainy-gradients.vercel.app/noise.svg')] opacity-10"></div>
       </div>

      <div className="relative z-10 p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto">
        <header className="flex flex-col md:flex-row justify-between items-center pb-6 border-b border-white/10 mb-8 glass-card rounded-2xl p-6">
          <div className="flex items-center gap-4 mb-4 md:mb-0">
            <div className="p-2 bg-gradient-to-br from-cyan-400 to-blue-600 rounded-xl shadow-lg shadow-cyan-500/30">
                <LogoIcon className="w-8 h-8 text-white" />
            </div>
            <div>
                 <h1 className="text-2xl md:text-3xl font-black bg-gradient-to-r from-white via-cyan-100 to-blue-200 bg-clip-text text-transparent">
                  مغایرت‌گیری هوشمند
                </h1>
                <p className="text-[10px] text-cyan-200/60 font-bold uppercase tracking-[0.3em] mt-1">Enterprise Edition</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
             {(filesLoaded) && (
                <button
                    onClick={handleReset}
                    className="px-4 py-2 bg-red-500/10 hover:bg-red-500/20 text-red-300 border border-red-500/20 rounded-xl transition-all duration-300 text-sm font-bold backdrop-blur-sm"
                >
                    شروع مجدد
                </button>
            )}
            {filesLoaded && !results && (
                <button
                onClick={handleReconcile}
                disabled={!canReconcile}
                className="px-6 py-2 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white rounded-xl shadow-lg shadow-cyan-500/20 transition-all duration-300 font-bold disabled:opacity-50 disabled:cursor-not-allowed"
                >
                {isReconciling ? 'در حال پردازش...' : 'اجرای عملیات'}
                </button>
            )}
          </div>
        </header>

        <main className="space-y-6 pb-16">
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
            <div className="space-y-8 animate-in fade-in zoom-in-95 duration-500">
                <div className="glass-card rounded-2xl p-6">
                    <BalanceInput 
                    balances={balances}
                    onBalanceChange={setBalances}
                    fileAName={fileA?.name || 'فایل اول'}
                    fileBName={fileB?.name || 'فایل دوم'}
                    />
                </div>
                
                <div className="glass-card rounded-2xl p-2">
                    <ReconciliationOptions 
                    options={reconOptions}
                    onOptionsChange={setReconOptions}
                    onApply={results ? handleReconcile : undefined}
                    />
                </div>

                {(isReconciling) && (
                    <div className="flex flex-col items-center justify-center py-16 glass-card rounded-2xl border-dashed border-2 border-cyan-500/30">
                         <div className="w-12 h-12 border-4 border-cyan-500/20 border-t-cyan-500 rounded-full animate-spin mb-4"></div>
                        <p className="text-lg text-cyan-300 font-bold">در حال تحلیل داده‌ها...</p>
                    </div>
                )}
                {results && (
                    <ResultsDisplay 
                    results={results} 
                    fileAName={fileA?.name || 'فایل اول'} 
                    fileBName={fileB?.name || 'فایل دوم'}
                    getAiSuggestion={suggestMatch}
                    onAdvancedReconcile={handleAdvancedReconcile}
                    isAdvancedReconciling={isAdvancedReconciling}
                    // Pass the option directly
                    groupingMode={reconOptions.groupingMode}
                    />
                )}
            </div>
          )}
        </main>
      </div>
      <Signature />
    </div>
  );
}
