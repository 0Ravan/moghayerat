
import React, { useState, useMemo } from 'react';
import type { Transaction, Match, AISuggestion } from '../types';
import { Spinner } from './Spinner';
import { WandIcon } from './Icons';
import { convertGregorianToJalali } from '../utils/dateConverter';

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

const TransactionRow: React.FC<{ transaction: Transaction, className?: string, showTracking?: boolean }> = ({ transaction, className, showTracking }) => (
    <tr className={className}>
        <td className="p-3 text-sm text-slate-400">{transaction.row}</td>
        {showTracking && <td className="p-3 text-sm text-slate-400">{transaction.tracking || ''}</td>}
        <td className="p-3 text-sm text-slate-300">{formatDate(transaction.date)}</td>
        <td className="p-3 text-sm text-slate-200">{transaction.description}</td>
        <td className="p-3 text-sm font-mono text-amber-400">{transaction.debit > 0 ? currencyFormatter.format(transaction.debit) : '-'}</td>
        <td className="p-3 text-sm font-mono text-sky-400">{transaction.credit > 0 ? currencyFormatter.format(transaction.credit) : '-'}</td>
    </tr>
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

  const renderUnmatchedRow = (transaction: Transaction, index: number) => {
    const suggestion = aiSuggestions[transaction.id];
    const isSuggestedMatch = Object.keys(aiSuggestions).some(key => aiSuggestions[key]?.targetId === transaction.id);
    const rowClass = isSuggestedMatch ? 'bg-cyan-900/50' : (index % 2 === 0 ? 'bg-slate-800' : 'bg-slate-800/50');
    
    return (
      <React.Fragment key={transaction.id}>
        <tr className={rowClass}>
          <td className="p-3 text-sm text-slate-400">{transaction.row}</td>
          {hasTrackingData && <td className="p-3 text-sm text-slate-400">{transaction.tracking || ''}</td>}
          <td className="p-3 text-sm text-slate-300">{formatDate(transaction.date)}</td>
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
          <td className="p-3 text-sm text-slate-300">{formatDate(match.a.date)}</td>
          <td className="p-3 text-sm text-slate-200">{match.a.description}</td>
          <td className="p-3 text-sm font-mono text-amber-400">{match.a.debit > 0 ? currencyFormatter.format(match.a.debit) : '-'}</td>
          <td className="p-3 text-sm font-mono text-sky-400">{match.a.credit > 0 ? currencyFormatter.format(match.a.credit) : '-'}</td>
          <td className="w-px bg-slate-600"></td>
          {hasTrackingData && <td className="p-3 text-sm text-slate-400">{match.b.tracking || ''}</td>}
          <td className="p-3 text-sm text-slate-300">{formatDate(match.b.date)}</td>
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
            <tr onClick={() => toggleRowExpansion(rowId)} className={`cursor-pointer border-b border-slate-700 ${index % 2 === 0 ? 'bg-slate-700' : 'bg-slate-700/50'} hover:bg-slate-600`}>
                <td colSpan={colsA} className="p-3 font-semibold">
                    <div className="flex items-center gap-2">
                        <span>{isExpanded ? '▼' : '►'}</span>
                        <span>{sideA.length} آیتم (مجموع: {currencyFormatter.format(totalA)})</span>
                    </div>
                </td>
                <td className="w-px bg-slate-600"></td>
                <td colSpan={colsB} className="p-3 font-semibold">
                    <div className="flex items-center gap-2">
                        <span>{isExpanded ? '▼' : '►'}</span>
                        <span>{sideB.length} آیتم (مجموع: {currencyFormatter.format(totalB)})</span>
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
  const unmatchedColSpan = hasTrackingData ? 7 : 6;

  // Grouping Logic for Render
  const renderGroupedUnmatched = () => {
      if (!unmatchedData) return null;

      // Group by date string (originalDate is usually consistent for display)
      const groups: Record<string, Transaction[]> = {};
      const dateKeys: string[] = [];

      unmatchedData.forEach(t => {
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
                  <tr className="bg-slate-900 sticky top-0 z-10 border-b border-cyan-500/30">
                      <td colSpan={unmatchedColSpan} className="p-2 text-xs font-bold text-cyan-400 text-center tracking-widest bg-slate-900 shadow-sm">
                          {date}
                      </td>
                  </tr>
                  
                  {/* Rows */}
                  {group.map((t, idx) => renderUnmatchedRow(t, idx))}

                  {/* Daily Subtotal */}
                  <tr className="bg-slate-800/80 border-t border-slate-700 font-bold text-xs">
                      <td colSpan={hasTrackingData ? 4 : 3} className="p-2 text-slate-400 text-left pl-4">
                          جمع روز {date}:
                      </td>
                      <td className="p-2 font-mono text-amber-400/90 bg-amber-900/10">
                          {currencyFormatter.format(totalDebit)}
                      </td>
                      <td className="p-2 font-mono text-sky-400/90 bg-sky-900/10">
                          {currencyFormatter.format(totalCredit)}
                      </td>
                      <td></td>
                  </tr>
              </React.Fragment>
          );
      });
  };

  return (
    <div className="overflow-x-auto">
      {tableName && <h3 className="text-lg font-semibold mb-4">{tableName}</h3>}
      <table className="w-full text-right table-fixed">
        <thead className="bg-slate-700/50">
          <tr>
            {isUnmatched ? (
              <>
                <th className="p-3 text-sm font-semibold text-slate-300 w-16">ردیف</th>
                {hasTrackingData && <th className="p-3 text-sm font-semibold text-slate-300 w-24">ردگیری</th>}
                <th className="p-3 text-sm font-semibold text-slate-300 w-32">تاریخ</th>
                <th className="p-3 text-sm font-semibold text-slate-300">شرح</th>
                <th className="p-3 text-sm font-semibold text-slate-300 w-32">بدهکار</th>
                <th className="p-3 text-sm font-semibold text-slate-300 w-32">بستانکار</th>
                <th className="p-3 text-sm font-semibold text-slate-300 text-center w-16">AI</th>
              </>
            ) : (
              <>
                <th colSpan={colCountA} className="p-3 text-sm font-semibold text-slate-300 text-center border-b border-slate-600">{fileAName}</th>
                <th className="w-px bg-slate-900 border-b border-slate-600"></th>
                <th colSpan={colCountB} className="p-3 text-sm font-semibold text-slate-300 text-center border-b border-slate-600">{fileBName}</th>
              </tr>
              <tr>
                {hasTrackingData && <th className="p-3 text-sm font-semibold text-slate-300 w-24">ردگیری</th>}
                <th className="p-3 text-sm font-semibold text-slate-300 w-32">تاریخ</th>
                <th className="p-3 text-sm font-semibold text-slate-300">شرح</th>
                <th className="p-3 text-sm font-semibold text-slate-300 w-32">بدهکار</th>
                <th className="p-3 text-sm font-semibold text-slate-300 w-32">بستانکار</th>
                <th className="w-px bg-slate-900"></th>
                {hasTrackingData && <th className="p-3 text-sm font-semibold text-slate-300 w-24">ردگیری</th>}
                <th className="p-3 text-sm font-semibold text-slate-300 w-32">تاریخ</th>
                <th className="p-3 text-sm font-semibold text-slate-300">شرح</th>
                <th className="p-3 text-sm font-semibold text-slate-300 w-32">بدهکار</th>
                <th className="p-3 text-sm font-semibold text-slate-300 w-32">بستانکار</th>
              </tr>
            )}
          </tr>
        </thead>
        <tbody>
          {isUnmatched ? (
              groupingMode === 'daily' ? renderGroupedUnmatched() : unmatchedData?.map(renderUnmatchedRow)
          ) : (
              matchedData?.map(renderMatchedRow)
          )}
        </tbody>
      </table>
      {((isUnmatched && unmatchedData?.length === 0) || (!isUnmatched && matchedData?.length === 0)) && (
        <div className="text-center py-8 text-slate-500">
          <p>هیچ موردی برای نمایش وجود ندارد.</p>
        </div>
      )}
    </div>
  );
};
