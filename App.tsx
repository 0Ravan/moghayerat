
import React, { useState, useCallback, useMemo } from 'react';
import { FileUpload } from './components/FileUpload';
import { ResultsDisplay } from './components/ResultsDisplay';
import { Instructions } from './components/Instructions';
import { ReconciliationOptions } from './components/ReconciliationOptions';
import { reconcileTransactions } from './services/reconciliationService';
import { suggestMatch } from './services/geminiService';
import type { Transaction, ReconciliationResult, AISuggestion, ReconciliationOptions as ReconOptionsType } from './types';
import { LogoIcon } from './components/Icons';

const initialReconOptions: ReconOptionsType = {
  matchType: 'cross',
  useDate: false,
  dateWindow: 3,
};

export default function App() {
  const [fileA, setFileA] = useState<{ name: string; data: Transaction[] } | null>(null);
  const [fileB, setFileB] = useState<{ name: string; data: Transaction[] } | null>(null);
  const [results, setResults] = useState<ReconciliationResult | null>(null);
  const [isReconciling, setIsReconciling] = useState<boolean>(false);
  const [reconOptions, setReconOptions] = useState<ReconOptionsType>(initialReconOptions);

  const handleReconcile = useCallback(() => {
    if (fileA && fileB) {
      setIsReconciling(true);
      // Simulate processing time for better UX
      setTimeout(() => {
        const reconciliationResults = reconcileTransactions(fileA.data, fileB.data, reconOptions);
        setResults(reconciliationResults);
        setIsReconciling(false);
      }, 500);
    }
  }, [fileA, fileB, reconOptions]);

  const handleReset = () => {
    setFileA(null);
    setFileB(null);
    setResults(null);
    setReconOptions(initialReconOptions);
  };

  const canReconcile = useMemo(() => fileA && fileB && !isReconciling, [fileA, fileB, isReconciling]);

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
             {results && (
                <button
                    onClick={handleReset}
                    className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-md transition-colors duration-200"
                >
                    شروع مجدد
                </button>
            )}
            <button
              onClick={handleReconcile}
              disabled={!canReconcile}
              className="px-6 py-2 bg-cyan-600 text-white rounded-md disabled:bg-slate-600 disabled:cursor-not-allowed hover:bg-cyan-700 transition-all duration-200 font-semibold"
            >
              {isReconciling ? 'در حال پردازش...' : 'شروع مغایرت‌گیری'}
            </button>
          </div>
        </header>

        <main>
          {!results ? (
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
              {fileA && fileB && (
                <ReconciliationOptions 
                  options={reconOptions}
                  onOptionsChange={setReconOptions}
                />
              )}
            </>
          ) : (
            <ResultsDisplay 
              results={results} 
              fileAName={fileA?.name || 'فایل اول'} 
              fileBName={fileB?.name || 'فایل دوم'}
              getAiSuggestion={suggestMatch}
            />
          )}
        </main>
      </div>
    </div>
  );
}