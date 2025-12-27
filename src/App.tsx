
import React, { useState, useCallback, useMemo, useEffect } from 'react';
import { FileUpload } from './components/FileUpload';
import { ResultsDisplay } from './components/ResultsDisplay';
import { Instructions } from './components/Instructions';
import { ReconciliationOptions } from './components/ReconciliationOptions';
import { BalanceInput } from './components/BalanceInput';
import { reconcileTransactions, performAdvancedSumMatching } from './services/reconciliationService';
import { suggestMatch } from './services/geminiService';
import type { Transaction, ReconciliationResult, AISuggestion, ReconciliationOptions as ReconOptionsType, BalanceInfo } from './types';
import { LogoIcon } from './components/Icons';
import { LoginScreen } from './components/LoginScreen';

const initialReconOptions: ReconOptionsType = {
  matchType: 'cross',
  useDate: false,
  dateWindow: 3,
  useTracking: false,
};

export default function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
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
        // Reconcile ALL data. Filtering happens in the View (ResultsDisplay)
        const reconciliationResults = reconcileTransactions(fileA.data, fileB.data, reconOptions, balances);
        setResults(reconciliationResults);
        setIsReconciling(false);
      }, 500);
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

  if (!isAuthenticated) {
    return <LoginScreen onLoginSuccess={() => setIsAuthenticated(true)} />;
  }

  return (
    <div className="min-h-screen bg-slate-900 text-slate-200 p-4 sm:p-6 lg:p-8">
      <div className="max-w-7xl mx-auto">
        <header className="flex flex-col sm:flex-row justify-between items-center pb-6 border-b border-slate-700 mb-8">
          <div className="flex items-center gap-3 mb-4 sm:mb-0">
            <LogoIcon className="w-10 h-10 text-cyan-400" />
            <h1 className="text-2xl md:text-3xl font-bold bg-gradient-to-r from-sky-400 to-cyan-300 bg-clip-text text-transparent">
              ابزار هوشمند مغایرت‌گیری
            </h1>
          </div>
          <div className="flex items-center gap-4">
             {(filesLoaded) && (
                <button
                    onClick={handleReset}
                    className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-md transition-colors duration-200"
                >
                    بارگذاری مجدد فایل‌ها
                </button>
            )}
            {filesLoaded && (
                <button
                onClick={handleReconcile}
                disabled={!canReconcile}
                className="px-6 py-2 bg-cyan-600 text-white rounded-md disabled:bg-slate-600 disabled:cursor-not-allowed hover:bg-cyan-700 transition-all duration-200 font-semibold"
                >
                {isReconciling ? 'در حال پردازش...' : (results ? 'بروزرسانی نتایج' : 'اجرای مغایرت‌گیری')}
                </button>
            )}
          </div>
        </header>

        <main>
          {!filesLoaded ? (
            <>
              <Instructions />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mt-8">
                <FileUpload 
                  id="file-a" 
                  title="فایل اول (مثلاً صورتحساب بانکی)" 
                  onFileParsed={(name, data) => setFileA({ name, data })}
                  fileData={fileA}
                />
                <FileUpload 
                  id="file-b" 
                  title="فایل دوم (مثلاً دفاتر حسابداری)" 
                  onFileParsed={(name, data) => setFileB({ name, data })}
                  fileData={fileB}
                />
              </div>
            </>
          ) : (
            <div className="space-y-8">
                
                {/* Options */}
                <ReconciliationOptions 
                    options={reconOptions}
                    onOptionsChange={setReconOptions}
                />

                <BalanceInput 
                    balances={balances}
                    onBalanceChange={setBalances}
                    fileAName={fileA?.name || 'فایل اول'}
                    fileBName={fileB?.name || 'فایل دوم'}
                />

                {(isReconciling) && (
                    <div className="text-center py-10">
                        <p className="text-lg text-cyan-400">در حال اجرای منطق مغایرت‌گیری...</p>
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
                    />
                )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
