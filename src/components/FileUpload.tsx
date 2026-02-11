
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

const parseAmount = (value: any): number => {
    if (value === undefined || value === null || value === '') return 0;
    if (typeof value === 'number') return value;
    let str = String(value).trim().replace(/[,٬\s]/g, '');
    str = str.replace(/[۰-۹]/g, d => String.fromCharCode(d.charCodeAt(0) - 1728));
    str = str.replace(/[٠-٩]/g, d => String.fromCharCode(d.charCodeAt(0) - 1584));
    if (str.startsWith('(') && str.endsWith(')')) str = '-' + str.slice(1, -1);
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
    <div className="glass-card rounded-3xl p-8 text-center transition-all hover:border-cyan-500/50">
      <h2 className="text-xl font-bold text-white mb-6 flex items-center justify-center gap-3">
        <WandIcon className="w-6 h-6 text-cyan-400" />
        {title}
      </h2>

      {step === 'upload' ? (
        fileData ? (
            <div className="flex flex-col items-center justify-center h-48 animate-in zoom-in-90">
              <div className="p-4 bg-green-500/10 rounded-2xl mb-4">
                <CheckCircleIcon className="w-16 h-16 text-green-400"/>
              </div>
              <p className="font-black text-white text-lg">{fileData.name}</p>
              <p className="text-sm text-slate-400 mt-1">{fileData.data.length} تراکنش با موفقیت تحلیل شد</p>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center h-48 group cursor-pointer">
              <label htmlFor={id} className="cursor-pointer w-full h-full flex flex-col items-center justify-center relative">
                <div className="p-5 bg-white/5 rounded-3xl mb-4 group-hover:bg-cyan-500/20 group-hover:scale-110 transition-all duration-300">
                    <UploadIcon className="w-12 h-12 text-slate-400 group-hover:text-cyan-400" />
                </div>
                <p className="text-slate-300 font-bold group-hover:text-white transition-colors">انتخاب فایل اکسل</p>
                <p className="text-[10px] text-slate-500 mt-2 uppercase tracking-widest">XLSX, CSV</p>
                <input type="file" id={id} className="hidden" onChange={handleFileChange} accept=".xlsx, .xls, .csv" disabled={isProcessing} />
              </label>
              {isProcessing && <div className="absolute inset-0 bg-slate-900/80 backdrop-blur-sm rounded-3xl flex items-center justify-center"><p className="text-cyan-400 animate-pulse font-bold">در حال خواندن فایل...</p></div>}
              {error && <p className="mt-4 text-red-400 text-xs bg-red-500/10 px-4 py-2 rounded-lg">{error}</p>}
            </div>
          )
      ) : (
        <div className="space-y-4 animate-in slide-in-from-top-4">
            <p className="text-sm text-slate-400 mb-4 bg-blue-500/10 p-2 rounded-lg border border-blue-500/20">لطفاً ستون‌های فایل اکسل را با فیلدهای برنامه تطبیق دهید:</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-right" dir="rtl">
                {[
                    { key: 'date', label: 'ستون تاریخ (الزامی)' },
                    { key: 'description', label: 'ستون شرح (اختیاری)' },
                    { key: 'debit', label: 'ستون بدهکار' },
                    { key: 'credit', label: 'ستون بستانکار' }
                ].map(field => (
                    <div key={field.key} className="space-y-1">
                        <label className="text-xs font-bold text-cyan-300 mr-2">{field.label}</label>
                        <select 
                            value={mapping[field.key]} 
                            onChange={(e) => setMapping({...mapping, [field.key]: e.target.value})}
                            className="w-full bg-slate-900/80 border border-white/20 rounded-xl px-3 py-3 text-sm text-white focus:ring-2 focus:ring-cyan-500 outline-none appearance-none transition-all hover:bg-slate-800"
                        >
                            <option value="">-- انتخاب کنید --</option>
                            {pendingFile?.headers.map(h => <option key={h} value={h}>{h}</option>)}
                        </select>
                    </div>
                ))}
            </div>
            <div className="pt-6 flex gap-3">
                <button 
                    onClick={handleConfirmMapping}
                    className="flex-1 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-bold py-3 rounded-xl transition-all shadow-lg shadow-cyan-500/20 active:scale-95"
                >
                    تایید و پردازش
                </button>
                <button 
                    onClick={() => setStep('upload')}
                    className="px-6 bg-slate-700 hover:bg-slate-600 text-slate-300 font-medium rounded-xl transition-all"
                >
                    بازگشت
                </button>
            </div>
        </div>
      )}
    </div>
  );
};
