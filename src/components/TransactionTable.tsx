
import React, { useState, useMemo } from 'react';
import type { Transaction, Match } from '../types';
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
  getAiSuggestion?: (target: Transaction, candidates: Transaction[]) => Promise<any>;
  groupingMode?: 'monthly' | 'daily';
}

const currencyFormatter = new Intl.NumberFormat('fa-IR');

const formatDate = (date: Date): string => {
    if (!date || isNaN(date.getTime())) return '-';
    try {
        const gy = date.getUTCFullYear();
        const gm = date.getUTCMonth() + 1;
        const gd = date.getUTCDate();
        const { jy, jm, jd } = convertGregorianToJalali(gy, gm, gd);
        return `${jy}/${String(jm).padStart(2,'0')}/${String(jd).padStart(2,'0')}`;
    } catch (e) {
        return '-';
    }
};

const TransactionRow: React.FC<{ transaction: Transaction, className?: string, showTracking?: boolean }> = ({ transaction, className, showTracking }) => (
    <tr className={className}>
        <td className="p-3 text-sm text-slate-400 border-b border-slate-700/50 text-center">{transaction.row}</td>
        {showTracking && <td className="p-3 text-sm text-slate-400 border-b border-slate-700/50 text-center">{transaction.tracking || ''}</td>}
        <td className="p-3 text-sm text-slate-300 border-b border-slate-700/50 whitespace-nowrap text-center" dir="ltr">{formatDate(transaction.date)}</td>
        <td className="p-3 text-sm text-slate-200 border-b border-slate-700/50 truncate max-w-[200px]" title={transaction.description}>{transaction.description}</td>
        <td className="p-3 text-sm font-mono text-amber-400 border-b border-slate-700/50 text-left bg-amber-500/5">{transaction.debit > 0 ? currencyFormatter.format(transaction.debit) : '-'}</td>
        <td className="p-3 text-sm font-mono text-sky-400 border-b border-slate-700/50 text-left bg-sky-500/5">{transaction.credit > 0 ? currencyFormatter.format(transaction.credit) : '-'}</td>
        <td className="hidden"></td> {/* Alignment fixer if needed */}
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
  potentialMatches,
  getAiSuggestion,
  groupingMode = 'monthly'
}) => {
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());
  const [filters, setFilters] = useState<{ [key: string]: string }>({});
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

  const calculateTotals = (data: Transaction[]) => {
      return data.reduce((acc, t) => ({
          deb: acc.deb + t.debit,
          cred: acc.cred + t.credit
      }), { deb: 0, cred: 0 });
  };

  const totalsUnmatchedA = calculateTotals(filteredUnmatched);
  const totalsUnmatchedB = calculateTotals(filteredUnmatchedB);
  
  const totalsMatched = useMemo(() => {
      return filteredMatched.reduce((acc, m) => {
          const sideA = m.type === 'one-to-one' ? [m.a] : m.a;
          const sideB = m.type === 'one-to-one' ? [m.b] : m.b;
          
          sideA.forEach(t => { acc.aDeb += t.debit; acc.aCred += t.credit; });
          sideB.forEach(t => { acc.bDeb += t.debit; acc.bCred += t.credit; });
          return acc;
      }, { aDeb: 0, aCred: 0, bDeb: 0, bCred: 0 });
  }, [filteredMatched]);

  const renderFilterInput = (key: string, placeholder: string) => (
      <input
          type="text"
          placeholder={placeholder}
          value={filters[key] || ''}
          onChange={(e) => handleFilterChange(key, e.target.value)}
          className="w-full bg-[#0f172a] text-[10px] text-slate-200 border border-slate-700 rounded px-1 py-1 outline-none focus:border-cyan-500 placeholder-slate-600 text-center"
      />
  );

  const renderUnmatchedRow = (transaction: Transaction, index: number) => {
    const rowClass = index % 2 === 0 ? 'bg-slate-900' : 'bg-slate-800'; 
    return (
      <React.Fragment key={transaction.id}>
        <tr className={`hover:bg-slate-700 transition-colors ${rowClass}`}>
          <td className="p-3 text-sm text-slate-400 border-b border-slate-700/50 text-center">{transaction.row}</td>
          {hasTrackingData && <td className="p-3 text-sm text-slate-400 border-b border-slate-700/50 text-center">{transaction.tracking || ''}</td>}
          <td className="p-3 text-sm text-slate-300 border-b border-slate-700/50 text-center" dir="ltr">{formatDate(transaction.date)}</td>
          <td className="p-3 text-sm text-slate-200 border-b border-slate-700/50">{transaction.description}</td>
          <td className="p-3 text-sm font-mono text-amber-400 border-b border-slate-700/50 text-left bg-amber-500/5">{transaction.debit > 0 ? currencyFormatter.format(transaction.debit) : '-'}</td>
          <td className="p-3 text-sm font-mono text-sky-400 border-b border-slate-700/50 text-left bg-sky-500/5">{transaction.credit > 0 ? currencyFormatter.format(transaction.credit) : '-'}</td>
          {isUnmatched && !isMirrorView && (
              <td className="p-3 text-center border-b border-slate-700/50">
                {/* AI Button placeholder */}
                <WandIcon className="w-4 h-4 text-slate-600 mx-auto" />
              </td>
          )}
        </tr>
      </React.Fragment>
    );
  };
  
  const renderMatchedRow = (match: Match, index: number) => {
    const rowId = match.type === 'one-to-one' ? match.a.id + match.b.id : match.a[0].id + match.b[0].id;
    const isExpanded = expandedRows.has(rowId);
    
    if (match.type === 'one-to-one') {
      return (
        <tr key={rowId} className={index % 2 === 0 ? 'bg-slate-900' : 'bg-slate-800'}>
          {/* Side A */}
          <td className="p-3 text-sm text-slate-400 border-b border-slate-700/50 text-center">{match.a.row}</td>
          {hasTrackingData && <td className="p-3 text-sm text-slate-400 border-b border-slate-700/50 text-center">{match.a.tracking || ''}</td>}
          <td className="p-3 text-sm text-slate-300 border-b border-slate-700/50 text-center whitespace-nowrap" dir="ltr">{formatDate(match.a.date)}</td>
          <td className="p-3 text-sm text-slate-200 border-b border-slate-700/50 truncate max-w-[150px]" title={match.a.description}>{match.a.description}</td>
          <td className="p-3 text-sm font-mono text-amber-400 border-b border-slate-700/50 text-left bg-amber-500/5">{match.a.debit > 0 ? currencyFormatter.format(match.a.debit) : '-'}</td>
          <td className="p-3 text-sm font-mono text-sky-400 border-b border-slate-700/50 text-left bg-sky-500/5">{match.a.credit > 0 ? currencyFormatter.format(match.a.credit) : '-'}</td>
          
          <td className="w-px bg-cyan-500/50"></td>
          
          {/* Side B (Mirrored) */}
          <td className="p-3 text-sm font-mono text-sky-400 border-b border-slate-700/50 text-left bg-sky-500/5">{match.b.credit > 0 ? currencyFormatter.format(match.b.credit) : '-'}</td>
          <td className="p-3 text-sm font-mono text-amber-400 border-b border-slate-700/50 text-left bg-amber-500/5">{match.b.debit > 0 ? currencyFormatter.format(match.b.debit) : '-'}</td>
          <td className="p-3 text-sm text-slate-200 border-b border-slate-700/50 truncate max-w-[150px]" title={match.b.description}>{match.b.description}</td>
          <td className="p-3 text-sm text-slate-300 border-b border-slate-700/50 text-center whitespace-nowrap" dir="ltr">{formatDate(match.b.date)}</td>
          {hasTrackingData && <td className="p-3 text-sm text-slate-400 border-b border-slate-700/50 text-center">{match.b.tracking || ''}</td>}
          <td className="p-3 text-sm text-slate-400 border-b border-slate-700/50 text-center">{match.b.row}</td>
        </tr>
      );
    }

    // Grouped Match Row
    const sideA = match.a;
    const sideB = match.b;
    const totalA = sideA.reduce((sum, t) => sum + (t.debit || t.credit), 0);
    const totalB = sideB.reduce((sum, t) => sum + (t.debit || t.credit), 0);
    const colsA = hasTrackingData ? 6 : 5;
    const colsB = hasTrackingData ? 6 : 5;

    return (
        <React.Fragment key={rowId}>
            <tr onClick={() => toggleRowExpansion(rowId)} className={`cursor-pointer border-b border-slate-700 ${index % 2 === 0 ? 'bg-slate-700' : 'bg-slate-600'} hover:bg-slate-500`}>
                <td colSpan={colsA} className="p-3 font-semibold text-slate-200">
                    <div className="flex items-center gap-2">
                        <span>{isExpanded ? '▼' : '►'}</span>
                        <span>{sideA.length} آیتم (مجموع: {currencyFormatter.format(totalA)})</span>
                    </div>
                </td>
                <td className="w-px bg-cyan-500/50"></td>
                <td colSpan={colsB} className="p-3 font-semibold text-slate-200">
                    <div className="flex items-center gap-2 justify-end">
                        <span>{sideB.length} آیتم (مجموع: {currencyFormatter.format(totalB)})</span>
                        <span>{isExpanded ? '▼' : '◄'}</span>
                    </div>
                </td>
            </tr>
            {isExpanded && (
                <tr className="bg-black/30">
                    <td colSpan={colsA} className="p-0 align-top">
                        <table className="w-full">
                            <tbody>
                                {sideA.map(t => <TransactionRow key={t.id} transaction={t} className="bg-white/5" showTracking={hasTrackingData}/>)}
                            </tbody>
                        </table>
                    </td>
                    <td className="w-px bg-cyan-500/50"></td>
                    <td colSpan={colsB} className="p-0 align-top">
                         <table className="w-full">
                            <tbody>
                                {sideB.map(t => <TransactionRow key={t.id} transaction={t} className="bg-white/5" showTracking={hasTrackingData}/>)}
                            </tbody>
                        </table>
                    </td>
                </tr>
            )}
        </React.Fragment>
    );
  };
  
  const colCountA = hasTrackingData ? 6 : 5;
  const colCountB = hasTrackingData ? 6 : 5;
  const unmatchedColSpan = hasTrackingData ? 6 : 5;

  const renderGroupedUnmatched = () => {
      const dataToRender = filteredUnmatched;
      if (!dataToRender) return null;
      const groups: Record<string, Transaction[]> = {};
      const dateKeys: string[] = [];
      dataToRender.forEach(t => {
          const key = t.originalDate;
          if (!groups[key]) { groups[key] = []; dateKeys.push(key); }
          groups[key].push(t);
      });

      return dateKeys.sort().map(date => {
          const group = groups[date];
          const totalDebit = group.reduce((sum, t) => sum + t.debit, 0);
          const totalCredit = group.reduce((sum, t) => sum + t.credit, 0);
          return (
              <React.Fragment key={date}>
                  <tr className="bg-slate-700 border-b border-slate-600 shadow-md">
                      <td colSpan={unmatchedColSpan + (isUnmatched && !isMirrorView ? 1 : 0)} className="p-2 text-xs font-bold text-slate-200 text-center tracking-widest">{date}</td>
                  </tr>
                  {group.map((t, idx) => renderUnmatchedRow(t, idx))}
                  <tr className="bg-slate-800 border-t border-slate-700 font-bold text-xs">
                      <td colSpan={hasTrackingData ? 4 : 3} className="p-2 text-slate-400 text-left pl-4">جمع روز {date}:</td>
                      <td className="p-2 font-mono text-amber-400 bg-amber-900/10">{currencyFormatter.format(totalDebit)}</td>
                      <td className="p-2 font-mono text-sky-400 bg-sky-900/10">{currencyFormatter.format(totalCredit)}</td>
                      {isUnmatched && !isMirrorView && <td></td>}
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
                  <td className="p-3 text-sm text-slate-400 border-b border-slate-700/50 text-center">{tA ? tA.row : ''}</td>
                  {hasTrackingData && <td className="p-3 text-sm text-slate-400 border-b border-slate-700/50 text-center">{tA ? tA.tracking : ''}</td>}
                  <td className="p-3 text-sm text-slate-300 border-b border-slate-700/50 text-center whitespace-nowrap" dir="ltr">{tA ? formatDate(tA.date) : ''}</td>
                  <td className="p-3 text-sm text-slate-200 border-b border-slate-700/50 truncate max-w-[200px]" title={tA?.description}>{tA ? tA.description : ''}</td>
                  <td className="p-3 text-sm font-mono text-amber-400 border-b border-slate-700/50 text-left bg-amber-500/5">{tA && tA.debit > 0 ? currencyFormatter.format(tA.debit) : ''}</td>
                  <td className="p-3 text-sm font-mono text-sky-400 border-b border-slate-700/50 text-left bg-sky-500/5">{tA && tA.credit > 0 ? currencyFormatter.format(tA.credit) : ''}</td>
                  
                  <td className="w-px bg-cyan-500/50"></td>
                  
                  <td className="p-3 text-sm font-mono text-sky-400 border-b border-slate-700/50 text-left bg-sky-500/5">{tB && tB.credit > 0 ? currencyFormatter.format(tB.credit) : ''}</td>
                  <td className="p-3 text-sm font-mono text-amber-400 border-b border-slate-700/50 text-left bg-amber-500/5">{tB && tB.debit > 0 ? currencyFormatter.format(tB.debit) : ''}</td>
                  <td className="p-3 text-sm text-slate-200 border-b border-slate-700/50 truncate max-w-[200px]" title={tB?.description}>{tB ? tB.description : ''}</td>
                  <td className="p-3 text-sm text-slate-300 border-b border-slate-700/50 text-center whitespace-nowrap" dir="ltr">{tB ? formatDate(tB.date) : ''}</td>
                  {hasTrackingData && <td className="p-3 text-sm text-slate-400 border-b border-slate-700/50 text-center">{tB ? tB.tracking : ''}</td>}
                  <td className="p-3 text-sm text-slate-400 border-b border-slate-700/50 text-center">{tB ? tB.row : ''}</td>
              </tr>
          );
      }
      return rows;
  }

  const isMatchedOrMirror = !isUnmatched || isMirrorView;

  return (
    <div className="rounded-lg border border-slate-700 bg-slate-900 flex flex-col h-[calc(100vh-220px)] w-full overflow-hidden relative shadow-2xl">
      {tableName && <h3 className="text-lg font-semibold mb-2 text-slate-200 p-2 bg-slate-800">{tableName}</h3>}
      
      {/* Scrollable Container - FORCE OVERFLOW */}
      <div className="flex-1 overflow-auto custom-scrollbar w-full relative">
          <table className="border-collapse table-fixed w-full" style={{ minWidth: isMatchedOrMirror ? '1800px' : '1000px' }}>
            <thead className="bg-slate-800 text-slate-100 z-40 sticky top-0 shadow-lg">
              {/* Row 1: File Names */}
              {isMatchedOrMirror && (
                  <tr>
                    <th colSpan={colCountA} className="p-2 text-sm font-bold text-center border-b border-slate-600 bg-slate-800">
                        <div className="flex items-center justify-center gap-2 text-slate-300">{fileAName}</div>
                    </th>
                    <th className="w-px bg-cyan-500/50 border-b border-slate-600 bg-slate-800"></th>
                    <th colSpan={colCountB} className="p-2 text-sm font-bold text-center border-b border-slate-600 bg-slate-800">
                        <div className="flex items-center justify-center gap-2 text-slate-300">{fileBName}</div>
                    </th>
                  </tr>
              )}

              {/* Row 2: TOTALS - Explicitly placed */}
              <tr className="bg-slate-900 border-b border-cyan-500/30">
                 {isMatchedOrMirror ? (
                     <>
                        <th className="p-2 bg-slate-900"></th> {/* Row */}
                        {hasTrackingData && <th className="p-2 bg-slate-900"></th>}
                        <th className="p-2 bg-slate-900 text-xs text-slate-400 font-normal text-left pl-2">جمع کل:</th> {/* Date Col used for label */}
                        <th className="p-2 bg-slate-900"></th> {/* Desc */}
                        <th className="p-2 bg-amber-900/20 text-amber-400 font-mono text-sm text-left border-x border-slate-700/50">{currencyFormatter.format(isMatchedOrMirror ? totalsMatched.aDeb : totalsUnmatchedA.deb)}</th>
                        <th className="p-2 bg-sky-900/20 text-sky-400 font-mono text-sm text-left border-x border-slate-700/50">{currencyFormatter.format(isMatchedOrMirror ? totalsMatched.aCred : totalsUnmatchedA.cred)}</th>
                        
                        <th className="w-px bg-cyan-500/50"></th>
                        
                        {/* Mirror Side B Totals */}
                        <th className="p-2 bg-sky-900/20 text-sky-400 font-mono text-sm text-left border-x border-slate-700/50">{currencyFormatter.format(isMirrorView ? totalsUnmatchedB.cred : totalsMatched.bCred)}</th>
                        <th className="p-2 bg-amber-900/20 text-amber-400 font-mono text-sm text-left border-x border-slate-700/50">{currencyFormatter.format(isMirrorView ? totalsUnmatchedB.deb : totalsMatched.bDeb)}</th>
                        <th className="p-2 bg-slate-900"></th> {/* Desc */}
                        <th className="p-2 bg-slate-900 text-xs text-slate-400 font-normal text-right pr-2">جمع کل:</th> {/* Date Col used for label */}
                        {hasTrackingData && <th className="p-2 bg-slate-900"></th>}
                        <th className="p-2 bg-slate-900"></th> {/* Row */}
                     </>
                 ) : (
                     <>
                        <th className="p-2 bg-slate-900"></th>
                        {hasTrackingData && <th className="p-2 bg-slate-900"></th>}
                        <th className="p-2 bg-slate-900"></th>
                        <th className="p-2 bg-slate-900 text-xs text-slate-400 text-left pl-4">جمع کل ستون‌ها:</th>
                        <th className="p-2 bg-amber-900/20 text-amber-400 font-mono text-sm text-left border-x border-slate-700/50">{currencyFormatter.format(totalsUnmatchedA.deb)}</th>
                        <th className="p-2 bg-sky-900/20 text-sky-400 font-mono text-sm text-left border-x border-slate-700/50">{currencyFormatter.format(totalsUnmatchedA.cred)}</th>
                        {!isMirrorView && isUnmatched && <th className="p-2 bg-slate-900"></th>}
                     </>
                 )}
              </tr>
              
              {/* Row 3: Column Headers */}
              <tr className="bg-slate-800 shadow-sm">
                <th className="p-3 text-xs font-bold w-12 text-slate-400 bg-slate-800 text-center">ردیف</th>
                {hasTrackingData && <th className="p-3 text-xs font-bold w-24 text-slate-400 bg-slate-800 text-center">ردگیری</th>}
                <th className="p-3 text-xs font-bold w-24 text-slate-300 bg-slate-800 text-center">تاریخ</th>
                <th className="p-3 text-xs font-bold text-slate-200 bg-slate-800 text-right">شرح</th>
                <th className="p-3 text-xs font-bold w-32 text-amber-400 bg-slate-800 text-left">بدهکار</th>
                <th className="p-3 text-xs font-bold w-32 text-sky-400 bg-slate-800 text-left">بستانکار</th>
                
                {isMatchedOrMirror ? (
                    <>
                        <th className="w-px bg-cyan-500/50 bg-slate-800"></th>
                        <th className="p-3 text-xs font-bold w-32 text-sky-400 bg-slate-800 text-left">بستانکار</th>
                        <th className="p-3 text-xs font-bold w-32 text-amber-400 bg-slate-800 text-left">بدهکار</th>
                        <th className="p-3 text-xs font-bold text-slate-200 bg-slate-800 text-right">شرح</th>
                        <th className="p-3 text-xs font-bold w-24 text-slate-300 bg-slate-800 text-center">تاریخ</th>
                        {hasTrackingData && <th className="p-3 text-xs font-bold w-24 text-slate-400 bg-slate-800 text-center">ردگیری</th>}
                        <th className="p-3 text-xs font-bold w-12 text-slate-400 bg-slate-800 text-center">ردیف</th>
                    </>
                ) : (
                    isUnmatched && <th className="p-3 text-xs font-bold w-12 text-slate-400 bg-slate-800 text-center">AI</th>
                )}
              </tr>

              {/* Row 4: Filters */}
              <tr className="bg-slate-700/50">
                 <th className="p-1"><div className="h-1"></div></th>
                 {hasTrackingData && <th className="p-1">{renderFilterInput('track', 'فیلتر')}</th>}
                 <th className="p-1">{renderFilterInput('date', 'فیلتر')}</th>
                 <th className="p-1">{renderFilterInput('desc', 'جستجو...')}</th>
                 <th className="p-1">{renderFilterInput('deb', 'مبلغ')}</th>
                 <th className="p-1">{renderFilterInput('cred', 'مبلغ')}</th>

                 {isMatchedOrMirror ? (
                     <>
                        <th className="w-px bg-cyan-500/50"></th>
                        <th className="p-1">{renderFilterInput('b_cred', 'مبلغ')}</th>
                        <th className="p-1">{renderFilterInput('b_deb', 'مبلغ')}</th>
                        <th className="p-1">{renderFilterInput('b_desc', 'جستجو...')}</th>
                        <th className="p-1">{renderFilterInput('b_date', 'فیلتر')}</th>
                        {hasTrackingData && <th className="p-1">{renderFilterInput('b_track', 'فیلتر')}</th>}
                        <th className="p-1"></th>
                     </>
                 ) : (
                    isUnmatched && <th className="p-1"></th>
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
          <div className="text-center py-4 px-6 bg-slate-800/90 rounded-xl border border-slate-700 shadow-xl backdrop-blur">
             <p className="text-slate-400">هیچ موردی با فیلترهای فعلی یافت نشد.</p>
          </div>
        </div>
      )}
      
      <style>{`
        /* Force Scrollbar Visibility */
        .custom-scrollbar::-webkit-scrollbar { width: 14px; height: 14px; }
        .custom-scrollbar::-webkit-scrollbar-thumb { 
            background-color: #475569; 
            border-radius: 7px; 
            border: 3px solid #0f172a; 
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover { background-color: #64748b; }
        .custom-scrollbar::-webkit-scrollbar-track { background: #1e293b; }
        .custom-scrollbar::-webkit-scrollbar-corner { background: #1e293b; }
      `}</style>
    </div>
  );
};
