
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
    <div className="flex flex-col gap-5">
        <div className="flex items-center justify-between pb-2 border-b border-white/5">
             <h3 className="text-xs font-extrabold text-slate-300 uppercase tracking-wider">پارامترهای مغایرت‌گیری</h3>
             {onApply && (
                <button 
                onClick={onApply}
                className="text-[10px] bg-cyan-500/10 text-cyan-400 px-2 py-0.5 rounded border border-cyan-500/20 hover:bg-cyan-500/20 transition-colors"
                >
                اعمال مجدد
                </button>
            )}
        </div>
        
        {/* Logic Type */}
        <div className="bg-slate-900/40 rounded-xl p-3 border border-white/5 shadow-inner">
            <span className="text-[10px] font-bold text-cyan-400 mb-2 block border-b border-white/5 pb-1">نحوه تطبیق مبالغ</span>
            <div className="flex flex-col gap-3 mt-2">
                <label className="flex items-start cursor-pointer group">
                    <input
                        type="radio"
                        name="matchType"
                        value="cross"
                        checked={options.matchType === 'cross'}
                        onChange={() => handleOptionChange('matchType', 'cross')}
                        className="w-4 h-4 mt-0.5 text-cyan-500 bg-slate-700 border-slate-600 focus:ring-0 accent-cyan-500"
                    />
                    <div className="ml-2 flex flex-col">
                        <span className="text-xs font-bold text-slate-200 group-hover:text-cyan-300 transition-colors">متقاطع (استاندارد بانکی)</span>
                        <span className="text-[9px] text-slate-500 mt-0.5">بدهکار فایل اول ↔ بستانکار فایل دوم</span>
                    </div>
                </label>
                <label className="flex items-start cursor-pointer group">
                    <input
                        type="radio"
                        name="matchType"
                        value="direct"
                        checked={options.matchType === 'direct'}
                        onChange={() => handleOptionChange('matchType', 'direct')}
                        className="w-4 h-4 mt-0.5 text-cyan-500 bg-slate-700 border-slate-600 focus:ring-0 accent-cyan-500"
                    />
                     <div className="ml-2 flex flex-col">
                        <span className="text-xs font-bold text-slate-200 group-hover:text-cyan-300 transition-colors">مستقیم (هم‌تراز)</span>
                        <span className="text-[9px] text-slate-500 mt-0.5">بدهکار ↔ بدهکار | بستانکار ↔ بستانکار</span>
                    </div>
                </label>
            </div>
        </div>

        {/* Date Filter Section */}
        <div className={`bg-slate-900/40 rounded-xl p-3 border border-white/5 shadow-inner transition-all ${options.useDate ? 'ring-1 ring-indigo-500/50' : ''}`}>
             <div className="flex justify-between items-center mb-2 border-b border-white/5 pb-1">
                 <span className="text-[10px] font-bold text-indigo-400 block">فیلتر تاریخ</span>
                 <label className="relative inline-flex items-center cursor-pointer">
                    <input 
                        type="checkbox" 
                        className="sr-only peer" 
                        checked={options.useDate}
                        onChange={(e) => handleOptionChange('useDate', e.target.checked)}
                    />
                    <div className="w-8 h-4 bg-slate-700 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-0 after:left-0 after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-indigo-600"></div>
                </label>
             </div>
             
             <div className={`transition-opacity duration-300 ${options.useDate ? 'opacity-100' : 'opacity-40 pointer-events-none'}`}>
                 <p className="text-[9px] text-slate-400 mb-2 leading-tight">
                    فقط آیتم‌هایی که اختلاف تاریخ آن‌ها کمتر از مقدار زیر باشد تطبیق داده می‌شوند:
                 </p>
                 <div className="flex items-center bg-slate-800 rounded-lg p-1 border border-white/5">
                     <input
                         type="number"
                         value={options.dateWindow}
                         onChange={(e) => handleOptionChange('dateWindow', parseInt(e.target.value) || 0)}
                         className="w-full bg-transparent text-center text-sm font-bold text-white outline-none"
                         min="0"
                     />
                     <span className="text-[10px] text-slate-500 px-2 border-r border-white/10">روز</span>
                 </div>
             </div>
             {!options.useDate && (
                 <p className="text-[9px] text-amber-500/80 mt-2 text-center">
                     * تمامی مبالغ مشابه بدون در نظر گرفتن تاریخ تطبیق داده می‌شوند.
                 </p>
             )}
        </div>

        {/* Grouping Mode */}
        <div className="bg-slate-900/40 rounded-xl p-3 border border-white/5 shadow-inner">
            <span className="text-[10px] font-bold text-pink-400 mb-2 block border-b border-white/5 pb-1">نمایش خروجی</span>
            <div className="flex gap-2 mt-2">
                <label className="flex-1 text-center cursor-pointer">
                    <input
                        type="radio"
                        name="groupingMode"
                        value="monthly"
                        checked={options.groupingMode === 'monthly'}
                        onChange={() => handleOptionChange('groupingMode', 'monthly')}
                        className="sr-only"
                    />
                    <span className={`block w-full py-1.5 rounded-lg text-xs transition-all ${options.groupingMode === 'monthly' ? 'bg-pink-500/20 text-pink-300 border border-pink-500/30' : 'bg-slate-800 text-slate-400 hover:bg-slate-700'}`}>
                        ماهانه
                    </span>
                </label>
                <label className="flex-1 text-center cursor-pointer">
                    <input
                        type="radio"
                        name="groupingMode"
                        value="daily"
                        checked={options.groupingMode === 'daily'}
                        onChange={() => handleOptionChange('groupingMode', 'daily')}
                        className="sr-only"
                    />
                    <span className={`block w-full py-1.5 rounded-lg text-xs transition-all ${options.groupingMode === 'daily' ? 'bg-pink-500/20 text-pink-300 border border-pink-500/30' : 'bg-slate-800 text-slate-400 hover:bg-slate-700'}`}>
                        روزانه
                    </span>
                </label>
            </div>
        </div>
        
         {/* Tracking Toggle */}
         <label className="flex items-center gap-2 cursor-pointer bg-slate-900/40 p-3 rounded-xl border border-white/5 hover:bg-slate-800 transition-colors">
            <input
                type="checkbox"
                checked={options.useTracking}
                onChange={(e) => handleOptionChange('useTracking', e.target.checked)}
                className="w-3.5 h-3.5 rounded text-emerald-500 bg-slate-700 border-slate-600 focus:ring-0 accent-emerald-500"
            />
            <span className="text-xs text-slate-300">تطبیق اجباری با شناسه (Tracking)</span>
        </label>
    </div>
  );
};
