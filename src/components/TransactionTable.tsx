
import React, { useState, useMemo } from 'react';
import type { Transaction, Match } from '../types';
import { convertGregorianToJalali } from '../utils/dateConverter';

interface TransactionTableProps {
  matchedData?: Match[];
  unmatchedData?: Transaction[];
  unmatchedDataB?: Transaction[]; 
  isUnmatched?: boolean;
  isMirrorView?: boolean;
  tableName?: string;
  fileAName?: string;
  fileBName?: string;
  potentialMatches?: Transaction[];
  getAiSuggestion?: (target: Transaction, candidates: Transaction[]) => Promise<any>;
  groupingMode?: 'monthly' | 'daily';
  groupingInterval?: number; // New prop for interval days
  // New props for selection and exclusion
  selectedIds?: Set<string>;
  onToggleSelection?: (id: string, multi?: boolean) => void;
  onSelectAll?: (ids: string[]) => void;
  // New interaction for time investigation
  onDateClick?: (transaction: Transaction, side?: 'A' | 'B') => void;
}

const currencyFormatter = new Intl.NumberFormat('fa-IR');

const formatDate = (date: Date): string => {
    if (!date || isNaN(date.getTime())) return '-';
    try {
        const gy = date.getUTCFullYear();
        const gm = date.getUTCMonth() + 1;
        const gd = date.getUTCDate();
        const { jy, jm, jd } = convertGregorianToJalali(gy, gm, gd);
        const mm = jm < 10 ? `0${jm}` : `${jm}`;
        const dd = jd < 10 ? `0${jd}` : `${jd}`;
        const str = `${jy}/${mm}/${dd}`;
        return str.replace(/\d/g, d => String.fromCharCode(d.charCodeAt(0) + 1728));
    } catch (e) {
        return '-';
    }
};

const TransactionRow: React.FC<{ 
    transaction: Transaction, 
    className?: string, 
    showTracking?: boolean,
    isSelected?: boolean,
    onSelect?: () => void,
    onDateClick?: () => void
}> = ({ transaction, className, showTracking, isSelected, onSelect, onDateClick }) => (
    <tr className={`${className} ${transaction.isExcluded ? 'opacity-40 grayscale' : ''} transition-all duration-200`}>
        <td className="p-2 border border-slate-600 text-center w-8">
            <input 
                type="checkbox" 
                checked={isSelected || false}
                onChange={onSelect}
                className="w-4 h-4 rounded border-slate-500 bg-slate-800 text-cyan-500 focus:ring-offset-slate-900 cursor-pointer"
            />
        </td>
        <td className={`p-2 text-sm border border-slate-600 text-center font-bold whitespace-nowrap w-auto ${transaction.isExcluded ? 'line-through text-slate-500' : 'text-slate-400'}`}>{transaction.row}</td>
        {showTracking && <td className={`p-2 text-sm border border-slate-600 text-center font-bold whitespace-nowrap w-auto ${transaction.isExcluded ? 'line-through text-slate-500' : 'text-slate-400'}`}>{transaction.tracking || ''}</td>}
        <td 
            className={`p-2 text-sm border border-slate-600 text-center font-bold whitespace-nowrap w-auto cursor-pointer hover:bg-cyan-900/50 hover:text-cyan-300 transition-colors group relative ${transaction.isExcluded ? 'line-through text-slate-500' : 'text-slate-300'}`} 
            dir="ltr"
            onDoubleClick={onDateClick}
            title="دبل کلیک برای بررسی زمانی"
        >
            {formatDate(transaction.date)}
        </td>
        <td 
            className={`p-2 text-sm border border-slate-600 text-right font-bold w-[300px] min-w-[300px] max-w-[300px] truncate ${transaction.isExcluded ? 'line-through text-slate-500' : 'text-slate-200'}`}
            title={transaction.description}
        >
            {transaction.description}
        </td>
        <td className={`p-2 text-sm font-mono font-bold border border-slate-600 text-center whitespace-nowrap w-auto ${transaction.isExcluded ? 'line-through text-slate-600 bg-transparent' : 'text-amber-400 bg-amber-500/5'}`}>{transaction.debit > 0 ? currencyFormatter.format(transaction.debit) : '-'}</td>
        <td className={`p-2 text-sm font-mono font-bold border border-slate-600 text-center whitespace-nowrap w-auto ${transaction.isExcluded ? 'line-through text-slate-600 bg-transparent' : 'text-sky-400 bg-sky-500/5'}`}>{transaction.credit > 0 ? currencyFormatter.format(transaction.credit) : '-'}</td>
    </tr>
);

