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
    <div className="mt-8 bg-slate-800 border border-slate-700 rounded-lg p-4">
      <div className="flex flex-col lg:flex-row gap-6 items-center justify-between">
        
        {/* Title - Compact */}
        <div className="lg:w-auto w-full border-b lg:border-b-0 lg:border-l border-slate-700 pb-4 lg:pb-0 lg:pl-6">
            <h3 className="text-lg font-bold text-slate-100 whitespace-nowrap">تنظیمات مغایرت‌گیری</h3>
        </div>
        
        <div className="flex flex-1 flex-col md:flex-row gap-4 w-full">
            {/* Matching Logic Section */}
            <div className="flex-1 bg-slate-700/30 rounded p-3 flex flex-col justify-center">
            <span className="text-xs font-medium text-slate-400 mb-2 block">منطق تطبیق مبالغ</span>
            <div className="flex gap-4">
                <label className="flex items-center cursor-pointer hover:text-cyan-300 transition-colors">
                <input
                    type="radio"
                    name="matchType"
                    value="cross"
                    checked={options.matchType === 'cross'}
                    onChange={() => handleOptionChange('matchType', 'cross')}
                    className="w-4 h-4 text-cyan-500 bg-slate-600 border-slate-500 focus:ring-cyan-600 accent-cyan-500"
                />
                <span className="ml-2 text-sm text-slate-200">متقاطع (بدهکار ↔ بستانکار)</span>
                </label>
                <label className="flex items-center cursor-pointer hover:text-cyan-300 transition-colors">
                <input
                    type="radio"
                    name="matchType"
                    value="direct"
                    checked={options.matchType === 'direct'}
                    onChange={() => handleOptionChange('matchType', 'direct')}
                    className="w-4 h-4 text-cyan-500 bg-slate-600 border-slate-500 focus:ring-cyan-600 accent-cyan-500"
                />
                <span className="ml-2 text-sm text-slate-200">مستقیم (هم‌جهت)</span>
                </label>
            </div>
            </div>

            {/* Date Condition Section */}
            <div className="flex-1 bg-slate-700/30 rounded p-3 flex flex-col justify-center">
                 <span className="text-xs font-medium text-slate-400 mb-2 block">شرط تاریخ</span>
                <div className="flex items-center">
                    <input
                    id="useDate"
                    type="checkbox"
                    checked={options.useDate}
                    onChange={(e) => handleOptionChange('useDate', e.target.checked)}
                    className="w-4 h-4 text-cyan-500 bg-slate-600 border-slate-500 rounded focus:ring-cyan-600 accent-cyan-500"
                    />
                    <label htmlFor="useDate" className="mr-2 text-sm text-slate-200 cursor-pointer">
                    بازه زمانی:
                    </label>
                    <input
                    type="number"
                    value={options.dateWindow}
                    onChange={(e) => handleOptionChange('dateWindow', parseInt(e.target.value) || 1)}
                    disabled={!options.useDate}
                    className="w-12 mx-2 bg-slate-900 border border-slate-600 rounded px-1 py-0.5 text-center text-sm disabled:opacity-50 focus:border-cyan-500 outline-none transition-colors"
                    min="1"
                    />
                    <span className="text-sm text-slate-400">روز</span>
                </div>
            </div>

            {/* Tracking Code Matching Section */}
            <div className="flex-1 bg-slate-700/30 rounded p-3 flex flex-col justify-center">
                <span className="text-xs font-medium text-slate-400 mb-2 block">شرط پیشرفته</span>
                <div className="flex items-center">
                    <input
                    id="useTracking"
                    type="checkbox"
                    checked={options.useTracking}
                    onChange={(e) => handleOptionChange('useTracking', e.target.checked)}
                    className="w-4 h-4 text-cyan-500 bg-slate-600 border-slate-500 rounded focus:ring-cyan-600 accent-cyan-500"
                    />
                    <label htmlFor="useTracking" className="mr-2 text-sm text-slate-200 cursor-pointer">
                    تطبیق دقیق با کد رهگیری/سند
                    </label>
                </div>
            </div>
        </div>

      </div>
    </div>
  );
};