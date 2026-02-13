
import React, { useState, useMemo } from 'react';
import type { Transaction, Match } from '../types';
import { convertGregorianToJalali } from '../utils/dateConverter';

interface TransactionTableProps {
  matchedData?: Match[];
  unmatchedData?: Transaction[];
  unmatchedDataB?: Transaction[]; // For Mirror View
  isUnmatched?: boolean;
  isMirrorView?: boolean;
  tableName?: string;
  fileAName?: string;
  fileBName?: string;
  potentialMatches?: Transaction[];
  groupingMode?: 'monthly' | 'daily';
}

const currencyFormatter = new Intl.NumberFormat('fa-IR');

const formatDate = (date: Date): string => {
    if (!date || isNaN(date.getTime())) {
        return 'نامعتبر';
    }
    try {
        const gy = date.getUTCFullYear();
        const gm = date.getUTCMonth() + 1;
        const gd = date.getUTCDate();
        
        const { jy, jm, jd } = convertGregorianToJalali(gy, gm, gd);

        const formattedMonth = jm < 10 ? '0' + jm : jm;
        const formattedDay = jd < 10 ? '0' + jd : jd;

        return `${jy}/${formattedMonth}/${formattedDay}`;
    } catch (e) {
        console.error("Error formatting date to Jalali:", date, e);
        return date.toLocaleDateString('fa-IR');
    }
};

