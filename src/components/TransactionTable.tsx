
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
  groupingMode?: 'monthly' | 'daily';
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
  groupingMode = 'monthly'
}) => {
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


  // --- Helper: Render Unmatched Row ---
  const renderUnmatchedRow = (transaction: Transaction, index: number) => {
    const rowClass = index % 2 === 0 ? 'bg-slate-800' : 'bg-slate-800/50';
    return (
      <React.Fragment key={transaction.id}>
        <tr className={rowClass}>
          <td className="p-3 text-sm text-slate-400">{transaction.row}</td>
          {hasTrackingData && <td className="p-3 text-sm text-slate-400">{transaction.tracking || ''}</td>}
          <td className="p-3 text-sm text-slate-300 font-mono" dir="ltr">{transaction.originalDate}</td>
          <td className="p-3 text-sm text-slate-200">{transaction.description}</td>
          <td className="p-3 text-sm font-mono text-amber-400">{transaction.debit > 0 ? currencyFormatter.format(transaction.debit) : '-'}</td>
          <td className="p-3 text-sm font-mono text-sky-400">{transaction.credit > 0 ? currencyFormatter.format(transaction.credit) : '-'}</td>
        </tr>
      </React.Fragment>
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
          {isUnmatched ? (
            <>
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
                </tr>
            </>
          ) : (
            // Matched View Header
            <>
              <tr>
                <th colSpan={hasTrackingData ? 5 : 4} className="p-2 text-sm font-semibold text-center border-b border-slate-600 bg-slate-800 sticky top-0 z-20">
                    {fileAName}
                </th>
                <th className="w-1 bg-slate-900 border-b border-slate-600 sticky top-0 z-20"></th>
                <th colSpan={hasTrackingData ? 5 : 4} className="p-2 text-sm font-semibold text-center border-b border-slate-600 bg-slate-800 sticky top-0 z-20">
                    {fileBName}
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
          {isUnmatched ? (
               // Unmatched Rendering
               groupingMode === 'daily' ? (
                   Object.keys(filteredUnmatched.reduce((acc, t) => ({...acc, [t.originalDate]: 1}), {})).sort().map(date => (
                      <React.Fragment key={date}>
                          <tr className="bg-slate-900/80 sticky top-[108px] z-10 border-b border-cyan-500/30">
                              <td colSpan={hasTrackingData ? 7 : 6} className="p-2 text-xs font-bold text-cyan-400 text-center tracking-widest">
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
        
        {/* MATCHED FOOTER (Totals) - Standard Layout */}
        {!isUnmatched && matchedTotals && (
            <tfoot className="bg-slate-800 sticky bottom-0 z-30 shadow-[0_-5px_15px_rgba(0,0,0,0.3)] border-t border-slate-600">
                <tr>
                    <td colSpan={hasTrackingData ? 3 : 2} className="p-3 text-xs font-bold text-slate-400 text-center">
                        جمع ستون ({currencyFormatter.format(matchedTotals.debitA + matchedTotals.creditA)})
                    </td>
                    <td className="p-3 text-xs font-mono font-bold text-amber-400 border-x border-slate-700">
                        {currencyFormatter.format(matchedTotals.debitA)}
                    </td>
                    <td className="p-3 text-xs font-mono font-bold text-sky-400">
                        {currencyFormatter.format(matchedTotals.creditA)}
                    </td>
                    
                    <td className="bg-slate-900 w-1"></td>

                    <td colSpan={hasTrackingData ? 3 : 2} className="p-3 text-xs font-bold text-slate-400 text-center">
                        جمع ستون ({currencyFormatter.format(matchedTotals.debitB + matchedTotals.creditB)})
                    </td>
                    <td className="p-3 text-xs font-mono font-bold text-amber-400 border-x border-slate-700">
                        {currencyFormatter.format(matchedTotals.debitB)}
                    </td>
                    <td className="p-3 text-xs font-mono font-bold text-sky-400">
                        {currencyFormatter.format(matchedTotals.creditB)}
                    </td>
                </tr>
            </tfoot>
        )}
      </table>

      {((isUnmatched && filteredUnmatched.length === 0) || (!isUnmatched && filteredMatched.length === 0)) && (
        <div className="text-center py-12 text-slate-500 bg-slate-800/10">
          <p>هیچ موردی با فیلترهای فعلی یافت نشد.</p>
        </div>
      )}
    </div>
  );
};
