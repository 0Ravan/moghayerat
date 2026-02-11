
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
    <div className="h-full flex flex-col justify-center">
        <div className="flex items-center justify-between mb-4 pb-2 border-b border-white/5">
            <div className="flex items-center gap-2">
                 <div className="w-1.5 h-1.5 bg-cyan-400 rounded-full shadow-[0_0_10px_cyan]"></div>
                 <h3 className="text-sm font-extrabold text-slate-200 uppercase tracking-wider">تنظیمات</h3>
            </div>
            {onApply && (
                <button 
                onClick={onApply}
                className="text-[10px] bg-cyan-500/20 text-cyan-300 px-2 py-0.5 rounded hover:bg-cyan-500/30 transition-colors"
                >
                اعمال مجدد
                </button>
            )}
        </div>
        
        <div className="grid grid-cols-2 gap-3">
            {/* Logic Type */}
            <div className="bg-slate-800/40 rounded-xl p-3 border border-white/5">
                <span className="text-[10px] font-bold text-slate-400 mb-2 block">استراتژی</span>
                <div className="flex flex-col gap-1.5">
                    <label className="flex items-center cursor-pointer group">
                        <input
                            type="radio"
                            name="matchType"
                            value="cross"
                            checked={options.matchType === 'cross'}
                            onChange={() => handleOptionChange('matchType', 'cross')}
                            className="w-3 h-3 text-cyan-500 bg-slate-700 border-slate-600 focus:ring-0 accent-cyan-500"
                        />
                        <span className="ml-1.5 text-xs text-slate-300 group-hover:text-white transition-colors">متقاطع</span>
                    </label>
                    <label className="flex items-center cursor-pointer group">
                        <input
                            type="radio"
                            name="matchType"
                            value="direct"
                            checked={options.matchType === 'direct'}
                            onChange={() => handleOptionChange('matchType', 'direct')}
                            className="w-3 h-3 text-cyan-500 bg-slate-700 border-slate-600 focus:ring-0 accent-cyan-500"
                        />
                        <span className="ml-1.5 text-xs text-slate-300 group-hover:text-white transition-colors">مستقیم</span>
                    </label>
                </div>
            </div>

            {/* Grouping Mode */}
             <div className="bg-slate-800/40 rounded-xl p-3 border border-white/5">
                <span className="text-[10px] font-bold text-slate-400 mb-2 block">نمایش</span>
                <div className="flex flex-col gap-1.5">
                    <label className="flex items-center cursor-pointer group">
                        <input
                            type="radio"
                            name="groupingMode"
                            value="monthly"
                            checked={options.groupingMode === 'monthly'}
                            onChange={() => handleOptionChange('groupingMode', 'monthly')}
                            className="w-3 h-3 text-pink-500 bg-slate-700 border-slate-600 focus:ring-0 accent-pink-500"
                        />
                        <span className="ml-1.5 text-xs text-slate-300 group-hover:text-white transition-colors">ماهانه</span>
                    </label>
                    <label className="flex items-center cursor-pointer group">
                        <input
                            type="radio"
                            name="groupingMode"
                            value="daily"
                            checked={options.groupingMode === 'daily'}
                            onChange={() => handleOptionChange('groupingMode', 'daily')}
                            className="w-3 h-3 text-pink-500 bg-slate-700 border-slate-600 focus:ring-0 accent-pink-500"
                        />
                        <span className="ml-1.5 text-xs text-slate-300 group-hover:text-white transition-colors">روزانه</span>
                    </label>
                </div>
            </div>

            {/* Toggles */}
            <div className="col-span-2 bg-slate-800/40 rounded-xl p-3 border border-white/5 flex justify-between items-center">
                <div className="flex items-center gap-2">
                    <input
                        id="useDate"
                        type="checkbox"
                        checked={options.useDate}
                        onChange={(e) => handleOptionChange('useDate', e.target.checked)}
                        className="w-3.5 h-3.5 rounded text-indigo-500 bg-slate-700 border-slate-600 focus:ring-0 accent-indigo-500"
                    />
                    <label htmlFor="useDate" className="text-xs text-slate-300 cursor-pointer">بازه زمانی</label>
                    <input
                        type="number"
                        value={options.dateWindow}
                        onChange={(e) => handleOptionChange('dateWindow', parseInt(e.target.value) || 1)}
                        disabled={!options.useDate}
                        className="w-8 bg-slate-900/80 border border-slate-600 rounded px-1 py-0.5 text-center text-[10px] text-white disabled:opacity-30 outline-none"
                    />
                </div>
                
                 <div className="flex items-center gap-2 pl-1">
                    <input
                        id="useTracking"
                        type="checkbox"
                        checked={options.useTracking}
                        onChange={(e) => handleOptionChange('useTracking', e.target.checked)}
                        className="w-3.5 h-3.5 rounded text-green-500 bg-slate-700 border-slate-600 focus:ring-0 accent-green-500"
                    />
                    <label htmlFor="useTracking" className="text-xs text-slate-300 cursor-pointer">شناسه</label>
                </div>
            </div>
        </div>
    </div>
  );
};
