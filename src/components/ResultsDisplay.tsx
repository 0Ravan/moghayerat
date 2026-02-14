
import React, { useState, useMemo, useEffect } from 'react';
import type { ReconciliationResult, Transaction, Match } from '../types';
import { TransactionTable } from './TransactionTable';
import { PrintModal } from './PrintModal';
import { TimeWindowModal } from './TimeWindowModal';
import { Spinner } from './Spinner';
import { PrinterIcon } from './Icons';
import { PERSIAN_MONTHS, convertGregorianToJalali } from '../utils/dateConverter';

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
  counterpartyName?: string; 
  onAdvancedReconcile: () => void;
  isAdvancedReconciling: boolean;
  groupingMode?: 'monthly' | 'daily';
  allRowsA: Transaction[];
  allRowsB: Transaction[];
  onUpdateResults: (newResults: ReconciliationResult) => void;
}

const currencyFormatter = new Intl.NumberFormat('fa-IR');

// Helper to format simplified date for dashboard
const formatSimpleDate = (date: Date) => {
    if(!date) return '';
    try {
        const { jy, jm, jd } = convertGregorianToJalali(date.getUTCFullYear(), date.getUTCMonth()+1, date.getUTCDate());
        return `${jy}/${jm}/${jd}`;
    } catch { return ''; }
};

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
  const [localGroupingMode, setLocalGroupingMode] = useState<'monthly' | 'daily'>('monthly'); // Default to Monthly (Normal)
  const [groupingInterval, setGroupingInterval] = useState<number>(5); // Default interval 5 for better grouping exp
  
  // Time Window Modal State
  const [timeWindowTarget, setTimeWindowTarget] = useState<Transaction | null>(null);
  const [timeWindowCandidates, setTimeWindowCandidates] = useState<Transaction[]>([]);
  const [timeWindowSides, setTimeWindowSides] = useState({ targetName: '', candidateName: '' });
  
  const [selectedMonth, setSelectedMonth] = useState<number | 'all'>('all');
  const [selectedRowIds, setSelectedRowIds] = useState<Set<string>>(new Set());

  // Sync prop grouping mode only if it changes explicitly, but default to monthly locally
  useEffect(() => {
      if (groupingMode) setLocalGroupingMode(groupingMode);
  }, [groupingMode]);

  useEffect(() => {
      setSelectedRowIds(new Set()); // Clear selection on tab change
  }, [activeTab]);

  // --- REFINED DATA SOURCES ---
  const effectiveAllA = useMemo(() => {
      const list = [...results.unmatchedA];
      results.matched.forEach(m => {
          if (m.type === 'one-to-one') list.push(m.a);
          else list.push(...m.a);
      });
      return list;
  }, [results]);

  const effectiveAllB = useMemo(() => {
      const list = [...results.unmatchedB];
      results.matched.forEach(m => {
          if (m.type === 'one-to-one') list.push(m.b);
          else list.push(...m.b);
      });
      return list;
  }, [results]);

  // Calculate available months based on EFFECTIVE data
  const availableMonths = useMemo(() => {
    const months = new Set<number>();
    const scan = (list: Transaction[]) => {
        list.forEach(t => {
            if (t.monthIndex && t.monthIndex >= 1 && t.monthIndex <= 12) {
                months.add(t.monthIndex);
            }
        });
    };
    scan(effectiveAllA);
    scan(effectiveAllB);
    return Array.from(months).sort((a, b) => a - b);
  }, [effectiveAllA, effectiveAllB]);

  // --- Dashboard Stats & Smart Range Calculation ---
  const dashboardStats = useMemo(() => {
      const filterFn = (t: Transaction) => {
          if (t.isExcluded) return false;
          if (selectedMonth === 'all') return true;
          return t.monthIndex === selectedMonth;
      };

      const activeA = effectiveAllA.filter(filterFn);
      const activeB = effectiveAllB.filter(filterFn);

      const totalDebit1 = activeA.reduce((sum, t) => sum + t.debit, 0);
      const totalCredit1 = activeA.reduce((sum, t) => sum + t.credit, 0);
      
      const totalDebit2 = activeB.reduce((sum, t) => sum + t.debit, 0);
      const totalCredit2 = activeB.reduce((sum, t) => sum + t.credit, 0);

      const diffSide1 = Math.abs(totalDebit1 - totalCredit2);
      const diffSide2 = Math.abs(totalCredit1 - totalDebit2);

      // --- Smart Discrepancy Range Logic ---
      const dateMap = new Map<number, { da: number, ca: number, db: number, cb: number }>();
      
      // Helper to aggregate daily sums
      const aggregate = (list: Transaction[], type: 'A' | 'B') => {
          list.forEach(t => {
              const d = new Date(t.date);
              d.setHours(0,0,0,0);
              const time = d.getTime();
              
              if (!dateMap.has(time)) dateMap.set(time, { da: 0, ca: 0, db: 0, cb: 0 });
              const entry = dateMap.get(time)!;
              
              if (type === 'A') {
                  entry.da += t.debit;
                  entry.ca += t.credit;
              } else {
                  entry.db += t.debit;
                  entry.cb += t.credit;
              }
          });
      };

      aggregate(activeA, 'A');
      aggregate(activeB, 'B');

      let minErrDate: number | null = null;
      let maxErrDate: number | null = null;
      let hasError = false;

      // Find first and last date with actual discrepancy
      dateMap.forEach((val, date) => {
          // Cross Comparison: Debit A vs Credit B | Credit A vs Debit B
          const d1 = Math.abs(val.da - val.cb);
          const d2 = Math.abs(val.ca - val.db);
          
          if (d1 > 1 || d2 > 1) { // Tolerance of 1 unit
              hasError = true;
              if (minErrDate === null || date < minErrDate) minErrDate = date;
              if (maxErrDate === null || date > maxErrDate) maxErrDate = date;
          }
      });

      let dateRangeString = "تراز در کل دوره برقرار است";
      if (hasError && minErrDate !== null && maxErrDate !== null) {
          const startStr = formatSimpleDate(new Date(minErrDate));
          const endStr = formatSimpleDate(new Date(maxErrDate));
          dateRangeString = `بازه وقوع اختلاف: از ${startStr} تا ${endStr}`;
      } else if (activeA.length === 0 && activeB.length === 0) {
          dateRangeString = "هیچ تراکنشی یافت نشد";
      }

      return { totalDebit1, totalCredit1, totalDebit2, totalCredit2, diffSide1, diffSide2, dateRangeString, hasError };
  }, [effectiveAllA, effectiveAllB, selectedMonth]);

  // --- Detailed Stats Calculation with DYNAMIC LABELS ---
  const getMonthStats = (monthIndex: number) => {
      const txA = effectiveAllA.filter(t => t.monthIndex === monthIndex && !t.isExcluded);
      const txB = effectiveAllB.filter(t => t.monthIndex === monthIndex && !t.isExcluded);

      const sumDebA = txA.reduce((sum, t) => sum + t.debit, 0);
      const sumCredA = txA.reduce((sum, t) => sum + t.credit, 0);
      
      const sumDebB = txB.reduce((sum, t) => sum + t.debit, 0);
      const sumCredB = txB.reduce((sum, t) => sum + t.credit, 0);

      // Comparison 1: Debit A vs Credit B
      const diff1 = sumDebA - sumCredB;

      // Comparison 2: Credit A vs Debit B
      const diff2 = sumCredA - sumDebB;
      
      const totalDiscrepancy = Math.abs(diff1) + Math.abs(diff2);
      
      return { totalDiscrepancy, diff1, diff2 };
  };

  useEffect(() => {
      if (selectedMonth !== 'all' && !availableMonths.includes(selectedMonth)) {
          setSelectedMonth('all');
      }
  }, [availableMonths]);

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

  // Time Window Investigation Handler
  const handleDateClick = (transaction: Transaction, sourceSide: 'A' | 'B') => {
      setTimeWindowTarget(transaction);
      if (sourceSide === 'A') {
          // If clicked on A, show candidates from B
          setTimeWindowCandidates(effectiveAllB);
          setTimeWindowSides({ targetName: fileAName, candidateName: fileBName });
      } else {
          // If clicked on B, show candidates from A
          setTimeWindowCandidates(effectiveAllA);
          setTimeWindowSides({ targetName: fileBName, candidateName: fileAName });
      }
  };

  // Single Transaction Toggle Handler (For TimeWindowModal)
  const handleTransactionToggle = (transactionId: string) => {
      setTimeWindowCandidates(prev => prev.map(t => 
          t.id === transactionId ? { ...t, isExcluded: !t.isExcluded } : t
      ));

      const toggleList = (list: Transaction[]) => 
          list.map(t => t.id === transactionId ? { ...t, isExcluded: !t.isExcluded } : t);

      const newResults = {
          ...results,
          unmatchedA: toggleList(results.unmatchedA),
          unmatchedB: toggleList(results.unmatchedB),
          matched: results.matched.map(m => {
              if (m.type === 'one-to-one') {
                  const updatedA = m.a.id === transactionId ? { ...m.a, isExcluded: !m.a.isExcluded } : m.a;
                  const updatedB = m.b.id === transactionId ? { ...m.b, isExcluded: !m.b.isExcluded } : m.b;
                  return { ...m, a: updatedA, b: updatedB };
              } else {
                  return {
                      ...m,
                      a: toggleList(m.a),
                      b: toggleList(m.b)
                  };
              }
          }) as Match[]
      };

      onUpdateResults(newResults);
  };

  // Selection Logic
  const handleToggleSelection = (id: string) => {
      const newSet = new Set(selectedRowIds);
      if (newSet.has(id)) newSet.delete(id);
      else newSet.add(id);
      setSelectedRowIds(newSet);
  };

  const handleSelectAll = (ids: string[]) => {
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
      setSelectedRowIds(new Set()); 
  };

  const getTabClass = (tabName: Tab) => 
    `px-4 py-2 text-sm font-medium rounded-t-lg transition-colors duration-200 whitespace-nowrap ${
      activeTab === tabName 
        ? 'bg-[#1e293b] text-cyan-400 border-b-2 border-cyan-500 shadow-inner' 
        : 'text-slate-400 hover:bg-[#1e293b]/50'
    }`;

  const handleExportToExcel = () => {
    // ... (Export logic unchanged)
    const XLSX = window.XLSX;
    if (!XLSX) { alert('کتابخانه اکسل بارگذاری نشده است.'); return; }
    const wb = XLSX.utils.book_new();
    wb.Workbook = { Views: [{ RTL: true }] }; 
    const setRTL = (ws: any) => { if (!ws['!views']) ws['!views'] = []; ws['!views'].push({ rightToLeft: true }); return ws; };

    const generateSheetData = (data: Transaction[], sheetName: string, isDailyMode: boolean) => {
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
             const groups: Record<string, Transaction[]> = {};
            const dateKeys: string[] = [];
            data.forEach(t => { const k = t.originalDate; if (!groups[k]) { groups[k] = []; dateKeys.push(k); } groups[k].push(t); });
            dateKeys.sort();
            const aoa: any[][] = [];
            dateKeys.forEach(date => {
                const group = groups[date];
                const totalDebit = group.reduce((acc, t) => acc + (t.isExcluded ? 0 : t.debit), 0);
                const totalCredit = group.reduce((acc, t) => acc + (t.isExcluded ? 0 : t.credit), 0);
                aoa.push([`تاریخ: ${date}`, '', '', '', '', '', '']); 
                aoa.push(['وضعیت', 'ردیف', 'ردگیری', 'شرح', 'بدهکار', 'بستانکار']); 
                group.forEach(t => { aoa.push([ t.isExcluded ? 'مستثنی شده' : 'فعال', t.row, t.tracking || '', t.description, t.debit, t.credit ]); });
                aoa.push(['جمع موثر روز', '', '', '', totalDebit, totalCredit]);
                aoa.push([]); 
            });
            const ws = XLSX.utils.aoa_to_sheet(aoa); setRTL(ws); XLSX.utils.book_append_sheet(wb, ws, sheetName);
        } else {
            const wsData = data.map(mapData); const ws = XLSX.utils.json_to_sheet(wsData); setRTL(ws); XLSX.utils.book_append_sheet(wb, ws, sheetName);
        }
    };
    
    generateSheetData(results.unmatchedA, `مغایرت ${fileAName.substring(0, 10)}`, localGroupingMode === 'daily');
    generateSheetData(results.unmatchedB, `مغایرت ${fileBName.substring(0, 10)}`, localGroupingMode === 'daily');
    XLSX.writeFile(wb, `صورت_مغایرت.xlsx`);
  };

  const handleSectionPrint = () => {
      window.print();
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
                        گروه‌بندی
                    </button>
                    {localGroupingMode === 'daily' && (
                        <div className="flex items-center gap-2 mr-2 border-r border-slate-600 pr-2 animate-in fade-in slide-in-from-right-4">
                            <span className="text-[10px] text-slate-400">بازه:</span>
                            <input 
                                type="number" 
                                min="1" 
                                max="30" 
                                value={groupingInterval} 
                                onChange={(e) => setGroupingInterval(Math.max(1, Math.min(30, parseInt(e.target.value) || 1)))}
                                className="w-12 bg-[#0f172a] border border-slate-600 rounded px-1 py-0.5 text-center text-xs text-white focus:border-cyan-500 outline-none"
                            />
                            <span className="text-[10px] text-slate-400">روز</span>
                        </div>
                    )}
                </div>

                <button 
                    onClick={handleSectionPrint}
                    className="px-3 py-1.5 bg-blue-600/20 text-blue-400 hover:bg-blue-600/40 rounded-md transition-colors duration-200 text-xs font-semibold flex items-center gap-2 border border-blue-500/20"
                    title="چاپ فقط جدول فعلی"
                >
                    <PrinterIcon className="w-4 h-4" />
                    چاپ این بخش
                </button>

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
                    چاپ کامل
                </button>
            </div>
        </div>
        
        {/* Compact Inline Dashboard Layout */}
        <div className="flex flex-col gap-2 mb-6 dir-rtl">

            {/* Row 1: Debit A vs Credit B */}
            <div className="flex items-center justify-between bg-[#1e293b] p-3 rounded-lg border border-slate-700 shadow-lg gap-4 relative overflow-hidden group">
                <div className="absolute inset-0 bg-cyan-500/5 group-hover:bg-cyan-500/10 transition-colors pointer-events-none"></div>
                
                {/* Right: Debit A */}
                <div className="flex flex-col gap-1 items-start justify-center flex-1 z-10">
                    <div className="flex items-center gap-3">
                        <span className="text-slate-400 text-xs font-bold whitespace-nowrap">{fileAName} (بدهکار):</span>
                        <span className="text-cyan-100 font-mono font-bold text-lg tracking-tight">{currencyFormatter.format(dashboardStats.totalDebit1)}</span>
                        
                        {dashboardStats.totalDebit1 > dashboardStats.totalCredit2 && (
                            <span className="bg-rose-500/20 text-rose-400 text-lg font-extrabold px-3 py-1 rounded-lg border border-rose-500/30 animate-pulse whitespace-nowrap shadow-[0_0_15px_rgba(244,63,94,0.15)]">
                                +{currencyFormatter.format(dashboardStats.diffSide1)} اختلاف
                            </span>
                        )}
                    </div>
                    {/* Smart Range Display */}
                    <span className={`text-[10px] font-bold font-mono mr-2 ${dashboardStats.hasError ? 'text-rose-400' : 'text-emerald-400'}`}>
                        {dashboardStats.dateRangeString}
                    </span>
                </div>

                {/* Separator */}
                <div className="w-px h-8 bg-slate-600 z-10"></div>

                {/* Left: Credit B */}
                <div className="flex flex-col gap-1 items-end justify-center flex-1 z-10 dir-ltr">
                    <div className="flex items-center gap-3">
                        {dashboardStats.totalCredit2 > dashboardStats.totalDebit1 && (
                            <span className="bg-amber-500/20 text-amber-400 text-lg font-extrabold px-3 py-1 rounded-lg border border-amber-500/30 animate-pulse whitespace-nowrap shadow-[0_0_15px_rgba(251,191,36,0.15)]">
                            اختلاف {currencyFormatter.format(dashboardStats.diffSide1)}+
                            </span>
                        )}
                        <span className="text-amber-100 font-mono font-bold text-lg tracking-tight">{currencyFormatter.format(dashboardStats.totalCredit2)}</span>
                        <span className="text-slate-400 text-xs font-bold whitespace-nowrap">:{fileBName} (بستانکار)</span>
                    </div>
                </div>
            </div>

            {/* Row 2: Credit A vs Debit B */}
            <div className="flex items-center justify-between bg-[#1e293b] p-3 rounded-lg border border-slate-700 shadow-lg gap-4 relative overflow-hidden group">
                 <div className="absolute inset-0 bg-violet-500/5 group-hover:bg-violet-500/10 transition-colors pointer-events-none"></div>

                {/* Right: Credit A */}
                <div className="flex flex-col gap-1 items-start justify-center flex-1 z-10">
                    <div className="flex items-center gap-3">
                        <span className="text-slate-400 text-xs font-bold whitespace-nowrap">{fileAName} (بستانکار):</span>
                        <span className="text-violet-100 font-mono font-bold text-lg tracking-tight">{currencyFormatter.format(dashboardStats.totalCredit1)}</span>
                        
                        {dashboardStats.totalCredit1 > dashboardStats.totalDebit2 && (
                            <span className="bg-rose-500/20 text-rose-400 text-lg font-extrabold px-3 py-1 rounded-lg border border-rose-500/30 animate-pulse whitespace-nowrap shadow-[0_0_15px_rgba(244,63,94,0.15)]">
                                +{currencyFormatter.format(dashboardStats.diffSide2)} اختلاف
                            </span>
                        )}
                    </div>
                    {/* Smart Range Display */}
                    <span className={`text-[10px] font-bold font-mono mr-2 ${dashboardStats.hasError ? 'text-rose-400' : 'text-emerald-400'}`}>
                        {dashboardStats.dateRangeString}
                    </span>
                </div>

                {/* Separator */}
                <div className="w-px h-8 bg-slate-600 z-10"></div>

                {/* Left: Debit B */}
                <div className="flex flex-col gap-1 items-end justify-center flex-1 z-10 dir-ltr">
                    <div className="flex items-center gap-3">
                        {dashboardStats.totalDebit2 > dashboardStats.totalCredit1 && (
                            <span className="bg-pink-500/20 text-pink-400 text-lg font-extrabold px-3 py-1 rounded-lg border border-pink-500/30 animate-pulse whitespace-nowrap shadow-[0_0_15px_rgba(236,72,153,0.15)]">
                                اختلاف {currencyFormatter.format(dashboardStats.diffSide2)}+
                            </span>
                        )}
                        <span className="text-pink-100 font-mono font-bold text-lg tracking-tight">{currencyFormatter.format(dashboardStats.totalDebit2)}</span>
                        <span className="text-slate-400 text-xs font-bold whitespace-nowrap">:{fileBName} (بدهکار)</span>
                    </div>
                </div>
            </div>

        </div>

        {availableMonths.length > 0 && (
            <div className="flex gap-2 p-2 overflow-x-auto items-center mb-2 bg-[#1e293b] rounded-lg border border-slate-700 relative z-20">
                <span className="text-xs text-slate-300 font-bold ml-2 shrink-0">فیلتر ماه:</span>
                <button 
                    onClick={() => setSelectedMonth('all')}
                    className={`min-w-[80px] px-3 py-2 flex flex-col items-center justify-center rounded-lg border transition-all whitespace-nowrap ${selectedMonth === 'all' ? 'bg-cyan-900/50 border-cyan-500/50 text-cyan-300' : 'border-slate-700 text-slate-400 hover:bg-slate-800'}`}
                >
                    <span className="text-xs font-bold">کل دوره</span>
                    <span className="text-[10px] opacity-70 mt-1">همه تراکنش‌ها</span>
                </button>
                {availableMonths.map(m => {
                    const { totalDiscrepancy, diff1, diff2 } = getMonthStats(m);
                    const isBalanced = totalDiscrepancy < 1; 
                    
                    return (
                        <div key={m} className="relative group">
                            <button
                                onClick={() => setSelectedMonth(m)}
                                className={`min-w-[90px] px-3 py-1.5 flex flex-col items-center justify-center rounded-lg border transition-all whitespace-nowrap cursor-pointer ${selectedMonth === m ? 'bg-cyan-900/50 border-cyan-500/50' : 'border-slate-700 hover:bg-slate-800 bg-[#0f172a]'}`}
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
                                        {currencyFormatter.format(Math.round(totalDiscrepancy))}
                                    </span>
                                )}
                            </button>

                            {/* Tooltip Breakdown - DYNAMIC */}
                            {!isBalanced && (
                                <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 w-72 bg-slate-900 border border-slate-600 p-3 rounded-lg shadow-2xl z-50 hidden group-hover:flex flex-col gap-2 pointer-events-none origin-bottom animate-in zoom-in-95 duration-200">
                                    <div className="text-[10px] font-bold text-slate-400 border-b border-slate-700 pb-1 text-center mb-1">
                                        تحلیل مغایرت {PERSIAN_MONTHS[m - 1]}
                                    </div>
                                    
                                    {/* Section 1 Analysis: Debit A vs Credit B */}
                                    <div className={`p-2 rounded bg-slate-800/50 border ${Math.abs(diff1) > 1 ? 'border-amber-500/30' : 'border-slate-700'}`}>
                                        <div className="flex justify-between items-center mb-1">
                                            <span className="text-[10px] text-slate-300">مقایسه بدهکار {fileAName} / بستانکار {fileBName}:</span>
                                        </div>
                                        <span className={`block text-left text-[10px] font-mono mb-1 ${Math.abs(diff1) > 1 ? 'text-amber-400 font-bold' : 'text-slate-500'}`}>
                                            {currencyFormatter.format(Math.abs(diff1))}
                                        </span>
                                        {Math.abs(diff1) > 1 && (
                                            <p className="text-[9px] text-slate-400 leading-tight">
                                                {diff1 > 0 
                                                    ? `جمع بدهکار ${fileAName} بیشتر از بستانکار ${fileBName} است.`
                                                    : `جمع بستانکار ${fileBName} بیشتر از بدهکار ${fileAName} است.`}
                                            </p>
                                        )}
                                    </div>

                                    {/* Section 2 Analysis: Credit A vs Debit B */}
                                    <div className={`p-2 rounded bg-slate-800/50 border ${Math.abs(diff2) > 1 ? 'border-rose-500/30' : 'border-slate-700'}`}>
                                        <div className="flex justify-between items-center mb-1">
                                            <span className="text-[10px] text-slate-300">مقایسه بستانکار {fileAName} / بدهکار {fileBName}:</span>
                                        </div>
                                        <span className={`block text-left text-[10px] font-mono mb-1 ${Math.abs(diff2) > 1 ? 'text-rose-400 font-bold' : 'text-slate-500'}`}>
                                            {currencyFormatter.format(Math.abs(diff2))}
                                        </span>
                                        {Math.abs(diff2) > 1 && (
                                            <p className="text-[9px] text-slate-400 leading-tight">
                                                {diff2 > 0
                                                    ? `جمع بستانکار ${fileAName} بیشتر از بدهکار ${fileBName} است.`
                                                    : `جمع بدهکار ${fileBName} بیشتر از بستانکار ${fileAName} است.`}
                                            </p>
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>
        )}

        <div className="p-0 sm:p-2 pb-20" id="printable-section"> {/* ID added for print targeting */}
          {activeTab === 'matched' && (
            <TransactionTable 
              matchedData={filterMatchedByMonth(results.matched)}
              fileAName={fileAName}
              fileBName={fileBName}
              groupingMode={localGroupingMode}
              groupingInterval={groupingInterval}
              selectedIds={selectedRowIds}
              onToggleSelection={handleToggleSelection}
              onSelectAll={handleSelectAll}
              onDateClick={(t, side) => handleDateClick(t, side || 'A')} 
            />
          )}
          {activeTab === 'unmatchedA' && (
            <TransactionTable
              unmatchedData={filterByMonth(results.unmatchedA)}
              potentialMatches={results.unmatchedB}
              isUnmatched
              tableName={selectedMonth !== 'all' ? `اقلام باز - ${PERSIAN_MONTHS[Number(selectedMonth)-1]}` : `اقلام باز: ${fileAName}`}
              groupingMode={localGroupingMode}
              groupingInterval={groupingInterval}
              selectedIds={selectedRowIds}
              onToggleSelection={handleToggleSelection}
              onSelectAll={handleSelectAll}
              onDateClick={(t) => handleDateClick(t, 'A')}
            />
          )}
          {activeTab === 'unmatchedB' && (
            <TransactionTable
              unmatchedData={filterByMonth(results.unmatchedB)}
              potentialMatches={results.unmatchedA}
              isUnmatched
              tableName={selectedMonth !== 'all' ? `اقلام باز - ${PERSIAN_MONTHS[Number(selectedMonth)-1]}` : `اقلام باز: ${fileBName}`}
              groupingMode={localGroupingMode}
              groupingInterval={groupingInterval}
              selectedIds={selectedRowIds}
              onToggleSelection={handleToggleSelection}
              onSelectAll={handleSelectAll}
              onDateClick={(t) => handleDateClick(t, 'B')}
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
                groupingInterval={groupingInterval}
                selectedIds={selectedRowIds}
                onToggleSelection={handleToggleSelection}
                onSelectAll={handleSelectAll}
                onDateClick={(t, side) => handleDateClick(t, side || 'A')} 
            />
          )}
          {activeTab === 'allA' && (
            <TransactionTable
              unmatchedData={filterByMonth(allRowsA)}
              isUnmatched
              tableName={`کل گردش: ${fileAName}`}
              groupingMode={localGroupingMode}
              groupingInterval={groupingInterval}
              selectedIds={selectedRowIds}
              onToggleSelection={handleToggleSelection}
              onSelectAll={handleSelectAll}
              onDateClick={(t) => handleDateClick(t, 'A')}
            />
          )}
          {activeTab === 'allB' && (
            <TransactionTable
              unmatchedData={filterByMonth(allRowsB)}
              isUnmatched
              tableName={`کل گردش: ${fileBName}`}
              groupingMode={localGroupingMode}
              groupingInterval={groupingInterval}
              selectedIds={selectedRowIds}
              onToggleSelection={handleToggleSelection}
              onSelectAll={handleSelectAll}
              onDateClick={(t) => handleDateClick(t, 'B')}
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
      
      {/* Time Window Investigation Modal */}
      {timeWindowTarget && (
          <TimeWindowModal
              isOpen={!!timeWindowTarget}
              onClose={() => setTimeWindowTarget(null)}
              targetTransaction={timeWindowTarget}
              candidates={timeWindowCandidates}
              targetSideName={timeWindowSides.targetName}
              candidateSideName={timeWindowSides.candidateName}
              onToggleExclude={handleTransactionToggle}
          />
      )}
    </>
  );
};
