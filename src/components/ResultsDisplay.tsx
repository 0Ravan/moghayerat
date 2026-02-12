
import React, { useState, useMemo, useEffect } from 'react';
import type { ReconciliationResult, Transaction } from '../types';
import { TransactionTable } from './TransactionTable';
import { PrintModal } from './PrintModal';
import { Spinner } from './Spinner';
import { PERSIAN_MONTHS } from '../utils/dateConverter';

declare global {
    interface Window {
        XLSX: any;
    }
}

type Tab = 'matched' | 'unmatchedA' | 'unmatchedB' | 'allA' | 'allB' | 'unmatchedMirror';

interface ResultsDisplayProps {
  results: ReconciliationResult;
  fileAName: string;
  fileBName: string;
  companyName: string;
  counterpartyName: string;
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
    companyName,
    counterpartyName,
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
      if (activeTab === 'unmatchedMirror') {
          return [...results.unmatchedA, ...results.unmatchedB]; // Just for month filtering purpose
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
    `px-4 py-2 text-sm font-medium rounded-t-lg transition-colors duration-200 whitespace-nowrap ${
      activeTab === tabName 
        ? 'bg-[#3d1f2b] text-rose-300 border-b-2 border-rose-500 shadow-inner' 
        : 'text-slate-400 hover:bg-[#3d1f2b]/50'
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

    // 1. Matched Mirror Sheet (Side by Side)
    const generateMirrorSheet = (matches: any[], sheetName: string) => {
        const aoa: any[][] = [];
        aoa.push([companyName, '', '', '', '', '', '|', counterpartyName, '', '', '', '']);
        aoa.push([
            'ردیف', 'ردگیری', 'تاریخ', 'شرح', 'بدهکار', 'بستانکار', 
            '|', 
            'ردیف', 'ردگیری', 'تاریخ', 'شرح', 'بدهکار', 'بستانکار'
        ]);

        matches.forEach(m => {
            const sideA = m.type === 'one-to-one' ? [m.a] : m.a;
            const sideB = m.type === 'one-to-one' ? [m.b] : m.b;
            const maxRows = Math.max(sideA.length, sideB.length);

            for(let i=0; i<maxRows; i++) {
                const a = sideA[i];
                const b = sideB[i];
                aoa.push([
                    a ? a.row : '', a ? (a.tracking || '') : '', a ? a.originalDate : '', a ? a.description : '', a ? a.debit : '', a ? a.credit : '',
                    '|',
                    b ? b.row : '', b ? (b.tracking || '') : '', b ? b.originalDate : '', b ? b.description : '', b ? b.debit : '', b ? b.credit : ''
                ]);
            }
        });
        const ws = XLSX.utils.aoa_to_sheet(aoa);
        setRTL(ws);
        XLSX.utils.book_append_sheet(wb, ws, sheetName);
    };

    // 2. Unmatched Mirror Sheet (Outstanding)
    const generateUnmatchedMirrorSheet = (unA: Transaction[], unB: Transaction[], sheetName: string) => {
        const aoa: any[][] = [];
        aoa.push([`اقلام باز ${companyName}`, '', '', '', '', '', '|', `اقلام باز ${counterpartyName}`, '', '', '', '']);
        aoa.push([
            'ردیف', 'ردگیری', 'تاریخ', 'شرح', 'بدهکار', 'بستانکار', 
            '|', 
            'ردیف', 'ردگیری', 'تاریخ', 'شرح', 'بدهکار', 'بستانکار'
        ]);

        const maxRows = Math.max(unA.length, unB.length);
        for(let i=0; i<maxRows; i++) {
            const a = unA[i];
            const b = unB[i];
             aoa.push([
                a ? a.row : '', a ? (a.tracking || '') : '', a ? a.originalDate : '', a ? a.description : '', a ? a.debit : '', a ? a.credit : '',
                '|',
                b ? b.row : '', b ? (b.tracking || '') : '', b ? b.originalDate : '', b ? b.description : '', b ? b.debit : '', b ? b.credit : ''
            ]);
        }
        
        // Totals
        const totalADebit = unA.reduce((sum, t) => sum + t.debit, 0);
        const totalACredit = unA.reduce((sum, t) => sum + t.credit, 0);
        const totalBDebit = unB.reduce((sum, t) => sum + t.debit, 0);
        const totalBCredit = unB.reduce((sum, t) => sum + t.credit, 0);

        aoa.push([
            'جمع', '', '', '', totalADebit, totalACredit,
            '|',
            'جمع', '', '', '', totalBDebit, totalBCredit
        ]);

        const ws = XLSX.utils.aoa_to_sheet(aoa);
        setRTL(ws);
        XLSX.utils.book_append_sheet(wb, ws, sheetName);
    }

    // Generate Sheets
    generateMirrorSheet(results.matched, "M-Mirror (منطبق)");
    generateUnmatchedMirrorSheet(results.unmatchedA, results.unmatchedB, "U-Mirror (مغایرت)");
    generateSheetData(results.unmatchedA, `مغایرت ${companyName.substring(0, 10)}`, localGroupingMode === 'daily');
    generateSheetData(results.unmatchedB, `مغایرت ${counterpartyName.substring(0, 10)}`, localGroupingMode === 'daily');

    XLSX.writeFile(wb, `صورت_مغایرت_جامع.xlsx`);
  };

  return (
    <>
      {/* Background set to Liver/Eggplant gradient */}
      <div className="bg-gradient-to-b from-[#3d1f2b] to-[#1f1020] rounded-lg p-1 sm:p-2 border border-rose-900/30 shadow-2xl">
        <div className="flex flex-wrap border-b border-rose-900/50 mb-4 justify-between items-center gap-2">
            {/* Tabs */}
            <div className="flex overflow-x-auto custom-scrollbar pb-1">
                <button className={getTabClass('unmatchedA')} onClick={() => setActiveTab('unmatchedA')}>
                مغایرت {companyName} ({results.unmatchedA.length})
                </button>
                <button className={getTabClass('unmatchedB')} onClick={() => setActiveTab('unmatchedB')}>
                مغایرت {counterpartyName} ({results.unmatchedB.length})
                </button>
                <button className={getTabClass('matched')} onClick={() => setActiveTab('matched')}>
                موارد منطبق ({results.matched.length})
                </button>
                <button className={getTabClass('unmatchedMirror')} onClick={() => setActiveTab('unmatchedMirror')}>
                نمای کلی مغایرت (آینه‌ای)
                </button>
                <button className={getTabClass('allA')} onClick={() => setActiveTab('allA')}>
                کل {companyName}
                </button>
                <button className={getTabClass('allB')} onClick={() => setActiveTab('allB')}>
                کل {counterpartyName}
                </button>
            </div>
            
            {/* Action Buttons */}
            <div className="p-2 flex gap-2 items-center flex-wrap">
                {/* Grouping Toggle */}
                <div className="flex items-center bg-[#2d1b36] rounded-lg p-1 mr-2 border border-rose-900/50">
                    <button 
                        onClick={() => setLocalGroupingMode('monthly')}
                        className={`px-3 py-1 text-xs rounded transition-colors ${localGroupingMode === 'monthly' ? 'bg-[#5c2c2c] text-white' : 'text-slate-400 hover:text-white'}`}
                    >
                        عادی
                    </button>
                    <button 
                        onClick={() => setLocalGroupingMode('daily')}
                        className={`px-3 py-1 text-xs rounded transition-colors ${localGroupingMode === 'daily' ? 'bg-[#5c2c2c] text-white' : 'text-slate-400 hover:text-white'}`}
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
                    className="px-3 py-1.5 bg-emerald-700 text-white rounded-md hover:bg-emerald-600 transition-colors duration-200 text-xs font-semibold"
                >
                    خروجی اکسل
                </button>
                <button 
                    onClick={() => setIsPrintModalOpen(true)}
                    className="px-3 py-1.5 bg-sky-700 text-white rounded-md hover:bg-sky-600 transition-colors duration-200 text-xs font-semibold"
                >
                    چاپ
                </button>
            </div>
        </div>
        
        {/* Monthly Filter Bar */}
        {availableMonths.length > 0 && (
            <div className="flex gap-2 p-2 overflow-x-auto items-center mb-2 bg-[#2d1b36] rounded-lg border border-rose-900/30">
                <span className="text-xs text-rose-300 font-bold ml-2">فیلتر ماه:</span>
                <button 
                    onClick={() => setSelectedMonth('all')}
                    className={`px-3 py-1 text-xs rounded-full border transition-all whitespace-nowrap ${selectedMonth === 'all' ? 'bg-rose-500/20 border-rose-500/50 text-rose-300' : 'border-slate-700 text-slate-400 hover:bg-[#3d1f2b]'}`}
                >
                    کل دوره
                </button>
                {availableMonths.map(m => (
                    <button
                        key={m}
                        onClick={() => setSelectedMonth(m)}
                        className={`px-3 py-1 text-xs rounded-full border transition-all whitespace-nowrap ${selectedMonth === m ? 'bg-rose-500/20 border-rose-500/50 text-rose-300' : 'border-slate-700 text-slate-400 hover:bg-[#3d1f2b]'}`}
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
              fileAName={companyName}
              fileBName={counterpartyName}
              groupingMode={localGroupingMode}
            />
          )}
          {activeTab === 'unmatchedA' && (
            <TransactionTable
              unmatchedData={filterByMonth(results.unmatchedA)}
              potentialMatches={results.unmatchedB}
              isUnmatched
              tableName={selectedMonth !== 'all' ? `اقلام باز - ${PERSIAN_MONTHS[Number(selectedMonth)-1]}` : `اقلام باز در دفاتر: ${companyName}`}
              groupingMode={localGroupingMode}
            />
          )}
          {activeTab === 'unmatchedB' && (
            <TransactionTable
              unmatchedData={filterByMonth(results.unmatchedB)}
              potentialMatches={results.unmatchedA}
              isUnmatched
              tableName={selectedMonth !== 'all' ? `اقلام باز - ${PERSIAN_MONTHS[Number(selectedMonth)-1]}` : `اقلام باز در دفاتر: ${counterpartyName}`}
              groupingMode={localGroupingMode}
            />
          )}
          {activeTab === 'unmatchedMirror' && (
            <TransactionTable
                unmatchedData={filterByMonth(results.unmatchedA)} // Passed for compatibility, actual render handles B
                unmatchedDataB={filterByMonth(results.unmatchedB)}
                isMirrorView
                tableName="نمای کلی مغایرت (اقلام باز طرفین)"
                fileAName={companyName}
                fileBName={counterpartyName}
                groupingMode={localGroupingMode}
            />
          )}
          {activeTab === 'allA' && (
            <TransactionTable
              unmatchedData={filterByMonth(allRowsA)}
              isUnmatched
              tableName={`کل گردش: ${companyName}`}
              groupingMode={localGroupingMode}
            />
          )}
          {activeTab === 'allB' && (
            <TransactionTable
              unmatchedData={filterByMonth(allRowsB)}
              isUnmatched
              tableName={`کل گردش: ${counterpartyName}`}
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
            defaultPartyAName={companyName}
            defaultPartyBName={counterpartyName}
        />
      )}
    </>
  );
};
