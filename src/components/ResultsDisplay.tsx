
import React, { useState, useMemo, useEffect } from 'react';
import type { ReconciliationResult, Transaction, AISuggestion } from '../types';
import { TransactionTable } from './TransactionTable';
import { PrintModal } from './PrintModal';
import { Spinner } from './Spinner';
import { PERSIAN_MONTHS } from '../utils/dateConverter';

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
  groupingMode?: 'monthly' | 'daily';
}

export const ResultsDisplay: React.FC<ResultsDisplayProps> = ({ results, fileAName, fileBName, getAiSuggestion, onAdvancedReconcile, isAdvancedReconciling, groupingMode = 'monthly' }) => {
  const [activeTab, setActiveTab] = useState<Tab>('unmatchedA');
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  
  // 'all' means all months. Numbers 1-12 represent Persian months.
  const [selectedMonth, setSelectedMonth] = useState<number | 'all'>('all');

  const getTabClass = (tabName: Tab) => 
    `px-4 py-2 text-sm font-medium rounded-t-lg transition-colors duration-200 ${
      activeTab === tabName 
        ? 'bg-slate-700 text-cyan-400 border-b-2 border-cyan-400' 
        : 'text-slate-400 hover:bg-slate-800'
    }`;

  // 1. Get the dataset for the current tab
  const currentTabTransactions = useMemo(() => {
      if (activeTab === 'unmatchedA') return results.unmatchedA;
      if (activeTab === 'unmatchedB') return results.unmatchedB;
      // For matched, we can look at the 'a' side transaction to determine the month
      if (activeTab === 'matched') {
          return results.matched.flatMap(m => m.type === 'one-to-one' ? [m.a] : m.a);
      }
      return [];
  }, [activeTab, results]);

  // 2. Extract available months from the current view's transactions
  const availableMonths = useMemo(() => {
    const months = new Set<number>();
    currentTabTransactions.forEach(t => {
        // monthIndex should be populated during FileUpload (1-12)
        if (t.monthIndex && t.monthIndex >= 1 && t.monthIndex <= 12) {
            months.add(t.monthIndex);
        }
    });
    return Array.from(months).sort((a, b) => a - b);
  }, [currentTabTransactions]);

  // Reset month selection if the current selection is no longer valid for this tab
  useEffect(() => {
      if (selectedMonth !== 'all' && !availableMonths.includes(selectedMonth)) {
          setSelectedMonth('all');
      }
  }, [activeTab, availableMonths]);

  // 3. Filter the data based on selection
  const filterByMonth = (data: Transaction[]) => {
      if (selectedMonth === 'all') return data;
      return data.filter(t => t.monthIndex === selectedMonth);
  };
  
  const filterMatchedByMonth = (matches: any[]) => {
      if (selectedMonth === 'all') return matches;
      return matches.filter(m => {
          const t = m.type === 'one-to-one' ? m.a : m.a[0];
          return t.monthIndex === selectedMonth;
      });
  };

  const handleExportToExcel = () => {
    const XLSX = window.XLSX;
    if (!XLSX) {
        alert('کتابخانه اکسل بارگذاری نشده است.');
        return;
    }

    const wb = XLSX.utils.book_new();

    // Helper to process a side (A or B)
    const processSide = (transactions: Transaction[], sideLabel: string) => {
        // 1. Group by Month first
        const months = [...new Set(transactions.map(t => t.monthIndex))].filter(m => m && m >=1 && m <=12).sort((a,b) => (a as number) - (b as number));
        
        if (months.length === 0) return; // No data with months

        months.forEach(monthIndex => {
            const monthName = PERSIAN_MONTHS[(monthIndex as number) - 1];
            const monthData = transactions.filter(t => t.monthIndex === monthIndex);
            
            const sheetData: any[][] = [];
            
            // Add Sheet Header
            sheetData.push([`${sideLabel} - ${monthName}`]);
            sheetData.push([]); // Spacer

            if (groupingMode === 'daily') {
                // Group by specific Date String
                const days: Record<string, Transaction[]> = {};
                monthData.forEach(t => {
                    const dateStr = t.originalDate;
                    if (!days[dateStr]) days[dateStr] = [];
                    days[dateStr].push(t);
                });
                
                const sortedDays = Object.keys(days).sort();
                
                sortedDays.forEach(day => {
                    // Day Header
                    sheetData.push([`تاریخ: ${day}`]);
                    // Column Headers
                    sheetData.push(['ردیف', 'ردگیری', 'تاریخ', 'شرح', 'بدهکار', 'بستانکار']);
                    
                    // Rows
                    days[day].forEach(t => {
                         sheetData.push([
                            t.row,
                            t.tracking || '',
                            t.originalDate,
                            t.description,
                            t.debit,
                            t.credit
                         ]);
                    });
                    
                    // Spacer between days
                    sheetData.push([]); 
                    sheetData.push([]); 
                });

            } else {
                // Standard Monthly Dump
                 sheetData.push(['ردیف', 'ردگیری', 'تاریخ', 'شرح', 'بدهکار', 'بستانکار']);
                 monthData.forEach(t => {
                        sheetData.push([
                            t.row,
                            t.tracking || '',
                            t.originalDate,
                            t.description,
                            t.debit,
                            t.credit
                        ]);
                 });
            }

            const ws = XLSX.utils.aoa_to_sheet(sheetData);
            // Limit sheet name length for Excel (max 31 chars)
            const sheetName = `${sideLabel}-${monthName}`.substring(0, 30);
            XLSX.utils.book_append_sheet(wb, ws, sheetName);
        });
    }

    processSide(results.unmatchedA, "اول"); // "First"
    processSide(results.unmatchedB, "دوم"); // "Second"

    XLSX.writeFile(wb, "صورت_مغایرت_تفکیکی.xlsx");
  };

  return (
    <>
      <div className="bg-slate-800 rounded-lg p-1 sm:p-2">
        <div className="flex flex-wrap border-b border-slate-700 mb-4 justify-between items-center">
            {/* Main Tabs */}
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
                    className="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 transition-colors duration-200 text-sm font-semibold shadow-lg shadow-green-900/30"
                >
                    خروجی اکسل ({groupingMode === 'daily' ? 'روزانه' : 'ماهانه'})
                </button>
                <button 
                    onClick={() => setIsPrintModalOpen(true)}
                    className="px-4 py-2 bg-sky-600 text-white rounded-md hover:bg-sky-700 transition-colors duration-200 text-sm font-semibold"
                >
                    چاپ صورت مغایرت
                </button>
            </div>
        </div>
        
        {/* --- MONTHLY TABS --- */}
        {availableMonths.length > 0 && (
            <div className="mx-4 mb-4 border-b border-slate-700">
                <ul className="flex flex-wrap -mb-px text-sm font-medium text-center text-slate-400">
                    <li className="mr-2">
                        <button 
                            onClick={() => setSelectedMonth('all')}
                            className={`inline-block p-2 rounded-t-lg border-b-2 ${
                                selectedMonth === 'all' 
                                ? 'text-cyan-400 border-cyan-400 active' 
                                : 'border-transparent hover:text-slate-200 hover:border-slate-600'
                            }`}
                        >
                            کل دوره
                        </button>
                    </li>
                    {availableMonths.map(m => (
                        <li key={m} className="mr-2">
                            <button
                                onClick={() => setSelectedMonth(m)}
                                className={`inline-block p-2 rounded-t-lg border-b-2 ${
                                    selectedMonth === m 
                                    ? 'text-cyan-400 border-cyan-400 active' 
                                    : 'border-transparent hover:text-slate-200 hover:border-slate-600'
                                }`}
                            >
                                {PERSIAN_MONTHS[m - 1]}
                            </button>
                        </li>
                    ))}
                </ul>
            </div>
        )}

        <div className="p-2 sm:p-4">
          {activeTab === 'matched' && (
            <TransactionTable 
              matchedData={filterMatchedByMonth(results.matched)}
              fileAName={fileAName}
              fileBName={fileBName}
              groupingMode={groupingMode}
            />
          )}
          {activeTab === 'unmatchedA' && (
            <TransactionTable
              unmatchedData={filterByMonth(results.unmatchedA)}
              potentialMatches={results.unmatchedB}
              getAiSuggestion={getAiSuggestion}
              isUnmatched
              tableName={selectedMonth !== 'all' ? `اقلام باز - ${PERSIAN_MONTHS[Number(selectedMonth)-1]}` : `اقلام باز در دفاتر: ${fileAName}`}
              groupingMode={groupingMode}
            />
          )}
          {activeTab === 'unmatchedB' && (
            <TransactionTable
              unmatchedData={filterByMonth(results.unmatchedB)}
              potentialMatches={results.unmatchedA}
              getAiSuggestion={getAiSuggestion}
              isUnmatched
              tableName={selectedMonth !== 'all' ? `اقلام باز - ${PERSIAN_MONTHS[Number(selectedMonth)-1]}` : `اقلام باز در دفاتر: ${fileBName}`}
              groupingMode={groupingMode}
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
