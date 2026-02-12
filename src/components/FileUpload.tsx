
import React, { useState, useCallback } from 'react';
import type { Transaction } from '../types';
import { UploadIcon, CheckCircleIcon, WandIcon } from './Icons';
import { parseFlexibleDate } from '../utils/dateConverter';

declare var XLSX: any;

interface FileUploadProps {
  id: string;
  title: string;
  onFileParsed: (name: string, data: Transaction[]) => void;
  fileData: { name: string; data: Transaction[] } | null;
  onClear?: () => void;
}

// Helper to clean header names
const cleanHeader = (h: any) => String(h || '').trim();

/**
 * Strict String Converter
 * Ensures values like "00123" remain "00123" and don't become "123".
 * Converts numbers to string representation.
 */
const safeString = (value: any): string => {
    if (value === null || value === undefined) return '';
    if (typeof value === 'object') {
        // Handle dates or objects that might sneak in
        return JSON.stringify(value);
    }
    return String(value).trim();
}

/**
 * Strict Number Parser for Financial Columns
 * Removes currency symbols, commas, spaces, and converts Persian digits.
 */
const parseAmount = (value: any): number => {
    if (value === undefined || value === null || value === '') return 0;
    
    // If it's already a number, return it (handling NaN)
    if (typeof value === 'number') {
        return isNaN(value) ? 0 : value;
    }
    
    let str = String(value).trim();
    
    // Quick check for dashes which often mean 0
    if (str === '-' || str === '−') return 0;

    // 1. Convert Persian/Arabic digits to English
    str = str.replace(/[۰-۹]/g, d => String.fromCharCode(d.charCodeAt(0) - 1728));
    str = str.replace(/[٠-٩]/g, d => String.fromCharCode(d.charCodeAt(0) - 1584));
    
    // 2. Remove invisible characters & standard separators
    // Remove: Commas, Spaces, Non-breaking spaces, Arabic thousands separator
    str = str.replace(/[,\s\u200B-\u200D\uFEFF٬]/g, ''); 
    
    // 3. Handle accounting negative formats like (5000) -> -5000
    if (str.startsWith('(') && str.endsWith(')')) {
        str = '-' + str.slice(1, -1);
    }

    // 4. Remove any remaining non-numeric chars (allow dot . and minus -)
    // This strips currency names like "Rials", "USD", etc.
    str = str.replace(/[^0-9.-]/g, '');

    const num = parseFloat(str);
    return isNaN(num) ? 0 : num;
}

interface ColumnOption {
    label: string;
    index: number;
}

