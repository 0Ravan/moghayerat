
import React from 'react';
import type { ReconciliationOptions as ReconOptionsType } from '../types';

interface ReconciliationOptionsProps {
  options: ReconOptionsType;
  onOptionsChange: (options: ReconOptionsType) => void;
}

export const ReconciliationOptions: React.FC<ReconciliationOptionsProps> = ({ options, onOptionsChange }) => {
  const handleOptionChange = (field: keyof ReconOptionsType, value: any) => {
    onOptionsChange({ ...options, [field]: value });
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-sm">
      <div className="flex flex-col lg:flex-row gap-6 items-center">
        
        {/* Title Section */}
        <div className="lg:w-auto w-full border-b lg:border-b-0 lg:border-l border-slate-800 pb-4 lg:pb-0 lg:pl-6">
            <h3 className="text-sm font-extrabold text-slate-300 uppercase tracking-wider whitespace-nowrap">پارامترهای تطبیق</h3>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 w-full">
            {/* Logic Type */}
            <div className="bg-slate-800/40 rounded-lg p-3 border border-slate-700/50 hover:border-slate-600 transition-colors">
                <span className="text-[10px] font-bold text-cyan-500 mb-2 block uppercase">استراتژی مبالغ</span>
                <div className="flex gap-3">
                    <label className="flex items-center cursor-pointer">
                        <input
                            type="radio"
                            name="matchType"
                            value="cross"
                            checked={options.matchType === 'cross'}
                            onChange={() => handleOptionChange('matchType', 'cross')}
                            className="w-3.5 h-3.5 text-cyan-500 bg-slate-700 border-slate-500 focus:ring-1 focus:ring-cyan-500 accent-cyan-500"
                        />
                        <span className="ml-2 text-xs font-medium text-slate-300">متقاطع (رفت و برگشت)</span>
                    </label>
                    <label className="flex items-center cursor-pointer">
                        <input
                            type="radio"
                            name="matchType"
                            value="direct"
                            checked={options.matchType === 'direct'}
                            onChange={() => handleOptionChange('matchType', 'direct')}
                            className="w-3.5 h-3.5 text-cyan-500 bg-slate-700 border-slate-500 focus:ring-1 focus:ring-cyan-500 accent-cyan-500"
                        />
                        <span className="ml-2 text-xs font-medium text-slate-300">مستقیم (هم‌جهت)</span>
                    </label>
                </div>
            </div>

            {/* Date Tolerance */}
            <div className="bg-slate-800/40 rounded-lg p-3 border border-slate-700/50 hover:border-slate-600 transition-colors">
                 <span className="text-[10px] font-bold text-indigo-400 mb-2 block uppercase">تولرانس زمانی</span>
                <div className="flex items-center">
                    <input
                    id="useDate"
                    type="checkbox"
                    checked={options.useDate}
                    onChange={(e) => handleOptionChange('useDate', e.target.checked)}
                    className="w-3.5 h-3.5 text-indigo-500 bg-slate-700 border-slate-500 rounded focus:ring-indigo-500 accent-indigo-500"
                    />
                    <label htmlFor="useDate" className="mr-2 text-xs font-medium text-slate-300 cursor-pointer">
                    محدودیت بازه:
                    </label>
                    <input
                    type="number"
                    value={options.dateWindow}
                    onChange={(e) => handleOptionChange('dateWindow', parseInt(e.target.value) || 1)}
                    disabled={!options.useDate}
                    className="w-10 mx-2 bg-slate-900 border border-slate-600 rounded px-1 py-0.5 text-center text-xs text-white disabled:opacity-30 focus:border-indigo-500 outline-none"
                    min="1"
                    />
                    <span className="text-xs text-slate-500">روز</span>
                </div>
            </div>

            {/* Strict Mode */}
            <div className="bg-slate-800/40 rounded-lg p-3 border border-slate-700/50 hover:border-slate-600 transition-colors">
                <span className="text-[10px] font-bold text-green-400 mb-2 block uppercase">شناسه یکتا</span>
                <div className="flex items-center mt-1">
                    <input
                    id="useTracking"
                    type="checkbox"
                    checked={options.useTracking}
                    onChange={(e) => handleOptionChange('useTracking', e.target.checked)}
                    className="w-3.5 h-3.5 text-green-500 bg-slate-700 border-slate-500 rounded focus:ring-green-500 accent-green-500"
                    />
                    <label htmlFor="useTracking" className="mr-2 text-xs font-medium text-slate-300 cursor-pointer">
                    تطبیق اجباری با کد رهگیری/سند
                    </label>
                </div>
            </div>
        </div>

      </div>
    </div>
  );
};
