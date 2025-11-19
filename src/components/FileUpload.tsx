
import React, { useState, useCallback } from 'react';
import type { Transaction } from '../types';
import { UploadIcon, CheckCircleIcon } from './Icons';
import { convertJalaliToGregorian } from '../utils/dateConverter';

// SheetJS is loaded from CDN
declare var XLSX: any;

interface FileUploadProps {
  id: string;
  title: string;
  onFileParsed: (name: string, data: Transaction[]) => void;
  fileData: { name: string; data: Transaction[] } | null;
}

// Helper to parse Jalali dates into a usable Date object for logic
// Returns { date: Date, raw: string }
const processDate = (dateInput: string | number): { date: Date, raw: string } => {
    const createUtcDate = (y: number, m: number, d: number) => {
        // Create date at NOON UTC to avoid timezone shifts
        return new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
    };

    let rawStr = dateInput ? dateInput.toString().trim() : '';
    
    // Case 1: Excel Serial Date (Number like 45000)
    // If input is a number and clearly not a Jalali YYYYMMDD (e.g. < 13000000)
    if (typeof dateInput === 'number' && dateInput < 100000) {
        const excelEpoch = new Date(Date.UTC(1899, 11, 30));
        const jsDate = new Date(excelEpoch.getTime() + dateInput * 24 * 60 * 60 * 1000);
        
        return { 
            date: jsDate, 
            raw: jsDate.toLocaleDateString('fa-IR') // Best effort display
        };
    }

    // Convert Persian digits to English
    const normalizedStr = rawStr.replace(/[۰-۹]/g, d => String.fromCharCode(d.charCodeAt(0) - 1728));
    
    // Regex to find Jalali YYYY/MM/DD or YYYYMMDD
    // Looks for 4 digits (1300-1499), optionally separator, 1-2 digits, optionally separator, 1-2 digits
    const match = normalizedStr.match(/(1[34]\d{2})[\/\-\.]?(\d{1,2})[\/\-\.]?(\d{1,2})/);

    if (match) {
        const y = parseInt(match[1], 10);
        const m = parseInt(match[2], 10);
        const d = parseInt(match[3], 10);

        if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
            const { gy, gm, gd } = convertJalaliToGregorian(y, m, d);
            return {
                date: createUtcDate(gy, gm, gd),
                raw: rawStr // Keep original string for display
            };
        }
    }

    // Fallback: Try standard Date parse
    const fallbackDate = new Date(normalizedStr);
    if (!isNaN(fallbackDate.getTime())) {
        return { date: fallbackDate, raw: rawStr };
    }

    // Final Failure
    return { date: new Date(), raw: rawStr };
};

// Helper to cleanly parse currency/amounts
const parseAmount = (value: any): number => {
    if (value === undefined || value === null || value === '') return 0;
    if (typeof value === 'number') return value;
    
    let str = String(value).trim();
    // Remove Persian/Arabic commas and spaces
    str = str.replace(/[,٬\s]/g, '');
    // Convert Persian digits
    str = str.replace(/[۰-۹]/g, d => String.fromCharCode(d.charCodeAt(0) - 1728));
    str = str.replace(/[٠-٩]/g, d => String.fromCharCode(d.charCodeAt(0) - 1584));
    
    // Handle parentheses for negative numbers e.g. (1000) -> -1000
    if (str.startsWith('(') && str.endsWith(')')) {
        str = '-' + str.slice(1, -1);
    }

    const num = parseFloat(str);
    return isNaN(num) ? 0 : num;
}

