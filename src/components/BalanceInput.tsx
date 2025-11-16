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
      
      // Remove thousand separators (Persian and English)
      sanitizedValue = sanitizedValue.replace(/[,٬]/g, '');

      // Convert Persian/Arabic numerals to Latin numerals
      sanitizedValue = sanitizedValue.replace(/[۰-۹]/g, d => String.fromCharCode(d.charCodeAt(0) - 1728));
      sanitizedValue = sanitizedValue.replace(/[٠-٩]/g, d => String.fromCharCode(d.charCodeAt(0) - 1584));
      
      // Remove any remaining non-numeric characters except for a decimal point.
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
    
    // If amount is 0, we can treat it as undefined to clear the input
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
    <div className="bg-slate-800 border border-slate-700 rounded-lg p-6">
      <h3 className="text-xl font-bold text-slate-100 mb-4">ورود مانده نهایی حساب‌ها (اختیاری)</h3>
       <p className="text-sm text-slate-400 mb-6">با ورود مانده نهایی هر حساب، یک صورت مغایرت استاندارد و کامل در بخش چاپ ایجاد خواهد شد.</p>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        
        {/* Party A Input */}
        <div>
          <label className="block text-sm font-medium text-slate-300 mb-2">
            مانده نهایی برای <span className="font-semibold text-cyan-400">{fileAName}</span>
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              id="balanceA_amount"
              value={formatNumber(balances.balanceA?.amount)}
              onChange={(e) => handleBalanceChange('balanceA', 'amount', e.target.value)}
              className="w-full bg-slate-700 border border-slate-600 rounded-md px-3 py-2 text-white placeholder-slate-400 focus:ring-2 focus:ring-cyan-500 focus:border-cyan-500"
              placeholder="مبلغ مانده"
            />
            <select
              id="balanceA_type"
              value={balances.balanceA?.type || 'debit'}
              onChange={(e) => handleBalanceChange('balanceA', 'type', e.target.value)}
              className="bg-slate-700 border border-slate-600 rounded-md px-3 py-2 text-white focus:ring-2 focus:ring-cyan-500"
            >
              <option value="debit">بدهکار</option>
              <option value="credit">بستانکار</option>
            </select>
          </div>
        </div>
        
        {/* Party B Input */}
        <div>
          <label className="block text-sm font-medium text-slate-300 mb-2">
            مانده نهایی برای <span className="font-semibold text-cyan-400">{fileBName}</span>
          </label>
          <div className="flex gap-2">
             <input
              type="text"
              id="balanceB_amount"
              value={formatNumber(balances.balanceB?.amount)}
              onChange={(e) => handleBalanceChange('balanceB', 'amount', e.target.value)}
              className="w-full bg-slate-700 border border-slate-600 rounded-md px-3 py-2 text-white placeholder-slate-400 focus:ring-2 focus:ring-cyan-500 focus:border-cyan-500"
              placeholder="مبلغ مانده"
            />
            <select
              id="balanceB_type"
              value={balances.balanceB?.type || 'debit'}
              onChange={(e) => handleBalanceChange('balanceB', 'type', e.target.value)}
              className="bg-slate-700 border border-slate-600 rounded-md px-3 py-2 text-white focus:ring-2 focus:ring-cyan-500"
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