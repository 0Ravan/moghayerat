
import React, { useState, useMemo, useEffect } from 'react';
import type { ReconciliationResult, Transaction, Match } from '../types';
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
  counterpartyName?: string; // Kept for interface compat, essentially unused or same as fileAName/fileBName
  onAdvancedReconcile: () => void;
  isAdvancedReconciling: boolean;
  groupingMode?: 'monthly' | 'daily';
  allRowsA: Transaction[];
  allRowsB: Transaction[];
  onUpdateResults: (newResults: ReconciliationResult) => void;
}

const currencyFormatter = new Intl.NumberFormat('fa-IR');

export const ResultsDisplay: React.FC<ResultsDisplayProps> = ({ 
    results, 
    fileAName, 
    fileBName, 
    companyName,
    onAdvancedReconcile, 
    isAdvancedReconciling, 
    groupingMode = 'monthly',
    allRowsA,
    allRowsB,
    onUpdateResults
}) => {
  const [activeTab, setActiveTab] = useState<Tab>('unmatchedA');
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [localGroupingMode, setLocalGroupingMode] = useState<'monthly' | 'daily'>(groupingMode);
  
  const [selectedMonth, setSelectedMonth] = useState<number | 'all'>('all');
  const [selectedRowIds, setSelectedRowIds] = useState<Set<string>>(new Set());

  useEffect(() => {
      setLocalGroupingMode(groupingMode);
  }, [groupingMode]);

  useEffect(() => {
      setSelectedRowIds(new Set()); // Clear selection on tab change
  }, [activeTab]);

  // Calculate available months based on BOTH files to ensure filter bar stability
  const availableMonths = useMemo(() => {
    const months = new Set<number>();
    const scan = (list: Transaction[]) => {
        list.forEach(t => {
            if (t.monthIndex && t.monthIndex >= 1 && t.monthIndex <= 12) {
                months.add(t.monthIndex);
            }
        });
    };
    scan(allRowsA);
    scan(allRowsB);
    return Array.from(months).sort((a, b) => a - b);
  }, [allRowsA, allRowsB]); // Depend on source data, not active tab

  // --- Smart Discrepancy Calculation Helper ---
  const calculateMonthDiscrepancy = (monthIndex: number) => {
      // 1. Filter transactions for this month and NOT excluded
      const txA = allRowsA.filter(t => t.monthIndex === monthIndex && !t.isExcluded);
      const txB = allRowsB.filter(t => t.monthIndex === monthIndex && !t.isExcluded);

      // 2. Calculate Sums
      const sumDebA = txA.reduce((sum, t) => sum + t.debit, 0);
      const sumCredA = txA.reduce((sum, t) => sum + t.credit, 0);
      
      const sumDebB = txB.reduce((sum, t) => sum + t.debit, 0);
      const sumCredB = txB.reduce((sum, t) => sum + t.credit, 0);

      // 3. Logic: (Debit A == Credit B) AND (Credit A == Debit B)
      // Difference = |Deb A - Cred B| + |Cred A - Deb B|
      const diff1 = Math.abs(sumDebA - sumCredB);
      const diff2 = Math.abs(sumCredA - sumDebB);
      
      return diff1 + diff2;
  };

  useEffect(() => {
      if (selectedMonth !== 'all' && !availableMonths.includes(selectedMonth)) {
          setSelectedMonth('all');
      }
  }, [availableMonths]); // Remove activeTab dependency to prevent jumping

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

  // Selection Logic
  const handleToggleSelection = (id: string) => {
      const newSet = new Set(selectedRowIds);
      if (newSet.has(id)) newSet.delete(id);
      else newSet.add(id);
      setSelectedRowIds(newSet);
  };

  const handleSelectAll = (ids: string[]) => {
      // If all are selected, deselect all. Else select all.
      const allSelected = ids.every(id => selectedRowIds.has(id));
      const newSet = new Set(selectedRowIds);
      
      ids.forEach(id => {
          if (allSelected) newSet.delete(id);
          else newSet.add(id);
      });
      setSelectedRowIds(newSet);
  };

  const handleToggleExclusion = (exclude: boolean) => {
      if (selectedRowIds.size === 0) return;

      const updateTransactionList = (list: Transaction[]) => {
          return list.map(t => {
              if (selectedRowIds.has(t.id)) {
                  return { ...t, isExcluded: exclude };
              }
              return t;
          });
      };

      const updateMatchedList = (list: Match[]) => {
          return list.map(m => {
              // Note: For matched, modifying nested objects is tricky with immutability.
              // We need to clone the structure if we change a property.
              let updated = false;
              let newA: any, newB: any;

              if (m.type === 'one-to-one') {
                  newA = selectedRowIds.has(m.a.id) ? { ...m.a, isExcluded: exclude } : m.a;
                  newB = selectedRowIds.has(m.b.id) ? { ...m.b, isExcluded: exclude } : m.b;
                  if(newA !== m.a || newB !== m.b) updated = true;
                  return updated ? { ...m, a: newA, b: newB } : m;
              } else {
                  // Grouped
                  const aChanged = m.a.some(t => selectedRowIds.has(t.id));
                  const bChanged = m.b.some(t => selectedRowIds.has(t.id));
                  if (!aChanged && !bChanged) return m;

                  newA = m.a.map(t => selectedRowIds.has(t.id) ? { ...t, isExcluded: exclude } : t);
                  newB = m.b.map(t => selectedRowIds.has(t.id) ? { ...t, isExcluded: exclude } : t);
                  return { ...m, a: newA, b: newB };
              }
          }) as Match[];
      };

      const newResults = {
          ...results,
          unmatchedA: updateTransactionList(results.unmatchedA),
          unmatchedB: updateTransactionList(results.unmatchedB),
          matched: updateMatchedList(results.matched),
      };

      onUpdateResults(newResults);
      setSelectedRowIds(new Set()); // Clear selection after action
  };

  // Navy Blue Tab Styling
  const getTabClass = (tabName: Tab) => 
    `px-4 py-2 text-sm font-medium rounded-t-lg transition-colors duration-200 whitespace-nowrap ${
      activeTab === tabName 
        ? 'bg-[#1e293b] text-cyan-400 border-b-2 border-cyan-500 shadow-inner' 
        : 'text-slate-400 hover:bg-[#1e293b]/50'
    }`;

  const handleExportToExcel = () => {
    // ... (Existing export logic, implicitly uses current data which now includes isExcluded flag)
    // We can filter isExcluded here if we want export to also ignore them, but prompt says "exclude from calculations", usually you want to see them in export but maybe marked.
    // Let's stick to existing export which dumps all data properties. The isExcluded prop will be missing from json_to_sheet unless we explicitly add it.
    // For now, standard behavior.
    
    const XLSX = window.XLSX;
    if (!XLSX) {
        alert('کتابخانه اکسل بارگذاری نشده است.');
        return;
    }

    const wb = XLSX.utils.book_new();
    wb.Workbook = { Views: [{ RTL: true }] }; 

    const setRTL = (ws: any) => {
        if (!ws['!views']) ws['!views'] = [];
        ws['!views'].push({ rightToLeft: true });
        return ws;
    };

    const generateSheetData = (data: Transaction[], sheetName: string, isDailyMode: boolean) => {
        const filteredData = data.filter(t => !t.isExcluded); // Should we export excluded items? Maybe separately. For now, let's keep it clean.
        // Actually, users might want to see them. Let's dump all but add a Status column.
        
        const mapData = (t: Transaction) => ({
            'وضعیت': t.isExcluded ? 'مستثنی شده' : 'فعال',
            'ردیف': t.row,
            'ردگیری': t.tracking || '',
            'تاریخ': t.originalDate,
            'شرح': t.description,
            'بدهکار': t.debit,
            'بستانکار': t.credit,
        });

        if (isDailyMode) {
            // ... (Daily logic adapted)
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
                const totalDebit = group.reduce((acc, t) => acc + (t.isExcluded ? 0 : t.debit), 0);
                const totalCredit = group.reduce((acc, t) => acc + (t.isExcluded ? 0 : t.credit), 0);

                aoa.push([`تاریخ: ${date}`, '', '', '', '', '', '']); 
                aoa.push(['وضعیت', 'ردیف', 'ردگیری', 'شرح', 'بدهکار', 'بستانکار']); 

                group.forEach(t => {
                    aoa.push([
                        t.isExcluded ? 'مستثنی شده' : 'فعال',
                        t.row,
                        t.tracking || '',
                        t.description,
                        t.debit,
                        t.credit
                    ]);
                });
                aoa.push(['جمع موثر روز', '', '', '', totalDebit, totalCredit]);
                aoa.push([]); 
            });

            const ws = XLSX.utils.aoa_to_sheet(aoa);
            setRTL(ws);
            XLSX.utils.book_append_sheet(wb, ws, sheetName);

        } else {
            const wsData = data.map(mapData);
            const ws = XLSX.utils.json_to_sheet(wsData);
            setRTL(ws);
            XLSX.utils.book_append_sheet(wb, ws, sheetName);
        }
    };
    
    // ... reuse logic
    generateSheetData(results.unmatchedA, `مغایرت ${fileAName.substring(0, 10)}`, localGroupingMode === 'daily');
    generateSheetData(results.unmatchedB, `مغایرت ${fileBName.substring(0, 10)}`, localGroupingMode === 'daily');
    XLSX.writeFile(wb, `صورت_مغایرت.xlsx`);
  };

  return (
    <>
      <div className="bg-[#0f172a] rounded-lg p-1 sm:p-2 border border-slate-700 shadow-2xl relative">
        <div className="flex flex-wrap border-b border-slate-700 mb-4 justify-between items-center gap-2">
            <div className="flex overflow-x-auto custom-scrollbar pb-1">
                <button className={getTabClass('unmatchedA')} onClick={() => setActiveTab('unmatchedA')}>
                مغایرت {fileAName} ({results.unmatchedA.length})
                </button>
                <button className={getTabClass('unmatchedB')} onClick={() => setActiveTab('unmatchedB')}>
                مغایرت {fileBName} ({results.unmatchedB.length})
                </button>
                <button className={getTabClass('matched')} onClick={() => setActiveTab('matched')}>
                موارد منطبق ({results.matched.length})
                </button>
                <button className={getTabClass('unmatchedMirror')} onClick={() => setActiveTab('unmatchedMirror')}>
                نمای کلی مغایرت (آینه‌ای)
                </button>
                <button className={getTabClass('allA')} onClick={() => setActiveTab('allA')}>
                کل {fileAName}
                </button>
                <button className={getTabClass('allB')} onClick={() => setActiveTab('allB')}>
                کل {fileBName}
                </button>
            </div>
            
            <div className="p-2 flex gap-2 items-center flex-wrap">
                <div className="flex items-center bg-[#1e293b] rounded-lg p-1 mr-2 border border-slate-700">
                    <button 
                        onClick={() => setLocalGroupingMode('monthly')}
                        className={`px-3 py-1 text-xs rounded transition-colors ${localGroupingMode === 'monthly' ? 'bg-slate-600 text-white' : 'text-slate-400 hover:text-white'}`}
                    >
                        عادی
                    </button>
                    <button 
                        onClick={() => setLocalGroupingMode('daily')}
                        className={`px-3 py-1 text-xs rounded transition-colors ${localGroupingMode === 'daily' ? 'bg-slate-600 text-white' : 'text-slate-400 hover:text-white'}`}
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
        
        {availableMonths.length > 0 && (
            <div className="flex gap-2 p-2 overflow-x-auto items-center mb-2 bg-[#1e293b] rounded-lg border border-slate-700">
                <span className="text-xs text-slate-300 font-bold ml-2 shrink-0">فیلتر ماه:</span>
                <button 
                    onClick={() => setSelectedMonth('all')}
                    className={`min-w-[80px] px-3 py-2 flex flex-col items-center justify-center rounded-lg border transition-all whitespace-nowrap ${selectedMonth === 'all' ? 'bg-cyan-900/50 border-cyan-500/50 text-cyan-300' : 'border-slate-700 text-slate-400 hover:bg-slate-800'}`}
                >
                    <span className="text-xs font-bold">کل دوره</span>
                    <span className="text-[10px] opacity-70 mt-1">همه تراکنش‌ها</span>
                </button>
                {availableMonths.map(m => {
                    const diff = calculateMonthDiscrepancy(m);
                    const isBalanced = diff < 1; // Tolerance
                    return (
                        <button
                            key={m}
                            onClick={() => setSelectedMonth(m)}
                            className={`min-w-[90px] px-3 py-1.5 flex flex-col items-center justify-center rounded-lg border transition-all whitespace-nowrap ${selectedMonth === m ? 'bg-cyan-900/50 border-cyan-500/50' : 'border-slate-700 hover:bg-slate-800 bg-[#0f172a]'}`}
                        >
                            <span className={`text-xs font-bold mb-1 ${selectedMonth === m ? 'text-cyan-200' : 'text-slate-300'}`}>
                                {PERSIAN_MONTHS[m - 1]}
                            </span>
                            {isBalanced ? (
                                <span className="text-emerald-400 text-[10px] font-bold flex items-center gap-1 bg-emerald-500/10 px-2 rounded-full">
                                    ✓ تراز
                                </span>
                            ) : (
                                <span className="text-rose-400 text-[10px] font-mono font-bold bg-rose-500/10 px-1 rounded">
                                    {currencyFormatter.format(Math.round(diff))}
                                </span>
                            )}
                        </button>
                    );
                })}
            </div>
        )}

        <div className="p-0 sm:p-2 pb-20"> {/* pb-20 for floating bar space */}
          {activeTab === 'matched' && (
            <TransactionTable 
              matchedData={filterMatchedByMonth(results.matched)}
              fileAName={fileAName}
              fileBName={fileBName}
              groupingMode={localGroupingMode}
              selectedIds={selectedRowIds}
              onToggleSelection={handleToggleSelection}
              onSelectAll={handleSelectAll}
            />
          )}
          {activeTab === 'unmatchedA' && (
            <TransactionTable
              unmatchedData={filterByMonth(results.unmatchedA)}
              potentialMatches={results.unmatchedB}
              isUnmatched
              tableName={selectedMonth !== 'all' ? `اقلام باز - ${PERSIAN_MONTHS[Number(selectedMonth)-1]}` : `اقلام باز در دفاتر: ${fileAName}`}
              groupingMode={localGroupingMode}
              selectedIds={selectedRowIds}
              onToggleSelection={handleToggleSelection}
              onSelectAll={handleSelectAll}
            />
          )}
          {activeTab === 'unmatchedB' && (
            <TransactionTable
              unmatchedData={filterByMonth(results.unmatchedB)}
              potentialMatches={results.unmatchedA}
              isUnmatched
              tableName={selectedMonth !== 'all' ? `اقلام باز - ${PERSIAN_MONTHS[Number(selectedMonth)-1]}` : `اقلام باز در دفاتر: ${fileBName}`}
              groupingMode={localGroupingMode}
              selectedIds={selectedRowIds}
              onToggleSelection={handleToggleSelection}
              onSelectAll={handleSelectAll}
            />
          )}
          {activeTab === 'unmatchedMirror' && (
            <TransactionTable
                unmatchedData={filterByMonth(results.unmatchedA)}
                unmatchedDataB={filterByMonth(results.unmatchedB)}
                isMirrorView
                tableName="نمای کلی مغایرت (آینه‌ای)"
                fileAName={fileAName}
                fileBName={fileBName}
                groupingMode={localGroupingMode}
                selectedIds={selectedRowIds}
                onToggleSelection={handleToggleSelection}
                onSelectAll={handleSelectAll}
            />
          )}
          {activeTab === 'allA' && (
            <TransactionTable
              unmatchedData={filterByMonth(allRowsA)}
              isUnmatched
              tableName={`کل گردش: ${fileAName}`}
              groupingMode={localGroupingMode}
              selectedIds={selectedRowIds}
              onToggleSelection={handleToggleSelection}
              onSelectAll={handleSelectAll}
            />
          )}
          {activeTab === 'allB' && (
            <TransactionTable
              unmatchedData={filterByMonth(allRowsB)}
              isUnmatched
              tableName={`کل گردش: ${fileBName}`}
              groupingMode={localGroupingMode}
              selectedIds={selectedRowIds}
              onToggleSelection={handleToggleSelection}
              onSelectAll={handleSelectAll}
            />
          )}
        </div>

        {/* Floating Action Bar */}
        {selectedRowIds.size > 0 && (
            <div className="fixed bottom-12 left-1/2 transform -translate-x-1/2 z-50 animate-in slide-in-from-bottom-4 fade-in duration-300">
                <div className="bg-[#1e293b]/90 backdrop-blur-md border border-slate-600 rounded-full px-6 py-3 shadow-[0_0_30px_rgba(0,0,0,0.5)] flex items-center gap-4">
                    <span className="text-white font-bold text-sm bg-slate-700 px-3 py-1 rounded-full">{selectedRowIds.size} مورد انتخاب شده</span>
                    <div className="h-6 w-px bg-slate-600"></div>
                    <button 
                        onClick={() => handleToggleExclusion(true)}
                        className="flex items-center gap-2 text-rose-400 hover:text-rose-300 font-bold text-sm transition-colors"
                        title="خروج از تمامی محاسبات و مغایرت‌گیری"
                    >
                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
                        </svg>
                        عدم محاسبه
                    </button>
                    <button 
                        onClick={() => handleToggleExclusion(false)}
                        className="flex items-center gap-2 text-emerald-400 hover:text-emerald-300 font-bold text-sm transition-colors"
                        title="لحاظ کردن مجدد در محاسبات"
                    >
                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        لحاظ در محاسبات
                    </button>
                    <div className="h-6 w-px bg-slate-600"></div>
                    <button 
                        onClick={() => setSelectedRowIds(new Set())}
                        className="text-slate-400 hover:text-white transition-colors"
                    >
                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                        </svg>
                    </button>
                </div>
            </div>
        )}
      </div>
      {isPrintModalOpen && (
        <PrintModal 
            isOpen={isPrintModalOpen}
            onClose={() => setIsPrintModalOpen(false)}
            results={results}
            companyName={companyName}
            defaultPartyAName={fileAName}
            defaultPartyBName={fileBName}
        />
      )}
    </>
  );
};