export const FileUpload: React.FC<FileUploadProps> = ({ id, title, onFileParsed, fileData }) => {
  const [error, setError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);

  const handleFileChange = useCallback(async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setError(null);
    setIsProcessing(true);

    try {
      const data = await file.arrayBuffer();
      const workbook = XLSX.read(data);
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      
      // Use raw: true to get the actual cell values, not formatted text if possible, 
      // but for dates, sometimes formatted text is better if excel stored it as string.
      const json: any[] = XLSX.utils.sheet_to_json(worksheet, { raw: true });

      if (json.length === 0) {
        throw new Error("فایل اکسل خالی است یا هیچ داده‌ای در شیت اول یافت نشد.");
      }

      // --- Robust Header Detection ---
      const normalizeHeader = (h: string) => h.toString().trim().toLowerCase();
      const originalHeaders = Object.keys(json[0]);
      const normalizedHeaders = originalHeaders.map(normalizeHeader);

      const columnMap: { [key: string]: string[] } = {
          date: ['تاریخ', 'date', 'زمان', 'تاریخ سند'],
          description: ['شرح', 'description', 'babat', 'tozih', 'توضیحات'],
          debit: ['بدهکار', 'debit', 'bed'],
          credit: ['بستانکار', 'credit', 'bes'],
          type: ['نوع', 'type'],
          tracking: ['ردگیری', 'tracking', 'trace', 'کد رهگیری', 'کد ردگیری', 'شماره سند', 'سند', 'referencenumber']
      };
      
      const headerMapping: { [key: string]: string | undefined } = {};
      for (const colType in columnMap) {
          const possibleNames = columnMap[colType].map(name => name.toLowerCase());
          const foundIndex = normalizedHeaders.findIndex(h => possibleNames.some(p => h.includes(p)));
          if (foundIndex > -1) {
              headerMapping[colType] = originalHeaders[foundIndex];
          }
      }
      
      if (!headerMapping.date || !headerMapping.description || (!headerMapping.debit && !headerMapping.credit)) {
          throw new Error(`ستون‌های ضروری یافت نشد. لطفاً مطمئن شوید فایل شما شامل ستون‌های "تاریخ"، "شرح"، و "بدهکار" یا "بستانکار" می‌باشد.`);
      }

      const transactions: Transaction[] = json.map((row, index) => {
        const debit = parseAmount(row[headerMapping.debit!]);
        const credit = parseAmount(row[headerMapping.credit!]);
        
        // Ensure debit/credit are strictly non-negative for logic, or handle negative input
        // In accounting exports, sometimes a refund in debit is -1000. 
        // We will separate them: if debit < 0, it becomes positive credit, etc.
        let finalDebit = debit;
        let finalCredit = credit;

        if (finalDebit < 0) {
            finalCredit += Math.abs(finalDebit);
            finalDebit = 0;
        }
        if (finalCredit < 0) {
            finalDebit += Math.abs(finalCredit);
            finalCredit = 0;
        }

        const rawDateInput = row[headerMapping.date!];
        const { date, raw } = processDate(rawDateInput);

        const description = row[headerMapping.description!] ? String(row[headerMapping.description!]) : '';
        const tracking = headerMapping.tracking ? String(row[headerMapping.tracking!] || '') : undefined;

        return {
          id: `r${index}-${Date.now()}-${Math.random()}`,
          date: date,
          originalDate: raw, // Store exact input for display
          description,
          debit: finalDebit,
          credit: finalCredit,
          type: headerMapping.type ? String(row[headerMapping.type!]) : undefined,
          tracking,
          row: index + 2,
        };
      });

      onFileParsed(file.name, transactions);
    } catch (err: any) {
      setError(`خطا در پردازش فایل: ${err.message}`);
    } finally {
      setIsProcessing(false);
    }
  }, [onFileParsed]);

  return (
    <div className="bg-slate-800 border-2 border-dashed border-slate-600 rounded-lg p-6 text-center transition-colors duration-300">
      <h2 className="text-lg font-semibold text-slate-300 mb-4">{title}</h2>
      {fileData ? (
        <div className="flex flex-col items-center justify-center h-40">
          <CheckCircleIcon className="w-16 h-16 text-green-400 mb-2"/>
          <p className="font-semibold text-slate-100">{fileData.name}</p>
          <p className="text-sm text-slate-400">{fileData.data.length} تراکنش یافت شد</p>
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center h-40">
          <label htmlFor={id} className="cursor-pointer">
            <UploadIcon className="w-12 h-12 text-slate-500 mx-auto mb-2" />
            <p className="text-slate-400">فایل اکسل خود را بکشید و رها کنید یا <span className="font-bold text-cyan-400">اینجا کلیک کنید</span></p>
            <p className="text-xs text-slate-500 mt-1">فرمت‌های مجاز: .xlsx, .xls, .csv</p>
            <input type="file" id={id} className="hidden" onChange={handleFileChange} accept=".xlsx, .xls, .csv" disabled={isProcessing} />
          </label>
          {isProcessing && <p className="mt-4 text-cyan-400">در حال پردازش فایل...</p>}
          {error && <p className="mt-4 text-red-400 text-sm">{error}</p>}
        </div>
      )}
    </div>
  );
};
