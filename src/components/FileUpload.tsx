import React, { useState, useCallback } from 'react';
import type { Transaction } from '../types';
import { UploadIcon, FileIcon, CheckCircleIcon } from './Icons';
import { convertJalaliToGregorian } from '../utils/dateConverter';

// SheetJS is loaded from CDN, declare it to satisfy TypeScript
declare var XLSX: any;

interface FileUploadProps {
  id: string;
  title: string;
  onFileParsed: (name: string, data: Transaction[]) => void;
  fileData: { name: string; data: Transaction[] } | null;
}

// Helper to parse Jalali dates that might be in different formats
const parseJalaliDate = (dateInput: string | number): Date => {
    // A nested helper to attempt conversion and handle errors
    const tryConvert = (year: number, month: number, day: number): Date | null => {
        // Basic validation for Jalali date components
        if (year > 1300 && year < 1500 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
            try {
                const { gy, gm, gd } = convertJalaliToGregorian(year, month, day);
                // Use UTC to prevent timezone shifts during calculations
                return new Date(Date.UTC(gy, gm - 1, gd));
            } catch (e) {
                 console.error(`Error converting Jalali date: ${year}/${month}/${day}`, e);
                 return null; // Conversion failed
            }
        }
        return null;
    };

    // Case 1: Input is a number
    if (typeof dateInput === 'number') {
        const dateNumStr = dateInput.toString();
        // Check if it's likely a YYYYMMDD format (e.g., 14030101)
        if (dateNumStr.length === 8 && dateInput > 13000101) {
            const year = parseInt(dateNumStr.substring(0, 4), 10);
            const month = parseInt(dateNumStr.substring(4, 6), 10);
            const day = parseInt(dateNumStr.substring(6, 8), 10);
            const convertedDate = tryConvert(year, month, day);
            if (convertedDate) return convertedDate;
        }
        
        // Otherwise, assume it's an Excel date serial number
        const excelEpoch = new Date(Date.UTC(1899, 11, 30));
        return new Date(excelEpoch.getTime() + dateInput * 24 * 60 * 60 * 1000);
    }
    
    // Case 2: Input is a string
    const dateStr = dateInput.toString().trim();
    
    // Check for YYYYMMDD format in string (e.g., "14030101")
    if (dateStr.length === 8 && /^\d{8}$/.test(dateStr)) {
        const year = parseInt(dateStr.substring(0, 4), 10);
        const month = parseInt(dateStr.substring(4, 6), 10);
        const day = parseInt(dateStr.substring(6, 8), 10);
        const convertedDate = tryConvert(year, month, day);
        if (convertedDate) return convertedDate;
    }

    // Check for YYYY/MM/DD or YYYY-MM-DD formats
    const normalizedDateStr = dateStr.replace(/[-.\\]/g, '/');
    const parts = normalizedDateStr.split('/');
    
    if (parts.length === 3) {
        const [p1, p2, p3] = parts.map(p => parseInt(p.trim(), 10));
        if (!isNaN(p1) && !isNaN(p2) && !isNaN(p3)) {
            const convertedDate = tryConvert(p1, p2, p3);
            if (convertedDate) return convertedDate;
        }
    }

    // Fallback for other string formats (like ISO strings if file is re-processed)
    const parsedDate = new Date(dateStr);
    if (!isNaN(parsedDate.getTime())) {
        return parsedDate;
    }

    console.warn(`Could not parse date: "${dateInput}". Using current date as fallback.`);
    return new Date(); // Final fallback
};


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
      const json: any[] = XLSX.utils.sheet_to_json(worksheet);

      if (json.length === 0) {
        throw new Error("فایل اکسل خالی است یا هیچ داده‌ای در شیت اول یافت نشد.");
      }

      // --- New Robust Header Detection Logic ---
      const normalizeHeader = (h: string) => h.toString().trim().toLowerCase();
      const originalHeaders = Object.keys(json[0]);
      const normalizedHeaders = originalHeaders.map(normalizeHeader);

      const columnMap: { [key: string]: string[] } = {
          date: ['تاریخ', 'date'],
          description: ['شرح', 'description'],
          debit: ['بدهکار', 'debit'],
          credit: ['بستانکار', 'credit'],
          type: ['نوع', 'type'],
          tracking: ['ردگیری', 'tracking', 'trace', 'کد رهگیری', 'کد ردگیری']
      };
      
      const headerMapping: { [key: string]: string | undefined } = {};
      for (const colType in columnMap) {
          const possibleNames = columnMap[colType].map(name => name.toLowerCase());
          const foundIndex = normalizedHeaders.findIndex(h => possibleNames.includes(h));
          if (foundIndex > -1) {
              headerMapping[colType] = originalHeaders[foundIndex];
          }
      }
      
      if (!headerMapping.date || !headerMapping.description || (!headerMapping.debit && !headerMapping.credit)) {
          throw new Error(`ستون‌های ضروری یافت نشد. لطفاً مطمئن شوید فایل شما شامل ستون‌های "تاریخ"، "شرح"، و "بدهکار" یا "بستانکار" می‌باشد.`);
      }
      // --- End of New Logic ---

      const transactions: Transaction[] = json.map((row, index) => {
        const debit = parseFloat(row[headerMapping.debit!] || 0);
        const credit = parseFloat(row[headerMapping.credit!] || 0);
        const date = row[headerMapping.date!] ? parseJalaliDate(row[headerMapping.date!]) : new Date();
        const description = row[headerMapping.description!] ? String(row[headerMapping.description!]) : '';
        const tracking = headerMapping.tracking ? String(row[headerMapping.tracking!]) : undefined;

        return {
          id: `r${index}-${Date.now()}`,
          date,
          description,
          debit,
          credit,
          type: headerMapping.type ? String(row[headerMapping.type!]) : undefined,
          tracking,
          row: index + 2, // Excel rows are 1-based, plus 1 for the header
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