export const TransactionTable: React.FC<TransactionTableProps> = ({
  matchedData,
  unmatchedData,
  unmatchedDataB,
  isUnmatched = false,
  isMirrorView = false,
  tableName,
  fileAName,
  fileBName,
  groupingMode = 'monthly',
  groupingInterval = 1,
  selectedIds = new Set(),
  onToggleSelection,
  onSelectAll,
  potentialMatches, // Used for calculating daily discrepancies
  onDateClick
}) => {
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());
  const [filters, setFilters] = useState<{ [key: string]: string }>({});

  const hasTrackingData = useMemo(() => {
    if (isUnmatched || isMirrorView) {
      return (unmatchedData?.some(t => !!t.tracking) || unmatchedDataB?.some(t => !!t.tracking));
    }
    return matchedData?.some(m => {
        if (m.type === 'one-to-one') return !!m.a.tracking || !!m.b.tracking;
        return m.a.some(t => !!t.tracking) || m.b.some(t => !!t.tracking);
    });
  }, [matchedData, unmatchedData, unmatchedDataB, isUnmatched, isMirrorView]);

  const toggleRowExpansion = (id: string) => {
    setExpandedRows(prev => {
      const newSet = new Set(prev);
      if (newSet.has(id)) newSet.delete(id);
      else newSet.add(id);
      return newSet;
    });
  };

  const handleFilterChange = (colKey: string, value: string) => {
      setFilters(prev => ({ ...prev, [colKey]: value }));
  };

  const checkFilter = (t: Transaction, prefix: string = '') => {
      if (!t) return false;
      const fDate = filters[`${prefix}date`] || '';
      const fDesc = filters[`${prefix}desc`] || '';
      const fDeb = filters[`${prefix}deb`] || '';
      const fCred = filters[`${prefix}cred`] || '';
      const fTrack = filters[`${prefix}track`] || '';

      const matchDate = fDate ? formatDate(t.date).includes(fDate) : true;
      const matchDesc = fDesc ? t.description.toLowerCase().includes(fDesc.toLowerCase()) : true;
      const matchDeb = fDeb ? String(t.debit).includes(fDeb) : true;
      const matchCred = fCred ? String(t.credit).includes(fCred) : true;
      const matchTrack = fTrack ? (t.tracking || '').toLowerCase().includes(fTrack.toLowerCase()) : true;

      return matchDate && matchDesc && matchDeb && matchCred && matchTrack;
  };

  const filteredUnmatched = useMemo(() => {
      if (!unmatchedData) return [];
      return unmatchedData.filter(t => checkFilter(t));
  }, [unmatchedData, filters]);

  const filteredUnmatchedB = useMemo(() => {
      if (!unmatchedDataB) return [];
      return unmatchedDataB.filter(t => checkFilter(t, 'b_')); 
  }, [unmatchedDataB, filters]);

  const filteredMatched = useMemo(() => {
      if (!matchedData) return [];
      return matchedData.filter(m => {
          const tA = m.type === 'one-to-one' ? m.a : m.a[0];
          const tB = m.type === 'one-to-one' ? m.b : m.b[0];
          const sideA = checkFilter(tA);
          const sideB = checkFilter(tB, 'b_'); 
          return sideA && sideB;
      });
  }, [matchedData, filters]);

  // Handle Select All for current filtered view
  const handleSelectAllClick = () => {
    if (!onSelectAll) return;
    let ids: string[] = [];
    if (isMirrorView) {
        ids = [...filteredUnmatched.map(t => t.id), ...filteredUnmatchedB.map(t => t.id)];
    } else if (isUnmatched) {
        ids = filteredUnmatched.map(t => t.id);
    } else {
        // For matched, we select all sub-transactions
        filteredMatched.forEach(m => {
             const sideA = m.type === 'one-to-one' ? [m.a] : m.a;
             const sideB = m.type === 'one-to-one' ? [m.b] : m.b;
             ids.push(...sideA.map(t => t.id));
             ids.push(...sideB.map(t => t.id));
        });
    }
    onSelectAll(ids);
  };

  const calculateTotals = (data: Transaction[]) => {
      return data.reduce((acc, t) => {
          if (t.isExcluded) return acc; // IGNORE EXCLUDED FROM TOTALS
          return {
              deb: acc.deb + t.debit,
              cred: acc.cred + t.credit
          };
      }, { deb: 0, cred: 0 });
  };

  const totalsUnmatchedA = calculateTotals(filteredUnmatched);
  const totalsUnmatchedB = calculateTotals(filteredUnmatchedB);
  
  const totalsMatched = useMemo(() => {
      return filteredMatched.reduce((acc, m) => {
          const sideA = m.type === 'one-to-one' ? [m.a] : m.a;
          const sideB = m.type === 'one-to-one' ? [m.b] : m.b;
          
          sideA.forEach(t => { if(!t.isExcluded) { acc.aDeb += t.debit; acc.aCred += t.credit; } });
          sideB.forEach(t => { if(!t.isExcluded) { acc.bDeb += t.debit; acc.bCred += t.credit; } });
          return acc;
      }, { aDeb: 0, aCred: 0, bDeb: 0, bCred: 0 });
  }, [filteredMatched]);

  const renderFilterInput = (key: string, placeholder: string) => (
      <input
          type="text"
          placeholder={placeholder}
          value={filters[key] || ''}
          onChange={(e) => handleFilterChange(key, e.target.value)}
          className="w-full min-w-[40px] bg-[#0f172a] text-[10px] text-slate-200 border border-slate-500 rounded px-1 py-1 outline-none focus:border-cyan-500 placeholder-slate-500 text-center font-bold"
      />
  );

  const renderUnmatchedRow = (transaction: Transaction, index: number) => {
    const rowClass = index % 2 === 0 ? 'bg-slate-900' : 'bg-slate-800'; 
    return (
      <TransactionRow 
        key={transaction.id} 
        transaction={transaction} 
        className={`hover:bg-slate-700 transition-colors ${rowClass}`} 
        showTracking={hasTrackingData}
        isSelected={selectedIds?.has(transaction.id)}
        onSelect={() => onToggleSelection?.(transaction.id)}
        onDateClick={() => onDateClick?.(transaction)}
      />
    );
  };
  
  const renderMatchedRow = (match: Match, index: number) => {
    const rowId = match.type === 'one-to-one' ? match.a.id + match.b.id : match.a[0].id + match.b[0].id;
    const isExpanded = expandedRows.has(rowId);
    
    if (match.type === 'one-to-one') {
      return (
        <tr key={rowId} className={index % 2 === 0 ? 'bg-slate-900' : 'bg-slate-800'}>
           {/* Checkbox A */}
           <td className="p-2 border border-slate-600 text-center w-8">
            <input 
                type="checkbox" 
                checked={selectedIds?.has(match.a.id) || false}
                onChange={() => onToggleSelection?.(match.a.id)}
                className="w-4 h-4 rounded border-slate-500 bg-slate-800 text-cyan-500 cursor-pointer"
            />
          </td>
          {/* Side A */}
          <td className={`p-2 text-sm border border-slate-600 text-center font-bold whitespace-nowrap w-auto ${match.a.isExcluded ? 'line-through text-slate-500' : 'text-slate-400'}`}>{match.a.row}</td>
          {hasTrackingData && <td className="p-2 text-sm text-slate-400 border border-slate-600 text-center font-bold whitespace-nowrap w-auto">{match.a.tracking || ''}</td>}
          <td className={`p-2 text-sm border border-slate-600 text-center whitespace-nowrap font-bold w-auto cursor-pointer hover:bg-cyan-900/50 hover:text-cyan-300 transition-colors ${match.a.isExcluded ? 'line-through text-slate-500' : 'text-slate-300'}`} dir="ltr" onDoubleClick={() => onDateClick?.(match.a, 'A')} title="دبل کلیک برای بررسی">{formatDate(match.a.date)}</td>
          <td 
            className={`p-2 text-sm border border-slate-600 text-right font-bold w-[300px] min-w-[300px] max-w-[300px] truncate ${match.a.isExcluded ? 'line-through text-slate-500' : 'text-slate-200'}`}
            title={match.a.description}
          >
            {match.a.description}
          </td>
          <td className={`p-2 text-sm font-mono font-bold border border-slate-600 text-center whitespace-nowrap w-auto ${match.a.isExcluded ? 'line-through text-slate-600' : 'text-amber-400 bg-amber-500/5'}`}>{match.a.debit > 0 ? currencyFormatter.format(match.a.debit) : '-'}</td>
          <td className={`p-2 text-sm font-mono font-bold border border-slate-600 text-center whitespace-nowrap w-auto ${match.a.isExcluded ? 'line-through text-slate-600' : 'text-sky-400 bg-sky-500/5'}`}>{match.a.credit > 0 ? currencyFormatter.format(match.a.credit) : '-'}</td>
          
          <td className="w-px bg-cyan-500/50 border border-slate-600"></td>
          
          {/* Side B (Mirrored) */}
          <td className={`p-2 text-sm font-mono font-bold border border-slate-600 text-center whitespace-nowrap w-auto ${match.b.isExcluded ? 'line-through text-slate-600' : 'text-sky-400 bg-sky-500/5'}`}>{match.b.credit > 0 ? currencyFormatter.format(match.b.credit) : '-'}</td>
          <td className={`p-2 text-sm font-mono font-bold border border-slate-600 text-center whitespace-nowrap w-auto ${match.b.isExcluded ? 'line-through text-slate-600' : 'text-amber-400 bg-amber-500/5'}`}>{match.b.debit > 0 ? currencyFormatter.format(match.b.debit) : '-'}</td>
          <td 
            className={`p-2 text-sm border border-slate-600 text-right font-bold w-[300px] min-w-[300px] max-w-[300px] truncate ${match.b.isExcluded ? 'line-through text-slate-500' : 'text-slate-200'}`}
            title={match.b.description}
          >
            {match.b.description}
          </td>
          <td className={`p-2 text-sm border border-slate-600 text-center whitespace-nowrap font-bold w-auto cursor-pointer hover:bg-cyan-900/50 hover:text-cyan-300 transition-colors ${match.b.isExcluded ? 'line-through text-slate-500' : 'text-slate-300'}`} dir="ltr" onDoubleClick={() => onDateClick?.(match.b, 'B')} title="دبل کلیک برای بررسی">{formatDate(match.b.date)}</td>
          {hasTrackingData && <td className="p-2 text-sm text-slate-400 border border-slate-600 text-center font-bold whitespace-nowrap w-auto">{match.b.tracking || ''}</td>}
          <td className={`p-2 text-sm border border-slate-600 text-center font-bold whitespace-nowrap w-auto ${match.b.isExcluded ? 'line-through text-slate-500' : 'text-slate-400'}`}>{match.b.row}</td>
          {/* Checkbox B */}
          <td className="p-2 border border-slate-600 text-center w-8">
            <input 
                type="checkbox" 
                checked={selectedIds?.has(match.b.id) || false}
                onChange={() => onToggleSelection?.(match.b.id)}
                className="w-4 h-4 rounded border-slate-500 bg-slate-800 text-cyan-500 cursor-pointer"
            />
          </td>
        </tr>
      );
    }

    // Grouped Match Row
    const sideA = match.a;
    const sideB = match.b;
    const totalA = sideA.reduce((sum, t) => sum + (t.isExcluded ? 0 : (t.debit || t.credit)), 0);
    const totalB = sideB.reduce((sum, t) => sum + (t.isExcluded ? 0 : (t.debit || t.credit)), 0);
    const colsA = hasTrackingData ? 7 : 6; // +1 for checkbox
    const colsB = hasTrackingData ? 7 : 6; // +1 for checkbox

    return (
        <React.Fragment key={rowId}>
            <tr onClick={() => toggleRowExpansion(rowId)} className={`cursor-pointer border-b border-slate-700 ${index % 2 === 0 ? 'bg-slate-700' : 'bg-slate-600'} hover:bg-slate-500`}>
                <td colSpan={colsA} className="p-2 font-semibold text-slate-200 border border-slate-600 text-center whitespace-nowrap">
                    <div className="flex items-center justify-center gap-2">
                        <span>{isExpanded ? '▼' : '►'}</span>
                        <span>{sideA.length} آیتم (مجموع موثر: {currencyFormatter.format(totalA)})</span>
                    </div>
                </td>
                <td className="w-px bg-cyan-500/50 border border-slate-600"></td>
                <td colSpan={colsB} className="p-2 font-semibold text-slate-200 border border-slate-600 text-center whitespace-nowrap">
                    <div className="flex items-center justify-center gap-2">
                        <span>{sideB.length} آیتم (مجموع موثر: {currencyFormatter.format(totalB)})</span>
                        <span>{isExpanded ? '▼' : '◄'}</span>
                    </div>
                </td>
            </tr>
            {isExpanded && (
                <tr className="bg-black/30">
                    <td colSpan={colsA} className="p-0 align-top border border-slate-600">
                        <table className="w-full">
                            <tbody>
                                {sideA.map(t => <TransactionRow key={t.id} transaction={t} className="bg-white/5" showTracking={hasTrackingData} isSelected={selectedIds?.has(t.id)} onSelect={() => onToggleSelection?.(t.id)} onDateClick={() => onDateClick?.(t, 'A')}/>)}
                            </tbody>
                        </table>
                    </td>
                    <td className="w-px bg-cyan-500/50 border border-slate-600"></td>
                    <td colSpan={colsB} className="p-0 align-top border border-slate-600">
                         <table className="w-full">
                            <tbody>
                                {sideB.map(t => <TransactionRow key={t.id} transaction={t} className="bg-white/5" showTracking={hasTrackingData} isSelected={selectedIds?.has(t.id)} onSelect={() => onToggleSelection?.(t.id)} onDateClick={() => onDateClick?.(t, 'B')}/>)}
                            </tbody>
                        </table>
                    </td>
                </tr>
            )}
        </React.Fragment>
    );
  };
  
  const colCountA = hasTrackingData ? 7 : 6;
  const colCountB = hasTrackingData ? 7 : 6;
  const unmatchedColSpan = hasTrackingData ? 7 : 6;

  const renderGroupedUnmatched = () => {
      const dataToRender = filteredUnmatched;
      if (!dataToRender || dataToRender.length === 0) return null;

      // 1. Sort data by date
      const sortedData = [...dataToRender].sort((a, b) => a.date.getTime() - b.date.getTime());
      
      // 2. Determine global start date (minimum date)
      const minDate = sortedData[0].date;
      const minTime = minDate.getTime();
      const intervalMs = (groupingInterval || 1) * 24 * 60 * 60 * 1000;

      // 3. Bucket Transactions
      const buckets: Record<string, { transactions: Transaction[], startDate: Date, endDate: Date }> = {};
      
      sortedData.forEach(t => {
          const diffMs = t.date.getTime() - minTime;
          // Bucket Index: Math.floor(diff / interval)
          const bucketIndex = Math.floor(diffMs / intervalMs);
          
          const bucketStart = new Date(minTime + (bucketIndex * intervalMs));
          const bucketEnd = new Date(minTime + ((bucketIndex + 1) * intervalMs) - 1); // -1ms to stay within range
          
          const key = `bucket-${bucketIndex}`;
          
          if (!buckets[key]) {
              buckets[key] = { transactions: [], startDate: bucketStart, endDate: bucketEnd };
          }
          buckets[key].transactions.push(t);
      });

      // 4. Render Buckets
      return Object.values(buckets).sort((a,b) => a.startDate.getTime() - b.startDate.getTime()).map((bucket, bucketIdx) => {
          const group = bucket.transactions;
          const totalDebit = group.reduce((sum, t) => sum + (t.isExcluded ? 0 : t.debit), 0);
          const totalCredit = group.reduce((sum, t) => sum + (t.isExcluded ? 0 : t.credit), 0);

          // Format Date Range Label
          const labelStart = formatDate(bucket.startDate);
          const labelEnd = formatDate(bucket.endDate);
          const dateLabel = groupingInterval > 1 ? `${labelStart} تا ${labelEnd}` : labelStart;

          // Calculate Interval Discrepancy
          let bucketDiff = 0;
          let hasDiscrepancy = false;
          let showDiscrepancy = false;

          if (potentialMatches && potentialMatches.length > 0) {
              showDiscrepancy = true;
              // Find transactions in the other file within THIS specific interval
              const otherSideGroup = potentialMatches.filter(t => {
                  if (t.isExcluded) return false;
                  const tTime = t.date.getTime();
                  return tTime >= bucket.startDate.getTime() && tTime <= bucket.endDate.getTime();
              });
              
              const otherDebit = otherSideGroup.reduce((sum, t) => sum + t.debit, 0);
              const otherCredit = otherSideGroup.reduce((sum, t) => sum + t.credit, 0);
              
              const netDebitDiff = Math.abs(totalDebit - otherCredit);
              const netCreditDiff = Math.abs(totalCredit - otherDebit);
              
              bucketDiff = netDebitDiff + netCreditDiff;
              if (bucketDiff > 0.5) { 
                  hasDiscrepancy = true;
              }
          }

          return (
              <React.Fragment key={bucketIdx}>
                  <tr className="bg-slate-700 border border-slate-600 shadow-md">
                      <td colSpan={unmatchedColSpan} className="p-0 border border-slate-600">
                          <div className="flex items-center justify-between px-3 py-2 bg-gradient-to-r from-slate-700 to-slate-800">
                              <div className="flex items-center gap-3">
                                  <span className="text-xs font-black text-slate-200 tracking-widest bg-slate-900/50 px-2 py-1 rounded border border-slate-600">{dateLabel}</span>
                                  <span className="text-[10px] text-slate-400">({group.length} مورد)</span>
                              </div>
                              
                              {showDiscrepancy && (
                                  hasDiscrepancy ? (
                                      <div className="flex items-center gap-2 bg-red-950/60 border border-red-500/40 px-3 py-1 rounded-full shadow-[0_0_10px_rgba(239,68,68,0.2)]">
                                          <div className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse"></div>
                                          <span className="text-[10px] font-bold text-red-300">
                                              ⚠️ مغایرت بازه: {currencyFormatter.format(Math.round(bucketDiff))}
                                          </span>
                                      </div>
                                  ) : (
                                      <div className="flex items-center gap-1 bg-emerald-950/60 border border-emerald-500/30 px-3 py-1 rounded-full">
                                          <span className="text-emerald-400 text-xs">✓</span>
                                          <span className="text-[10px] font-bold text-emerald-400">تراز در این بازه</span>
                                      </div>
                                  )
                              )}
                          </div>
                      </td>
                  </tr>
                  {group.map((t, idx) => renderUnmatchedRow(t, idx))}
                  <tr className="bg-slate-800 border-t border-slate-700 font-bold text-xs">
                      <td colSpan={hasTrackingData ? 5 : 4} className="p-2 text-slate-400 text-center pl-4 border border-slate-600">جمع موثر بازه:</td>
                      <td className="p-2 font-mono font-bold text-amber-400 bg-amber-900/10 border border-slate-600 whitespace-nowrap text-center">{currencyFormatter.format(totalDebit)}</td>
                      <td className="p-2 font-mono font-bold text-sky-400 bg-sky-900/10 border border-slate-600 whitespace-nowrap text-center">{currencyFormatter.format(totalCredit)}</td>
                  </tr>
              </React.Fragment>
          );
      });
  };

  const renderMirrorView = () => {
      const maxRows = Math.max(filteredUnmatched.length, filteredUnmatchedB?.length || 0);
      const rows = [];
      for(let i=0; i<maxRows; i++) {
          const tA = filteredUnmatched[i];
          const tB = filteredUnmatchedB ? filteredUnmatchedB[i] : undefined;
          const rowClass = i % 2 === 0 ? 'bg-slate-900' : 'bg-slate-800';
          rows.push(
              <tr key={i} className={rowClass}>
                  {/* Side A Checkbox */}
                  <td className="p-2 border border-slate-600 text-center w-8">
                    {tA && <input type="checkbox" checked={selectedIds?.has(tA.id) || false} onChange={() => onToggleSelection?.(tA.id)} className="w-4 h-4 rounded border-slate-500 bg-slate-800 text-cyan-500 cursor-pointer"/>}
                  </td>
                  <td className={`p-2 text-sm border border-slate-600 text-center font-bold whitespace-nowrap w-auto ${tA?.isExcluded ? 'line-through text-slate-500' : 'text-slate-400'}`}>{tA ? tA.row : ''}</td>
                  {hasTrackingData && <td className="p-2 text-sm text-slate-400 border border-slate-600 text-center font-bold whitespace-nowrap w-auto">{tA ? tA.tracking : ''}</td>}
                  <td className={`p-2 text-sm border border-slate-600 text-center whitespace-nowrap font-bold w-auto cursor-pointer hover:bg-cyan-900/50 hover:text-cyan-300 transition-colors ${tA?.isExcluded ? 'line-through text-slate-500' : 'text-slate-300'}`} dir="ltr" onDoubleClick={() => tA && onDateClick?.(tA, 'A')} title="دبل کلیک برای بررسی">{tA ? formatDate(tA.date) : ''}</td>
                  <td 
                    className={`p-2 text-sm border border-slate-600 text-right font-bold w-[300px] min-w-[300px] max-w-[300px] truncate ${tA?.isExcluded ? 'line-through text-slate-500' : 'text-slate-200'}`}
                    title={tA ? tA.description : ''}
                  >
                    {tA ? tA.description : ''}
                  </td>
                  <td className={`p-2 text-sm font-mono font-bold border border-slate-600 text-center whitespace-nowrap w-auto ${tA?.isExcluded ? 'line-through text-slate-600' : 'text-amber-400 bg-amber-500/5'}`}>{tA && tA.debit > 0 ? currencyFormatter.format(tA.debit) : ''}</td>
                  <td className={`p-2 text-sm font-mono font-bold border border-slate-600 text-center whitespace-nowrap w-auto ${tA?.isExcluded ? 'line-through text-slate-600' : 'text-sky-400 bg-sky-500/5'}`}>{tA && tA.credit > 0 ? currencyFormatter.format(tA.credit) : ''}</td>
                  
                  <td className="w-px bg-cyan-500/50 border border-slate-600"></td>
                  
                  <td className={`p-2 text-sm font-mono font-bold border border-slate-600 text-center whitespace-nowrap w-auto ${tB?.isExcluded ? 'line-through text-slate-600' : 'text-sky-400 bg-sky-500/5'}`}>{tB && tB.credit > 0 ? currencyFormatter.format(tB.credit) : ''}</td>
                  <td className={`p-2 text-sm font-mono font-bold border border-slate-600 text-center whitespace-nowrap w-auto ${tB?.isExcluded ? 'line-through text-slate-600' : 'text-amber-400 bg-amber-500/5'}`}>{tB && tB.debit > 0 ? currencyFormatter.format(tB.debit) : ''}</td>
                  <td 
                    className={`p-2 text-sm border border-slate-600 text-right font-bold w-[300px] min-w-[300px] max-w-[300px] truncate ${tB?.isExcluded ? 'line-through text-slate-500' : 'text-slate-200'}`}
                    title={tB ? tB.description : ''}
                  >
                    {tB ? tB.description : ''}
                  </td>
                  <td className={`p-2 text-sm border border-slate-600 text-center whitespace-nowrap font-bold w-auto cursor-pointer hover:bg-cyan-900/50 hover:text-cyan-300 transition-colors ${tB?.isExcluded ? 'line-through text-slate-500' : 'text-slate-300'}`} dir="ltr" onDoubleClick={() => tB && onDateClick?.(tB, 'B')} title="دبل کلیک برای بررسی">{tB ? formatDate(tB.date) : ''}</td>
                  {hasTrackingData && <td className="p-2 text-sm text-slate-400 border border-slate-600 text-center font-bold whitespace-nowrap w-auto">{tB ? tB.tracking : ''}</td>}
                  <td className={`p-2 text-sm border border-slate-600 text-center font-bold whitespace-nowrap w-auto ${tB?.isExcluded ? 'line-through text-slate-500' : 'text-slate-400'}`}>{tB ? tB.row : ''}</td>
                  {/* Side B Checkbox */}
                  <td className="p-2 border border-slate-600 text-center w-8">
                    {tB && <input type="checkbox" checked={selectedIds?.has(tB.id) || false} onChange={() => onToggleSelection?.(tB.id)} className="w-4 h-4 rounded border-slate-500 bg-slate-800 text-cyan-500 cursor-pointer"/>}
                  </td>
              </tr>
          );
      }
      return rows;
  }

  const isMatchedOrMirror = !isUnmatched || isMirrorView;

  // Logic to determine which totals to show
  const showMirrorTotals = isMirrorView;
  const showMatchedTotals = !isUnmatched && !isMirrorView;
  const showUnmatchedTotals = isUnmatched && !isMirrorView;

  return (
    <div className="rounded-lg border-2 border-slate-600 bg-slate-900 flex flex-col h-[calc(100vh-220px)] w-full overflow-hidden relative shadow-2xl">
      {tableName && <h3 className="text-lg font-semibold mb-2 text-slate-200 p-2 bg-slate-800 border-b border-slate-600">{tableName}</h3>}
      
      {/* Scrollable Container - Dynamic Width */}
      <div className="flex-1 overflow-auto custom-scrollbar w-full relative">
          <table className="w-full text-right table-auto border-collapse">
            <thead className="bg-slate-800 text-slate-100 z-40 sticky top-0 shadow-lg">
              {/* Row 1: File Names */}
              {isMatchedOrMirror && (
                  <tr>
                    <th colSpan={colCountA} className="p-2 text-sm font-bold text-center border border-slate-600 bg-slate-800 whitespace-nowrap">
                        <div className="flex items-center justify-center gap-2 text-slate-300">{fileAName}</div>
                    </th>
                    <th className="w-px bg-cyan-500/50 border border-slate-600 bg-slate-800"></th>
                    <th colSpan={colCountB} className="p-2 text-sm font-bold text-center border border-slate-600 bg-slate-800 whitespace-nowrap">
                        <div className="flex items-center justify-center gap-2 text-slate-300">{fileBName}</div>
                    </th>
                  </tr>
              )}

              {/* Row 2: TOTALS - Explicitly placed */}
              <tr className="bg-slate-900 border-b border-cyan-500/30">
                 {isMatchedOrMirror ? (
                     <>
                        <th className="p-2 bg-slate-900 border border-slate-600 w-8"></th> {/* Checkbox */}
                        <th className="p-2 bg-slate-900 border border-slate-600 whitespace-nowrap w-auto"></th> {/* Row */}
                        {hasTrackingData && <th className="p-2 bg-slate-900 border border-slate-600 whitespace-nowrap w-auto"></th>}
                        <th className="p-2 bg-slate-900 border border-slate-600 text-xs text-slate-400 font-bold text-center pl-2 whitespace-nowrap w-auto">جمع موثر:</th> {/* Date Col */}
                        <th className="p-2 bg-slate-900 border border-slate-600 w-full"></th> {/* Desc - Fits content */}
                        <th className="p-2 bg-amber-900/20 text-amber-400 font-mono font-bold text-sm text-center border border-slate-600 whitespace-nowrap w-auto">
                            {currencyFormatter.format(showMirrorTotals ? totalsUnmatchedA.deb : totalsMatched.aDeb)}
                        </th>
                        <th className="p-2 bg-sky-900/20 text-sky-400 font-mono font-bold text-sm text-center border border-slate-600 whitespace-nowrap w-auto">
                            {currencyFormatter.format(showMirrorTotals ? totalsUnmatchedA.cred : totalsMatched.aCred)}
                        </th>
                        
                        <th className="w-px bg-cyan-500/50 border border-slate-600"></th>
                        
                        {/* Mirror Side B Totals */}
                        <th className="p-2 bg-sky-900/20 text-sky-400 font-mono font-bold text-sm text-center border border-slate-600 whitespace-nowrap w-auto">
                            {currencyFormatter.format(showMirrorTotals ? totalsUnmatchedB.cred : totalsMatched.bCred)}
                        </th>
                        <th className="p-2 bg-amber-900/20 text-amber-400 font-mono font-bold text-sm text-center border border-slate-600 whitespace-nowrap w-auto">
                            {currencyFormatter.format(showMirrorTotals ? totalsUnmatchedB.deb : totalsMatched.bDeb)}
                        </th>
                        <th className="p-2 bg-slate-900 border border-slate-600 w-full"></th> {/* Desc - Fits content */}
                        <th className="p-2 bg-slate-900 border border-slate-600 text-xs text-slate-400 font-bold text-center pr-2 whitespace-nowrap w-auto">جمع موثر:</th> {/* Date Col */}
                        {hasTrackingData && <th className="p-2 bg-slate-900 border border-slate-600 whitespace-nowrap w-auto"></th>}
                        <th className="p-2 bg-slate-900 border border-slate-600 whitespace-nowrap w-auto"></th> {/* Row */}
                        <th className="p-2 bg-slate-900 border border-slate-600 w-8"></th> {/* Checkbox */}
                     </>
                 ) : (
                     <>
                        <th className="p-2 bg-slate-900 border border-slate-600 w-8"></th> {/* Checkbox */}
                        <th className="p-2 bg-slate-900 border border-slate-600 whitespace-nowrap w-auto"></th>
                        {hasTrackingData && <th className="p-2 bg-slate-900 border border-slate-600 whitespace-nowrap w-auto"></th>}
                        <th className="p-2 bg-slate-900 border border-slate-600 whitespace-nowrap w-auto"></th>
                        <th className="p-2 bg-slate-900 border border-slate-600 text-xs text-slate-400 text-center pl-4 font-bold whitespace-nowrap w-full">جمع موثر ستون‌ها:</th>
                        <th className="p-2 bg-amber-900/20 text-amber-400 font-mono font-bold text-sm text-center border border-slate-600 whitespace-nowrap w-auto">{currencyFormatter.format(totalsUnmatchedA.deb)}</th>
                        <th className="p-2 bg-sky-900/20 text-sky-400 font-mono font-bold text-sm text-center border border-slate-600 whitespace-nowrap w-auto">{currencyFormatter.format(totalsUnmatchedA.cred)}</th>
                     </>
                 )}
              </tr>
              
              {/* Row 3: Column Headers */}
              <tr className="bg-slate-800 shadow-sm">
                <th className="p-2 bg-slate-800 border border-slate-600 w-8 text-center"><input type="checkbox" onChange={handleSelectAllClick} className="w-4 h-4 rounded border-slate-500 bg-slate-800 text-cyan-500 cursor-pointer"/></th>
                <th className="p-2 text-xs font-bold text-slate-400 bg-slate-800 text-center border border-slate-600 whitespace-nowrap px-2 w-auto">ردیف</th>
                {hasTrackingData && <th className="p-2 text-xs font-bold text-slate-400 bg-slate-800 text-center border border-slate-600 whitespace-nowrap px-2 w-auto">ردگیری</th>}
                <th className="p-2 text-xs font-bold text-slate-300 bg-slate-800 text-center border border-slate-600 whitespace-nowrap px-2 w-auto">تاریخ</th>
                <th className="p-2 text-xs font-bold text-slate-200 bg-slate-800 text-right border border-slate-600 w-full px-2">شرح</th>
                <th className="p-2 text-xs font-bold text-amber-400 bg-slate-800 text-center border border-slate-600 whitespace-nowrap px-2 w-auto">بدهکار</th>
                <th className="p-2 text-xs font-bold text-sky-400 bg-slate-800 text-center border border-slate-600 whitespace-nowrap px-2 w-auto">بستانکار</th>
                
                {isMatchedOrMirror && (
                    <>
                        <th className="w-px bg-cyan-500/50 bg-slate-800 border border-slate-600"></th>
                        <th className="p-2 text-xs font-bold text-sky-400 bg-slate-800 text-center border border-slate-600 whitespace-nowrap px-2 w-auto">بستانکار</th>
                        <th className="p-2 text-xs font-bold text-amber-400 bg-slate-800 text-center border border-slate-600 whitespace-nowrap px-2 w-auto">بدهکار</th>
                        <th className="p-2 text-xs font-bold text-slate-200 bg-slate-800 text-right border border-slate-600 w-full px-2">شرح</th>
                        <th className="p-2 text-xs font-bold text-slate-300 bg-slate-800 text-center border border-slate-600 whitespace-nowrap px-2 w-auto">تاریخ</th>
                        {hasTrackingData && <th className="p-2 text-xs font-bold text-slate-400 bg-slate-800 text-center border border-slate-600 whitespace-nowrap px-2 w-auto">ردگیری</th>}
                        <th className="p-2 text-xs font-bold text-slate-400 bg-slate-800 text-center border border-slate-600 whitespace-nowrap px-2 w-auto">ردیف</th>
                        <th className="p-2 bg-slate-800 border border-slate-600 w-8 text-center"><input type="checkbox" onChange={handleSelectAllClick} className="w-4 h-4 rounded border-slate-500 bg-slate-800 text-cyan-500 cursor-pointer"/></th>
                    </>
                )}
              </tr>

              {/* Row 4: Filters */}
              <tr className="bg-slate-700/50">
                 <th className="p-1 border border-slate-600 w-8"></th>
                 <th className="p-1 border border-slate-600"><div className="h-1"></div></th>
                 {hasTrackingData && <th className="p-1 border border-slate-600">{renderFilterInput('track', 'فیلتر')}</th>}
                 <th className="p-1 border border-slate-600">{renderFilterInput('date', 'فیلتر')}</th>
                 <th className="p-1 border border-slate-600 w-full">{renderFilterInput('desc', 'جستجو...')}</th>
                 <th className="p-1 border border-slate-600">{renderFilterInput('deb', 'مبلغ')}</th>
                 <th className="p-1 border border-slate-600">{renderFilterInput('cred', 'مبلغ')}</th>

                 {isMatchedOrMirror && (
                     <>
                        <th className="w-px bg-cyan-500/50 border border-slate-600"></th>
                        <th className="p-1 border border-slate-600">{renderFilterInput('b_cred', 'مبلغ')}</th>
                        <th className="p-1 border border-slate-600">{renderFilterInput('b_deb', 'مبلغ')}</th>
                        <th className="p-1 border border-slate-600 w-full">{renderFilterInput('b_desc', 'جستجو...')}</th>
                        <th className="p-1 border border-slate-600">{renderFilterInput('b_date', 'فیلتر')}</th>
                        {hasTrackingData && <th className="p-1 border border-slate-600">{renderFilterInput('b_track', 'فیلتر')}</th>}
                        <th className="p-1 border border-slate-600"></th>
                        <th className="p-1 border border-slate-600 w-8"></th>
                     </>
                 )}
              </tr>
            </thead>
            
            <tbody>
              {isMirrorView ? renderMirrorView() : (
                  isUnmatched ? (
                      groupingMode === 'daily' ? renderGroupedUnmatched() : filteredUnmatched.map(renderUnmatchedRow)
                  ) : (
                      filteredMatched.map(renderMatchedRow)
                  )
              )}
            </tbody>
          </table>
      </div>
      
      {((isUnmatched && filteredUnmatched.length === 0) || 
        (!isUnmatched && !isMirrorView && filteredMatched.length === 0) ||
        (isMirrorView && filteredUnmatched.length === 0 && (!unmatchedDataB || unmatchedDataB.length === 0))) && (
        <div className="absolute inset-0 top-32 flex justify-center items-start pt-10 pointer-events-none">
          <div className="text-center py-4 px-6 bg-slate-800/90 rounded-xl border border-slate-600 shadow-xl backdrop-blur">
             <p className="text-slate-400 font-bold">هیچ موردی با فیلترهای فعلی یافت نشد.</p>
          </div>
        </div>
      )}
      
      <style>{`
        /* Bold, High-Contrast Scrollbar */
        .custom-scrollbar::-webkit-scrollbar { width: 16px; height: 16px; }
        .custom-scrollbar::-webkit-scrollbar-thumb { 
            background-color: #f59e0b; /* Amber-500 for high visibility */
            border-radius: 4px; 
            border: 2px solid #0f172a; 
            background-image: linear-gradient(45deg, rgba(255,255,255,.2) 25%, transparent 25%, transparent 50%, rgba(255,255,255,.2) 50%, rgba(255,255,255,.2) 75%, transparent 75%, transparent);
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover { background-color: #d97706; }
        .custom-scrollbar::-webkit-scrollbar-track { 
            background: #334155; 
            border-top: 1px solid #475569;
        }
        .custom-scrollbar::-webkit-scrollbar-corner { background: #1e293b; }
      `}</style>
    </div>
  );
};
