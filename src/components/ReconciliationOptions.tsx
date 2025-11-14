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
    <div className="mt-8 bg-slate-800 border border-slate-700 rounded-lg p-6">
      <h3 className="text-xl font-bold text-slate-100 mb-4">تنظیمات مغایرت‌گیری</h3>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
        
        {/* Matching Logic Section */}
        <div>
          <label className="block text-sm font-medium text-slate-300 mb-2">منطق تطبیق مبالغ</label>
          <div className="flex flex-col gap-2">
            <label className="flex items-center p-3 bg-slate-700/50 rounded-md cursor-pointer hover:bg-slate-700">
              <input
                type="radio"
                name="matchType"
                value="cross"
                checked={options.matchType === 'cross'}
                onChange={() => handleOptionChange('matchType', 'cross')}
                className="w-4 h-4 text-cyan-500 bg-slate-600 border-slate-500 focus:ring-cyan-600"
              />
              <span className="ml-3 text-slate-300">متقاطع (بدهکار ↔ بستانکار)</span>
            </label>
            <label className="flex items-center p-3 bg-slate-700/50 rounded-md cursor-pointer hover:bg-slate-700">
              <input
                type="radio"
                name="matchType"
                value="direct"
                checked={options.matchType === 'direct'}
                onChange={() => handleOptionChange('matchType', 'direct')}
                className="w-4 h-4 text-cyan-500 bg-slate-600 border-slate-500 focus:ring-cyan-600"
              />
              <span className="ml-3 text-slate-300">مستقیم (بدهکار ↔ بدهکار)</span>
            </label>
          </div>
        </div>

        {/* Date Condition Section */}
        <div>
          <label className="block text-sm font-medium text-slate-300 mb-2">شرط تاریخ</label>
          <div className="flex items-center p-3 bg-slate-700/50 rounded-md">
            <input
              id="useDate"
              type="checkbox"
              checked={options.useDate}
              onChange={(e) => handleOptionChange('useDate', e.target.checked)}
              className="w-4 h-4 text-cyan-500 bg-slate-600 border-slate-500 rounded focus:ring-cyan-600"
            />
            <label htmlFor="useDate" className="mr-3 text-slate-300">
              تطبیق با بازه زمانی
            </label>
            <input
              type="number"
              value={options.dateWindow}
              onChange={(e) => handleOptionChange('dateWindow', parseInt(e.target.value) || 1)}
              disabled={!options.useDate}
              className="w-16 mx-2 bg-slate-800 border border-slate-600 rounded-md px-2 py-1 text-center disabled:opacity-50"
              min="1"
            />
            <span className="text-slate-300">روز</span>
          </div>
        </div>

        {/* Tracking Code Matching Section */}
        <div>
          <label className="block text-sm font-medium text-slate-300 mb-2">شرط ردگیری</label>
          <div className="flex items-center p-3 bg-slate-700/50 rounded-md">
            <input
              id="useTracking"
              type="checkbox"
              checked={options.useTracking}
              onChange={(e) => handleOptionChange('useTracking', e.target.checked)}
              className="w-4 h-4 text-cyan-500 bg-slate-600 border-slate-500 rounded focus:ring-cyan-600"
            />
            <label htmlFor="useTracking" className="mr-3 text-slate-300">
              تطبیق بر اساس ستون ردگیری
            </label>
          </div>
        </div>

      </div>
    </div>
  );
};
