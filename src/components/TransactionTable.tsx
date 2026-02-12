
import React, { useState, useMemo } from 'react';
import type { Transaction, Match, AISuggestion } from '../types';
import { Spinner } from './Spinner';
import { WandIcon } from './Icons';

interface TransactionTableProps {
  matchedData?: Match[];
  unmatchedData?: Transaction[];
  isUnmatched?: boolean;
  tableName?: string;
  fileAName?: string;
  fileBName?: string;
  potentialMatches?: Transaction[]; // Used as 'Side B' data in comparison mode
  getAiSuggestion?: (target: Transaction, candidates: Transaction[]) => Promise<AISuggestion>;
  groupingMode?: 'monthly' | 'daily';
  comparisonMode?: boolean; // New prop for Side-by-Side Unmatched view
}

const currencyFormatter = new Intl.NumberFormat('fa-IR', {
    useGrouping: true,
    maximumFractionDigits: 0,
});

const TransactionRow: React.FC<{ transaction: Transaction, className?: string, showTracking?: boolean }> = ({ transaction, className, showTracking }) => (
    <tr className={className}>
        <td className="p-3 text-sm text-slate-400">{transaction.row}</td>
        {showTracking && <td className="p-3 text-sm text-slate-400">{transaction.tracking || ''}</td>}
        <td className="p-3 text-sm text-slate-300 font-mono" dir="ltr">{transaction.originalDate}</td>
        <td className="p-3 text-sm text-slate-200 truncate max-w-[200px]" title={transaction.description}>{transaction.description}</td>
        <td className="p-3 text-sm font-mono text-amber-400">{transaction.debit > 0 ? currencyFormatter.format(transaction.debit) : '-'}</td>
        <td className="p-3 text-sm font-mono text-sky-400">{transaction.credit > 0 ? currencyFormatter.format(transaction.credit) : '-'}</td>
    </tr>
);

const FilterInput = ({ value, onChange, placeholder }: { value: string, onChange: (val: string) => void, placeholder?: string }) => (
    <div className="mt-2 relative">
        <input
            type="text"
            value={value || ''}
            onChange={(e) => onChange(e.target.value)}
            className="w-full bg-slate-900/50 border border-slate-600 rounded px-2 py-1 text-[10px] text-white focus:border-cyan-500 outline-none placeholder-slate-500"
            placeholder={placeholder || '...'}
            onClick={(e) => e.stopPropagation()}
        />
    </div>
);

