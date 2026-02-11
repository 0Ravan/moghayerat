
import React from 'react';
import type { BalanceInfo, Balance } from '../types';

interface BalanceInputProps {
  balances: BalanceInfo;
  onBalanceChange: (balances: BalanceInfo) => void;
  fileAName: string;
  fileBName: string;
}

export const BalanceInput: React.FC<BalanceInputProps> = ({ balances, onBalanceChange, fileAName, fileBName }) => {

  const handleBalanceChange = (
    party: 'balanceA' | 'balanceB', 
    field: 'amount' | 'type', 
    value: string | number
  ) => {
    const currentBalance = balances[party] || { amount: 0, type: 'debit' };
    let newBalance: Balance;

    if (field === 'amount') {
      let sanitizedValue = String(value);
      sanitizedValue = sanitizedValue.replace(/[,٬]/g, '');
      sanitizedValue = sanitizedValue.replace(/[۰-۹]/g, d => String.fromCharCode(d.charCodeAt(0) - 1728));
      sanitizedValue = sanitizedValue.replace(/[٠-٩]/g, d => String.fromCharCode(d.charCodeAt(0) - 1584));
      sanitizedValue = sanitizedValue.replace(/[^\d.]/g, '');

      const numericValue = parseFloat(sanitizedValue);
      newBalance = {
        ...currentBalance,
        amount: isNaN(numericValue) ? 0 : numericValue,
      };
    } else {
      newBalance = {
        ...currentBalance,
        type: value as 'debit' | 'credit',
      };
    }
    
    if (newBalance.amount === 0) {
        const { [party]: _, ...rest } = balances;
        onBalanceChange(rest);
    } else {
        onBalanceChange({ ...balances, [party]: newBalance });
    }
  };
  
  const formatNumber = (num?: number) => {
    if (num === undefined || num === null || num === 0) return '';
    return new Intl.NumberFormat('fa-IR').format(num);
  }

  return (
    <div className="w-full">
      <div className="flex items-center gap-3 mb-4 border-b border-slate-700/50 pb-3">
          <div className="w-1 h-6 bg-cyan-500 rounded-full"></div>
          <div>
            <h3 className="text-sm font-extrabold text-slate-200 uppercase tracking-wider">مانده نهایی حساب‌ها</h3>
            <p className="text-[10px] text-slate-500 mt-0.5">جهت ایجاد صورت مغایرت استاندارد (اختیاری)</p>
          </div>
      </div>
      
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Party A Input */}
        <div className="bg-slate-800/50 p-3 rounded-xl border border-slate-700/50 hover:border-slate-600 transition-colors">
          <label className="block text-xs font-bold text-slate-400 mb-2 truncate">
            {fileAName}
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              id="balanceA_amount"
              value={formatNumber(balances.balanceA?.amount)}
              onChange={(e) => handleBalanceChange('balanceA', 'amount', e.target.value)}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white placeholder-slate-600 focus:ring-1 focus:ring-cyan-500 focus:border-cyan-500 text-sm font-mono"
              placeholder="0"
            />
            <select
              id="balanceA_type"
              value={balances.balanceA?.type || 'debit'}
              onChange={(e) => handleBalanceChange('balanceA', 'type', e.target.value)}
              className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-2 text-white text-xs focus:ring-1 focus:ring-cyan-500 outline-none"
            >
              <option value="debit">بدهکار</option>
              <option value="credit">بستانکار</option>
            </select>
          </div>
        </div>
        
        {/* Party B Input */}
        <div className="bg-slate-800/50 p-3 rounded-xl border border-slate-700/50 hover:border-slate-600 transition-colors">
          <label className="block text-xs font-bold text-slate-400 mb-2 truncate">
            {fileBName}
          </label>
          <div className="flex gap-2">
             <input
              type="text"
              id="balanceB_amount"
              value={formatNumber(balances.balanceB?.amount)}
              onChange={(e) => handleBalanceChange('balanceB', 'amount', e.target.value)}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white placeholder-slate-600 focus:ring-1 focus:ring-cyan-500 focus:border-cyan-500 text-sm font-mono"
              placeholder="0"
            />
            <select
              id="balanceB_type"
              value={balances.balanceB?.type || 'debit'}
              onChange={(e) => handleBalanceChange('balanceB', 'type', e.target.value)}
              className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-2 text-white text-xs focus:ring-1 focus:ring-cyan-500 outline-none"
            >
              <option value="debit">بدهکار</option>
              <option value="credit">بستانکار</option>
            </select>
          </div>
        </div>
      </div>
    </div>
  );
};
