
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
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2 pb-2 border-b border-white/5">
          <div className="w-1.5 h-1.5 bg-amber-400 rounded-full shadow-[0_0_10px_orange]"></div>
          <h3 className="text-xs font-extrabold text-slate-300 uppercase tracking-wider">مانده‌های اولیه</h3>
      </div>
      
      <div className="space-y-3">
        {/* Party A Input */}
        <div className="bg-slate-900/30 p-3 rounded-xl border border-white/5 flex flex-col gap-2">
          <label className="text-[10px] font-bold text-slate-400 truncate" title={fileAName}>
            {fileAName}
          </label>
          <div className="flex gap-2">
            <input
                type="text"
                value={formatNumber(balances.balanceA?.amount)}
                onChange={(e) => handleBalanceChange('balanceA', 'amount', e.target.value)}
                className="flex-1 bg-slate-800 border border-slate-700/50 rounded-lg px-2 py-1.5 text-white placeholder-slate-600 focus:border-cyan-500 text-xs font-mono outline-none text-left"
                placeholder="0"
            />
            <select
                value={balances.balanceA?.type || 'debit'}
                onChange={(e) => handleBalanceChange('balanceA', 'type', e.target.value)}
                className="bg-slate-800 border border-slate-700/50 rounded-lg px-1 py-1.5 text-white text-[10px] outline-none"
            >
                <option value="debit">بد</option>
                <option value="credit">بس</option>
            </select>
          </div>
        </div>
        
        {/* Party B Input */}
        <div className="bg-slate-900/30 p-3 rounded-xl border border-white/5 flex flex-col gap-2">
          <label className="text-[10px] font-bold text-slate-400 truncate" title={fileBName}>
            {fileBName}
          </label>
          <div className="flex gap-2">
            <input
                type="text"
                value={formatNumber(balances.balanceB?.amount)}
                onChange={(e) => handleBalanceChange('balanceB', 'amount', e.target.value)}
                className="flex-1 bg-slate-800 border border-slate-700/50 rounded-lg px-2 py-1.5 text-white placeholder-slate-600 focus:border-cyan-500 text-xs font-mono outline-none text-left"
                placeholder="0"
            />
            <select
                value={balances.balanceB?.type || 'debit'}
                onChange={(e) => handleBalanceChange('balanceB', 'type', e.target.value)}
                className="bg-slate-800 border border-slate-700/50 rounded-lg px-1 py-1.5 text-white text-[10px] outline-none"
            >
                <option value="debit">بد</option>
                <option value="credit">بس</option>
            </select>
          </div>
        </div>
      </div>
    </div>
  );
};
