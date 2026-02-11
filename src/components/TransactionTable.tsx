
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
  potentialMatches?: Transaction[];
  getAiSuggestion?: (target: Transaction, candidates: Transaction[]) => Promise<AISuggestion>;
  groupingMode?: 'monthly' | 'daily'; // Passed from options
}

const currencyFormatter = new Intl.NumberFormat('fa-IR');

const TransactionRow: React.FC<{ transaction: Transaction, className?: string, showTracking?: boolean }> = ({ transaction, className, showTracking }) => (
    <tr className={className}>
        <td className="p-3 text-sm text-slate-400">{transaction.row}</td>
        {showTracking && <td className="p-3 text-sm text-slate-400">{transaction.tracking || ''}</td>}
        <td className="p-3 text-sm text-slate-300 font-mono" dir="ltr">{transaction.originalDate}</td>
        <td className="p-3 text-sm text-slate-200">{transaction.description}</td>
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
            placeholder={placeholder || 'فیلتر...'}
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
  groupingMode = 'monthly'
}) => {
  const [loadingAi, setLoadingAi] = useState<string | null>(null);
  const [aiSuggestions, setAiSuggestions] = useState<{ [key: string]: (AISuggestion & { targetId: string }) | undefined }>({});
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());
  const [filters, setFilters] = useState<Record<string, string>>({});
  
  const hasTrackingData = useMemo(() => {
    if (isUnmatched) {
      return unmatchedData?.some(t => !!t.tracking);
    }
    return matchedData?.some(m => {
        if (m.type === 'one-to-one') return !!m.a.tracking || !!m.b.tracking;
        return m.a.some(t => !!t.tracking) || m.b.some(t => !!t.tracking);
    });
  }, [matchedData, unmatchedData, isUnmatched]);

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

  const matchFilter = (t: Transaction, prefix: string = '') => {
      const keys = ['row', 'tracking', 'originalDate', 'description', 'debit', 'credit'];
      for (const k of keys) {
          const filterVal = filters[`${prefix}${k}`];
          if (!filterVal) continue;
          
          let valToCheck = '';
          if (k === 'row') valToCheck = String(t.row);
          else if (k === 'originalDate') valToCheck = t.originalDate; // Filter by string date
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

  // --- Calculate Dynamic Totals ---
  const totals = useMemo(() => {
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
                    // This logic depends on what we want to sum. 
                    // Showing totals for 'Matched' is tricky because it has two sides. 
                    // Let's just sum Side A for now or skip totals for matched table if confusing.
                    // But requirement says "top of every debit and credit column".
                    // For matched table (Side A / Side B), we need totals for A and B separately.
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
  }, [isUnmatched, filteredUnmatched, filteredMatched]);


  // --- Matched Totals (Split A/B) ---
  const matchedTotals = useMemo(() => {
    if (isUnmatched) return null;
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
  }, [isUnmatched, filteredMatched]);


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
      setAiSuggestions(prev => ({
        ...prev,
        [targetTransaction.id]: {
          bestMatchIndex: -1,
          confidence: 'Low',
          reasoning: 'خطا در ارتباط با سرویس هوش مصنوعی.',
          targetId: ''
        }
      }));
    } finally {
      setLoadingAi(null);
    }
  };

  const getConfidenceClass = (confidence: 'High' | 'Medium' | 'Low') => {
    switch (confidence) {
      case 'High': return 'bg-green-500/20 text-green-300';
      case 'Medium': return 'bg-yellow-500/20 text-yellow-300';
      case 'Low': return 'bg-red-500/20 text-red-300';
      default: return 'bg-slate-600';
    }
  }

  // --- Rendering Rows with Daily Grouping Support ---
  
  const renderRows = () => {
      if (!isUnmatched) {
          return filteredMatched.map(renderMatchedRow);
      }

      // If Daily Grouping is ON for Unmatched Table
      if (groupingMode === 'daily') {
          // Group by Date
          const grouped: Record<string, Transaction[]> = {};
          filteredUnmatched.forEach(t => {
              const dateKey = t.originalDate;
              if (!grouped[dateKey]) grouped[dateKey] = [];
              grouped[dateKey].push(t);
          });
          
          // Sort dates
          const sortedDates = Object.keys(grouped).sort();

          return sortedDates.map(date => (
              <React.Fragment key={date}>
                  {/* Daily Header Separator */}
                  <tr className="bg-slate-900/80 sticky top-[72px] z-10 border-b border-cyan-500/30">
                      <td colSpan={hasTrackingData ? 8 : 7} className="p-2 text-xs font-bold text-cyan-400 text-center tracking-widest">
                          {date}
                      </td>
                  </tr>
                  {grouped[date].map((t, idx) => renderUnmatchedRow(t, idx))}
              </React.Fragment>
          ));
      }

      return filteredUnmatched.map(renderUnmatchedRow);
  };


  const renderUnmatchedRow = (transaction: Transaction, index: number) => {
    const suggestion = aiSuggestions[transaction.id];
    const isSuggestedMatch = Object.keys(aiSuggestions).some(key => aiSuggestions[key]?.targetId === transaction.id);
    const rowClass = isSuggestedMatch ? 'bg-cyan-900/50' : (index % 2 === 0 ? 'bg-slate-800' : 'bg-slate-800/50');
    
    return (
      <React.Fragment key={transaction.id}>
        <tr className={rowClass}>
          <td className="p-3 text-sm text-slate-400">{transaction.row}</td>
          {hasTrackingData && <td className="p-3 text-sm text-slate-400">{transaction.tracking || ''}</td>}
          <td className="p-3 text-sm text-slate-300 font-mono" dir="ltr">{transaction.originalDate}</td>
          <td className="p-3 text-sm text-slate-200">{transaction.description}</td>
          <td className="p-3 text-sm font-mono text-amber-400">{transaction.debit > 0 ? currencyFormatter.format(transaction.debit) : '-'}</td>
          <td className="p-3 text-sm font-mono text-sky-400">{transaction.credit > 0 ? currencyFormatter.format(transaction.credit) : '-'}</td>
          <td className="p-3 text-center">
            <button
              onClick={() => handleAiSuggest(transaction)}
              disabled={!!loadingAi}
              className="p-2 bg-slate-700 rounded-full hover:bg-cyan-600 transition-colors disabled:opacity-50"
            >
              {loadingAi === transaction.id ? <Spinner /> : <WandIcon className="w-4 h-4" />}
            </button>
          </td>
        </tr>
        {suggestion && (
          <tr className={rowClass}>
            <td colSpan={hasTrackingData ? 7 : 6} className="p-3">
              <div className={`flex items-start gap-3 p-3 rounded-md border-l-4 ${getConfidenceClass(suggestion.confidence).replace('bg-', 'border-')}`}>
                 <span className={`px-2 py-1 rounded-full text-xs font-semibold ${getConfidenceClass(suggestion.confidence)}`}>
                  اطمینان {suggestion.confidence === 'High' ? 'بالا' : suggestion.confidence === 'Medium' ? 'متوسط' : 'پایین'}
                </span>
                <p className="text-sm text-slate-300">{suggestion.reasoning}</p>
              </div>
            </td>
          </tr>
        )}
      </React.Fragment>
    );
  };
  
  const renderMatchedRow = (match: Match, index: number) => {
    const rowId = match.type === 'one-to-one' ? match.a.id + match.b.id : match.a[0].id + match.b[0].id;
    const isExpanded = expandedRows.has(rowId);
    
    if (match.type === 'one-to-one') {
      return (
        <tr key={rowId} className={index % 2 === 0 ? 'bg-slate-800' : 'bg-slate-800/50'}>
          {hasTrackingData && <td className="p-3 text-sm text-slate-400">{match.a.tracking || ''}</td>}
          <td className="p-3 text-sm text-slate-300 font-mono" dir="ltr">{match.a.originalDate}</td>
          <td className="p-3 text-sm text-slate-200">{match.a.description}</td>
          <td className="p-3 text-sm font-mono text-amber-400">{match.a.debit > 0 ? currencyFormatter.format(match.a.debit) : '-'}</td>
          <td className="p-3 text-sm font-mono text-sky-400">{match.a.credit > 0 ? currencyFormatter.format(match.a.credit) : '-'}</td>
          <td className="w-px bg-slate-600"></td>
          {hasTrackingData && <td className="p-3 text-sm text-slate-400">{match.b.tracking || ''}</td>}
          <td className="p-3 text-sm text-slate-300 font-mono" dir="ltr">{match.b.originalDate}</td>
          <td className="p-3 text-sm text-slate-200">{match.b.description}</td>
          <td className="p-3 text-sm font-mono text-amber-400">{match.b.debit > 0 ? currencyFormatter.format(match.b.debit) : '-'}</td>
          <td className="p-3 text-sm font-mono text-sky-400">{match.b.credit > 0 ? currencyFormatter.format(match.b.credit) : '-'}</td>
        </tr>
      );
    }

    // Render Grouped Match
    const sideA = match.a;
    const sideB = match.b;
    const totalA = sideA.reduce((sum, t) => sum + (t.debit || t.credit), 0);
    const totalB = sideB.reduce((sum, t) => sum + (t.debit || t.credit), 0);
    const colsA = hasTrackingData ? 5 : 4;
    const colsB = hasTrackingData ? 6 : 5;

    return (
        <React.Fragment key={rowId}>
            <tr onClick={() => toggleRowExpansion(rowId)} className={`cursor-pointer ${index % 2 === 0 ? 'bg-slate-700' : 'bg-slate-700/50'} hover:bg-slate-600`}>
                <td colSpan={colsA} className="p-3 font-semibold">
                    <div className="flex items-center gap-2">
                        <span>{isExpanded ? '▼' : '►'}</span>
                        <span>{sideA.length} تراکنش جمعاً به مبلغ {currencyFormatter.format(totalA)}</span>
                    </div>
                </td>
                <td className="w-px bg-slate-600"></td>
                <td colSpan={colsB} className="p-3 font-semibold">
                    <div className="flex items-center gap-2">
                        <span>{isExpanded ? '▼' : '►'}</span>
                        <span>{sideB.length} تراکنش جمعاً به مبلغ {currencyFormatter.format(totalB)}</span>
                    </div>
                </td>
            </tr>
            {isExpanded && (
                <tr className={index % 2 === 0 ? 'bg-slate-800' : 'bg-slate-800/50'}>
                    <td colSpan={colsA} className="p-0 align-top">
                        <table className="w-full">
                            <tbody>
                                {sideA.map(t => <TransactionRow key={t.id} transaction={t} className="bg-slate-800/30" showTracking={hasTrackingData}/>)}
                            </tbody>
                        </table>
                    </td>
                    <td className="w-px bg-slate-600"></td>
                    <td colSpan={colsB} className="p-0 align-top">
                         <table className="w-full">
                            <tbody>
                                {sideB.map(t => <TransactionRow key={t.id} transaction={t} className="bg-slate-800/30" showTracking={hasTrackingData}/>)}
                            </tbody>
                        </table>
                    </td>
                </tr>
            )}
        </React.Fragment>
    );
  };
  
  const colCountA = hasTrackingData ? 5 : 4;
  const colCountB = hasTrackingData ? 6 : 5;

  return (
    <div className="overflow-x-auto overflow-y-auto max-h-[70vh] border border-slate-700 rounded-lg shadow-inner custom-scrollbar relative">
      {tableName && <h3 className="sticky left-0 right-0 text-lg font-semibold mb-0 text-cyan-400 bg-slate-800/95 backdrop-blur-sm border-b border-cyan-900 p-4 z-30">{tableName}</h3>}
      <table className="w-full text-right table-fixed border-collapse">
        <thead className="bg-slate-700 text-slate-200 sticky top-0 z-20 shadow-lg">
          {isUnmatched ? (
            <>
                {/* 1. Header Row (Sticky) */}
                <tr>
                <th className="p-3 text-sm font-semibold w-24 sticky top-0 bg-slate-700 z-20">
                    ردیف
                    <FilterInput value={filters['row']} onChange={v => updateFilter('row', v)} />
                </th>
                {hasTrackingData && <th className="p-3 text-sm font-semibold w-32 sticky top-0 bg-slate-700 z-20">
                    ردگیری
                    <FilterInput value={filters['tracking']} onChange={v => updateFilter('tracking', v)} />
                </th>}
                <th className="p-3 text-sm font-semibold w-32 sticky top-0 bg-slate-700 z-20">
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
                <th className="p-3 text-sm font-semibold text-center w-16 sticky top-0 bg-slate-700 z-20">AI</th>
                </tr>

                {/* 2. Dynamic Totals Row (Sticky below Header) */}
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
                    <td></td>
                </tr>
            </>
          ) : (
            <>
              <tr>
                <th colSpan={colCountA} className="p-2 text-sm font-semibold text-center border-b border-slate-600 bg-slate-800 sticky top-0 z-20">{fileAName}</th>
                <th className="w-px bg-slate-900 border-b border-slate-600 sticky top-0 z-20"></th>
                <th colSpan={colCountB} className="p-2 text-sm font-semibold text-center border-b border-slate-600 bg-slate-800 sticky top-0 z-20">{fileBName}</th>
              </tr>
              <tr>
                {hasTrackingData && <th className="p-3 text-sm font-semibold w-24 bg-slate-700 sticky top-[37px] z-20">
                    ردگیری
                     <FilterInput value={filters['a_tracking']} onChange={v => updateFilter('a_tracking', v)} />
                </th>}
                <th className="p-3 text-sm font-semibold w-32 bg-slate-700 sticky top-[37px] z-20">
                    تاریخ
                    <FilterInput value={filters['a_originalDate']} onChange={v => updateFilter('a_originalDate', v)} />
                </th>
                <th className="p-3 text-sm font-semibold bg-slate-700 sticky top-[37px] z-20">
                    شرح
                    <FilterInput value={filters['a_description']} onChange={v => updateFilter('a_description', v)} />
                </th>
                <th className="p-3 text-sm font-semibold w-32 bg-slate-700 sticky top-[37px] z-20">
                    بدهکار
                    <FilterInput value={filters['a_debit']} onChange={v => updateFilter('a_debit', v)} />
                </th>
                <th className="p-3 text-sm font-semibold w-32 bg-slate-700 sticky top-[37px] z-20">
                    بستانکار
                     <FilterInput value={filters['a_credit']} onChange={v => updateFilter('a_credit', v)} />
                </th>
                <th className="w-px bg-slate-900 sticky top-[37px] z-20"></th>
                {hasTrackingData && <th className="p-3 text-sm font-semibold w-24 bg-slate-700 sticky top-[37px] z-20">
                    ردگیری
                    <FilterInput value={filters['b_tracking']} onChange={v => updateFilter('b_tracking', v)} />
                </th>}
                <th className="p-3 text-sm font-semibold w-32 bg-slate-700 sticky top-[37px] z-20">
                    تاریخ
                    <FilterInput value={filters['b_originalDate']} onChange={v => updateFilter('b_originalDate', v)} />
                </th>
                <th className="p-3 text-sm font-semibold bg-slate-700 sticky top-[37px] z-20">
                    شرح
                    <FilterInput value={filters['b_description']} onChange={v => updateFilter('b_description', v)} />
                </th>
                <th className="p-3 text-sm font-semibold w-32 bg-slate-700 sticky top-[37px] z-20">
                    بدهکار
                    <FilterInput value={filters['b_debit']} onChange={v => updateFilter('b_debit', v)} />
                </th>
                <th className="p-3 text-sm font-semibold w-32 bg-slate-700 sticky top-[37px] z-20">
                    بستانکار
                    <FilterInput value={filters['b_credit']} onChange={v => updateFilter('b_credit', v)} />
                </th>
              </tr>
              {matchedTotals && (
                <tr className="bg-slate-800 border-b border-slate-600 shadow-md sticky top-[108px] z-20">
                    <td className="p-2 text-xs text-slate-400 font-bold" colSpan={hasTrackingData ? 3 : 2}>جمع کل</td>
                    <td className="p-2 text-xs font-mono font-bold text-amber-400">{currencyFormatter.format(matchedTotals.debitA)}</td>
                    <td className="p-2 text-xs font-mono font-bold text-sky-400">{currencyFormatter.format(matchedTotals.creditA)}</td>
                    <td></td>
                    <td className="p-2 text-xs text-slate-400 font-bold" colSpan={hasTrackingData ? 3 : 2}>جمع کل</td>
                    <td className="p-2 text-xs font-mono font-bold text-amber-400">{currencyFormatter.format(matchedTotals.debitB)}</td>
                    <td className="p-2 text-xs font-mono font-bold text-sky-400">{currencyFormatter.format(matchedTotals.creditB)}</td>
                </tr>
              )}
            </>
          )}
        </thead>
        <tbody>
          {renderRows()}
        </tbody>
      </table>
      {((isUnmatched && filteredUnmatched.length === 0) || (!isUnmatched && filteredMatched.length === 0)) && (
        <div className="text-center py-8 text-slate-500 bg-slate-800/20">
          <p>هیچ موردی برای نمایش وجود ندارد.</p>
        </div>
      )}
    </div>
  );
};
