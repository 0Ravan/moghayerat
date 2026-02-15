
import React, { useState, useMemo } from 'react';
import type { Transaction, Match, AISuggestion } from '../types';
import { Spinner } from './Spinner';
import { WandIcon } from './Icons';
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
  getAiSuggestion?: (target: Transaction, candidates: Transaction[]) => Promise<AISuggestion>;
  groupingMode?: 'monthly' | 'daily';
  groupingInterval?: number;
  selectedIds?: Set<string>;
  onToggleSelection?: (id: string, multi?: boolean) => void;
  onSelectAll?: (ids: string[]) => void;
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

// Generic Transaction Row Component for Matched/Unmatched Views
const TransactionRow: React.FC<{ 
    transaction: Transaction, 
    className?: string, 
    showTracking?: boolean,
    isSelected?: boolean,
    onSelect?: () => void,
    onDateClick?: () => void,
    onAiSuggest?: () => void,
    loadingAi?: boolean,
    aiSuggestion?: AISuggestion & { targetId: string }
}> = ({ transaction, className, showTracking, isSelected, onSelect, onDateClick, onAiSuggest, loadingAi, aiSuggestion }) => {
    
    return (
        <>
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
                
                {onAiSuggest && (
                    <td className="p-2 border border-slate-600 text-center w-12">
                        <button
                            onClick={onAiSuggest}
                            disabled={loadingAi}
                            className="p-1.5 bg-slate-700 rounded-full hover:bg-cyan-600 transition-colors disabled:opacity-50 text-slate-300 hover:text-white"
                            title="تحلیل هوشمند"
                        >
                            {loadingAi ? <Spinner /> : <WandIcon className="w-3.5 h-3.5" />}
                        </button>
                    </td>
                )}
            </tr>
            {aiSuggestion && (
                <tr className="bg-slate-800/80">
                    <td colSpan={showTracking ? 8 : 7} className="p-2 border border-slate-600">
                        <div className={`text-xs p-2 rounded flex items-center gap-2 ${aiSuggestion.confidence === 'High' ? 'bg-green-900/30 text-green-300' : 'bg-yellow-900/30 text-yellow-300'}`}>
                            <span className="font-bold">پیشنهاد هوش مصنوعی ({aiSuggestion.confidence}):</span>
                            <span>{aiSuggestion.reasoning}</span>
                        </div>
                    </td>
                </tr>
            )}
        </>
    );
};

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
  potentialMatches,
  onDateClick,
  getAiSuggestion
}) => {
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());
  const [filters, setFilters] = useState<{ [key: string]: string }>({});
  const [aiSuggestions, setAiSuggestions] = useState<{ [key: string]: (AISuggestion & { targetId: string }) | undefined }>({});
  const [loadingAi, setLoadingAi] = useState<string | null>(null);

  const hasTrackingData = useMemo(() => {
    if (isUnmatched || isMirrorView) {
      return (unmatchedData?.some(t => !!t.tracking) || unmatchedDataB?.some(t => !!t.tracking));
    }
    return matchedData?.some(m => {
        if (m.type === 'one-to-one') return !!m.a.tracking || !!m.b.tracking;
        return m.a.some(t => !!t.tracking) || m.b.some(t => !!t.tracking);
    });
  }, [matchedData, unmatchedData, unmatchedDataB, isUnmatched, isMirrorView]);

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

  const totalsUnmatchedA = useMemo(() => {
    return filteredUnmatched.reduce((acc, t) => {
        if (t.isExcluded) return acc;
        return { deb: acc.deb + (t.debit || 0), cred: acc.cred + (t.credit || 0) };
    }, { deb: 0, cred: 0 });
  }, [filteredUnmatched]);

  const totalsUnmatchedB = useMemo(() => {
    return filteredUnmatchedB.reduce((acc, t) => {
        if (t.isExcluded) return acc;
        return { deb: acc.deb + (t.debit || 0), cred: acc.cred + (t.credit || 0) };
    }, { deb: 0, cred: 0 });
  }, [filteredUnmatchedB]);

  const totalsMatched = useMemo(() => {
    return filteredMatched.reduce((acc, m) => {
        let aDeb = 0, aCred = 0, bDeb = 0, bCred = 0;
        if (m.type === 'one-to-one') {
           if (!m.a.isExcluded) { aDeb += m.a.debit || 0; aCred += m.a.credit || 0; }
           if (!m.b.isExcluded) { bDeb += m.b.debit || 0; bCred += m.b.credit || 0; }
        } else {
           m.a.forEach(t => { if (!t.isExcluded) { aDeb += t.debit || 0; aCred += t.credit || 0; } });
           m.b.forEach(t => { if (!t.isExcluded) { bDeb += t.debit || 0; bCred += t.credit || 0; } });
        }
        return { aDeb: acc.aDeb + aDeb, aCred: acc.aCred + aCred, bDeb: acc.bDeb + bDeb, bCred: acc.bCred + bCred };
    }, { aDeb: 0, aCred: 0, bDeb: 0, bCred: 0 });
  }, [filteredMatched]);

  const handleSelectAllClick = () => {
    if (!onSelectAll) return;
    let ids: string[] = [];
    if (isMirrorView) {
        ids = [...filteredUnmatched.map(t => t.id), ...filteredUnmatchedB.map(t => t.id)];
    } else if (isUnmatched) {
        ids = filteredUnmatched.map(t => t.id);
    } else {
        filteredMatched.forEach(m => {
             const sideA = m.type === 'one-to-one' ? [m.a] : m.a;
             const sideB = m.type === 'one-to-one' ? [m.b] : m.b;
             ids.push(...sideA.map(t => t.id));
             ids.push(...sideB.map(t => t.id));
        });
    }
    onSelectAll(ids);
  };

  const handleAiSuggest = async (target: Transaction) => {
      if (!getAiSuggestion || !potentialMatches) return;
      setLoadingAi(target.id);
      try {
          const suggestion = await getAiSuggestion(target, potentialMatches);
          setAiSuggestions(prev => ({ ...prev, [target.id]: { ...suggestion, targetId: target.id } }));
      } catch (error) {
          console.error(error);
      } finally {
          setLoadingAi(null);
      }
  };

  const renderFilterInput = (key: string, placeholder: string) => (
      <input
          type="text"
          placeholder={placeholder}
          value={filters[key] || ''}
          onChange={(e) => handleFilterChange(key, e.target.value)}
          className="w-full min-w-[40px] bg-[#0f172a] text-[10px] text-slate-200 border border-slate-500 rounded px-1 py-1 outline-none focus:border-cyan-500 placeholder-slate-500 text-center font-bold"
      />
  );

  const renderMirrorRow = (tA: Transaction | null, tB: Transaction | null, index: number) => {
      const rowClass = index % 2 === 0 ? 'bg-slate-900' : 'bg-slate-800';
      const handleDateA = () => tA && onDateClick?.(tA, 'A');
      const handleDateB = () => tB && onDateClick?.(tB, 'B');
      
      return (
          <tr key={`mirror-${index}`} className={`hover:bg-slate-700 transition-colors ${rowClass}`}>
              {/* Side A */}
              {tA ? (
                  <>
                      <td className="p-2 border border-slate-600 text-center w-8"><input type="checkbox" checked={selectedIds?.has(tA.id) || false} onChange={() => onToggleSelection?.(tA.id)} className="w-4 h-4 rounded border-slate-500 bg-slate-800 text-cyan-500 cursor-pointer"/></td>
                      <td className={`p-2 text-sm border border-slate-600 text-center font-bold whitespace-nowrap w-auto ${tA.isExcluded ? 'line-through text-slate-500' : 'text-slate-400'}`}>{tA.row}</td>
                      {hasTrackingData && <td className="p-2 text-sm border border-slate-600 text-center w-auto">{tA.tracking || ''}</td>}
                      <td className={`p-2 text-sm border border-slate-600 text-center font-bold whitespace-nowrap w-auto cursor-pointer ${tA.isExcluded ? 'line-through text-slate-500' : 'text-slate-300'}`} onClick={handleDateA}>{formatDate(tA.date)}</td>
                      <td className={`p-2 text-sm border border-slate-600 text-right font-bold w-[250px] min-w-[250px] max-w-[250px] truncate ${tA.isExcluded ? 'line-through text-slate-500' : 'text-slate-200'}`} title={tA.description}>{tA.description}</td>
                      <td className={`p-2 text-sm font-mono font-bold border border-slate-600 text-center whitespace-nowrap w-auto ${tA.isExcluded ? 'line-through text-slate-600' : 'text-amber-400'}`}>{tA.debit > 0 ? currencyFormatter.format(tA.debit) : '-'}</td>
                      <td className={`p-2 text-sm font-mono font-bold border border-slate-600 text-center whitespace-nowrap w-auto ${tA.isExcluded ? 'line-through text-slate-600' : 'text-sky-400'}`}>{tA.credit > 0 ? currencyFormatter.format(tA.credit) : '-'}</td>
                  </>
              ) : (
                  <>
                      <td className="p-2 border border-slate-600 bg-slate-900/30"></td>
                      <td className="p-2 border border-slate-600 bg-slate-900/30"></td>
                      {hasTrackingData && <td className="p-2 border border-slate-600 bg-slate-900/30"></td>}
                      <td className="p-2 border border-slate-600 bg-slate-900/30"></td>
                      <td className="p-2 border border-slate-600 bg-slate-900/30"></td>
                      <td className="p-2 border border-slate-600 bg-slate-900/30"></td>
                      <td className="p-2 border border-slate-600 bg-slate-900/30"></td>
                  </>
              )}

              <td className="w-1 bg-cyan-500/50 p-0 border-x border-slate-600"></td>

              {/* Side B */}
              {tB ? (
                  <>
                      <td className={`p-2 text-sm font-mono font-bold border border-slate-600 text-center whitespace-nowrap w-auto ${tB.isExcluded ? 'line-through text-slate-600' : 'text-sky-400'}`}>{tB.credit > 0 ? currencyFormatter.format(tB.credit) : '-'}</td>
                      <td className={`p-2 text-sm font-mono font-bold border border-slate-600 text-center whitespace-nowrap w-auto ${tB.isExcluded ? 'line-through text-slate-600' : 'text-amber-400'}`}>{tB.debit > 0 ? currencyFormatter.format(tB.debit) : '-'}</td>
                      <td className={`p-2 text-sm border border-slate-600 text-right font-bold w-[250px] min-w-[250px] max-w-[250px] truncate ${tB.isExcluded ? 'line-through text-slate-500' : 'text-slate-200'}`} title={tB.description}>{tB.description}</td>
                      <td className={`p-2 text-sm border border-slate-600 text-center font-bold whitespace-nowrap w-auto cursor-pointer ${tB.isExcluded ? 'line-through text-slate-500' : 'text-slate-300'}`} onClick={handleDateB}>{formatDate(tB.date)}</td>
                      {hasTrackingData && <td className="p-2 text-sm border border-slate-600 text-center w-auto">{tB.tracking || ''}</td>}
                      <td className={`p-2 text-sm border border-slate-600 text-center font-bold whitespace-nowrap w-auto ${tB.isExcluded ? 'line-through text-slate-500' : 'text-slate-400'}`}>{tB.row}</td>
                      <td className="p-2 border border-slate-600 text-center w-8"><input type="checkbox" checked={selectedIds?.has(tB.id) || false} onChange={() => onToggleSelection?.(tB.id)} className="w-4 h-4 rounded border-slate-500 bg-slate-800 text-cyan-500 cursor-pointer"/></td>
                  </>
              ) : (
                  <>
                      <td className="p-2 border border-slate-600 bg-slate-900/30"></td>
                      <td className="p-2 border border-slate-600 bg-slate-900/30"></td>
                      <td className="p-2 border border-slate-600 bg-slate-900/30"></td>
                      <td className="p-2 border border-slate-600 bg-slate-900/30"></td>
                      {hasTrackingData && <td className="p-2 border border-slate-600 bg-slate-900/30"></td>}
                      <td className="p-2 border border-slate-600 bg-slate-900/30"></td>
                      <td className="p-2 border border-slate-600 bg-slate-900/30"></td>
                  </>
              )}
          </tr>
      );
  };

  const renderUnifiedMirror = () => {
      const sortedA = [...filteredUnmatched].sort((a, b) => a.date.getTime() - b.date.getTime());
      const sortedB = [...filteredUnmatchedB].sort((a, b) => a.date.getTime() - b.date.getTime());
      
      const maxLen = Math.max(sortedA.length, sortedB.length);
      const rows = [];
      
      // Basic chronological rendering (index based match after sort)
      // Note: This aligns items roughly by date since both are sorted.
      for (let i = 0; i < maxLen; i++) {
          rows.push(renderMirrorRow(sortedA[i] || null, sortedB[i] || null, i));
      }
      return rows;
  };

  const renderGroupedMirror = () => {
      const allA = filteredUnmatched;
      const allB = filteredUnmatchedB;
      if (allA.length === 0 && allB.length === 0) return null;

      const dates = [...allA, ...allB].map(t => t.date.getTime()).filter(t => !isNaN(t));
      if (dates.length === 0) return null;
      
      const minTime = Math.min(...dates);
      const maxTime = Math.max(...dates);
      const intervalMs = (groupingInterval || 1) * 24 * 60 * 60 * 1000;
      const bucketCount = Math.ceil((maxTime - minTime + 1) / intervalMs);
      const buckets = [];

      for(let i=0; i<bucketCount; i++) {
          const start = minTime + (i * intervalMs);
          const end = Math.min(start + intervalMs - 1, maxTime + (24*60*60*1000));
          
          const groupA = allA.filter(t => { const tTime = t.date.getTime(); return tTime >= start && tTime <= end; });
          const groupB = allB.filter(t => { const tTime = t.date.getTime(); return tTime >= start && tTime <= end; });

          if(groupA.length === 0 && groupB.length === 0) continue;
          
          // Calculate stats for bucket header
          const sumDebA = groupA.reduce((s,t) => s + (t.isExcluded ? 0 : t.debit), 0);
          const sumCredB = groupB.reduce((s,t) => s + (t.isExcluded ? 0 : t.credit), 0);
          const totalDiscrepancy = Math.abs(sumDebA - sumCredB); // Simplified check

          buckets.push({ start: new Date(start), end: new Date(end), groupA, groupB, totalDiscrepancy });
      }

      return buckets.map((bucket, idx) => {
          const dateLabel = `${formatDate(bucket.start)} تا ${formatDate(bucket.end)}`;
          const maxRows = Math.max(bucket.groupA.length, bucket.groupB.length);
          const rows = [];
          
          // Bucket Header
          rows.push(
              <tr key={`bucket-${idx}`} className="bg-slate-700/50 border-y border-slate-500">
                  <td colSpan={colCountA} className="p-1 text-center font-bold text-xs text-amber-200">{dateLabel} ({bucket.groupA.length})</td>
                  <td className="bg-cyan-500/50"></td>
                  <td colSpan={colCountB} className="p-1 text-center font-bold text-xs text-amber-200">{dateLabel} ({bucket.groupB.length})</td>
              </tr>
          );

          for(let i=0; i<maxRows; i++) {
              rows.push(renderMirrorRow(bucket.groupA[i] || null, bucket.groupB[i] || null, i));
          }
          return rows;
      });
  };

  const renderMatchedRow = (match: Match, index: number) => {
    // ... (Use similar logic to previous implementation but ensure proper colspan/alignment)
    const rowId = match.type === 'one-to-one' ? match.a.id + match.b.id : match.a[0].id + match.b[0].id;
    // For simplicity, reusing previous structure for matched view as it was working fine
    // Just ensure the table header matches column counts
    if (match.type === 'one-to-one') {
        return (
            <tr key={rowId} className={index % 2 === 0 ? 'bg-slate-900' : 'bg-slate-800'}>
                {/* A */}
                <td className="p-2 border border-slate-600 text-center w-8"><input type="checkbox" checked={selectedIds?.has(match.a.id)} onChange={() => onToggleSelection?.(match.a.id)} className="w-4 h-4 rounded border-slate-500 bg-slate-800 text-cyan-500 cursor-pointer"/></td>
                <td className="p-2 text-sm border border-slate-600 text-center text-slate-400">{match.a.row}</td>
                {hasTrackingData && <td className="p-2 text-sm border border-slate-600 text-center text-slate-400">{match.a.tracking}</td>}
                <td className="p-2 text-sm border border-slate-600 text-center text-slate-300">{formatDate(match.a.date)}</td>
                <td className="p-2 text-sm border border-slate-600 text-right truncate max-w-[250px] text-slate-200" title={match.a.description}>{match.a.description}</td>
                <td className="p-2 text-sm font-mono font-bold border border-slate-600 text-center text-amber-400">{match.a.debit > 0 ? currencyFormatter.format(match.a.debit) : '-'}</td>
                <td className="p-2 text-sm font-mono font-bold border border-slate-600 text-center text-sky-400">{match.a.credit > 0 ? currencyFormatter.format(match.a.credit) : '-'}</td>
                
                <td className="w-1 bg-cyan-500/50"></td>

                {/* B */}
                <td className="p-2 text-sm font-mono font-bold border border-slate-600 text-center text-sky-400">{match.b.credit > 0 ? currencyFormatter.format(match.b.credit) : '-'}</td>
                <td className="p-2 text-sm font-mono font-bold border border-slate-600 text-center text-amber-400">{match.b.debit > 0 ? currencyFormatter.format(match.b.debit) : '-'}</td>
                <td className="p-2 text-sm border border-slate-600 text-right truncate max-w-[250px] text-slate-200" title={match.b.description}>{match.b.description}</td>
                <td className="p-2 text-sm border border-slate-600 text-center text-slate-300">{formatDate(match.b.date)}</td>
                {hasTrackingData && <td className="p-2 text-sm border border-slate-600 text-center text-slate-400">{match.b.tracking}</td>}
                <td className="p-2 text-sm border border-slate-600 text-center text-slate-400">{match.b.row}</td>
                <td className="p-2 border border-slate-600 text-center w-8"><input type="checkbox" checked={selectedIds?.has(match.b.id)} onChange={() => onToggleSelection?.(match.b.id)} className="w-4 h-4 rounded border-slate-500 bg-slate-800 text-cyan-500 cursor-pointer"/></td>
            </tr>
        );
    }
    // Grouped match row... (implied)
    return null;
  };

  const colCountA = hasTrackingData ? 7 : 6;
  const colCountB = hasTrackingData ? 7 : 6;
  const isMatchedOrMirror = !isUnmatched || isMirrorView;

  return (
    <div className="rounded-lg border-2 border-slate-600 bg-slate-900 flex flex-col h-[calc(100vh-220px)] w-full overflow-hidden relative shadow-2xl">
      {tableName && <h3 className="text-lg font-semibold mb-2 text-slate-200 p-2 bg-slate-800 border-b border-slate-600">{tableName}</h3>}
      <div className="flex-1 overflow-auto custom-scrollbar w-full relative">
          <table className="w-full text-right table-auto border-collapse">
            <thead className="bg-slate-800 text-slate-100 z-40 sticky top-0 shadow-lg">
              {isMatchedOrMirror && (
                  <tr>
                    <th colSpan={colCountA} className="p-2 text-sm font-bold text-center border border-slate-600 bg-slate-800 whitespace-nowrap"><div className="flex items-center justify-center gap-2 text-slate-300">{fileAName}</div></th>
                    <th className="w-1 bg-cyan-500/50 border border-slate-600 bg-slate-800"></th>
                    <th colSpan={colCountB} className="p-2 text-sm font-bold text-center border border-slate-600 bg-slate-800 whitespace-nowrap"><div className="flex items-center justify-center gap-2 text-slate-300">{fileBName}</div></th>
                  </tr>
              )}
              
              {/* Filter Row Logic Simplified */}
              <tr className="bg-slate-700/50">
                 {isMatchedOrMirror ? (
                     <>
                        <th className="p-1 border border-slate-600 w-8"></th>
                        <th className="p-1 border border-slate-600 w-auto"></th>
                        {hasTrackingData && <th className="p-1 border border-slate-600 w-auto">{renderFilterInput('track', 'فیلتر')}</th>}
                        <th className="p-1 border border-slate-600 w-auto">{renderFilterInput('date', 'فیلتر')}</th>
                        <th className="p-1 border border-slate-600 w-full">{renderFilterInput('desc', 'جستجو...')}</th>
                        <th className="p-1 border border-slate-600 w-auto">{renderFilterInput('deb', 'مبلغ')}</th>
                        <th className="p-1 border border-slate-600 w-auto">{renderFilterInput('cred', 'مبلغ')}</th>
                        <th className="w-1 bg-cyan-500/50 border border-slate-600"></th>
                        <th className="p-1 border border-slate-600 w-auto">{renderFilterInput('b_cred', 'مبلغ')}</th>
                        <th className="p-1 border border-slate-600 w-auto">{renderFilterInput('b_deb', 'مبلغ')}</th>
                        <th className="p-1 border border-slate-600 w-full">{renderFilterInput('b_desc', 'جستجو...')}</th>
                        <th className="p-1 border border-slate-600 w-auto">{renderFilterInput('b_date', 'فیلتر')}</th>
                        {hasTrackingData && <th className="p-1 border border-slate-600 w-auto">{renderFilterInput('b_track', 'فیلتر')}</th>}
                        <th className="p-1 border border-slate-600 w-auto"></th>
                        <th className="p-1 border border-slate-600 w-8"></th>
                     </>
                 ) : (
                     <>
                        <th className="p-1 border border-slate-600 w-8"></th>
                        <th className="p-1 border border-slate-600 w-auto"></th>
                        {hasTrackingData && <th className="p-1 border border-slate-600 w-auto">{renderFilterInput('track', 'فیلتر')}</th>}
                        <th className="p-1 border border-slate-600 w-auto">{renderFilterInput('date', 'فیلتر')}</th>
                        <th className="p-1 border border-slate-600 w-full">{renderFilterInput('desc', 'جستجو...')}</th>
                        <th className="p-1 border border-slate-600 w-auto">{renderFilterInput('deb', 'مبلغ')}</th>
                        <th className="p-1 border border-slate-600 w-auto">{renderFilterInput('cred', 'مبلغ')}</th>
                        {isUnmatched && <th className="p-1 border border-slate-600 w-12"></th>}
                     </>
                 )}
              </tr>
            </thead>
            <tbody>
              {isMirrorView && (
                   <tr className="font-bold text-sm border-b border-slate-600">
                       {/* Side A (Right) - Orange Theme */}
                       <td colSpan={hasTrackingData ? 5 : 4} className="p-2 text-left text-amber-500 bg-amber-900/20 border-l border-slate-700">
                           جمع کل:
                       </td>
                       <td className="p-2 text-center text-amber-400 font-mono bg-amber-900/20 border-l border-slate-700">
                           {currencyFormatter.format(totalsUnmatchedA.deb)}
                       </td>
                       <td className="p-2 text-center text-sky-400 font-mono bg-amber-900/20">
                           {currencyFormatter.format(totalsUnmatchedA.cred)}
                       </td>

                       {/* Divider */}
                       <td className="w-1 bg-cyan-500/50 border-x border-slate-600"></td>

                       {/* Side B (Left) - Blue Theme */}
                       <td className="p-2 text-center text-sky-400 font-mono bg-slate-800 border-r border-slate-700">
                           {currencyFormatter.format(totalsUnmatchedB.cred)}
                       </td>
                       <td className="p-2 text-center text-amber-400 font-mono bg-slate-800 border-r border-slate-700">
                           {currencyFormatter.format(totalsUnmatchedB.deb)}
                       </td>
                       <td colSpan={hasTrackingData ? 5 : 4} className="p-2 text-right text-slate-400 bg-slate-800">
                           :جمع کل
                       </td>
                   </tr>
              )}
              {isMirrorView 
                ? (groupingMode === 'daily' && (groupingInterval || 1) > 1 ? renderGroupedMirror() : renderUnifiedMirror())
                : isUnmatched 
                    ? filteredUnmatched.map((t, idx) => 
                        <TransactionRow 
                            key={t.id} 
                            transaction={t} 
                            className={idx % 2 === 0 ? 'bg-slate-900' : 'bg-slate-800'}
                            showTracking={hasTrackingData}
                            isSelected={selectedIds?.has(t.id)}
                            onSelect={() => onToggleSelection?.(t.id)}
                            onDateClick={() => onDateClick?.(t)}
                            onAiSuggest={() => handleAiSuggest(t)}
                            loadingAi={loadingAi === t.id}
                            aiSuggestion={aiSuggestions[t.id]}
                        />
                    )
                    : filteredMatched.map(renderMatchedRow)
              }
            </tbody>
          </table>
      </div>
      <style>{`
        .custom-scrollbar::-webkit-scrollbar { width: 16px; height: 16px; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background-color: #f59e0b; border-radius: 4px; border: 2px solid #0f172a; background-image: linear-gradient(45deg, rgba(255,255,255,.2) 25%, transparent 25%, transparent 50%, rgba(255,255,255,.2) 50%, rgba(255,255,255,.2) 75%, transparent 75%, transparent); }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover { background-color: #d97706; }
        .custom-scrollbar::-webkit-scrollbar-track { background: #334155; border-top: 1px solid #475569; }
        .custom-scrollbar::-webkit-scrollbar-corner { background: #1e293b; }
      `}</style>
    </div>
  );
};
