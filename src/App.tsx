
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
import { getMonthFromJalaliString, PERSIAN_MONTHS } from './utils/dateConverter';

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
  
  // Month Filtering State
  const [selectedMonth, setSelectedMonth] = useState<number | null>(null);

  // Calculate available months from loaded data using the raw string directly
  const availableMonths = useMemo(() => {
    const months = new Set<number>();
    // Use getMonthFromJalaliString on the originalDate field
    if (fileA) fileA.data.forEach(t => months.add(getMonthFromJalaliString(t.originalDate)));
    if (fileB) fileB.data.forEach(t => months.add(getMonthFromJalaliString(t.originalDate)));
    return Array.from(months).sort((a, b) => a - b).filter(m => m > 0 && m <= 12);
  }, [fileA, fileB]);

  // Reset selection when files change
  useEffect(() => {
    setSelectedMonth(null);
  }, [fileA, fileB]);

  const handleReconcile = useCallback(() => {
    if (fileA && fileB) {
      setIsReconciling(true);
      setResults(null); 

      // Filter data based on selected month using raw string logic
      const filterByMonth = (data: Transaction[]) => {
        if (selectedMonth === null) return data;
        return data.filter(t => getMonthFromJalaliString(t.originalDate) === selectedMonth);
      };

      const filteredDataA = filterByMonth(fileA.data);
      const filteredDataB = filterByMonth(fileB.data);

      setTimeout(() => {
        const reconciliationResults = reconcileTransactions(filteredDataA, filteredDataB, reconOptions, balances);
        setResults(reconciliationResults);
        setIsReconciling(false);
      }, 500);
    }
  }, [fileA, fileB, reconOptions, balances, selectedMonth]);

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
    setSelectedMonth(null);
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
            {filesLoaded && !results && (
                <button
                onClick={handleReconcile}
                disabled={!canReconcile}
                className="px-6 py-2 bg-cyan-600 text-white rounded-md disabled:bg-slate-600 disabled:cursor-not-allowed hover:bg-cyan-700 transition-all duration-200 font-semibold"
                >
                {isReconciling ? 'در حال پردازش...' : 'اجرای مغایرت‌گیری'}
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
                
                {/* Month Selection Bar */}
                <div className="bg-slate-800 border border-slate-700 rounded-lg p-4">
                    <div className="flex flex-wrap items-center gap-3">
                        <span className="text-slate-300 font-semibold ml-2">فیلتر بر اساس ماه:</span>
                        <button
                            onClick={() => setSelectedMonth(null)}
                            className={`px-3 py-1.5 rounded-md text-sm transition-all ${selectedMonth === null ? 'bg-cyan-600 text-white shadow-lg shadow-cyan-500/30' : 'bg-slate-700 text-slate-400 hover:bg-slate-600 hover:text-slate-200'}`}
                        >
                            همه ماه‌ها
                        </button>
                        {availableMonths.map(m => (
                            <button
                                key={m}
                                onClick={() => setSelectedMonth(m)}
                                className={`px-3 py-1.5 rounded-md text-sm transition-all ${selectedMonth === m ? 'bg-cyan-600 text-white shadow-lg shadow-cyan-500/30' : 'bg-slate-700 text-slate-400 hover:bg-slate-600 hover:text-slate-200'}`}
                            >
                                {PERSIAN_MONTHS[m - 1]}
                            </button>
                        ))}
                        {availableMonths.length === 0 && (
                             <span className="text-amber-500 text-xs">تراکنش دارای تاریخ شمسی معتبر یافت نشد.</span>
                        )}
                    </div>
                </div>

                <div className="flex flex-col lg:flex-row gap-6 items-start">
                    <div className="w-full lg:w-2/3 space-y-6">
                        <BalanceInput 
                            balances={balances}
                            onBalanceChange={setBalances}
                            fileAName={fileA?.name || 'فایل اول'}
                            fileBName={fileB?.name || 'فایل دوم'}
                        />
                    </div>
                    <div className="w-full lg:w-1/3">
                         <ReconciliationOptions 
                            options={reconOptions}
                            onOptionsChange={setReconOptions}
                        />
                    </div>
                </div>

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
