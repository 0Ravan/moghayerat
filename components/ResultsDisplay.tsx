
import React, { useState } from 'react';
import type { ReconciliationResult, Transaction, AISuggestion } from '../types';
import { TransactionTable } from './TransactionTable';

type Tab = 'matched' | 'unmatchedA' | 'unmatchedB';

interface ResultsDisplayProps {
  results: ReconciliationResult;
  fileAName: string;
  fileBName: string;
  getAiSuggestion: (target: Transaction, candidates: Transaction[]) => Promise<AISuggestion>;
}

export const ResultsDisplay: React.FC<ResultsDisplayProps> = ({ results, fileAName, fileBName, getAiSuggestion }) => {
  const [activeTab, setActiveTab] = useState<Tab>('unmatchedA');

  const getTabClass = (tabName: Tab) => 
    `px-4 py-2 text-sm font-medium rounded-t-lg transition-colors duration-200 ${
      activeTab === tabName 
        ? 'bg-slate-700 text-cyan-400 border-b-2 border-cyan-400' 
        : 'text-slate-400 hover:bg-slate-800'
    }`;

  return (
    <div className="bg-slate-800 rounded-lg p-1 sm:p-2">
      <div className="flex border-b border-slate-700 mb-4">
        <button className={getTabClass('unmatchedA')} onClick={() => setActiveTab('unmatchedA')}>
          مغایرت در {fileAName} ({results.unmatchedA.length})
        </button>
        <button className={getTabClass('unmatchedB')} onClick={() => setActiveTab('unmatchedB')}>
          مغایرت در {fileBName} ({results.unmatchedB.length})
        </button>
        <button className={getTabClass('matched')} onClick={() => setActiveTab('matched')}>
          موارد منطبق ({results.matched.length})
        </button>
      </div>

      <div className="p-2 sm:p-4">
        {activeTab === 'matched' && (
          <TransactionTable 
            matchedData={results.matched}
            fileAName={fileAName}
            fileBName={fileBName}
          />
        )}
        {activeTab === 'unmatchedA' && (
          <TransactionTable
            unmatchedData={results.unmatchedA}
            potentialMatches={results.unmatchedB}
            getAiSuggestion={getAiSuggestion}
            isUnmatched
            tableName={`مغایرت‌های یافت شده در فایل: ${fileAName}`}
          />
        )}
        {activeTab === 'unmatchedB' && (
          <TransactionTable
            unmatchedData={results.unmatchedB}
            potentialMatches={results.unmatchedA}
            getAiSuggestion={getAiSuggestion}
            isUnmatched
            tableName={`مغایرت‌های یافت شده در فایل: ${fileBName}`}
          />
        )}
      </div>
    </div>
  );
};