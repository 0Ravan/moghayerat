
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

// Generic Transaction Row Component
const TransactionRow: React.FC<{ transaction: Transaction, className?: string, showTracking?: boolean }> = ({ transaction, className, showTracking }) => (
    <tr className={className}>
        <td className="p-3 text-sm text-slate-400 border-b border-white/5">{transaction.row}</td>
        {showTracking && <td className="p-3 text-sm text-slate-400 border-b border-white/5">{transaction.tracking || ''}</td>}
        <td className="p-3 text-sm text-slate-300 border-b border-white/5">{formatDate(transaction.date)}</td>
        <td className="p-3 text-sm text-slate-200 border-b border-white/5">{transaction.description}</td>
        <td className="p-3 text-sm font-mono text-amber-400 border-b border-white/5">{transaction.debit > 0 ? currencyFormatter.format(transaction.debit) : '-'}</td>
        <td className="p-3 text-sm font-mono text-sky-400 border-b border-white/5">{transaction.credit > 0 ? currencyFormatter.format(transaction.credit) : '-'}</td>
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
  
  // State for Dynamic Filters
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

  // Helper to filter a single transaction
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

  // --- FILTERING LOGIC ---
  const filteredUnmatched = useMemo(() => {
      if (!unmatchedData) return [];
      return unmatchedData.filter(t => checkFilter(t));
  }, [unmatchedData, filters]);

  const filteredUnmatchedB = useMemo(() => {
      if (!unmatchedDataB) return [];
      return unmatchedDataB.filter(t => checkFilter(t, 'b_')); // Use prefix for Side B filters
  }, [unmatchedDataB, filters]);

  const filteredMatched = useMemo(() => {
      if (!matchedData) return [];
      return matchedData.filter(m => {
          // For grouped, just check first item of A for simplicity or improve logic
          const tA = m.type === 'one-to-one' ? m.a : m.a[0];
          const tB = m.type === 'one-to-one' ? m.b : m.b[0];
          // Check filters for Side A OR Side B (if matches either, keep it)
          const sideA = checkFilter(tA);
          const sideB = checkFilter(tB, 'b_'); 
          // Actually for matched table, we have separate filters for left/right columns
          return sideA && sideB;
      });
  }, [matchedData, filters]);


  // --- TOTAL CALCULATION (Dynamic) ---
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


  // --- RENDERERS ---

  const renderFilterInput = (key: string, placeholder: string) => (
      <input
          type="text"
          placeholder={placeholder}
          value={filters[key] || ''}
          onChange={(e) => handleFilterChange(key, e.target.value)}
          className="w-full bg-[#1f1020] text-xs text-rose-200 border border-rose-900/30 rounded px-1 py-0.5 outline-none focus:border-rose-500 placeholder-rose-900/50"
      />
  );

  const renderUnmatchedRow = (transaction: Transaction, index: number) => {
    // Distinct Operational Parameter Rows (darker/different background)
    const rowClass = index % 2 === 0 ? 'bg-[#2d1b36]' : 'bg-[#3d1f2b]'; 
    
    return (
      <React.Fragment key={transaction.id}>
        <tr className={`hover:bg-rose-900/20 transition-colors ${rowClass}`}>
          <td className="p-3 text-sm text-slate-400 border-b border-white/5">{transaction.row}</td>
          {hasTrackingData && <td className="p-3 text-sm text-slate-400 border-b border-white/5">{transaction.tracking || ''}</td>}
          <td className="p-3 text-sm text-slate-300 border-b border-white/5">{formatDate(transaction.date)}</td>
          <td className="p-3 text-sm text-slate-200 border-b border-white/5">{transaction.description}</td>
          <td className="p-3 text-sm font-mono text-amber-400 border-b border-white/5">{transaction.debit > 0 ? currencyFormatter.format(transaction.debit) : '-'}</td>
          <td className="p-3 text-sm font-mono text-sky-400 border-b border-white/5">{transaction.credit > 0 ? currencyFormatter.format(transaction.credit) : '-'}</td>
        </tr>
      </React.Fragment>
    );
  };
  
  const renderMatchedRow = (match: Match, index: number) => {
    const rowId = match.type === 'one-to-one' ? match.a.id + match.b.id : match.a[0].id + match.b[0].id;
    const isExpanded = expandedRows.has(rowId);
    
    // Fixed layout for matched items
    if (match.type === 'one-to-one') {
      return (
        <tr key={rowId} className={index % 2 === 0 ? 'bg-[#2d1b36]' : 'bg-[#3d1f2b]'}>
          {hasTrackingData && <td className="p-3 text-sm text-slate-400 border-b border-white/5">{match.a.tracking || ''}</td>}
          <td className="p-3 text-sm text-slate-300 border-b border-white/5">{formatDate(match.a.date)}</td>
          <td className="p-3 text-sm text-slate-200 border-b border-white/5">{match.a.description}</td>
          <td className="p-3 text-sm font-mono text-amber-400 border-b border-white/5">{match.a.debit > 0 ? currencyFormatter.format(match.a.debit) : '-'}</td>
          <td className="p-3 text-sm font-mono text-sky-400 border-b border-white/5">{match.a.credit > 0 ? currencyFormatter.format(match.a.credit) : '-'}</td>
          <td className="w-px bg-rose-900/50"></td>
          {hasTrackingData && <td className="p-3 text-sm text-slate-400 border-b border-white/5">{match.b.tracking || ''}</td>}
          <td className="p-3 text-sm text-slate-300 border-b border-white/5">{formatDate(match.b.date)}</td>
          <td className="p-3 text-sm text-slate-200 border-b border-white/5">{match.b.description}</td>
          <td className="p-3 text-sm font-mono text-amber-400 border-b border-white/5">{match.b.debit > 0 ? currencyFormatter.format(match.b.debit) : '-'}</td>
          <td className="p-3 text-sm font-mono text-sky-400 border-b border-white/5">{match.b.credit > 0 ? currencyFormatter.format(match.b.credit) : '-'}</td>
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
            <tr onClick={() => toggleRowExpansion(rowId)} className={`cursor-pointer border-b border-rose-900/30 ${index % 2 === 0 ? 'bg-[#4a2c2c]' : 'bg-[#4a2c2c]/80'} hover:bg-rose-900/40`}>
                <td colSpan={colsA} className="p-3 font-semibold text-rose-100">
                    <div className="flex items-center gap-2">
                        <span>{isExpanded ? '▼' : '►'}</span>
                        <span>{sideA.length} آیتم (مجموع: {currencyFormatter.format(totalA)})</span>
                    </div>
                </td>
                <td className="w-px bg-rose-900/50"></td>
                <td colSpan={colsB} className="p-3 font-semibold text-rose-100">
                    <div className="flex items-center gap-2">
                        <span>{isExpanded ? '▼' : '►'}</span>
                        <span>{sideB.length} آیتم (مجموع: {currencyFormatter.format(totalB)})</span>
                    </div>
                </td>
            </tr>
            {isExpanded && (
                <tr className="bg-black/20">
                    <td colSpan={colsA} className="p-0 align-top">
                        <table className="w-full">
                            <tbody>
                                {sideA.map(t => <TransactionRow key={t.id} transaction={t} className="bg-white/5" showTracking={hasTrackingData}/>)}
                            </tbody>
                        </table>
                    </td>
                    <td className="w-px bg-rose-900/50"></td>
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
  
  const colCountA = hasTrackingData ? 5 : 4;
  const colCountB = hasTrackingData ? 6 : 5;
  const unmatchedColSpan = hasTrackingData ? 6 : 5;

  // Grouping Logic for Render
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
                  {/* Date Header */}
                  <tr className="bg-[#4a2c2c] sticky top-0 z-10 border-b border-rose-500/30 shadow-md">
                      <td colSpan={unmatchedColSpan} className="p-2 text-xs font-bold text-rose-200 text-center tracking-widest">
                          {date}
                      </td>
                  </tr>
                  
                  {/* Rows */}
                  {group.map((t, idx) => renderUnmatchedRow(t, idx))}

                  {/* Daily Subtotal */}
                  <tr className="bg-[#2d1b36] border-t border-rose-900/50 font-bold text-xs">
                      <td colSpan={hasTrackingData ? 4 : 3} className="p-2 text-rose-300 text-left pl-4">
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
      // Just render A and B side by side based on index
      const maxRows = Math.max(filteredUnmatched.length, filteredUnmatchedB.length);
      const rows = [];
      
      for(let i=0; i<maxRows; i++) {
          const tA = filteredUnmatched[i];
          const tB = filteredUnmatchedB[i];
          const rowClass = i % 2 === 0 ? 'bg-[#2d1b36]' : 'bg-[#3d1f2b]';

          rows.push(
              <tr key={i} className={rowClass}>
                  {/* Side A */}
                  <td className="p-3 text-sm text-slate-400 border-b border-white/5">{tA ? tA.row : ''}</td>
                  {hasTrackingData && <td className="p-3 text-sm text-slate-400 border-b border-white/5">{tA ? tA.tracking : ''}</td>}
                  <td className="p-3 text-sm text-slate-300 border-b border-white/5">{tA ? formatDate(tA.date) : ''}</td>
                  <td className="p-3 text-sm text-slate-200 border-b border-white/5 truncate max-w-[150px]" title={tA?.description}>{tA ? tA.description : ''}</td>
                  <td className="p-3 text-sm font-mono text-amber-400 border-b border-white/5">{tA && tA.debit > 0 ? currencyFormatter.format(tA.debit) : ''}</td>
                  <td className="p-3 text-sm font-mono text-sky-400 border-b border-white/5">{tA && tA.credit > 0 ? currencyFormatter.format(tA.credit) : ''}</td>
                  
                  {/* Divider */}
                  <td className="w-px bg-rose-900/50"></td>

                  {/* Side B */}
                  <td className="p-3 text-sm text-slate-400 border-b border-white/5">{tB ? tB.row : ''}</td>
                  {hasTrackingData && <td className="p-3 text-sm text-slate-400 border-b border-white/5">{tB ? tB.tracking : ''}</td>}
                  <td className="p-3 text-sm text-slate-300 border-b border-white/5">{tB ? formatDate(tB.date) : ''}</td>
                  <td className="p-3 text-sm text-slate-200 border-b border-white/5 truncate max-w-[150px]" title={tB?.description}>{tB ? tB.description : ''}</td>
                  <td className="p-3 text-sm font-mono text-amber-400 border-b border-white/5">{tB && tB.debit > 0 ? currencyFormatter.format(tB.debit) : ''}</td>
                  <td className="p-3 text-sm font-mono text-sky-400 border-b border-white/5">{tB && tB.credit > 0 ? currencyFormatter.format(tB.credit) : ''}</td>
              </tr>
          );
      }
      return rows;
  }

  const isMatchedOrMirror = !isUnmatched || isMirrorView;

  return (
    <div className="overflow-x-auto rounded-lg border border-rose-900/30">
      {tableName && <h3 className="text-lg font-semibold mb-4 text-rose-200 p-2">{tableName}</h3>}
      <table className="w-full text-right table-fixed border-collapse">
        <thead className="bg-[#4a2c2c] text-rose-100">
          {/* Header Row 1: File Names (Only for Matched/Mirror) */}
          {isMatchedOrMirror && (
              <tr>
                <th colSpan={colCountA} className="p-3 text-sm font-bold text-center border-b border-rose-800">{fileAName}</th>
                <th className="w-px bg-rose-900 border-b border-rose-800"></th>
                <th colSpan={colCountB} className="p-3 text-sm font-bold text-center border-b border-rose-800">{fileBName}</th>
              </tr>
          )}
          
          {/* Header Row 2: Columns */}
          <tr>
            {/* Side A / Single */}
            <th className="p-3 text-xs font-bold w-12">ردیف</th>
            {hasTrackingData && <th className="p-3 text-xs font-bold w-20">ردگیری</th>}
            <th className="p-3 text-xs font-bold w-24">تاریخ</th>
            <th className="p-3 text-xs font-bold">شرح</th>
            <th className="p-3 text-xs font-bold w-28">بدهکار</th>
            <th className="p-3 text-xs font-bold w-28">بستانکار</th>
            
            {/* Side B (if matched/mirror) */}
            {isMatchedOrMirror && (
                <>
                    <th className="w-px bg-rose-900"></th>
                    <th className="p-3 text-xs font-bold w-12">ردیف</th>
                    {hasTrackingData && <th className="p-3 text-xs font-bold w-20">ردگیری</th>}
                    <th className="p-3 text-xs font-bold w-24">تاریخ</th>
                    <th className="p-3 text-xs font-bold">شرح</th>
                    <th className="p-3 text-xs font-bold w-28">بدهکار</th>
                    <th className="p-3 text-xs font-bold w-28">بستانکار</th>
                </>
            )}
          </tr>

          {/* Header Row 3: Filters */}
          <tr className="bg-[#3d1f2b]">
             <th className="p-1"></th>
             {hasTrackingData && <th className="p-1">{renderFilterInput('track', 'فیلتر')}</th>}
             <th className="p-1">{renderFilterInput('date', 'فیلتر')}</th>
             <th className="p-1">{renderFilterInput('desc', 'جستجو...')}</th>
             <th className="p-1">{renderFilterInput('deb', 'مبلغ')}</th>
             <th className="p-1">{renderFilterInput('cred', 'مبلغ')}</th>

             {isMatchedOrMirror && (
                 <>
                    <th className="w-px bg-rose-900"></th>
                    <th className="p-1"></th>
                    {hasTrackingData && <th className="p-1">{renderFilterInput('b_track', 'فیلتر')}</th>}
                    <th className="p-1">{renderFilterInput('b_date', 'فیلتر')}</th>
                    <th className="p-1">{renderFilterInput('b_desc', 'جستجو...')}</th>
                    <th className="p-1">{renderFilterInput('b_deb', 'مبلغ')}</th>
                    <th className="p-1">{renderFilterInput('b_cred', 'مبلغ')}</th>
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

        {/* Dynamic Totals Footer */}
        <tfoot>
             <tr className="bg-[#4a2c2c] font-bold text-xs sticky bottom-0 border-t border-rose-500 shadow-[0_-5px_10px_rgba(0,0,0,0.3)]">
                <td colSpan={hasTrackingData ? 4 : 3} className="p-3 text-center text-rose-200">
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
                        <td className="w-px bg-rose-900"></td>
                        <td colSpan={hasTrackingData ? 4 : 3} className="p-3 text-center text-rose-200">
                            جمع کل (فیلتر شده)
                        </td>
                        <td className="p-3 font-mono text-amber-400 bg-black/20">
                            {currencyFormatter.format(isMirrorView ? totalsUnmatchedB.deb : totalsMatched.bDeb)}
                        </td>
                        <td className="p-3 font-mono text-sky-400 bg-black/20">
                            {currencyFormatter.format(isMirrorView ? totalsUnmatchedB.cred : totalsMatched.bCred)}
                        </td>
                    </>
                )}
             </tr>
        </tfoot>
      </table>
      
      {/* Empty State */}
      {((isUnmatched && filteredUnmatched.length === 0) || 
        (!isUnmatched && !isMirrorView && filteredMatched.length === 0) ||
        (isMirrorView && filteredUnmatched.length === 0 && filteredUnmatchedB?.length === 0)) && (
        <div className="text-center py-8 text-rose-300/50">
          <p>هیچ موردی با فیلترهای فعلی یافت نشد.</p>
        </div>
      )}
    </div>
  );
};
