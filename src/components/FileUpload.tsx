
import React, { useState, useCallback } from 'react';
import type { Transaction } from '../types';
import { UploadIcon, CheckCircleIcon } from './Icons';
import { parseFlexibleDate } from '../utils/dateConverter';

// SheetJS is loaded from CDN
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
    
    let str = String(value).trim();
    str = str.replace(/[,٬\s]/g, '');
    str = str.replace(/[۰-۹]/g, d => String.fromCharCode(d.charCodeAt(0) - 1728));
    str = str.replace(/[٠-٩]/g, d => String.fromCharCode(d.charCodeAt(0) - 1584));
    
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
      // 'type: array' is critical for robust browser support of binary XLS files
      const workbook = XLSX.read(data, { type: 'array' });
      
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      
      const rawData = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '' });

      if (rawData.length === 0) throw new Error("فایل اکسل خالی است.");

      const columnMap: { [key: string]: string[] } = {
          date: ['تاریخ', 'date', 'زمان', 'تاریخ سند', 'تاریخ صدور', 'tarikh'],
          description: ['شرح', 'description', 'babat', 'tozih', 'توضیحات', 'شرح سند', 'desc', 'sharh'],
          debit: ['بدهکار', 'debit', 'bed', 'bedehkar', 'برداشت'],
          credit: ['بستانکار', 'credit', 'bes', 'bestankar', 'واریز'],
          type: ['نوع', 'type'],
          tracking: ['ردگیری', 'tracking', 'trace', 'کد رهگیری', 'کد ردگیری', 'شماره سند', 'سند', 'referencenumber', 'شماره پیگیری']
      };

      let headerRowIndex = -1;
      let bestMatchCount = 0;

      for (let i = 0; i < Math.min(rawData.length, 25); i++) {
          const row = rawData[i] as any[];
          if (!row || row.length === 0) continue;
          
          let matchCount = 0;
          const rowStr = row.map(cell => String(cell).toLowerCase().trim());
          
          for (const key in columnMap) {
              if (rowStr.some(cell => columnMap[key].some(k => cell.includes(k.toLowerCase())))) {
                  matchCount++;
              }
          }

          if (matchCount > bestMatchCount && matchCount >= 2) {
              bestMatchCount = matchCount;
              headerRowIndex = i;
          }
      }

      if (headerRowIndex === -1) {
          throw new Error("سطر عنوان پیدا نشد. فایل باید شامل ستون 'تاریخ' و مبالغ باشد.");
      }

      const range = XLSX.utils.decode_range(worksheet['!ref']);
      range.s.r = headerRowIndex;
      const json: any[] = XLSX.utils.sheet_to_json(worksheet, { range: range, raw: true, defval: '' });

      const normalizeHeader = (h: string) => h.toString().trim().toLowerCase();
      const originalHeaders = Object.keys(json[0]);
      const normalizedHeaders = originalHeaders.map(normalizeHeader);

      const headerMapping: { [key: string]: string | undefined } = {};
      for (const colType in columnMap) {
          const possibleNames = columnMap[colType].map(name => name.toLowerCase());
          const foundIndex = normalizedHeaders.findIndex(h => possibleNames.some(p => h.includes(p)));
          if (foundIndex > -1) {
              headerMapping[colType] = originalHeaders[foundIndex];
          }
      }
      
      if (!headerMapping.date || (!headerMapping.debit && !headerMapping.credit)) {
          throw new Error(`ستون‌های تاریخ یا مبلغ یافت نشد.`);
      }

      const transactions: Transaction[] = json.map((row, index) => {
        const debit = parseAmount(row[headerMapping.debit!]);
        const credit = parseAmount(row[headerMapping.credit!]);
        
        let finalDebit = debit;
        let finalCredit = credit;

        if (finalDebit < 0) { finalCredit += Math.abs(finalDebit); finalDebit = 0; }
        if (finalCredit < 0) { finalDebit += Math.abs(finalCredit); finalCredit = 0; }

        const rawDateInput = row[headerMapping.date!];
        
        // Use the new strict parser
        const { date, formatted, month } = parseFlexibleDate(rawDateInput);

        const description = row[headerMapping.description!] ? String(row[headerMapping.description!]) : '';
        const tracking = headerMapping.tracking ? String(row[headerMapping.tracking!] || '') : undefined;

        return {
          id: `r${index}-${Date.now()}-${Math.random()}`,
          date: date,
          originalDate: formatted, // Contains the clean "1404/01/01" string
          monthIndex: month,       // Contains 1, 2, ... 12
          description,
          debit: finalDebit,
          credit: finalCredit,
          type: headerMapping.type ? String(row[headerMapping.type!]) : undefined,
          tracking,
          row: index + headerRowIndex + 2,
        };
      }).filter(t => t.debit > 0 || t.credit > 0);

      onFileParsed(file.name, transactions);
    } catch (err: any) {
      console.error(err);
      setError(`خطا: ${err.message}`);
    } finally {
      setIsProcessing(false);
    }
  }, [onFileParsed]);

  return (
    <div className="bg-slate-800 border-2 border-dashed border-slate-600 rounded-lg p-6 text-center">
      <h2 className="text-lg font-semibold text-slate-300 mb-4">{title}</h2>
      {fileData ? (
        <div className="flex flex-col items-center justify-center h-40">
          <CheckCircleIcon className="w-16 h-16 text-green-400 mb-2"/>
          <p className="font-semibold text-slate-100">{fileData.name}</p>
          <p className="text-sm text-slate-400">{fileData.data.length} تراکنش</p>
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center h-40">
          <label htmlFor={id} className="cursor-pointer">
            <UploadIcon className="w-12 h-12 text-slate-500 mx-auto mb-2" />
            <p className="text-slate-400">انتخاب فایل اکسل (<span className="text-cyan-400">XLS, XLSX</span>)</p>
            <input type="file" id={id} className="hidden" onChange={handleFileChange} accept=".xlsx, .xls, .csv" disabled={isProcessing} />
          </label>
          {isProcessing && <p className="mt-4 text-cyan-400">در حال پردازش...</p>}
          {error && <p className="mt-4 text-red-400 text-sm">{error}</p>}
        </div>
      )}
    </div>
  );
};
