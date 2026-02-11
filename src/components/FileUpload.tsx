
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
}

// Advanced Number Normalizer
const parseAmount = (value: any): number => {
    if (value === undefined || value === null || value === '') return 0;
    if (typeof value === 'number') return value;
    
    let str = String(value).trim();
    
    // 1. Remove standard thousand separators and spaces
    str = str.replace(/[,٬\s]/g, '');
    
    // 2. Convert Persian/Arabic digits to English
    str = str.replace(/[۰-۹]/g, d => String.fromCharCode(d.charCodeAt(0) - 1728));
    str = str.replace(/[٠-٩]/g, d => String.fromCharCode(d.charCodeAt(0) - 1584));
    
    // 3. Handle accounting negative formats like (5000) -> -5000
    if (str.startsWith('(') && str.endsWith(')')) {
        str = '-' + str.slice(1, -1);
    }

    // 4. Remove any remaining non-numeric chars (except dot and minus)
    str = str.replace(/[^\d.-]/g, '');

    const num = parseFloat(str);
    return isNaN(num) ? 0 : num;
}

export const FileUpload: React.FC<FileUploadProps> = ({ id, title, onFileParsed, fileData }) => {
  const [error, setError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [step, setStep] = useState<'upload' | 'mapping'>('upload');
  const [pendingFile, setPendingFile] = useState<{ name: string; headers: string[]; rows: any[]; headerRowIndex: number } | null>(null);
  const [mapping, setMapping] = useState<{ [key: string]: string }>({
    date: '', description: '', debit: '', credit: ''
  });

  const handleFileChange = useCallback(async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setError(null);
    setIsProcessing(true);

    try {
      const data = await file.arrayBuffer();
      const workbook = XLSX.read(data, { type: 'array' });
      const worksheet = workbook.Sheets[workbook.SheetNames[0]];
      const rawData = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '' });

      if (rawData.length === 0) throw new Error("فایل اکسل خالی است.");

      let headerRowIndex = 0;
      for (let i = 0; i < Math.min(rawData.length, 20); i++) {
          if ((rawData[i] as any[]).length > 2) {
              headerRowIndex = i;
              break;
          }
      }

      const headers = (rawData[headerRowIndex] as any[]).map(h => String(h).trim()).filter(h => h !== '');
      const range = XLSX.utils.decode_range(worksheet['!ref']);
      range.s.r = headerRowIndex;
      const rows = XLSX.utils.sheet_to_json(worksheet, { range, raw: true, defval: '' });

      setPendingFile({ name: file.name, headers, rows, headerRowIndex });
      
      // Auto-detect headers for convenience
      const autoMapping: any = {};
      const keywords: any = {
          date: ['تاریخ', 'date', 'زمان'],
          description: ['شرح', 'description', 'tozih'],
          debit: ['بدهکار', 'debit', 'bed'],
          credit: ['بستانکار', 'credit', 'bes']
      };

      headers.forEach(h => {
          for (const key in keywords) {
              if (keywords[key].some((k: string) => h.toLowerCase().includes(k.toLowerCase()))) {
                  autoMapping[key] = h;
              }
          }
      });

      setMapping(prev => ({ ...prev, ...autoMapping }));
      setStep('mapping');
    } catch (err: any) {
      setError(`خطا: ${err.message}`);
    } finally {
      setIsProcessing(false);
    }
  }, []);

  const handleConfirmMapping = () => {
    if (!pendingFile) return;
    if (!mapping.date || (!mapping.debit && !mapping.credit)) {
        setError("لطفاً ستون‌های ضروری (تاریخ و مبالغ) را مشخص کنید.");
        return;
    }

    const transactions: Transaction[] = pendingFile.rows.map((row, index) => {
        // Normalize numbers here using the improved function
        const debit = parseAmount(row[mapping.debit]);
        const credit = parseAmount(row[mapping.credit]);
        const { date, formatted, month } = parseFlexibleDate(row[mapping.date]);
        
        return {
          id: `r${index}-${Date.now()}-${Math.random()}`,
          date,
          originalDate: formatted,
          monthIndex: month,
          description: mapping.description ? String(row[mapping.description] || '') : '',
          debit,
          credit,
          row: index + pendingFile.headerRowIndex + 2,
        };
    }).filter(t => t.debit > 0 || t.credit > 0);

    onFileParsed(pendingFile.name, transactions);
    setStep('upload');
  };

  return (
    <div className="glass-card rounded-3xl p-6 text-center transition-all hover:bg-white/5 group border border-white/5 hover:border-cyan-500/30 flex flex-col justify-center min-h-[250px]">
      <h2 className="text-lg font-bold text-white mb-4 flex items-center justify-center gap-2 opacity-80 group-hover:opacity-100 transition-opacity">
        <WandIcon className="w-5 h-5 text-cyan-400" />
        {title}
      </h2>

      {step === 'upload' ? (
        fileData ? (
            <div className="flex flex-col items-center justify-center py-4 animate-in zoom-in-90">
              <div className="p-3 bg-gradient-to-tr from-green-500/20 to-emerald-500/20 rounded-full mb-3 shadow-[0_0_15px_rgba(16,185,129,0.3)]">
                <CheckCircleIcon className="w-12 h-12 text-green-400"/>
              </div>
              <p className="font-bold text-white text-base truncate max-w-[200px]">{fileData.name}</p>
              <p className="text-xs text-slate-400 mt-1 bg-slate-800/50 px-3 py-1 rounded-full">{fileData.data.length} تراکنش</p>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-4 cursor-pointer">
              <label htmlFor={id} className="cursor-pointer w-full h-full flex flex-col items-center justify-center relative">
                <div className="p-4 bg-white/5 rounded-2xl mb-3 group-hover:bg-cyan-500/20 group-hover:scale-110 transition-all duration-300 shadow-[0_0_0_1px_rgba(255,255,255,0.1)] group-hover:shadow-[0_0_20px_rgba(6,182,212,0.4)]">
                    <UploadIcon className="w-10 h-10 text-slate-400 group-hover:text-cyan-300" />
                </div>
                <p className="text-slate-300 font-bold text-sm group-hover:text-white transition-colors">انتخاب فایل</p>
                <p className="text-[10px] text-slate-500 mt-1 uppercase tracking-widest">Excel / CSV</p>
                <input type="file" id={id} className="hidden" onChange={handleFileChange} accept=".xlsx, .xls, .csv" disabled={isProcessing} />
              </label>
              {isProcessing && <div className="absolute inset-0 bg-slate-900/90 backdrop-blur-sm rounded-3xl flex items-center justify-center"><p className="text-cyan-400 animate-pulse font-bold text-sm">تحلیل...</p></div>}
              {error && <p className="mt-4 text-red-400 text-xs bg-red-500/10 px-3 py-1.5 rounded-lg border border-red-500/20">{error}</p>}
            </div>
          )
      ) : (
        <div className="space-y-4 animate-in slide-in-from-top-4 text-right">
            <p className="text-xs text-center text-cyan-300 mb-2 bg-cyan-900/20 p-2 rounded border border-cyan-500/20">تطبیق ستون‌ها</p>
            
            {/* Grid Layout for Mapping Fields to Save Vertical Space */}
            <div className="grid grid-cols-2 gap-3" dir="rtl">
                {[
                    { key: 'date', label: 'تاریخ' },
                    { key: 'description', label: 'شرح' },
                    { key: 'debit', label: 'بدهکار' },
                    { key: 'credit', label: 'بستانکار' }
                ].map(field => (
                    <div key={field.key} className="flex flex-col gap-1">
                        <label className="text-[9px] font-bold text-slate-400">{field.label}</label>
                        <select 
                            value={mapping[field.key]} 
                            onChange={(e) => setMapping({...mapping, [field.key]: e.target.value})}
                            className="w-full bg-slate-900/60 border border-white/10 rounded-lg px-2 py-1.5 text-xs text-white focus:ring-1 focus:ring-cyan-500 outline-none hover:bg-slate-800"
                        >
                            <option value="">انتخاب...</option>
                            {pendingFile?.headers.map(h => <option key={h} value={h}>{h}</option>)}
                        </select>
                    </div>
                ))}
            </div>

            <div className="pt-2 flex gap-2">
                <button 
                    onClick={handleConfirmMapping}
                    className="flex-1 bg-cyan-600 hover:bg-cyan-500 text-white font-bold py-2 rounded-lg text-xs transition-all shadow-[0_0_10px_rgba(6,182,212,0.3)]"
                >
                    تایید
                </button>
                <button 
                    onClick={() => setStep('upload')}
                    className="px-3 bg-white/10 hover:bg-white/20 text-slate-300 font-medium rounded-lg text-xs transition-all"
                >
                    لغو
                </button>
            </div>
        </div>
      )}
    </div>
  );
};
