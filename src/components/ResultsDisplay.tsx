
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
  
  const [selectedMonth, setSelectedMonth] = useState<number | 'all'>('all');

  const currentTabTransactions = useMemo(() => {
      if (activeTab === 'unmatchedA') return results.unmatchedA;
      if (activeTab === 'unmatchedB') return results.unmatchedB;
      if (activeTab === 'allA') return allRowsA;
      if (activeTab === 'allB') return allRowsB;
      if (activeTab === 'matched') {
          return results.matched.flatMap(m => m.type === 'one-to-one' ? [m.a] : m.a);
      }
      if (activeTab === 'mirror_unmatched') return []; // Handled by comparisonMode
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

  const handleExportToExcel = () => {
    const XLSX = window.XLSX;
    if (!XLSX) {
        alert('کتابخانه اکسل بارگذاری نشده است.');
        return;
    }

    const wb = XLSX.utils.book_new();

    // 1. Matched Items - ALL (Mirror View)
    const matchedSheetData: any[][] = [];
    matchedSheetData.push([`موارد منطبق (کلی) - ${fileAName}`, '', '', '', '', '', `موارد منطبق (کلی) - ${fileBName}`, '', '', '', '']);
    matchedSheetData.push(['ردیف', 'ردگیری', 'تاریخ', 'شرح', 'بدهکار', 'بستانکار', '|', 'ردیف', 'ردگیری', 'تاریخ', 'شرح', 'بدهکار', 'بستانکار']);

    results.matched.forEach(m => {
        if (m.type === 'one-to-one') {
            matchedSheetData.push([
                m.a.row, m.a.tracking||'', m.a.originalDate, m.a.description, m.a.debit, m.a.credit, '|',
                m.b.row, m.b.tracking||'', m.b.originalDate, m.b.description, m.b.debit, m.b.credit
            ]);
        } else {
             // For groups, list Side A, then Side B (simplified)
            const sideA = m.a;
            const sideB = m.b;
            const maxLen = Math.max(sideA.length, sideB.length);
            for(let i=0; i<maxLen; i++) {
                const rowA = sideA[i] || {} as Partial<Transaction>;
                const rowB = sideB[i] || {} as Partial<Transaction>;
                matchedSheetData.push([
                    rowA.row||'', rowA.tracking||'', rowA.originalDate||'', rowA.description||'', rowA.debit||'', rowA.credit||'', '|',
                    rowB.row||'', rowB.tracking||'', rowB.originalDate||'', rowB.description||'', rowB.debit||'', rowB.credit||''
                ]);
            }
        }
    });

    // Add Matched Sheet
    const wsMatched = XLSX.utils.aoa_to_sheet(matchedSheetData);
    if (!wsMatched['!views']) wsMatched['!views'] = [];
    wsMatched['!views'].push({ rightToLeft: true });
    wsMatched['!cols'] = [{ wch: 8 }, { wch: 10 }, { wch: 15 }, { wch: 30 }, { wch: 15 }, { wch: 15 }, { wch: 2 }, { wch: 8 }, { wch: 10 }, { wch: 15 }, { wch: 30 }, { wch: 15 }, { wch: 15 }];
    XLSX.utils.book_append_sheet(wb, wsMatched, "لیست کامل موارد منطبق");

    // 2. Unmatched Items - ALL (Mirror View)
    const unmatchedSheetData: any[][] = [];
    unmatchedSheetData.push([`مغایرت‌های ${fileAName}`, '', '', '', '', '', `مغایرت‌های ${fileBName}`, '', '', '', '']);
    unmatchedSheetData.push(['ردیف', 'ردگیری', 'تاریخ', 'شرح', 'بدهکار', 'بستانکار', '|', 'ردیف', 'ردگیری', 'تاریخ', 'شرح', 'بدهکار', 'بستانکار']);

    const maxUnmatched = Math.max(results.unmatchedA.length, results.unmatchedB.length);
    for(let i=0; i<maxUnmatched; i++) {
        const rowA = results.unmatchedA[i] || {} as Partial<Transaction>;
        const rowB = results.unmatchedB[i] || {} as Partial<Transaction>;
         unmatchedSheetData.push([
            rowA.row||'', rowA.tracking||'', rowA.originalDate||'', rowA.description||'', rowA.debit||'', rowA.credit||'', '|',
            rowB.row||'', rowB.tracking||'', rowB.originalDate||'', rowB.description||'', rowB.debit||'', rowB.credit||''
        ]);
    }

    // Add Unmatched Sheet
    const wsUnmatched = XLSX.utils.aoa_to_sheet(unmatchedSheetData);
    if (!wsUnmatched['!views']) wsUnmatched['!views'] = [];
    wsUnmatched['!views'].push({ rightToLeft: true });
    wsUnmatched['!cols'] = [{ wch: 8 }, { wch: 10 }, { wch: 15 }, { wch: 30 }, { wch: 15 }, { wch: 15 }, { wch: 2 }, { wch: 8 }, { wch: 10 }, { wch: 15 }, { wch: 30 }, { wch: 15 }, { wch: 15 }];
    XLSX.utils.book_append_sheet(wb, wsUnmatched, "لیست کامل مغایرت‌ها");


    // 3. Existing Monthly Sheets Logic
    const processSide = (transactions: Transaction[], sideLabel: string) => {
        const months = [...new Set(transactions.map(t => t.monthIndex))].filter(m => m && m >=1 && m <=12).sort((a,b) => (a as number) - (b as number));
        
        if (months.length === 0) return;

        months.forEach(monthIndex => {
            const monthName = PERSIAN_MONTHS[(monthIndex as number) - 1];
            const monthData = transactions.filter(t => t.monthIndex === monthIndex);
            
            const sheetData: any[][] = [];
            
            sheetData.push([`${sideLabel} - ${monthName}`]);
            sheetData.push([]); 

            if (groupingMode === 'daily') {
                const days: Record<string, Transaction[]> = {};
                monthData.forEach(t => {
                    const dateStr = t.originalDate;
                    if (!days[dateStr]) days[dateStr] = [];
                    days[dateStr].push(t);
                });
                
                const sortedDays = Object.keys(days).sort();
                
                sortedDays.forEach(day => {
                    sheetData.push([`تاریخ: ${day}`]);
                    sheetData.push(['ردیف', 'ردگیری', 'تاریخ', 'شرح', 'بدهکار', 'بستانکار']);
                    
                    days[day].forEach(t => {
                         sheetData.push([t.row, t.tracking || '', t.originalDate, t.description, t.debit, t.credit]);
                    });
                    
                    sheetData.push([]); 
                    sheetData.push([]); 
                });

            } else {
                 sheetData.push(['ردیف', 'ردگیری', 'تاریخ', 'شرح', 'بدهکار', 'بستانکار']);
                 monthData.forEach(t => {
                        sheetData.push([t.row, t.tracking || '', t.originalDate, t.description, t.debit, t.credit]);
                 });
            }

            const ws = XLSX.utils.aoa_to_sheet(sheetData);
            
            // Set worksheet to Right-to-Left (RTL)
            if (!ws['!views']) ws['!views'] = [];
            ws['!views'].push({ rightToLeft: true });

            // Set column widths
            ws['!cols'] = [
                { wch: 8 },  // Row
                { wch: 15 }, // Tracking
                { wch: 15 }, // Date
                { wch: 40 }, // Desc
                { wch: 15 }, // Debit
                { wch: 15 }  // Credit
            ];

            const sheetName = `${sideLabel}-${monthName}`.substring(0, 30);
            XLSX.utils.book_append_sheet(wb, ws, sheetName);
        });
    }

    processSide(results.unmatchedA, "اول");
    processSide(results.unmatchedB, "دوم");

    XLSX.writeFile(wb, "صورت_مغایرت_جامع.xlsx");
  };

  return (
    <>
      <div className="bg-slate-900/80 backdrop-blur-md rounded-2xl border border-slate-800 shadow-2xl overflow-hidden">
        <div className="bg-slate-950/50 p-2 border-b border-slate-800 flex flex-wrap justify-between items-center gap-4">
            {/* Main Tabs */}
            <div className="flex bg-slate-900 rounded-lg p-1 gap-1 flex-wrap">
                <button className={`px-3 py-2 text-xs font-bold rounded-md transition-all ${activeTab === 'unmatchedA' ? 'bg-rose-500/20 text-rose-400 shadow-sm' : 'text-slate-400 hover:text-slate-200'}`} onClick={() => setActiveTab('unmatchedA')}>
                    مغایرت {fileAName} <span className="mr-1 bg-rose-500/20 px-1.5 py-0.5 rounded-full text-[10px]">{results.unmatchedA.length}</span>
                </button>
                <button className={`px-3 py-2 text-xs font-bold rounded-md transition-all ${activeTab === 'unmatchedB' ? 'bg-orange-500/20 text-orange-400 shadow-sm' : 'text-slate-400 hover:text-slate-200'}`} onClick={() => setActiveTab('unmatchedB')}>
                    مغایرت {fileBName} <span className="mr-1 bg-orange-500/20 px-1.5 py-0.5 rounded-full text-[10px]">{results.unmatchedB.length}</span>
                </button>
                <button className={`px-3 py-2 text-xs font-bold rounded-md transition-all ${activeTab === 'mirror_unmatched' ? 'bg-purple-500/20 text-purple-400 shadow-sm' : 'text-slate-400 hover:text-slate-200'}`} onClick={() => setActiveTab('mirror_unmatched')}>
                    گزارش تطبیق جامع
                </button>
                <div className="w-px h-6 bg-slate-700 mx-1"></div>
                <button className={`px-3 py-2 text-xs font-bold rounded-md transition-all ${activeTab === 'matched' ? 'bg-emerald-500/20 text-emerald-400 shadow-sm' : 'text-slate-400 hover:text-slate-200'}`} onClick={() => setActiveTab('matched')}>
                    موارد منطبق <span className="mr-1 bg-emerald-500/20 px-1.5 py-0.5 rounded-full text-[10px]">{results.matched.length}</span>
                </button>
                <button className={`px-3 py-2 text-xs font-bold rounded-md transition-all ${activeTab === 'allA' ? 'bg-blue-500/20 text-blue-400 shadow-sm' : 'text-slate-400 hover:text-slate-200'}`} onClick={() => setActiveTab('allA')}>
                    دفتر کامل {fileAName}
                </button>
                <button className={`px-3 py-2 text-xs font-bold rounded-md transition-all ${activeTab === 'allB' ? 'bg-blue-500/20 text-blue-400 shadow-sm' : 'text-slate-400 hover:text-slate-200'}`} onClick={() => setActiveTab('allB')}>
                    دفتر کامل {fileBName}
                </button>
            </div>
            
            {/* Action Buttons */}
            <div className="flex gap-2">
                <button
                    onClick={onAdvancedReconcile}
                    disabled={isAdvancedReconciling || (results.unmatchedA.length === 0 && results.unmatchedB.length === 0)}
                    className="px-3 py-1.5 bg-indigo-600/80 hover:bg-indigo-600 text-white rounded-lg text-xs font-bold transition-colors disabled:opacity-50 flex items-center gap-2"
                >
                    {isAdvancedReconciling && <Spinner />}
                    {isAdvancedReconciling ? '...' : 'تطبیق تجمعی'}
                </button>
                <button 
                    onClick={handleExportToExcel}
                    className="px-3 py-1.5 bg-green-600/80 hover:bg-green-600 text-white rounded-lg text-xs font-bold transition-colors shadow-lg shadow-green-900/20"
                >
                    خروجی اکسل جامع
                </button>
                <button 
                    onClick={() => setIsPrintModalOpen(true)}
                    className="px-3 py-1.5 bg-sky-600/80 hover:bg-sky-600 text-white rounded-lg text-xs font-bold transition-colors"
                >
                    چاپ
                </button>
            </div>
        </div>
        
        {/* --- MONTHLY FILTER BAR --- */}
        {availableMonths.length > 0 && activeTab !== 'mirror_unmatched' && (
            <div className="bg-slate-900/30 border-b border-slate-800 px-4 py-2 overflow-x-auto custom-scrollbar">
                <div className="flex items-center gap-2">
                     <span className="text-[10px] text-slate-500 uppercase font-bold tracking-wider">فیلتر ماه:</span>
                     <button 
                            onClick={() => setSelectedMonth('all')}
                            className={`px-3 py-1 text-xs rounded-full border transition-all ${
                                selectedMonth === 'all' 
                                ? 'bg-cyan-500/20 border-cyan-500/50 text-cyan-400' 
                                : 'border-transparent text-slate-400 hover:bg-slate-800'
                            }`}
                        >
                            کل دوره
                    </button>
                    {availableMonths.map(m => (
                        <button
                            key={m}
                            onClick={() => setSelectedMonth(m)}
                            className={`px-3 py-1 text-xs rounded-full border transition-all ${
                                selectedMonth === m 
                                ? 'bg-cyan-500/20 border-cyan-500/50 text-cyan-400' 
                                : 'border-transparent text-slate-400 hover:bg-slate-800'
                            }`}
                        >
                            {PERSIAN_MONTHS[m - 1]}
                        </button>
                    ))}
                </div>
            </div>
        )}

        <div className="p-0">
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
              isUnmatched
              tableName={selectedMonth !== 'all' ? `اقلام باز - ${PERSIAN_MONTHS[Number(selectedMonth)-1]}` : `اقلام باز در دفاتر: ${fileAName}`}
              groupingMode={groupingMode}
            />
          )}
          {activeTab === 'unmatchedB' && (
            <TransactionTable
              unmatchedData={filterByMonth(results.unmatchedB)}
              potentialMatches={results.unmatchedA}
              isUnmatched
              tableName={selectedMonth !== 'all' ? `اقلام باز - ${PERSIAN_MONTHS[Number(selectedMonth)-1]}` : `اقلام باز در دفاتر: ${fileBName}`}
              groupingMode={groupingMode}
            />
          )}
          {activeTab === 'mirror_unmatched' && (
            <TransactionTable
               // We pass Unmatched A as "unmatchedData" and Unmatched B as "potentialMatches"
               // comparisonMode tells the table to render them side-by-side
               unmatchedData={results.unmatchedA}
               potentialMatches={results.unmatchedB}
               comparisonMode={true}
               fileAName={fileAName}
               fileBName={fileBName}
               tableName="نمای جامع مغایرت‌های طرفین"
            />
          )}
          {activeTab === 'allA' && (
            <TransactionTable
              unmatchedData={filterByMonth(allRowsA)}
              isUnmatched
              tableName={`کل گردش: ${fileAName}`}
              groupingMode={groupingMode}
            />
          )}
          {activeTab === 'allB' && (
            <TransactionTable
              unmatchedData={filterByMonth(allRowsB)}
              isUnmatched
              tableName={`کل گردش: ${fileBName}`}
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
