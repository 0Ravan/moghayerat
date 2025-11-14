
import React, { useState } from 'react';
import type { Transaction, MatchedTransactionPair, AISuggestion } from '../types';
import { Spinner } from './Spinner';
import { WandIcon } from './Icons';
import { convertGregorianToJalali } from '../utils/dateConverter';

interface TransactionTableProps {
  matchedData?: MatchedTransactionPair[];
  unmatchedData?: Transaction[];
  isUnmatched?: boolean;
  tableName?: string;
  fileAName?: string;
  fileBName?: string;
  potentialMatches?: Transaction[];
  getAiSuggestion?: (target: Transaction, candidates: Transaction[]) => Promise<AISuggestion>;
}

const currencyFormatter = new Intl.NumberFormat('fa-IR');

const formatDate = (date: Date): string => {
    if (!date || isNaN(date.getTime())) {
        return 'نامعتبر';
    }
    try {
        // Use UTC methods to read date parts to avoid timezone offset issues from the browser.
        const gy = date.getUTCFullYear();
        const gm = date.getUTCMonth() + 1; // getUTCMonth() is 0-indexed
        const gd = date.getUTCDate();
        
        const { jy, jm, jd } = convertGregorianToJalali(gy, gm, gd);

        const formattedMonth = jm < 10 ? '0' + jm : jm;
        const formattedDay = jd < 10 ? '0' + jd : jd;

        return `${jy}/${formattedMonth}/${formattedDay}`;
    } catch (e) {
        console.error("Error formatting date to Jalali:", date, e);
        // Fallback to default browser formatting if conversion fails
        return date.toLocaleDateString('fa-IR');
    }
};

export const TransactionTable: React.FC<TransactionTableProps> = ({
  matchedData,
  unmatchedData,
  isUnmatched = false,
  tableName,
  fileAName,
  fileBName,
  potentialMatches,
  getAiSuggestion
}) => {
  const [loadingAi, setLoadingAi] = useState<string | null>(null);
  const [aiSuggestions, setAiSuggestions] = useState<{ [key: string]: (AISuggestion & { targetId: string }) | undefined }>({});

  const handleAiSuggest = async (targetTransaction: Transaction) => {
    if (!potentialMatches || !getAiSuggestion) return;
    setLoadingAi(targetTransaction.id);
    setAiSuggestions(prev => ({ ...prev, [targetTransaction.id]: undefined })); // Clear previous suggestion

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
            <td colSpan={6} className="p-3">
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
  
  return (
    <div className="overflow-x-auto">
      {tableName && <h3 className="text-lg font-semibold mb-4">{tableName}</h3>}
      <table className="w-full text-right">
        <thead className="bg-slate-700/50">
          <tr>
            {isUnmatched ? (
              <>
                <th className="p-3 text-sm font-semibold text-slate-300">ردیف</th>
                <th className="p-3 text-sm font-semibold text-slate-300">تاریخ</th>
                <th className="p-3 text-sm font-semibold text-slate-300">شرح</th>
                <th className="p-3 text-sm font-semibold text-slate-300">بدهکار</th>
                <th className="p-3 text-sm font-semibold text-slate-300">بستانکار</th>
                <th className="p-3 text-sm font-semibold text-slate-300 text-center">AI</th>
              </>
            ) : (
              <>
                <th colSpan={4} className="p-3 text-sm font-semibold text-slate-300 text-center border-b border-slate-600">{fileAName}</th>
                <th colSpan={4} className="p-3 text-sm font-semibold text-slate-300 text-center border-b border-slate-600">{fileBName}</th>
              </tr>
              <tr>
                <th className="p-3 text-sm font-semibold text-slate-300">تاریخ</th>
                <th className="p-3 text-sm font-semibold text-slate-300">شرح</th>
                <th className="p-3 text-sm font-semibold text-slate-300">بدهکار</th>
                <th className="p-3 text-sm font-semibold text-slate-300">بستانکار</th>
                <th className="p-3 text-sm font-semibold text-slate-300">تاریخ</th>
                <th className="p-3 text-sm font-semibold text-slate-300">شرح</th>
                <th className="p-3 text-sm font-semibold text-slate-300">بدهکار</th>
                <th className="p-3 text-sm font-semibold text-slate-300">بستانکار</th>
              </tr>
            )}
          </tr>
        </thead>
        <tbody>
          {isUnmatched && unmatchedData?.map(renderUnmatchedRow)}
          {!isUnmatched && matchedData?.map(({ a, b }, index) => (
            <tr key={a.id + b.id} className={index % 2 === 0 ? 'bg-slate-800' : 'bg-slate-800/50'}>
              <td className="p-3 text-sm text-slate-300">{formatDate(a.date)}</td>
              <td className="p-3 text-sm text-slate-200">{a.description}</td>
              <td className="p-3 text-sm font-mono text-amber-400">{a.debit > 0 ? currencyFormatter.format(a.debit) : '-'}</td>
              <td className="p-3 text-sm font-mono text-sky-400">{a.credit > 0 ? currencyFormatter.format(a.credit) : '-'}</td>
              <td className="p-3 text-sm text-slate-300">{formatDate(b.date)}</td>
              <td className="p-3 text-sm text-slate-200">{b.description}</td>
              <td className="p-3 text-sm font-mono text-amber-400">{b.debit > 0 ? currencyFormatter.format(b.debit) : '-'}</td>
              <td className="p-3 text-sm font-mono text-sky-400">{b.credit > 0 ? currencyFormatter.format(b.credit) : '-'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {(unmatchedData?.length === 0 || matchedData?.length === 0) && (
        <div className="text-center py-8 text-slate-500">
          <p>هیچ موردی برای نمایش وجود ندارد.</p>
        </div>
      )}
    </div>
  );
};
