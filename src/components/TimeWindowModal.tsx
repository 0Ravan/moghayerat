
import React, { useState, useMemo } from 'react';
import type { Transaction } from '../types';
import { convertGregorianToJalali } from '../utils/dateConverter';

interface TimeWindowModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetTransaction: Transaction;
  candidates: Transaction[]; // The ENTIRE list from the other side
  targetSideName: string; // Name of the file containing the target
  candidateSideName: string; // Name of the file being searched
  onToggleExclude: (id: string) => void;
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
        return `${jy}/${mm}/${dd}`;
    } catch (e) {
        return '-';
    }
};

export const TimeWindowModal: React.FC<TimeWindowModalProps> = ({
    isOpen,
    onClose,
    targetTransaction,
    candidates,
    targetSideName,
    candidateSideName,
    onToggleExclude
}) => {
    const [toleranceDays, setToleranceDays] = useState<number>(3);

    if (!isOpen) return null;

    // Filter Logic: Date ONLY (Amount is ignored to find typos)
    const filteredList = useMemo(() => {
        if (!targetTransaction || !candidates) return [];
        
        const targetTime = targetTransaction.date.getTime();
        const dayMs = 24 * 60 * 60 * 1000;
        const minTime = targetTime - (toleranceDays * dayMs);
        const maxTime = targetTime + (toleranceDays * dayMs);

        return candidates.filter(c => {
            const cTime = c.date.getTime();
            return cTime >= minTime && cTime <= maxTime;
        }).sort((a, b) => a.date.getTime() - b.date.getTime()); // Sort by Date
    }, [targetTransaction, candidates, toleranceDays]);

    // Helper to detect close amounts (Smart Highlighting)
    const isCloseAmount = (cand: Transaction) => {
        const targetAmt = targetTransaction.debit || targetTransaction.credit;
        const candAmt = cand.debit || cand.credit;
        const diff = Math.abs(targetAmt - candAmt);
        return diff < 1000; // Tolerance of 1000 Rials/Tomans for highlighting
    };

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="bg-[#0f172a] border border-slate-600 w-full max-w-4xl rounded-2xl shadow-2xl flex flex-col max-h-[90vh] overflow-hidden" dir="rtl">
                
                {/* Header Section: Target Transaction Card */}
                <div className="bg-slate-800 p-4 border-b border-slate-700 shadow-md z-10">
                    <div className="flex justify-between items-start mb-4">
                        <div>
                            <h2 className="text-lg font-bold text-white flex items-center gap-2">
                                <span className="text-cyan-400">🔍</span>
                                بررسی جامع زمانی
                            </h2>
                            <p className="text-xs text-slate-400 mt-1">جستجوی خطای احتمالی در {candidateSideName}</p>
                        </div>
                        <button onClick={onClose} className="text-slate-400 hover:text-white transition-colors bg-slate-700/50 hover:bg-slate-700 rounded-full p-2">
                            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                            </svg>
                        </button>
                    </div>

                    {/* Target Card */}
                    <div className="bg-gradient-to-r from-slate-700 to-slate-800 rounded-xl p-3 border border-slate-600 flex flex-wrap gap-4 items-center justify-between relative overflow-hidden group">
                        <div className="absolute left-0 top-0 bottom-0 w-1 bg-cyan-500"></div>
                        
                        <div className="flex flex-col">
                            <span className="text-[10px] text-slate-400 mb-1">تاریخ هدف:</span>
                            <span className="text-lg font-bold text-white font-mono">{formatDate(targetTransaction.date)}</span>
                        </div>

                        <div className="flex flex-col flex-1 min-w-[200px]">
                            <span className="text-[10px] text-slate-400 mb-1">شرح تراکنش (در {targetSideName}):</span>
                            <span className="text-sm text-slate-200 truncate" title={targetTransaction.description}>{targetTransaction.description}</span>
                        </div>

                        <div className="flex flex-col items-end">
                            <span className="text-[10px] text-slate-400 mb-1">مبلغ هدف:</span>
                            <span className={`text-xl font-bold font-mono tracking-wider ${targetTransaction.debit > 0 ? 'text-amber-400' : 'text-sky-400'}`}>
                                {currencyFormatter.format(targetTransaction.debit || targetTransaction.credit)}
                            </span>
                        </div>
                    </div>

                    {/* Tolerance Control */}
                    <div className="mt-4 flex items-center gap-3 bg-slate-900/50 p-2 rounded-lg border border-slate-700 w-fit">
                        <span className="text-xs text-slate-300 font-bold">بازه جستجو:</span>
                        <div className="flex items-center gap-2">
                            <button onClick={() => setToleranceDays(Math.max(0, toleranceDays - 1))} className="w-6 h-6 flex items-center justify-center bg-slate-700 hover:bg-slate-600 rounded text-white">-</button>
                            <span className="text-sm font-mono text-cyan-400 w-6 text-center">{toleranceDays}</span>
                            <button onClick={() => setToleranceDays(toleranceDays + 1)} className="w-6 h-6 flex items-center justify-center bg-slate-700 hover:bg-slate-600 rounded text-white">+</button>
                        </div>
                        <span className="text-xs text-slate-400">روز قبل و بعد (۰ = همان روز)</span>
                    </div>
                </div>

                {/* Body Section: The List */}
                <div className="flex-1 overflow-auto bg-slate-900 p-0 relative">
                    <table className="w-full text-right border-collapse">
                        <thead className="bg-slate-800 text-slate-300 sticky top-0 shadow-lg z-10 text-xs">
                            <tr>
                                <th className="p-3 text-center border-b border-slate-700 w-10">حذف</th>
                                <th className="p-3 text-center border-b border-slate-700 w-24">تاریخ</th>
                                <th className="p-3 text-right border-b border-slate-700">شرح در {candidateSideName}</th>
                                <th className="p-3 text-center border-b border-slate-700 w-32 text-amber-400">بدهکار</th>
                                <th className="p-3 text-center border-b border-slate-700 w-32 text-sky-400">بستانکار</th>
                            </tr>
                        </thead>
                        <tbody className="text-sm">
                            {filteredList.length > 0 ? (
                                filteredList.map((t, idx) => {
                                    const match = isCloseAmount(t);
                                    return (
                                        <tr 
                                            key={t.id} 
                                            className={`border-b border-slate-800/50 transition-all duration-200 ${
                                                t.isExcluded ? 'opacity-40 bg-slate-950 grayscale' : (
                                                    match 
                                                        ? 'bg-yellow-500/20 hover:bg-yellow-500/30' 
                                                        : 'hover:bg-slate-800'
                                                )
                                            }`}
                                        >
                                            <td className="p-3 text-center border-l border-slate-800">
                                                <input 
                                                    type="checkbox" 
                                                    checked={t.isExcluded || false} 
                                                    onChange={() => onToggleExclude(t.id)}
                                                    className="w-4 h-4 rounded border-slate-500 bg-slate-900 text-rose-500 focus:ring-offset-slate-900 cursor-pointer accent-rose-500"
                                                    title={t.isExcluded ? "بازگرداندن به محاسبات" : "خروج از محاسبات"}
                                                />
                                            </td>
                                            <td className={`p-3 text-center text-slate-300 font-mono whitespace-nowrap border-l border-slate-800 ${t.isExcluded ? 'line-through' : ''}`}>
                                                {formatDate(t.date)}
                                            </td>
                                            <td className={`p-3 text-slate-200 border-l border-slate-800 relative ${t.isExcluded ? 'line-through' : ''}`}>
                                                <div className="flex items-center justify-between gap-2">
                                                    <span className="truncate max-w-[300px]" title={t.description}>{t.description}</span>
                                                    {match && !t.isExcluded && (
                                                        <span className="flex items-center gap-1 bg-yellow-500 text-black text-[10px] font-bold px-2 py-0.5 rounded-full shadow-lg shadow-yellow-500/20 animate-pulse whitespace-nowrap">
                                                            🎯 تطبیق مبلغ
                                                        </span>
                                                    )}
                                                </div>
                                            </td>
                                            <td className={`p-3 text-center font-mono font-bold border-l border-slate-800 ${t.isExcluded ? 'line-through text-slate-500' : (match && t.debit > 0 ? 'text-yellow-400' : 'text-amber-400/70')}`}>
                                                {t.debit > 0 ? currencyFormatter.format(t.debit) : '-'}
                                            </td>
                                            <td className={`p-3 text-center font-mono font-bold ${t.isExcluded ? 'line-through text-slate-500' : (match && t.credit > 0 ? 'text-yellow-400' : 'text-sky-400/70')}`}>
                                                {t.credit > 0 ? currencyFormatter.format(t.credit) : '-'}
                                            </td>
                                        </tr>
                                    );
                                })
                            ) : (
                                <tr>
                                    <td colSpan={5} className="p-10 text-center text-slate-500">
                                        <p className="text-lg font-bold mb-2">تراکنشی یافت نشد</p>
                                        <p className="text-xs">بازه جستجو را افزایش دهید</p>
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
                
                {/* Footer Status */}
                <div className="bg-slate-800 p-2 border-t border-slate-700 flex justify-between items-center text-[10px] text-slate-400 px-4">
                    <span>تعداد یافته‌ها: {filteredList.length}</span>
                    <div className="flex gap-4">
                        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-yellow-500"></span>تطابق مبلغ</span>
                        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-slate-500 opacity-50"></span>خارج از محاسبات</span>
                    </div>
                </div>
            </div>
        </div>
    );
};
