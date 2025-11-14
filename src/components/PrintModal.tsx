import React, { useState, useEffect } from 'react';
import ReactDOM from 'react-dom/client';
import type { ReconciliationResult } from '../types';
import { PrintLayout } from './PrintLayout';

interface PrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  results: ReconciliationResult;
  defaultPartyAName: string;
  defaultPartyBName: string;
}

export const PrintModal: React.FC<PrintModalProps> = ({ isOpen, onClose, results, defaultPartyAName, defaultPartyBName }) => {
  const [partyAName, setPartyAName] = useState(defaultPartyAName);
  const [partyBName, setPartyBName] = useState(defaultPartyBName);
  const [printType, setPrintType] = useState<'full' | 'standard'>('full');

  useEffect(() => {
    setPartyAName(defaultPartyAName.replace(/\.(xlsx|xls|csv)$/i, ''));
    setPartyBName(defaultPartyBName.replace(/\.(xlsx|xls|csv)$/i, ''));
  }, [defaultPartyAName, defaultPartyBName]);

  if (!isOpen) return null;
  
  const hasBalances = !!(results.balances && results.balances.balanceA && results.balances.balanceB);

  const handlePrint = () => {
    const printWindow = window.open('', '_blank');
    if (printWindow) {
      printWindow.document.write('<html><head><title>صورت مغایرت حساب</title>');
      // Copy styles from main window to print window
      Array.from(document.styleSheets).forEach(styleSheet => {
          try {
            const cssRules = Array.from(styleSheet.cssRules).map(rule => rule.cssText).join('');
            const style = printWindow.document.createElement('style');
            style.textContent = cssRules;
            printWindow.document.head.appendChild(style);
          } catch (e) {
            console.warn('Could not copy stylesheet:', e);
          }
      });
      printWindow.document.write('</head><body class="bg-white"></body></html>');
      printWindow.document.close();

      const printRoot = ReactDOM.createRoot(printWindow.document.body);
      printRoot.render(
        <PrintLayout 
            results={results} 
            partyAName={partyAName} 
            partyBName={partyBName}
            balances={results.balances}
            printType={printType}
        />
      );

      setTimeout(() => {
        printWindow.print();
        printWindow.close();
      }, 500); // Wait for content to render
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-70 flex items-center justify-center z-50">
      <div className="bg-slate-800 rounded-lg shadow-xl p-8 w-full max-w-lg">
        <h2 className="text-2xl font-bold text-white mb-6">تنظیمات چاپ صورت مغایرت</h2>
        
        <div className="space-y-6">
          <div className="space-y-4">
            <div>
              <label htmlFor="partyA" className="block text-sm font-medium text-slate-300 mb-1">
                نام طرف حساب اول (فایل راست)
              </label>
              <input
                type="text"
                id="partyA"
                value={partyAName}
                onChange={(e) => setPartyAName(e.target.value)}
                className="w-full bg-slate-700 border border-slate-600 rounded-md px-3 py-2 text-white focus:ring-2 focus:ring-cyan-500 focus:border-cyan-500"
              />
            </div>
            <div>
              <label htmlFor="partyB" className="block text-sm font-medium text-slate-300 mb-1">
                نام طرف حساب دوم (فایل چپ)
              </label>
              <input
                type="text"
                id="partyB"
                value={partyBName}
                onChange={(e) => setPartyBName(e.target.value)}
                className="w-full bg-slate-700 border border-slate-600 rounded-md px-3 py-2 text-white focus:ring-2 focus:ring-cyan-500 focus:border-cyan-500"
              />
            </div>
          </div>
          
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-2">نوع گزارش</label>
            <div className="flex flex-col gap-2">
                <label className="flex items-center p-3 bg-slate-700/50 rounded-md cursor-pointer hover:bg-slate-700">
                    <input
                        type="radio"
                        name="printType"
                        value="full"
                        checked={printType === 'full'}
                        onChange={() => setPrintType('full')}
                        className="w-4 h-4 text-cyan-500 bg-slate-600 border-slate-500 focus:ring-cyan-600"
                    />
                    <span className="ml-3 text-slate-300">گزارش کامل (شامل اقلام باز)</span>
                </label>
                <label className={`flex items-center p-3 rounded-md ${hasBalances ? 'bg-slate-700/50 cursor-pointer hover:bg-slate-700' : 'bg-slate-700/20 cursor-not-allowed'}`}>
                    <input
                        type="radio"
                        name="printType"
                        value="standard"
                        checked={printType === 'standard'}
                        onChange={() => setPrintType('standard')}
                        disabled={!hasBalances}
                        className="w-4 h-4 text-cyan-500 bg-slate-600 border-slate-500 focus:ring-cyan-600 disabled:opacity-50"
                    />
                    <span className={`ml-3 ${hasBalances ? 'text-slate-300' : 'text-slate-500'}`}>
                        فقط صورت مغایرت استاندارد
                        {!hasBalances && <span className="text-xs"> (نیازمند ورود مانده‌ها)</span>}
                    </span>
                </label>
            </div>
          </div>

        </div>

        <div className="mt-8 flex justify-end gap-4">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-600 hover:bg-slate-700 text-white rounded-md transition-colors"
          >
            انصراف
          </button>
          <button
            onClick={handlePrint}
            className="px-6 py-2 bg-cyan-600 hover:bg-cyan-700 text-white font-semibold rounded-md transition-colors"
          >
            ایجاد و چاپ
          </button>
        </div>
      </div>
    </div>
  );
};