export const TransactionTable: React.FC<TransactionTableProps> = ({
  matchedData,
  unmatchedData,
  isUnmatched = false,
  tableName,
  fileAName,
  fileBName,
  potentialMatches,
  getAiSuggestion,
  groupingMode = 'monthly',
  comparisonMode = false
}) => {
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [loadingAi, setLoadingAi] = useState<string | null>(null);
  const [aiSuggestions, setAiSuggestions] = useState<{ [key: string]: (AISuggestion & { targetId: string }) | undefined }>({});
  
  const hasTrackingData = useMemo(() => {
    if (comparisonMode) {
        return unmatchedData?.some(t => !!t.tracking) || potentialMatches?.some(t => !!t.tracking);
    }
    if (isUnmatched) {
      return unmatchedData?.some(t => !!t.tracking);
    }
    return matchedData?.some(m => {
        if (m.type === 'one-to-one') return !!m.a.tracking || !!m.b.tracking;
        return m.a.some(t => !!t.tracking) || m.b.some(t => !!t.tracking);
    });
  }, [matchedData, unmatchedData, isUnmatched, comparisonMode, potentialMatches]);

  const toggleRowExpansion = (id: string) => {
    setExpandedRows(prev => {
      const newSet = new Set(prev);
      if (newSet.has(id)) {
        newSet.delete(id);
      } else {
        newSet.add(id);
      }
      return newSet;
    });
  };

  const updateFilter = (key: string, value: string) => {
      setFilters(prev => ({ ...prev, [key]: value }));
  };

  const handleAiSuggest = async (targetTransaction: Transaction) => {
    if (!potentialMatches || !getAiSuggestion) return;
    setLoadingAi(targetTransaction.id);
    setAiSuggestions(prev => ({ ...prev, [targetTransaction.id]: undefined }));

    try {
      const suggestion = await getAiSuggestion(targetTransaction, potentialMatches);
      if (suggestion && suggestion.bestMatchIndex !== -1) {
        setAiSuggestions(prev => ({
          ...prev,
          [targetTransaction.id]: {
            ...suggestion,
            targetId: potentialMatches[suggestion.bestMatchIndex].id
          }
        }));
      } else {
        setAiSuggestions(prev => ({
          ...prev,
          [targetTransaction.id]: {
            bestMatchIndex: -1,
            confidence: 'Low',
            reasoning: 'هیچ مورد مشابهی یافت نشد.',
            targetId: ''
          }
        }));
      }
    } catch (error) {
      console.error("AI Suggestion Error:", error);
    } finally {
      setLoadingAi(null);
    }
  };

  const matchFilter = (t: Transaction, prefix: string = '') => {
      const keys = ['row', 'tracking', 'originalDate', 'description', 'debit', 'credit'];
      for (const k of keys) {
          const filterVal = filters[`${prefix}${k}`];
          if (!filterVal) continue;
          
          let valToCheck = '';
          if (k === 'row') valToCheck = String(t.row);
          else if (k === 'originalDate') valToCheck = t.originalDate;
          else if (k === 'debit') valToCheck = String(t.debit);
          else if (k === 'credit') valToCheck = String(t.credit);
          else if (k === 'tracking') valToCheck = t.tracking || '';
          else valToCheck = String((t as any)[k] || '');
          
          if (!valToCheck.toLowerCase().includes(filterVal.toLowerCase())) return false;
      }
      return true;
  };

  const filteredUnmatched = useMemo(() => {
      if (!unmatchedData) return [];
      return unmatchedData.filter(t => matchFilter(t));
  }, [unmatchedData, filters]);

  // For Comparison Mode (Side B)
  const filteredSideB = useMemo(() => {
      if (!comparisonMode || !potentialMatches) return [];
      return potentialMatches.filter(t => matchFilter(t, 'b_'));
  }, [comparisonMode, potentialMatches, filters]);

  const filteredSideA = useMemo(() => {
      if (!comparisonMode || !unmatchedData) return [];
      return unmatchedData.filter(t => matchFilter(t, 'a_'));
  }, [comparisonMode, unmatchedData, filters]);


  const filteredMatched = useMemo(() => {
      if (!matchedData) return [];
      return matchedData.filter(m => {
          if (m.type === 'one-to-one') {
              return matchFilter(m.a, 'a_') && matchFilter(m.b, 'b_');
          } else {
              const matchA = m.a.some(t => matchFilter(t, 'a_'));
              const matchB = m.b.some(t => matchFilter(t, 'b_'));
              return matchA && matchB;
          }
      });
  }, [matchedData, filters]);

  // --- Calculate Totals ---
  const totals = useMemo(() => {
      if (comparisonMode) {
          // In comparison mode, calculate both sides
          let debitA = 0, creditA = 0, debitB = 0, creditB = 0;
          filteredSideA.forEach(t => { debitA += t.debit; creditA += t.credit; });
          filteredSideB.forEach(t => { debitB += t.debit; creditB += t.credit; });
          return { debitA, creditA, debitB, creditB, countA: filteredSideA.length, countB: filteredSideB.length };
      }

      let totalDebit = 0;
      let totalCredit = 0;
      let totalCount = 0;

      if (isUnmatched) {
          filteredUnmatched.forEach(t => {
              totalDebit += t.debit || 0;
              totalCredit += t.credit || 0;
          });
          totalCount = filteredUnmatched.length;
      } else {
           filteredMatched.forEach(m => {
               if (m.type === 'one-to-one') {
                    totalDebit += m.a.debit;
                    totalCredit += m.a.credit;
               } else {
                   m.a.forEach(t => {
                       totalDebit += t.debit;
                       totalCredit += t.credit;
                   });
               }
           });
           totalCount = filteredMatched.length;
      }
      return { totalDebit, totalCredit, totalCount };
  }, [isUnmatched, filteredUnmatched, filteredMatched, comparisonMode, filteredSideA, filteredSideB]);


  // --- Matched Totals (Split A/B) ---
  const matchedTotals = useMemo(() => {
    if (isUnmatched && !comparisonMode) return null;
    // If comparison mode, we already calculated above, but this structure expects the same as matched
    if (comparisonMode) return null; // Handled separately in render

    let debitA = 0, creditA = 0, debitB = 0, creditB = 0;
    
    filteredMatched.forEach(m => {
        if (m.type === 'one-to-one') {
            debitA += m.a.debit; creditA += m.a.credit;
            debitB += m.b.debit; creditB += m.b.credit;
        } else {
            m.a.forEach(t => { debitA += t.debit; creditA += t.credit; });
            m.b.forEach(t => { debitB += t.debit; creditB += t.credit; });
        }
    });
    return { debitA, creditA, debitB, creditB };
  }, [isUnmatched, filteredMatched, comparisonMode]);

  const getConfidenceClass = (confidence: 'High' | 'Medium' | 'Low') => {
    switch (confidence) {
      case 'High': return 'bg-green-500/20 text-green-300 border-green-500/50';
      case 'Medium': return 'bg-yellow-500/20 text-yellow-300 border-yellow-500/50';
      case 'Low': return 'bg-red-500/20 text-red-300 border-red-500/50';
      default: return 'bg-slate-600';
    }
  }

  // --- Helper: Render Unmatched Row ---
  const renderUnmatchedRow = (transaction: Transaction, index: number) => {
    const suggestion = aiSuggestions[transaction.id];
    const isSuggestedMatch = Object.keys(aiSuggestions).some(key => aiSuggestions[key]?.targetId === transaction.id);
    const rowClass = isSuggestedMatch ? 'bg-cyan-900/50' : (index % 2 === 0 ? 'bg-slate-800' : 'bg-slate-800/50');
    const colSpan = hasTrackingData ? 7 : 6;

    return (
      <React.Fragment key={transaction.id}>
        <tr className={rowClass}>
          <td className="p-3 text-sm text-slate-400">{transaction.row}</td>
          {hasTrackingData && <td className="p-3 text-sm text-slate-400">{transaction.tracking || ''}</td>}
          <td className="p-3 text-sm text-slate-300 font-mono" dir="ltr">{transaction.originalDate}</td>
          <td className="p-3 text-sm text-slate-200 truncate max-w-[200px]" title={transaction.description}>{transaction.description}</td>
          <td className="p-3 text-sm font-mono text-amber-400">{transaction.debit > 0 ? currencyFormatter.format(transaction.debit) : '-'}</td>
          <td className="p-3 text-sm font-mono text-sky-400">{transaction.credit > 0 ? currencyFormatter.format(transaction.credit) : '-'}</td>
          <td className="p-3 text-center">
            <button
              onClick={() => handleAiSuggest(transaction)}
              disabled={!!loadingAi}
              className="p-1.5 bg-slate-700/50 rounded-full hover:bg-cyan-600 hover:text-white text-cyan-400 transition-colors disabled:opacity-50"
              title="پیشنهاد هوشمند"
            >
              {loadingAi === transaction.id ? <Spinner /> : <WandIcon className="w-4 h-4" />}
            </button>
          </td>
        </tr>
         {suggestion && (
          <tr className={rowClass}>
            <td colSpan={colSpan} className="p-3">
              <div className={`flex items-start gap-3 p-3 rounded-md border-r-4 ${getConfidenceClass(suggestion.confidence)} bg-opacity-10`}>
                 <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${getConfidenceClass(suggestion.confidence)}`}>
                  {suggestion.confidence === 'High' ? 'اطمینان بالا' : suggestion.confidence === 'Medium' ? 'اطمینان متوسط' : 'اطمینان پایین'}
                </span>
                <p className="text-xs text-slate-300 leading-relaxed">{suggestion.reasoning}</p>
              </div>
            </td>
          </tr>
        )}
      </React.Fragment>
    );
  };
  
  // --- Helper: Render Comparison (Mirror) Row ---
  const renderComparisonRow = (idx: number) => {
      const itemA = filteredSideA[idx];
      const itemB = filteredSideB[idx];
      
      return (
        <tr key={idx} className={`hover:bg-slate-700/50 transition-colors ${idx % 2 === 0 ? 'bg-slate-800' : 'bg-slate-800/50'}`}>
          {/* Side A */}
          {itemA ? (
              <>
                 {hasTrackingData && <td className="p-2 text-xs text-slate-500 border-l border-slate-700">{itemA.tracking || ''}</td>}
                 <td className="p-2 text-xs text-slate-300 font-mono border-l border-slate-700" dir="ltr">{itemA.originalDate}</td>
                 <td className="p-2 text-xs text-slate-300 truncate max-w-[120px] border-l border-slate-700" title={itemA.description}>{itemA.description}</td>
                 <td className="p-2 text-xs font-mono text-amber-400/90 border-l border-slate-700">{itemA.debit > 0 ? currencyFormatter.format(itemA.debit) : '-'}</td>
                 <td className="p-2 text-xs font-mono text-sky-400/90">{itemA.credit > 0 ? currencyFormatter.format(itemA.credit) : '-'}</td>
              </>
          ) : (
              <td colSpan={hasTrackingData ? 5 : 4} className="bg-slate-900/20"></td>
          )}
          
          {/* Divider */}
          <td className="w-1 bg-slate-900 border-x border-slate-600"></td>
          
          {/* Side B */}
          {itemB ? (
              <>
                 {hasTrackingData && <td className="p-2 text-xs text-slate-500 border-l border-slate-700">{itemB.tracking || ''}</td>}
                 <td className="p-2 text-xs text-slate-300 font-mono border-l border-slate-700" dir="ltr">{itemB.originalDate}</td>
                 <td className="p-2 text-xs text-slate-300 truncate max-w-[120px] border-l border-slate-700" title={itemB.description}>{itemB.description}</td>
                 <td className="p-2 text-xs font-mono text-amber-400/90 border-l border-slate-700">{itemB.debit > 0 ? currencyFormatter.format(itemB.debit) : '-'}</td>
                 <td className="p-2 text-xs font-mono text-sky-400/90">{itemB.credit > 0 ? currencyFormatter.format(itemB.credit) : '-'}</td>
              </>
          ) : (
              <td colSpan={hasTrackingData ? 5 : 4} className="bg-slate-900/20"></td>
          )}
        </tr>
      );
  };

  // --- Helper: Render Matched Row ---
  const renderMatchedRow = (match: Match, index: number) => {
    const rowId = match.type === 'one-to-one' ? match.a.id + match.b.id : match.a[0].id + match.b[0].id;
    const isExpanded = expandedRows.has(rowId);
    
    if (match.type === 'one-to-one') {
      return (
        <tr key={rowId} className={`hover:bg-slate-700/50 transition-colors ${index % 2 === 0 ? 'bg-slate-800' : 'bg-slate-800/50'}`}>
          {/* Side A */}
          {hasTrackingData && <td className="p-2 text-xs text-slate-500 border-l border-slate-700">{match.a.tracking || ''}</td>}
          <td className="p-2 text-xs text-slate-300 font-mono border-l border-slate-700" dir="ltr">{match.a.originalDate}</td>
          <td className="p-2 text-xs text-slate-300 truncate max-w-[120px] border-l border-slate-700" title={match.a.description}>{match.a.description}</td>
          <td className="p-2 text-xs font-mono text-amber-400/90 border-l border-slate-700">{match.a.debit > 0 ? currencyFormatter.format(match.a.debit) : '-'}</td>
          <td className="p-2 text-xs font-mono text-sky-400/90">{match.a.credit > 0 ? currencyFormatter.format(match.a.credit) : '-'}</td>
          
          {/* Divider */}
          <td className="w-1 bg-slate-900 border-x border-slate-600"></td>
          
          {/* Side B */}
          {hasTrackingData && <td className="p-2 text-xs text-slate-500 border-l border-slate-700">{match.b.tracking || ''}</td>}
          <td className="p-2 text-xs text-slate-300 font-mono border-l border-slate-700" dir="ltr">{match.b.originalDate}</td>
          <td className="p-2 text-xs text-slate-300 truncate max-w-[120px] border-l border-slate-700" title={match.b.description}>{match.b.description}</td>
          <td className="p-2 text-xs font-mono text-amber-400/90 border-l border-slate-700">{match.b.debit > 0 ? currencyFormatter.format(match.b.debit) : '-'}</td>
          <td className="p-2 text-xs font-mono text-sky-400/90">{match.b.credit > 0 ? currencyFormatter.format(match.b.credit) : '-'}</td>
        </tr>
      );
    }

    // Render Grouped Match
    const sideA = match.a;
    const sideB = match.b;
    const totalA = sideA.reduce((sum, t) => sum + (t.debit || t.credit), 0);
    const totalB = sideB.reduce((sum, t) => sum + (t.debit || t.credit), 0);
    const colsA = hasTrackingData ? 5 : 4;
    const colsB = hasTrackingData ? 5 : 4;

    return (
        <React.Fragment key={rowId}>
            <tr onClick={() => toggleRowExpansion(rowId)} className={`cursor-pointer border-b border-slate-700 ${index % 2 === 0 ? 'bg-slate-700' : 'bg-slate-700/50'} hover:bg-slate-600`}>
                <td colSpan={colsA} className="p-3 font-semibold text-xs border-r border-slate-600">
                    <div className="flex items-center gap-2">
                        <span>{isExpanded ? '▼' : '►'}</span>
                        <span>{sideA.length} آیتم (مجموع: {currencyFormatter.format(totalA)})</span>
                    </div>
                </td>
                <td className="w-1 bg-slate-900"></td>
                <td colSpan={colsB} className="p-3 font-semibold text-xs">
                    <div className="flex items-center gap-2">
                         <span>{sideB.length} آیتم (مجموع: {currencyFormatter.format(totalB)})</span>
                    </div>
                </td>
            </tr>
            {isExpanded && (
                <tr className="bg-slate-800/80">
                    <td colSpan={colsA} className="p-0 align-top border-r border-slate-600">
                        <table className="w-full">
                            <tbody>{sideA.map(t => <TransactionRow key={t.id} transaction={t} className="bg-slate-800/30 text-xs" showTracking={hasTrackingData}/>)}</tbody>
                        </table>
                    </td>
                    <td className="w-1 bg-slate-900"></td>
                    <td colSpan={colsB} className="p-0 align-top">
                         <table className="w-full">
                            <tbody>{sideB.map(t => <TransactionRow key={t.id} transaction={t} className="bg-slate-800/30 text-xs" showTracking={hasTrackingData}/>)}</tbody>
                        </table>
                    </td>
                </tr>
            )}
        </React.Fragment>
    );
  };
  
  // Columns for Matched View
  const colWidths = hasTrackingData 
    ? { track: 'w-[10%]', date: 'w-[12%]', desc: 'w-[18%]', amt: 'w-[10%]' } 
    : { track: 'w-0 hidden', date: 'w-[15%]', desc: 'w-[25%]', amt: 'w-[10%]' };

  const RenderMatchedHeader = ({ prefix, label }: { prefix: string, label: string }) => (
      <>
        {hasTrackingData && <th className={`p-2 text-xs font-semibold ${colWidths.track} bg-slate-700 text-slate-300 border-l border-slate-600`}>
             ردگیری
             <FilterInput value={filters[`${prefix}tracking`]} onChange={v => updateFilter(`${prefix}tracking`, v)} />
        </th>}
        <th className={`p-2 text-xs font-semibold ${colWidths.date} bg-slate-700 text-slate-300 border-l border-slate-600`}>
            تاریخ
            <FilterInput value={filters[`${prefix}originalDate`]} onChange={v => updateFilter(`${prefix}originalDate`, v)} />
        </th>
        <th className={`p-2 text-xs font-semibold ${colWidths.desc} bg-slate-700 text-slate-300 border-l border-slate-600`}>
            شرح
            <FilterInput value={filters[`${prefix}description`]} onChange={v => updateFilter(`${prefix}description`, v)} />
        </th>
        <th className={`p-2 text-xs font-semibold ${colWidths.amt} bg-slate-700 text-slate-300 border-l border-slate-600`}>
            بدهکار
            <FilterInput value={filters[`${prefix}debit`]} onChange={v => updateFilter(`${prefix}debit`, v)} />
        </th>
        <th className={`p-2 text-xs font-semibold ${colWidths.amt} bg-slate-700 text-slate-300`}>
            بستانکار
            <FilterInput value={filters[`${prefix}credit`]} onChange={v => updateFilter(`${prefix}credit`, v)} />
        </th>
      </>
  );

  return (
    <div className="overflow-x-auto overflow-y-auto max-h-[70vh] border border-slate-700 rounded-lg shadow-inner custom-scrollbar relative bg-slate-900">
      {tableName && <h3 className="sticky left-0 right-0 text-lg font-semibold mb-0 text-cyan-400 bg-slate-800/95 backdrop-blur-sm border-b border-cyan-900 p-4 z-30">{tableName}</h3>}
      <table className="w-full text-right table-fixed border-collapse">
        <thead className="bg-slate-700 text-slate-200 sticky top-0 z-20 shadow-lg">
          {isUnmatched && !comparisonMode ? (
            <>
                <tr>
                <th className="p-3 text-sm font-semibold w-16 sticky top-0 bg-slate-700 z-20">
                    ردیف
                    <FilterInput value={filters['row']} onChange={v => updateFilter('row', v)} />
                </th>
                {hasTrackingData && <th className="p-3 text-sm font-semibold w-24 sticky top-0 bg-slate-700 z-20">
                    ردگیری
                    <FilterInput value={filters['tracking']} onChange={v => updateFilter('tracking', v)} />
                </th>}
                <th className="p-3 text-sm font-semibold w-28 sticky top-0 bg-slate-700 z-20">
                    تاریخ
                    <FilterInput value={filters['originalDate']} onChange={v => updateFilter('originalDate', v)} />
                </th>
                <th className="p-3 text-sm font-semibold sticky top-0 bg-slate-700 z-20">
                    شرح
                    <FilterInput value={filters['description']} onChange={v => updateFilter('description', v)} />
                </th>
                <th className="p-3 text-sm font-semibold w-32 sticky top-0 bg-slate-700 z-20">
                    بدهکار
                    <FilterInput value={filters['debit']} onChange={v => updateFilter('debit', v)} />
                </th>
                <th className="p-3 text-sm font-semibold w-32 sticky top-0 bg-slate-700 z-20">
                    بستانکار
                    <FilterInput value={filters['credit']} onChange={v => updateFilter('credit', v)} />
                </th>
                 <th className="p-3 text-sm font-semibold w-16 text-center sticky top-0 bg-slate-700 z-20">
                    AI
                </th>
                </tr>
                {/* Unmatched Totals Row */}
                <tr className="bg-slate-800 border-b border-slate-600 shadow-md sticky top-[72px] z-20">
                    <td className="p-2 text-xs text-slate-400 font-bold" colSpan={hasTrackingData ? 4 : 3}>
                        جمع کل ({totals.totalCount} ردیف)
                    </td>
                    <td className="p-2 text-xs font-mono font-bold text-amber-400">
                        {currencyFormatter.format(totals.totalDebit)}
                    </td>
                    <td className="p-2 text-xs font-mono font-bold text-sky-400">
                        {currencyFormatter.format(totals.totalCredit)}
                    </td>
                     <td className="p-2"></td>
                </tr>
            </>
          ) : (
            // Matched View Header OR Comparison Mode Header
            <>
              <tr>
                <th colSpan={hasTrackingData ? 5 : 4} className="p-2 text-sm font-semibold text-center border-b border-slate-600 bg-slate-800 sticky top-0 z-20">
                    {fileAName} {comparisonMode && "(اقلام باز)"}
                </th>
                <th className="w-1 bg-slate-900 border-b border-slate-600 sticky top-0 z-20"></th>
                <th colSpan={hasTrackingData ? 5 : 4} className="p-2 text-sm font-semibold text-center border-b border-slate-600 bg-slate-800 sticky top-0 z-20">
                    {fileBName} {comparisonMode && "(اقلام باز)"}
                </th>
              </tr>
              <tr className="border-b border-slate-600">
                 <RenderMatchedHeader prefix="a_" label="File A" />
                 <th className="w-1 bg-slate-900"></th>
                 <RenderMatchedHeader prefix="b_" label="File B" />
              </tr>
            </>
          )}
        </thead>
        <tbody className="divide-y divide-slate-800">
          {comparisonMode ? (
              // Comparison Rendering (Side-by-Side Unmatched)
              Array.from({ length: Math.max(filteredSideA.length, filteredSideB.length) }).map((_, idx) => renderComparisonRow(idx))
          ) : isUnmatched ? (
               // Normal Unmatched Rendering
               groupingMode === 'daily' ? (
                   Object.keys(filteredUnmatched.reduce((acc, t) => ({...acc, [t.originalDate]: 1}), {})).sort().map(date => (
                      <React.Fragment key={date}>
                          <tr className="bg-slate-900 sticky top-[108px] z-10 border-b border-cyan-500/30">
                              <td colSpan={hasTrackingData ? 7 : 6} className="p-2 text-xs font-bold text-cyan-400 text-center tracking-widest bg-slate-900 shadow-sm">
                                  {date}
                              </td>
                          </tr>
                          {filteredUnmatched.filter(t => t.originalDate === date).map((t, idx) => renderUnmatchedRow(t, idx))}
                      </React.Fragment>
                   ))
               ) : (
                   filteredUnmatched.map((t, idx) => renderUnmatchedRow(t, idx))
               )
          ) : (
             filteredMatched.map(renderMatchedRow)
          )}
        </tbody>
        
        {/* FOOTER (Totals) for Matched & Comparison Mode */}
        {(!isUnmatched || comparisonMode) && (
            <tfoot className="bg-slate-800 sticky bottom-0 z-30 shadow-[0_-5px_15px_rgba(0,0,0,0.3)] border-t border-slate-600">
                <tr>
                     {/* Side A Totals */}
                    <td colSpan={hasTrackingData ? 3 : 2} className="p-3 text-xs font-bold text-slate-400 text-center">
                        جمع ستون ({comparisonMode ? (totals as any).countA : (matchedTotals?.debitA||0) + (matchedTotals?.creditA||0)})
                    </td>
                    <td className="p-3 text-xs font-mono font-bold text-amber-400 border-x border-slate-700">
                        {currencyFormatter.format(comparisonMode ? (totals as any).debitA : matchedTotals?.debitA || 0)}
                    </td>
                    <td className="p-3 text-xs font-mono font-bold text-sky-400">
                        {currencyFormatter.format(comparisonMode ? (totals as any).creditA : matchedTotals?.creditA || 0)}
                    </td>
                    
                    <td className="bg-slate-900 w-1"></td>

                     {/* Side B Totals */}
                    <td colSpan={hasTrackingData ? 3 : 2} className="p-3 text-xs font-bold text-slate-400 text-center">
                        جمع ستون ({comparisonMode ? (totals as any).countB : (matchedTotals?.debitB||0) + (matchedTotals?.creditB||0)})
                    </td>
                    <td className="p-3 text-xs font-mono font-bold text-amber-400 border-x border-slate-700">
                        {currencyFormatter.format(comparisonMode ? (totals as any).debitB : matchedTotals?.debitB || 0)}
                    </td>
                    <td className="p-3 text-xs font-mono font-bold text-sky-400">
                        {currencyFormatter.format(comparisonMode ? (totals as any).creditB : matchedTotals?.creditB || 0)}
                    </td>
                </tr>
            </tfoot>
        )}
      </table>

      {((isUnmatched && !comparisonMode && filteredUnmatched.length === 0) || 
        (!isUnmatched && !comparisonMode && filteredMatched.length === 0) ||
        (comparisonMode && filteredSideA.length === 0 && filteredSideB.length === 0)) && (
        <div className="text-center py-12 text-slate-500 bg-slate-800/10">
          <p>هیچ موردی با فیلترهای فعلی یافت نشد.</p>
        </div>
      )}
    </div>
  );
};
