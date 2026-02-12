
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
      printWindow.document.write('<html><head><title>صورت مغایرت استاندارد</title>');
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
    <div className="fixed inset-0 bg-black bg-opacity-80 flex items-center justify-center z-50 p-4">
      <div className="bg-slate-800 rounded-xl shadow-2xl flex flex-col w-full max-w-6xl h-[90vh]">
        
        {/* Header */}
        <div className="p-6 border-b border-slate-700 flex justify-between items-center bg-slate-800 rounded-t-xl">
            <h2 className="text-2xl font-bold text-white">پیش‌نمایش و چاپ صورت مغایرت</h2>
            <button onClick={onClose} className="text-slate-400 hover:text-white transition-colors">
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-6 h-6">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
            </button>
        </div>
        
        <div className="flex-1 flex overflow-hidden">
            {/* Sidebar Controls */}
            <div className="w-80 bg-slate-900/50 border-l border-slate-700 p-6 flex flex-col gap-6 overflow-y-auto">
                 <div className="space-y-4">
                    <div>
                    <label htmlFor="partyA" className="block text-sm font-medium text-slate-300 mb-1">
                        نام شرکت / موسسه (شما)
                    </label>
                    <input
                        type="text"
                        id="partyA"
                        value={partyAName}
                        onChange={(e) => setPartyAName(e.target.value)}
                        className="w-full bg-slate-800 border border-slate-600 rounded-md px-3 py-2 text-white focus:ring-2 focus:ring-cyan-500 focus:border-cyan-500"
                        placeholder="نام شرکت خود را وارد کنید"
                    />
                    </div>
                    <div>
                    <label htmlFor="partyB" className="block text-sm font-medium text-slate-300 mb-1">
                        نام طرف حساب (بانک / مشتری)
                    </label>
                    <input
                        type="text"
                        id="partyB"
                        value={partyBName}
                        onChange={(e) => setPartyBName(e.target.value)}
                        className="w-full bg-slate-800 border border-slate-600 rounded-md px-3 py-2 text-white focus:ring-2 focus:ring-cyan-500 focus:border-cyan-500"
                        placeholder="نام بانک یا طرف حساب را وارد کنید"
                    />
                    </div>
                </div>
                
                <div>
                    <label className="block text-sm font-medium text-slate-300 mb-2">نوع گزارش</label>
                    <div className="flex flex-col gap-2">
                        <label className="flex items-center p-3 bg-slate-800 rounded-md cursor-pointer hover:bg-slate-700 border border-slate-700">
                            <input
                                type="radio"
                                name="printType"
                                value="full"
                                checked={printType === 'full'}
                                onChange={() => setPrintType('full')}
                                className="w-4 h-4 text-cyan-500 bg-slate-600 border-slate-500 focus:ring-cyan-600"
                            />
                            <span className="ml-3 text-slate-300 text-sm">گزارش کامل (شامل ریز اقلام باز)</span>
                        </label>
                        <label className={`flex items-center p-3 rounded-md border border-slate-700 ${hasBalances ? 'bg-slate-800 cursor-pointer hover:bg-slate-700' : 'bg-slate-800/50 cursor-not-allowed opacity-60'}`}>
                            <input
                                type="radio"
                                name="printType"
                                value="standard"
                                checked={printType === 'standard'}
                                onChange={() => setPrintType('standard')}
                                disabled={!hasBalances}
                                className="w-4 h-4 text-cyan-500 bg-slate-600 border-slate-500 focus:ring-cyan-600 disabled:opacity-50"
                            />
                            <div className="ml-3 flex flex-col">
                                <span className={`text-sm ${hasBalances ? 'text-slate-300' : 'text-slate-500'}`}>
                                    فقط صورت مغایرت استاندارد
                                </span>
                                {!hasBalances && <span className="text-[10px] text-red-400 mt-1">* نیازمند ورود مانده‌ها در پنل تنظیمات</span>}
                            </div>
                        </label>
                    </div>
                </div>

                <div className="mt-auto flex flex-col gap-3">
                    <button
                        onClick={handlePrint}
                        className="w-full py-3 bg-cyan-600 hover:bg-cyan-700 text-white font-bold rounded-xl transition-all shadow-lg shadow-cyan-900/20 flex items-center justify-center gap-2"
                    >
                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M6.72 13.829c-.24.03-.48.062-.72.096m.72-.096a42.415 42.415 0 0110.56 0m-10.56 0L6.34 18m10.94-4.171c.24.03.48.062.72.096m-.72-.096L17.66 18m0 0l.229 2.523a1.125 1.125 0 01-1.12 1.227H7.231c-.662 0-1.18-.568-1.12-1.227L6.34 18m11.318 0h1.091A2.25 2.25 0 0021 15.75V9.456c0-1.081-.768-2.015-1.837-2.175a48.055 48.055 0 00-1.913-.247M6.34 18H5.25A2.25 2.25 0 013 15.75V9.456c0-1.081.768-2.015 1.837-2.175a48.041 48.041 0 011.913-.247m10.5 0a48.536 48.536 0 00-10.5 0m10.5 0V3.375c0-.621-.504-1.125-1.125-1.125h-8.25c-.621 0-1.125.504-1.125 1.125v3.659M18 10.5h.008v.008H18V10.5zm-3 0h.008v.008H15V10.5z" />
                        </svg>
                        چاپ نهایی
                    </button>
                    <button
                        onClick={onClose}
                        className="w-full py-2 bg-slate-700 hover:bg-slate-600 text-slate-300 font-medium rounded-lg transition-colors"
                    >
                        بازگشت
                    </button>
                </div>
            </div>

            {/* Preview Area */}
            <div className="flex-1 bg-gray-500/50 p-8 overflow-auto flex justify-center items-start">
                 <div className="bg-white shadow-2xl min-h-[29.7cm] w-[21cm] origin-top transform scale-[0.85]">
                     <PrintLayout 
                        results={results} 
                        partyAName={partyAName} 
                        partyBName={partyBName}
                        balances={results.balances}
                        printType={printType}
                    />
                 </div>
            </div>
        </div>
      </div>
    </div>
  );
};