// Generic Transaction Row Component (Standard)
const TransactionRow: React.FC<{ transaction: Transaction, className?: string, showTracking?: boolean }> = ({ transaction, className, showTracking }) => (
    <tr className={className}>
        <td className="p-2 text-sm text-slate-400 border-b border-slate-700/50">{transaction.row}</td>
        {showTracking && <td className="p-2 text-sm text-slate-400 border-b border-slate-700/50">{transaction.tracking || ''}</td>}
        <td className="p-2 text-sm text-slate-300 border-b border-slate-700/50 whitespace-nowrap">{formatDate(transaction.date)}</td>
        <td className="p-2 text-sm text-slate-200 border-b border-slate-700/50 truncate max-w-[200px]" title={transaction.description}>{transaction.description}</td>
        <td className="p-2 text-sm font-mono text-amber-400 border-b border-slate-700/50">{transaction.debit > 0 ? currencyFormatter.format(transaction.debit) : '-'}</td>
        <td className="p-2 text-sm font-mono text-sky-400 border-b border-slate-700/50">{transaction.credit > 0 ? currencyFormatter.format(transaction.credit) : '-'}</td>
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
  groupingMode = 'monthly'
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
      if (newSet.has(id)) {
        newSet.delete(id);
      } else {
        newSet.add(id);
      }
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
          className="w-full bg-[#0f172a] text-xs text-slate-200 border border-slate-700 rounded px-1 py-0.5 outline-none focus:border-cyan-500 placeholder-slate-600"
      />
  );

  // Standard Unmatched Row
  const renderUnmatchedRow = (transaction: Transaction, index: number) => {
    const rowClass = index % 2 === 0 ? 'bg-slate-900' : 'bg-slate-800'; 
    return (
      <React.Fragment key={transaction.id}>
        <tr className={`hover:bg-slate-700 transition-colors ${rowClass}`}>
          <td className="p-3 text-sm text-slate-400 border-b border-slate-700/50">{transaction.row}</td>
          {hasTrackingData && <td className="p-3 text-sm text-slate-400 border-b border-slate-700/50">{transaction.tracking || ''}</td>}
          <td className="p-3 text-sm text-slate-300 border-b border-slate-700/50">{formatDate(transaction.date)}</td>
          <td className="p-3 text-sm text-slate-200 border-b border-slate-700/50">{transaction.description}</td>
          <td className="p-3 text-sm font-mono text-amber-400 border-b border-slate-700/50">{transaction.debit > 0 ? currencyFormatter.format(transaction.debit) : '-'}</td>
          <td className="p-3 text-sm font-mono text-sky-400 border-b border-slate-700/50">{transaction.credit > 0 ? currencyFormatter.format(transaction.credit) : '-'}</td>
        </tr>
      </React.Fragment>
    );
  };
  
  // Matched Row with MIRROR LAYOUT (Side B reversed)
  const renderMatchedRow = (match: Match, index: number) => {
    const rowId = match.type === 'one-to-one' ? match.a.id + match.b.id : match.a[0].id + match.b[0].id;
    const isExpanded = expandedRows.has(rowId);
    
    if (match.type === 'one-to-one') {
      return (
        <tr key={rowId} className={index % 2 === 0 ? 'bg-slate-900' : 'bg-slate-800'}>
          {/* Side A (Standard) */}
          <td className="p-2 text-sm text-slate-400 border-b border-slate-700/50">{match.a.row}</td>
          {hasTrackingData && <td className="p-2 text-sm text-slate-400 border-b border-slate-700/50">{match.a.tracking || ''}</td>}
          <td className="p-2 text-sm text-slate-300 border-b border-slate-700/50 whitespace-nowrap">{formatDate(match.a.date)}</td>
          <td className="p-2 text-sm text-slate-200 border-b border-slate-700/50 truncate max-w-[150px]" title={match.a.description}>{match.a.description}</td>
          <td className="p-2 text-sm font-mono text-amber-400 border-b border-slate-700/50">{match.a.debit > 0 ? currencyFormatter.format(match.a.debit) : '-'}</td>
          <td className="p-2 text-sm font-mono text-sky-400 border-b border-slate-700/50">{match.a.credit > 0 ? currencyFormatter.format(match.a.credit) : '-'}</td>
          
          {/* Spine */}
          <td className="w-px bg-cyan-500/50"></td>
          
          {/* Side B (Reversed for Mirror Effect) */}
          <td className="p-2 text-sm font-mono text-sky-400 border-b border-slate-700/50">{match.b.credit > 0 ? currencyFormatter.format(match.b.credit) : '-'}</td>
          <td className="p-2 text-sm font-mono text-amber-400 border-b border-slate-700/50">{match.b.debit > 0 ? currencyFormatter.format(match.b.debit) : '-'}</td>
          <td className="p-2 text-sm text-slate-200 border-b border-slate-700/50 truncate max-w-[150px]" title={match.b.description}>{match.b.description}</td>
          <td className="p-2 text-sm text-slate-300 border-b border-slate-700/50 whitespace-nowrap">{formatDate(match.b.date)}</td>
          {hasTrackingData && <td className="p-2 text-sm text-slate-400 border-b border-slate-700/50">{match.b.tracking || ''}</td>}
          <td className="p-2 text-sm text-slate-400 border-b border-slate-700/50">{match.b.row}</td>
        </tr>
      );
    }

    // Render Grouped Match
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
          if (!groups[key]) {
              groups[key] = [];
              dateKeys.push(key);
          }
          groups[key].push(t);
      });

      return dateKeys.sort().map(date => {
          const group = groups[date];
          const totalDebit = group.reduce((sum, t) => sum + t.debit, 0);
          const totalCredit = group.reduce((sum, t) => sum + t.credit, 0);

          return (
              <React.Fragment key={date}>
                  <tr className="bg-slate-700 sticky top-12 z-10 border-b border-slate-600 shadow-md">
                      <td colSpan={unmatchedColSpan} className="p-2 text-xs font-bold text-slate-200 text-center tracking-widest">
                          {date}
                      </td>
                  </tr>
                  {group.map((t, idx) => renderUnmatchedRow(t, idx))}
                  <tr className="bg-slate-800 border-t border-slate-700 font-bold text-xs">
                      <td colSpan={hasTrackingData ? 4 : 3} className="p-2 text-slate-400 text-left pl-4">
                          جمع روز {date}:
                      </td>
                      <td className="p-2 font-mono text-amber-400 bg-amber-900/10">
                          {currencyFormatter.format(totalDebit)}
                      </td>
                      <td className="p-2 font-mono text-sky-400 bg-sky-900/10">
                          {currencyFormatter.format(totalCredit)}
                      </td>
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
                  {/* Side A - Standard Order */}
                  <td className="p-2 text-sm text-slate-400 border-b border-slate-700/50">{tA ? tA.row : ''}</td>
                  {hasTrackingData && <td className="p-2 text-sm text-slate-400 border-b border-slate-700/50">{tA ? tA.tracking : ''}</td>}
                  <td className="p-2 text-sm text-slate-300 border-b border-slate-700/50">{tA ? formatDate(tA.date) : ''}</td>
                  <td className="p-2 text-sm text-slate-200 border-b border-slate-700/50 truncate max-w-[150px]" title={tA?.description}>{tA ? tA.description : ''}</td>
                  <td className="p-2 text-sm font-mono text-amber-400 border-b border-slate-700/50">{tA && tA.debit > 0 ? currencyFormatter.format(tA.debit) : ''}</td>
                  <td className="p-2 text-sm font-mono text-sky-400 border-b border-slate-700/50">{tA && tA.credit > 0 ? currencyFormatter.format(tA.credit) : ''}</td>
                  
                  {/* Spine */}
                  <td className="w-px bg-cyan-500/50"></td>

                  {/* Side B - Reversed Order */}
                  <td className="p-2 text-sm font-mono text-sky-400 border-b border-slate-700/50">{tB && tB.credit > 0 ? currencyFormatter.format(tB.credit) : ''}</td>
                  <td className="p-2 text-sm font-mono text-amber-400 border-b border-slate-700/50">{tB && tB.debit > 0 ? currencyFormatter.format(tB.debit) : ''}</td>
                  <td className="p-2 text-sm text-slate-200 border-b border-slate-700/50 truncate max-w-[150px]" title={tB?.description}>{tB ? tB.description : ''}</td>
                  <td className="p-2 text-sm text-slate-300 border-b border-slate-700/50">{tB ? formatDate(tB.date) : ''}</td>
                  {hasTrackingData && <td className="p-2 text-sm text-slate-400 border-b border-slate-700/50">{tB ? tB.tracking : ''}</td>}
                  <td className="p-2 text-sm text-slate-400 border-b border-slate-700/50">{tB ? tB.row : ''}</td>
              </tr>
          );
      }
      return rows;
  }

  const isMatchedOrMirror = !isUnmatched || isMirrorView;

  // CSS for right scrollbar hack (ltr container, rtl content)
  const scrollContainerStyle = {
      direction: 'ltr' as const,
  };
  const contentStyle = {
      direction: 'rtl' as const,
  };

  return (
    <div className="rounded-lg border border-slate-700 bg-slate-900 flex flex-col h-[70vh]">
      {tableName && <h3 className="text-lg font-semibold mb-2 text-slate-200 p-2">{tableName}</h3>}
      
      {/* Scrollable Container with Right Scrollbar via LTR trick */}
      <div 
        className="flex-1 overflow-auto custom-scrollbar" 
        style={scrollContainerStyle}
      >
          <div style={contentStyle}>
              <table className="w-full text-right table-fixed border-collapse min-w-[1200px]">
                <thead className="bg-slate-800 text-slate-100 sticky top-0 z-20 shadow-md">
                  {/* Header Row 1: File Names (Only for Matched/Mirror) */}
                  {isMatchedOrMirror && (
                      <tr>
                        <th colSpan={colCountA} className="p-3 text-sm font-bold text-center border-b border-slate-600 bg-slate-800">{fileAName}</th>
                        <th className="w-px bg-cyan-500/50 border-b border-slate-600 bg-slate-800"></th>
                        <th colSpan={colCountB} className="p-3 text-sm font-bold text-center border-b border-slate-600 bg-slate-800">{fileBName}</th>
                      </tr>
                  )}
                  
                  {/* Header Row 2: Columns - Modified for Mirror Layout */}
                  <tr className="bg-slate-800">
                    {/* Side A / Single (Standard Order) */}
                    <th className="p-3 text-xs font-bold w-12 text-slate-400">ردیف</th>
                    {hasTrackingData && <th className="p-3 text-xs font-bold w-20 text-slate-400">ردگیری</th>}
                    <th className="p-3 text-xs font-bold w-24 text-slate-300">تاریخ</th>
                    <th className="p-3 text-xs font-bold text-slate-200">شرح</th>
                    <th className="p-3 text-xs font-bold w-24 text-amber-400">بدهکار</th>
                    <th className="p-3 text-xs font-bold w-24 text-sky-400">بستانکار</th>
                    
                    {/* Side B (Mirrored Order) */}
                    {isMatchedOrMirror && (
                        <>
                            <th className="w-px bg-cyan-500/50"></th>
                            <th className="p-3 text-xs font-bold w-24 text-sky-400">بستانکار</th>
                            <th className="p-3 text-xs font-bold w-24 text-amber-400">بدهکار</th>
                            <th className="p-3 text-xs font-bold text-slate-200">شرح</th>
                            <th className="p-3 text-xs font-bold w-24 text-slate-300">تاریخ</th>
                            {hasTrackingData && <th className="p-3 text-xs font-bold w-20 text-slate-400">ردگیری</th>}
                            <th className="p-3 text-xs font-bold w-12 text-slate-400">ردیف</th>
                        </>
                    )}
                  </tr>

                  {/* Header Row 3: Filters (Matches Column Order) */}
                  <tr className="bg-slate-700">
                     <th className="p-1"></th>
                     {hasTrackingData && <th className="p-1">{renderFilterInput('track', 'فیلتر')}</th>}
                     <th className="p-1">{renderFilterInput('date', 'فیلتر')}</th>
                     <th className="p-1">{renderFilterInput('desc', 'جستجو...')}</th>
                     <th className="p-1">{renderFilterInput('deb', 'مبلغ')}</th>
                     <th className="p-1">{renderFilterInput('cred', 'مبلغ')}</th>

                     {isMatchedOrMirror && (
                         <>
                            <th className="w-px bg-cyan-500/50"></th>
                            {/* Mirror Side B Filters */}
                            <th className="p-1">{renderFilterInput('b_cred', 'مبلغ')}</th>
                            <th className="p-1">{renderFilterInput('b_deb', 'مبلغ')}</th>
                            <th className="p-1">{renderFilterInput('b_desc', 'جستجو...')}</th>
                            <th className="p-1">{renderFilterInput('b_date', 'فیلتر')}</th>
                            {hasTrackingData && <th className="p-1">{renderFilterInput('b_track', 'فیلتر')}</th>}
                            <th className="p-1"></th>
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

                {/* Dynamic Totals Footer - Mirrored */}
                <tfoot className="sticky bottom-0 z-20 bg-slate-800 border-t border-slate-600 shadow-[0_-5px_10px_rgba(0,0,0,0.3)]">
                     <tr className="font-bold text-xs">
                        <td colSpan={hasTrackingData ? 4 : 3} className="p-3 text-center text-slate-400">
                            جمع کل (فیلتر شده)
                        </td>
                        <td className="p-3 font-mono text-amber-400 bg-black/20">
                            {currencyFormatter.format(isMatchedOrMirror ? totalsMatched.aDeb : totalsUnmatchedA.deb)}
                        </td>
                        <td className="p-3 font-mono text-sky-400 bg-black/20">
                            {currencyFormatter.format(isMatchedOrMirror ? totalsMatched.aCred : totalsUnmatchedA.cred)}
                        </td>
                        
                        {isMatchedOrMirror && (
                            <>
                                <td className="w-px bg-cyan-500/50"></td>
                                {/* Mirrored Totals */}
                                <td className="p-3 font-mono text-sky-400 bg-black/20">
                                    {currencyFormatter.format(isMirrorView ? totalsUnmatchedB.cred : totalsMatched.bCred)}
                                </td>
                                <td className="p-3 font-mono text-amber-400 bg-black/20">
                                    {currencyFormatter.format(isMirrorView ? totalsUnmatchedB.deb : totalsMatched.bDeb)}
                                </td>
                                <td colSpan={hasTrackingData ? 4 : 3} className="p-3 text-center text-slate-400">
                                    جمع کل (فیلتر شده)
                                </td>
                            </>
                        )}
                     </tr>
                </tfoot>
              </table>
          </div>
      </div>
      
      {/* Empty State */}
      {((isUnmatched && filteredUnmatched.length === 0) || 
        (!isUnmatched && !isMirrorView && filteredMatched.length === 0) ||
        (isMirrorView && filteredUnmatched.length === 0 && (!unmatchedDataB || unmatchedDataB.length === 0))) && (
        <div className="text-center py-8 text-slate-500 border-t border-slate-700">
          <p>هیچ موردی با فیلترهای فعلی یافت نشد.</p>
        </div>
      )}
      
      {/* Custom Styles for Thicker Scrollbar */}
      <style>{`
        .custom-scrollbar::-webkit-scrollbar {
            width: 12px;
            height: 12px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
            background-color: #475569;
            border-radius: 6px;
            border: 2px solid #0f172a;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
            background: #1e293b;
        }
      `}</style>
    </div>
  );
};