export const FileUpload: React.FC<FileUploadProps> = ({ id, title, onFileParsed, fileData, onClear }) => {
  const [error, setError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [step, setStep] = useState<'upload' | 'mapping'>('upload');
  
  const [pendingFile, setPendingFile] = useState<{ 
      name: string; 
      rawData: any[][]; 
      headerRowIndex: number; 
      columns: ColumnOption[] 
  } | null>(null);

  const [mapping, setMapping] = useState<{ date: string; description: string; debit: string; credit: string; tracking: string }>({
    date: '', description: '', debit: '', credit: '', tracking: ''
  });

  const handleFileChange = useCallback(async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setError(null);
    setIsProcessing(true);

    try {
      const data = await file.arrayBuffer();
      const workbook = XLSX.read(data, { type: 'array', cellDates: false }); // Ensure we read raw values first
      const worksheet = workbook.Sheets[workbook.SheetNames[0]];
      
      const rawData: any[][] = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '' });

      if (rawData.length === 0) throw new Error("فایل اکسل خالی است.");

      let headerRowIndex = 0;
      let foundHeader = false;
      
      for (let i = 0; i < Math.min(rawData.length, 30); i++) {
          const row = rawData[i];
          const nonEmptyCells = row.filter(cell => cell !== undefined && cell !== null && String(cell).trim() !== '').length;
          if (nonEmptyCells >= 3) {
              headerRowIndex = i;
              foundHeader = true;
              break;
          }
      }

      if (!foundHeader) headerRowIndex = 0;

      const headerRow = rawData[headerRowIndex] || [];
      const columns: ColumnOption[] = headerRow.map((h: any, idx: number) => ({
          label: cleanHeader(h) || `ستون ${idx + 1}`,
          index: idx
      }));

      setPendingFile({ name: file.name, rawData, headerRowIndex, columns });
      
      const newMapping: any = { date: '', description: '', debit: '', credit: '', tracking: '' };
      const keywords: any = {
          date: ['تاریخ', 'date', 'زمان', 'time'],
          description: ['شرح', 'description', 'desc', 'tozih', 'babat', 'sharh'],
          debit: ['بدهکار', 'debit', 'bed', 'withdrawal'],
          credit: ['بستانکار', 'credit', 'bes', 'deposit'],
          tracking: ['ردگیری', 'رهگیری', 'tracking', 'trace', 'sanad', 'doc', 'شماره', 'ref']
      };

      const findColIndex = (keyList: string[]) => {
          for (const key of keyList) {
              const found = columns.find(c => c.label.toLowerCase().includes(key));
              if (found) return String(found.index);
          }
          return '';
      };

      Object.keys(keywords).forEach(field => {
          newMapping[field] = findColIndex(keywords[field]);
      });

      setMapping(newMapping);
      setStep('mapping');
    } catch (err: any) {
      console.error(err);
      setError(`خطا: ${err.message}`);
    } finally {
      setIsProcessing(false);
      event.target.value = '';
    }
  }, []);

  const handleConfirmMapping = () => {
    if (!pendingFile) return;
    
    if (!mapping.date) {
        setError("انتخاب ستون تاریخ الزامی است.");
        return;
    }
    if (!mapping.debit && !mapping.credit) {
         setError("حداقل یکی از ستون‌های مبلغ (بدهکار یا بستانکار) باید انتخاب شود.");
         return;
    }

    const idxDate = parseInt(mapping.date);
    const idxDesc = parseInt(mapping.description);
    const idxDeb = parseInt(mapping.debit);
    const idxCred = parseInt(mapping.credit);
    const idxTrack = mapping.tracking ? parseInt(mapping.tracking) : -1;

    const dataRows = pendingFile.rawData.slice(pendingFile.headerRowIndex + 1);

    const transactions: Transaction[] = dataRows.map((row, index): Transaction | null => {
        // FORCE NUMBER: Debit and Credit
        const debitVal = !isNaN(idxDeb) ? parseAmount(row[idxDeb]) : 0;
        const creditVal = !isNaN(idxCred) ? parseAmount(row[idxCred]) : 0;
        
        if (debitVal === 0 && creditVal === 0) return null;

        // DATE PARSING
        const dateRaw = !isNaN(idxDate) ? row[idxDate] : '';
        const { date, formatted, month } = parseFlexibleDate(dateRaw);
        
        // FORCE TEXT: Description and Tracking
        // We use safeString to preserve things like leading zeros in IDs
        const desc = !isNaN(idxDesc) ? safeString(row[idxDesc]) : '';
        const tracking = idxTrack !== -1 ? safeString(row[idxTrack]) : undefined;

        return {
          id: `r${index}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
          date,
          originalDate: formatted,
          monthIndex: month,
          description: desc,
          debit: debitVal,
          credit: creditVal,
          row: index + pendingFile.headerRowIndex + 2,
          tracking
        };
    }).filter((t): t is Transaction => t !== null);

    if (transactions.length === 0) {
        setError("هیچ تراکنش معتبری یافت نشد. لطفاً ستون‌ها را بررسی کنید.");
        return;
    }

    onFileParsed(pendingFile.name, transactions);
    setStep('upload');
    setPendingFile(null);
  };

  return (
    <div className="glass-card rounded-3xl p-6 text-center transition-all hover:bg-white/5 group border border-white/5 hover:border-rose-500/30 flex flex-col justify-center min-h-[280px]">
      <h2 className="text-lg font-bold text-white mb-4 flex items-center justify-center gap-2 opacity-80 group-hover:opacity-100 transition-opacity">
        <WandIcon className="w-5 h-5 text-rose-400" />
        {title}
      </h2>

      {step === 'upload' ? (
        fileData ? (
            <div className="flex flex-col items-center justify-center py-4 animate-in zoom-in-90 relative">
              {onClear && (
                <button 
                  onClick={onClear}
                  className="absolute top-0 right-0 p-1 text-stone-500 hover:text-red-400 transition-colors"
                  title="حذف فایل"
                >
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                </button>
              )}
              <div className="p-3 bg-gradient-to-tr from-green-500/20 to-emerald-500/20 rounded-full mb-3 shadow-[0_0_15px_rgba(16,185,129,0.3)]">
                <CheckCircleIcon className="w-12 h-12 text-green-400"/>
              </div>
              <p className="font-bold text-white text-base truncate max-w-[200px]" dir="ltr">{fileData.name}</p>
              <p className="text-xs text-stone-400 mt-1 bg-stone-800/50 px-3 py-1 rounded-full">{fileData.data.length} تراکنش</p>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-4 cursor-pointer">
              <label htmlFor={id} className="cursor-pointer w-full h-full flex flex-col items-center justify-center relative z-10">
                <div className="p-4 bg-white/5 rounded-2xl mb-3 group-hover:bg-rose-500/20 group-hover:scale-110 transition-all duration-300 shadow-[0_0_0_1px_rgba(255,255,255,0.1)] group-hover:shadow-[0_0_20px_rgba(244,63,94,0.4)]">
                    <UploadIcon className="w-10 h-10 text-stone-400 group-hover:text-rose-300" />
                </div>
                <p className="text-stone-300 font-bold text-sm group-hover:text-white transition-colors">انتخاب فایل اکسل</p>
                <p className="text-[10px] text-stone-500 mt-1 uppercase tracking-widest">Excel (XLSX, XLS)</p>
                <input type="file" id={id} className="hidden" onChange={handleFileChange} accept=".xlsx, .xls, .csv" disabled={isProcessing} />
              </label>
              {isProcessing && <div className="absolute inset-0 bg-[#190F0F]/90 backdrop-blur-sm rounded-3xl flex items-center justify-center z-20"><p className="text-rose-400 animate-pulse font-bold text-sm">در حال تحلیل ساختار فایل...</p></div>}
              {error && <div className="mt-4 p-2 bg-red-500/10 border border-red-500/20 rounded-lg animate-in slide-in-from-top-2"><p className="text-red-400 text-xs">{error}</p></div>}
            </div>
          )
      ) : (
        <div className="space-y-4 animate-in slide-in-from-top-4 text-right">
            <div className="flex justify-between items-center mb-2 bg-rose-900/20 p-2 rounded border border-rose-500/20">
                <p className="text-xs text-rose-300">تطبیق ستون‌ها</p>
                <span className="text-[9px] text-stone-400 font-mono">Row: {pendingFile?.headerRowIndex! + 1}</span>
            </div>
            
            {/* Grid Layout */}
            <div className="grid grid-cols-2 gap-x-4 gap-y-3" dir="rtl">
                {[
                    { key: 'date', label: 'تاریخ (الزامی)' },
                    { key: 'description', label: 'شرح' },
                    { key: 'debit', label: 'بدهکار' },
                    { key: 'credit', label: 'بستانکار' },
                    { key: 'tracking', label: 'کد رهگیری (اختیاری)' }
                ].map(field => (
                    <div key={field.key} className={`flex flex-col gap-1 ${field.key === 'tracking' ? 'col-span-2' : ''}`}>
                        <label className={`text-[10px] font-bold ${field.key === 'date' ? 'text-white' : 'text-stone-400'}`}>{field.label}</label>
                        <select 
                            value={(mapping as any)[field.key]} 
                            onChange={(e) => setMapping({...mapping, [field.key]: e.target.value})}
                            className={`w-full bg-[#0a0505]/60 border rounded-lg px-2 py-1.5 text-xs text-white focus:ring-1 focus:ring-rose-500 outline-none hover:bg-stone-800 ${field.key === 'date' && !(mapping as any)[field.key] ? 'border-red-500/50' : 'border-white/10'}`}
                        >
                            <option value="">-- انتخاب --</option>
                            {pendingFile?.columns.map(col => (
                                <option key={col.index} value={col.index}>{col.label}</option>
                            ))}
                        </select>
                    </div>
                ))}
            </div>

            <div className="pt-3 flex gap-2">
                <button 
                    onClick={handleConfirmMapping}
                    className="flex-1 bg-gradient-to-r from-rose-600 to-rose-500 hover:from-rose-500 hover:to-rose-400 text-white font-bold py-2 rounded-lg text-xs transition-all shadow-[0_0_15px_rgba(244,63,94,0.3)]"
                >
                    تایید و پردازش
                </button>
                <button 
                    onClick={() => { setStep('upload'); setPendingFile(null); setError(null); }}
                    className="px-4 bg-white/5 hover:bg-white/10 text-stone-300 font-medium rounded-lg text-xs transition-all border border-white/5"
                >
                    لغو
                </button>
            </div>
            {error && <p className="text-red-400 text-xs text-center mt-2 font-bold">{error}</p>}
        </div>
      )}
    </div>
  );
};
