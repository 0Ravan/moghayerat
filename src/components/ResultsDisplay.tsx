
import React, { useState, useMemo, useEffect } from 'react';
import type { ReconciliationResult, Transaction, AISuggestion } from '../types';
import { TransactionTable } from './TransactionTable';
import { PrintModal } from './PrintModal';
import { Spinner } from './Spinner';
import { PERSIAN_MONTHS } from '../utils/dateConverter';

declare global {
    interface Window {
        XLSX: any;
    }
}

type Tab = 'matched' | 'unmatchedA' | 'unmatchedB' | 'allA' | 'allB' | 'mirror_unmatched';

interface ResultsDisplayProps {
  results: ReconciliationResult;
  fileAName: string;
  fileBName: string;
  getAiSuggestion: (target: Transaction, candidates: Transaction[]) => Promise<AISuggestion>;
  onAdvancedReconcile: () => void;
  isAdvancedReconciling: boolean;
  groupingMode?: 'monthly' | 'daily';
  allRowsA: Transaction[];
  allRowsB: Transaction[];
}

export const ResultsDisplay: React.FC<ResultsDisplayProps> = ({ 
    results, 
    fileAName, 
    fileBName, 
    getAiSuggestion, 
    onAdvancedReconcile, 
    isAdvancedReconciling, 
    groupingMode = 'monthly',
    allRowsA,
    allRowsB
}) => {
  const [activeTab, setActiveTab] = useState<Tab>('unmatchedA');
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [localGroupingMode, setLocalGroupingMode] = useState<'monthly' | 'daily'>(groupingMode);
  
  const [selectedMonth, setSelectedMonth] = useState<number | 'all'>('all');

  useEffect(() => {
      setLocalGroupingMode(groupingMode);
  }, [groupingMode]);

  const currentTabTransactions = useMemo(() => {
      if (activeTab === 'unmatchedA') return results.unmatchedA;
      if (activeTab === 'unmatchedB') return results.unmatchedB;
      if (activeTab === 'allA') return allRowsA;
      if (activeTab === 'allB') return allRowsB;
      if (activeTab === 'matched') {
          return results.matched.flatMap(m => m.type === 'one-to-one' ? [m.a] : m.a);
      }
      return [];
  }, [activeTab, results, allRowsA, allRowsB]);

  const availableMonths = useMemo(() => {
    const months = new Set<number>();
    currentTabTransactions.forEach(t => {
        if (t.monthIndex && t.monthIndex >= 1 && t.monthIndex <= 12) {
            months.add(t.monthIndex);
        }
    });
    return Array.from(months).sort((a, b) => a - b);
  }, [currentTabTransactions]);

  useEffect(() => {
      if (selectedMonth !== 'all' && !availableMonths.includes(selectedMonth)) {
          setSelectedMonth('all');
      }
  }, [activeTab, availableMonths]);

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

  const getTabClass = (tabName: Tab) => 
    `px-4 py-2 text-sm font-medium rounded-t-lg transition-colors duration-200 ${
      activeTab === tabName 
        ? 'bg-slate-800 text-cyan-400 border-b-2 border-cyan-400' 
        : 'text-slate-400 hover:bg-slate-800'
    }`;

  const handleExportToExcel = () => {
    const XLSX = window.XLSX;
    if (!XLSX) {
        alert('کتابخانه اکسل بارگذاری نشده است.');
        return;
    }

    const wb = XLSX.utils.book_new();
    wb.Workbook = { Views: [{ RTL: true }] }; 

    // Helper to enforce RTL
    const setRTL = (ws: any) => {
        if (!ws['!views']) ws['!views'] = [];
        ws['!views'].push({ rightToLeft: true });
        return ws;
    };

    // Helper to generate sheet data
    const generateSheetData = (data: Transaction[], sheetName: string, isDailyMode: boolean) => {
        if (isDailyMode) {
            // Group by Date
            const groups: Record<string, Transaction[]> = {};
            const dateKeys: string[] = [];
            data.forEach(t => {
                const k = t.originalDate;
                if (!groups[k]) { groups[k] = []; dateKeys.push(k); }
                groups[k].push(t);
            });
            dateKeys.sort();

            const aoa: any[][] = [];
            
            dateKeys.forEach(date => {
                const group = groups[date];
                const totalDebit = group.reduce((acc, t) => acc + t.debit, 0);
                const totalCredit = group.reduce((acc, t) => acc + t.credit, 0);

                aoa.push([`تاریخ: ${date}`, '', '', '', '', '']); // Date Header
                aoa.push(['ردیف', 'ردگیری', 'شرح', 'بدهکار', 'بستانکار']); // Headers

                group.forEach(t => {
                    aoa.push([
                        t.row,
                        t.tracking || '',
                        t.description,
                        t.debit,
                        t.credit
                    ]);
                });

                // Subtotal Row
                aoa.push(['جمع روز', '', '', totalDebit, totalCredit]);
                aoa.push([]); // Spacer
            });

            const ws = XLSX.utils.aoa_to_sheet(aoa);
            setRTL(ws);
            XLSX.utils.book_append_sheet(wb, ws, sheetName);

        } else {
            // Standard List Mode
            const wsData = data.map(t => ({
                'ردیف': t.row,
                'ردگیری': t.tracking || '',
                'تاریخ': t.originalDate,
                'شرح': t.description,
                'بدهکار': t.debit,
                'بستانکار': t.credit,
            }));
            const ws = XLSX.utils.json_to_sheet(wsData);
            setRTL(ws);
            XLSX.utils.book_append_sheet(wb, ws, sheetName);
        }
    };

    generateSheetData(results.unmatchedA, `مغایرت ${fileAName.substring(0, 10)}`, localGroupingMode === 'daily');
    generateSheetData(results.unmatchedB, `مغایرت ${fileBName.substring(0, 10)}`, localGroupingMode === 'daily');

    XLSX.writeFile(wb, `صورت_مغایرت_${localGroupingMode === 'daily' ? 'روزانه' : 'کلی'}.xlsx`);
  };

  return (
    <>
      <div className="bg-slate-800 rounded-lg p-1 sm:p-2">
        <div className="flex flex-wrap border-b border-slate-700 mb-4 justify-between items-center gap-2">
            {/* Tabs */}
            <div className="flex overflow-x-auto">
                <button className={getTabClass('unmatchedA')} onClick={() => setActiveTab('unmatchedA')}>
                مغایرت در {fileAName} ({results.unmatchedA.length})
                </button>
                <button className={getTabClass('unmatchedB')} onClick={() => setActiveTab('unmatchedB')}>
                مغایرت در {fileBName} ({results.unmatchedB.length})
                </button>
                <button className={getTabClass('matched')} onClick={() => setActiveTab('matched')}>
                موارد منطبق ({results.matched.length})
                </button>
                <button className={getTabClass('allA')} onClick={() => setActiveTab('allA')}>
                کل {fileAName}
                </button>
                <button className={getTabClass('allB')} onClick={() => setActiveTab('allB')}>
                کل {fileBName}
                </button>
            </div>
            
            {/* Action Buttons */}
            <div className="p-2 flex gap-2 items-center flex-wrap">
                {/* Grouping Toggle */}
                <div className="flex items-center bg-slate-900 rounded-lg p-1 mr-2 border border-slate-700">
                    <button 
                        onClick={() => setLocalGroupingMode('monthly')}
                        className={`px-3 py-1 text-xs rounded transition-colors ${localGroupingMode === 'monthly' ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-white'}`}
                    >
                        عادی
                    </button>
                    <button 
                        onClick={() => setLocalGroupingMode('daily')}
                        className={`px-3 py-1 text-xs rounded transition-colors ${localGroupingMode === 'daily' ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:text-white'}`}
                    >
                        روزانه
                    </button>
                </div>

                <button
                    onClick={onAdvancedReconcile}
                    disabled={isAdvancedReconciling || (results.unmatchedA.length === 0 && results.unmatchedB.length === 0)}
                    className="px-3 py-1.5 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 transition-colors duration-200 text-xs font-semibold disabled:bg-slate-600 disabled:cursor-not-allowed flex items-center gap-2"
                >
                    {isAdvancedReconciling && <Spinner />}
                    {isAdvancedReconciling ? '...' : 'تطبیق تجمعی'}
                </button>
                <button 
                    onClick={handleExportToExcel}
                    className="px-3 py-1.5 bg-green-600 text-white rounded-md hover:bg-green-700 transition-colors duration-200 text-xs font-semibold"
                >
                    خروجی اکسل
                </button>
                <button 
                    onClick={() => setIsPrintModalOpen(true)}
                    className="px-3 py-1.5 bg-sky-600 text-white rounded-md hover:bg-sky-700 transition-colors duration-200 text-xs font-semibold"
                >
                    چاپ
                </button>
            </div>
        </div>
        
        {/* Monthly Filter Bar */}
        {availableMonths.length > 0 && (
            <div className="flex gap-2 p-2 overflow-x-auto items-center mb-2 bg-slate-900/50 rounded-lg">
                <span className="text-xs text-slate-500 font-bold ml-2">فیلتر ماه:</span>
                <button 
                    onClick={() => setSelectedMonth('all')}
                    className={`px-3 py-1 text-xs rounded-full border transition-all whitespace-nowrap ${selectedMonth === 'all' ? 'bg-cyan-500/20 border-cyan-500/50 text-cyan-400' : 'border-slate-700 text-slate-400 hover:bg-slate-800'}`}
                >
                    کل دوره
                </button>
                {availableMonths.map(m => (
                    <button
                        key={m}
                        onClick={() => setSelectedMonth(m)}
                        className={`px-3 py-1 text-xs rounded-full border transition-all whitespace-nowrap ${selectedMonth === m ? 'bg-cyan-500/20 border-cyan-500/50 text-cyan-400' : 'border-slate-700 text-slate-400 hover:bg-slate-800'}`}
                    >
                        {PERSIAN_MONTHS[m - 1]}
                    </button>
                ))}
            </div>
        )}

        <div className="p-0 sm:p-2">
          {activeTab === 'matched' && (
            <TransactionTable 
              matchedData={filterMatchedByMonth(results.matched)}
              fileAName={fileAName}
              fileBName={fileBName}
              groupingMode={localGroupingMode}
            />
          )}
          {activeTab === 'unmatchedA' && (
            <TransactionTable
              unmatchedData={filterByMonth(results.unmatchedA)}
              potentialMatches={results.unmatchedB}
              getAiSuggestion={getAiSuggestion}
              isUnmatched
              tableName={selectedMonth !== 'all' ? `اقلام باز - ${PERSIAN_MONTHS[Number(selectedMonth)-1]}` : `اقلام باز در دفاتر: ${fileAName}`}
              groupingMode={localGroupingMode}
            />
          )}
          {activeTab === 'unmatchedB' && (
            <TransactionTable
              unmatchedData={filterByMonth(results.unmatchedB)}
              potentialMatches={results.unmatchedA}
              getAiSuggestion={getAiSuggestion}
              isUnmatched
              tableName={selectedMonth !== 'all' ? `اقلام باز - ${PERSIAN_MONTHS[Number(selectedMonth)-1]}` : `اقلام باز در دفاتر: ${fileBName}`}
              groupingMode={localGroupingMode}
            />
          )}
          {activeTab === 'allA' && (
            <TransactionTable
              unmatchedData={filterByMonth(allRowsA)}
              isUnmatched
              tableName={`کل گردش: ${fileAName}`}
              groupingMode={localGroupingMode}
            />
          )}
          {activeTab === 'allB' && (
            <TransactionTable
              unmatchedData={filterByMonth(allRowsB)}
              isUnmatched
              tableName={`کل گردش: ${fileBName}`}
              groupingMode={localGroupingMode}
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
