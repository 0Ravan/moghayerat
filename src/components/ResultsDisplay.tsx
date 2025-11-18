
import React, { useState } from 'react';
import type { ReconciliationResult, Transaction, AISuggestion } from '../types';
import { TransactionTable } from './TransactionTable';
import { PrintModal } from './PrintModal';
import { Spinner } from './Spinner';

// SheetJS is loaded from CDN. Using window to access it safely.
declare global {
    interface Window {
        XLSX: any;
    }
}

type Tab = 'matched' | 'unmatchedA' | 'unmatchedB';

interface ResultsDisplayProps {
  results: ReconciliationResult;
  fileAName: string;
  fileBName: string;
  getAiSuggestion: (target: Transaction, candidates: Transaction[]) => Promise<AISuggestion>;
  onAdvancedReconcile: () => void;
  isAdvancedReconciling: boolean;
}

export const ResultsDisplay: React.FC<ResultsDisplayProps> = ({ results, fileAName, fileBName, getAiSuggestion, onAdvancedReconcile, isAdvancedReconciling }) => {
  const [activeTab, setActiveTab] = useState<Tab>('unmatchedA');
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);

  const getTabClass = (tabName: Tab) => 
    `px-4 py-2 text-sm font-medium rounded-t-lg transition-colors duration-200 ${
      activeTab === tabName 
        ? 'bg-slate-700 text-cyan-400 border-b-2 border-cyan-400' 
        : 'text-slate-400 hover:bg-slate-800'
    }`;

  const handleExportToExcel = () => {
    const XLSX = window.XLSX;
    if (!XLSX) {
        alert('کتابخانه اکسل بارگذاری نشده است.');
        return;
    }

    const formatDateForExcel = (date: Date) => {
        try {
             return new Date(date).toLocaleDateString('fa-IR-u-nu-latn');
        } catch (e) {
            return '';
        }
    };

    const wb = XLSX.utils.book_new();

    const wsA_data = results.unmatchedA.map(t => ({
      'ردیف': t.row,
      'ردگیری': t.tracking || '',
      'تاریخ': formatDateForExcel(t.date),
      'شرح': t.description,
      'بدهکار': t.debit,
      'بستانکار': t.credit,
    }));
    const wsA = XLSX.utils.json_to_sheet(wsA_data);
    XLSX.utils.book_append_sheet(wb, wsA, `مغایرت ${fileAName.substring(0, 10)}`);
    
    const wsB_data = results.unmatchedB.map(t => ({
      'ردیف': t.row,
      'ردگیری': t.tracking || '',
      'تاریخ': formatDateForExcel(t.date),
      'شرح': t.description,
      'بدهکار': t.debit,
      'بستانکار': t.credit,
    }));
    const wsB = XLSX.utils.json_to_sheet(wsB_data);
    XLSX.utils.book_append_sheet(wb, wsB, `مغایرت ${fileBName.substring(0, 10)}`);

    XLSX.writeFile(wb, "صورت_مغایرت.xlsx");
  };

  return (
    <>
      <div className="bg-slate-800 rounded-lg p-1 sm:p-2">
        <div className="flex flex-wrap border-b border-slate-700 mb-4 justify-between items-center">
            {/* Tabs */}
            <div className="flex">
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
            {/* Action Buttons */}
            <div className="p-2 flex gap-2">
                <button
                    onClick={onAdvancedReconcile}
                    disabled={isAdvancedReconciling || (results.unmatchedA.length === 0 && results.unmatchedB.length === 0)}
                    className="px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 transition-colors duration-200 text-sm font-semibold disabled:bg-slate-600 disabled:cursor-not-allowed flex items-center gap-2"
                >
                    {isAdvancedReconciling && <Spinner />}
                    {isAdvancedReconciling ? 'در حال پردازش...' : 'اجرای تطبیق تجمعی'}
                </button>
                <button 
                    onClick={handleExportToExcel}
                    className="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 transition-colors duration-200 text-sm font-semibold"
                >
                    خروجی اکسل
                </button>
                <button 
                    onClick={() => setIsPrintModalOpen(true)}
                    className="px-4 py-2 bg-sky-600 text-white rounded-md hover:bg-sky-700 transition-colors duration-200 text-sm font-semibold"
                >
                    چاپ صورت مغایرت
                </button>
            </div>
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
              tableName={`اقلام باز در دفاتر: ${fileAName}`}
            />
          )}
          {activeTab === 'unmatchedB' && (
            <TransactionTable
              unmatchedData={results.unmatchedB}
              potentialMatches={results.unmatchedA}
              getAiSuggestion={getAiSuggestion}
              isUnmatched
              tableName={`اقلام باز در دفاتر: ${fileBName}`}
            />
          )}
        </div>
      </div>
      {isPrintModalOpen && (
        <PrintModal 
            isOpen={isPrintModalOpen}
            onClose={() => setIsPrintModalOpen(false)}
            results={results}
            defaultPartyAName={fileAName}
            defaultPartyBName={fileBName}
        />
      )}
    </>
  );
};
