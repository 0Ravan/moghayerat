
import React from 'react';
import type { ReconciliationOptions as ReconOptionsType } from '../types';

interface ReconciliationOptionsProps {
  options: ReconOptionsType;
  onOptionsChange: (options: ReconOptionsType) => void;
  onApply?: () => void;
}

export const ReconciliationOptions: React.FC<ReconciliationOptionsProps> = ({ options, onOptionsChange, onApply }) => {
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
        
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 w-full">
            {/* Logic Type */}
            <div className="bg-slate-800/40 rounded-lg p-3 border border-slate-700/50 hover:border-slate-600 transition-colors">
                <span className="text-[10px] font-bold text-cyan-500 mb-2 block uppercase">استراتژی مبالغ</span>
                <div className="flex gap-2">
                    <label className="flex items-center cursor-pointer">
                        <input
                            type="radio"
                            name="matchType"
                            value="cross"
                            checked={options.matchType === 'cross'}
                            onChange={() => handleOptionChange('matchType', 'cross')}
                            className="w-3.5 h-3.5 text-cyan-500 bg-slate-700 border-slate-500 focus:ring-1 focus:ring-cyan-500 accent-cyan-500"
                        />
                        <span className="ml-1 text-xs font-medium text-slate-300">متقاطع</span>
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
                        <span className="ml-1 text-xs font-medium text-slate-300">مستقیم</span>
                    </label>
                </div>
            </div>

            {/* Grouping Mode (New) */}
             <div className="bg-slate-800/40 rounded-lg p-3 border border-slate-700/50 hover:border-slate-600 transition-colors">
                <span className="text-[10px] font-bold text-pink-500 mb-2 block uppercase">نوع نمایش/خروجی</span>
                <div className="flex gap-2">
                    <label className="flex items-center cursor-pointer">
                        <input
                            type="radio"
                            name="groupingMode"
                            value="monthly"
                            checked={options.groupingMode === 'monthly'}
                            onChange={() => handleOptionChange('groupingMode', 'monthly')}
                            className="w-3.5 h-3.5 text-pink-500 bg-slate-700 border-slate-500 focus:ring-1 focus:ring-pink-500 accent-pink-500"
                        />
                        <span className="ml-1 text-xs font-medium text-slate-300">ماهانه</span>
                    </label>
                    <label className="flex items-center cursor-pointer">
                        <input
                            type="radio"
                            name="groupingMode"
                            value="daily"
                            checked={options.groupingMode === 'daily'}
                            onChange={() => handleOptionChange('groupingMode', 'daily')}
                            className="w-3.5 h-3.5 text-pink-500 bg-slate-700 border-slate-500 focus:ring-1 focus:ring-pink-500 accent-pink-500"
                        />
                        <span className="ml-1 text-xs font-medium text-slate-300">روزانه</span>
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
                    محدودیت
                    </label>
                    <input
                    type="number"
                    value={options.dateWindow}
                    onChange={(e) => handleOptionChange('dateWindow', parseInt(e.target.value) || 1)}
                    disabled={!options.useDate}
                    className="w-10 mx-1 bg-slate-900 border border-slate-600 rounded px-1 py-0.5 text-center text-xs text-white disabled:opacity-30 focus:border-indigo-500 outline-none"
                    min="1"
                    />
                    <span className="text-xs text-slate-500">روز</span>
                </div>
            </div>

            {/* Strict Mode & Apply Button */}
            <div className="flex gap-2">
                <div className="bg-slate-800/40 rounded-lg p-3 border border-slate-700/50 hover:border-slate-600 transition-colors flex-grow">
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
                        تطبیق اجباری
                        </label>
                    </div>
                </div>
                
                {onApply && (
                     <button 
                        onClick={onApply}
                        className="bg-gradient-to-br from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white rounded-lg px-4 flex flex-col items-center justify-center transition-all shadow-lg shadow-emerald-900/20 active:scale-95 border border-emerald-400/20"
                        title="اعمال تغییرات و پردازش مجدد"
                    >
                        <span className="text-lg font-bold">↵</span>
                        <span className="text-[10px] font-bold">اعمال</span>
                    </button>
                )}
            </div>
        </div>

      </div>
    </div>
  );
};
