
import React, { useMemo } from 'react';
import type { ReconciliationResult, Transaction, BalanceInfo, Balance } from '../types';

interface PrintLayoutProps {
  results: ReconciliationResult;
  companyName: string;
  partyAName: string;
  partyBName:string;
  balances?: BalanceInfo;
  printType: 'full' | 'standard';
}

const currencyFormatter = new Intl.NumberFormat('fa-IR', {
    useGrouping: true,
    maximumFractionDigits: 0,
});
const TOLERANCE = 0.01;

const formatDateForPrint = (date: Date): string => {
  return new Date(date).toLocaleDateString('fa-IR-u-nu-latn', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
};

interface Totals {
  debit: number;
  credit: number;
}

const calculateTotals = (transactions: Transaction[]): Totals => {
    return transactions.reduce(
    (acc, t) => {
      // Exclude logic for print
      if (t.isExcluded) return acc;
      
      acc.debit += Number(t.debit) || 0;
      acc.credit += Number(t.credit) || 0;
      return acc;
    },
    { debit: 0, credit: 0 }
  );
}

const UnmatchedTable: React.FC<{ transactions: Transaction[]; partyName: string, totals: Totals, showTracking: boolean }> = ({ transactions, partyName, totals, showTracking }) => {
  // Only show non-excluded items in the print table
  const activeTransactions = transactions.filter(t => !t.isExcluded);

  return (
    <div className="flex-1 min-w-0 border border-gray-400 overflow-hidden break-inside-avoid">
      <h3 className="text-center font-bold text-sm py-1 bg-gray-200 border-b border-gray-400">{partyName}</h3>
      <table className="w-full text-[10px] border-collapse table-fixed">
        <thead>
          <tr className="bg-gray-100 border-b border-gray-300">
            {/* Row Column */}
            <th className="w-8 p-1 font-semibold text-center border-l border-gray-300">ردیف</th>
            {/* Tracking Column */}
            {showTracking && <th className="w-20 p-1 font-semibold text-center border-l border-gray-300">ردگیری</th>}
            {/* Date Column */}
            <th className="w-16 p-1 font-semibold text-center border-l border-gray-300">تاریخ</th>
            {/* Description Column (Auto width) */}
            <th className="w-auto p-1 font-semibold text-right border-l border-gray-300">شرح</th>
            {/* Debit Column */}
            <th className="w-20 p-1 font-semibold text-left border-l border-gray-300">بدهکار</th>
            {/* Credit Column */}
            <th className="w-20 p-1 font-semibold text-left">بستانکار</th>
          </tr>
        </thead>
        <tbody>
          {activeTransactions.length > 0 ? activeTransactions.map((t, index) => (
            <tr key={t.id} className={`border-b border-gray-200 last:border-0 break-inside-avoid ${index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}`}>
              <td className="p-1 text-center border-l border-gray-200 truncate">{t.row}</td>
              {showTracking && <td className="p-1 text-center border-l border-gray-200 truncate">{t.tracking || ''}</td>}
              <td className="p-1 text-center border-l border-gray-200 whitespace-nowrap">{formatDateForPrint(t.date)}</td>
              <td className="p-1 text-right border-l border-gray-200 break-words whitespace-normal leading-tight">{t.description}</td>
              <td className="p-1 text-left font-mono border-l border-gray-200">{t.debit > 0 ? currencyFormatter.format(t.debit) : ''}</td>
              <td className="p-1 text-left font-mono">{t.credit > 0 ? currencyFormatter.format(t.credit) : ''}</td>
            </tr>
          )) : (
            <tr>
                <td colSpan={showTracking ? 6 : 5} className="text-center p-2 text-gray-500">موردی یافت نشد.</td>
            </tr>
          )}
        </tbody>
        <tfoot>
            <tr className="bg-gray-200 font-bold border-t border-gray-400">
                <td colSpan={showTracking ? 4 : 3} className="p-1 text-center border-l border-gray-400">جمع اقلام باز</td>
                <td className="p-1 text-left font-mono border-l border-gray-400">{currencyFormatter.format(totals.debit)}</td>
                <td className="p-1 text-left font-mono">{currencyFormatter.format(totals.credit)}</td>
            </tr>
        </tfoot>
      </table>
    </div>
  );
};

const SimpleSummary: React.FC<{ totalsA: Totals, totalsB: Totals, nameA: string, nameB: string }> = ({ totalsA, totalsB, nameA, nameB }) => {
    const netA = totalsA.debit - totalsA.credit;
    const netB = totalsB.debit - totalsB.credit;
    
    return (
        <div className="mt-8 border-t-2 border-gray-400 pt-6 break-inside-avoid">
            <h2 className="text-xl font-bold text-center mb-4">خلاصه وضعیت اقلام باز</h2>
            <div className="flex gap-8 text-center justify-center">
                <div className="border border-gray-300 rounded p-4 w-1/2">
                    <h4 className="font-bold text-lg mb-2">{nameA}</h4>
                    <p>جمع بدهکار باز: <span className="font-mono">{currencyFormatter.format(totalsA.debit)}</span></p>
                    <p>جمع بستانکار باز: <span className="font-mono">{currencyFormatter.format(totalsA.credit)}</span></p>
                    <p className="font-bold mt-2 border-t border-gray-300 pt-2">
                        خالص مغایرت: <span className="font-mono">{currencyFormatter.format(Math.abs(netA))} ({netA >= 0 ? 'بدهکار' : 'بستانکار'})</span>
                    </p>
                </div>
                 <div className="border border-gray-300 rounded p-4 w-1/2">
                    <h4 className="font-bold text-lg mb-2">{nameB}</h4>
                    <p>جمع بدهکار باز: <span className="font-mono">{currencyFormatter.format(totalsB.debit)}</span></p>
                    <p>جمع بستانکار باز: <span className="font-mono">{currencyFormatter.format(totalsB.credit)}</span></p>
                     <p className="font-bold mt-2 border-t border-gray-300 pt-2">
                        خالص مغایرت: <span className="font-mono">{currencyFormatter.format(Math.abs(netB))} ({netB >= 0 ? 'بدهکار' : 'بستانکار'})</span>
                    </p>
                </div>
            </div>
        </div>
    );
}

const StandardReconciliationView: React.FC<{
    nameA: string;
    nameB: string;
    balanceA: Balance;
    balanceB: Balance;
    unmatchedA: Transaction[];
    unmatchedB: Transaction[];
}> = ({ nameA, nameB, balanceA, balanceB, unmatchedA, unmatchedB }) => {
    const totalsA = calculateTotals(unmatchedA);
    const totalsB = calculateTotals(unmatchedB);

    const isDebitA = balanceA.type === 'debit';
    const natureNameA = isDebitA ? 'بدهکار' : 'بستانکار';
    
    const addAmountA = isDebitA ? totalsB.debit : totalsB.credit; 
    const lessAmountA = isDebitA ? totalsB.credit : totalsB.debit; 
    const addLabelA = isDebitA ? `اقلام بدهکار باز در ${nameB}` : `اقلام بستانکار باز در ${nameB}`;
    const lessLabelA = isDebitA ? `اقلام بستانکار باز در ${nameB}` : `اقلام بدهکار باز در ${nameB}`;
    
    const adjustedValA = balanceA.amount + addAmountA - lessAmountA;
    const adjustedAbsA = Math.abs(adjustedValA);
    const adjustedTypeA = adjustedValA >= 0 ? natureNameA : (isDebitA ? 'بستانکار' : 'بدهکار');

    const isDebitB = balanceB.type === 'debit';
    const natureNameB = isDebitB ? 'بدهکار' : 'بستانکار';

    const addAmountB = isDebitB ? totalsA.debit : totalsA.credit;
    const lessAmountB = isDebitB ? totalsA.credit : totalsA.debit;
    const addLabelB = isDebitB ? `اقلام بدهکار باز در ${nameA}` : `اقلام بستانکار باز در ${nameA}`;
    const lessLabelB = isDebitB ? `اقلام بستانکار باز در ${nameA}` : `اقلام بدهکار باز در ${nameA}`;

    const adjustedValB = balanceB.amount + addAmountB - lessAmountB;
    const adjustedAbsB = Math.abs(adjustedValB);
    const adjustedTypeB = adjustedValB >= 0 ? natureNameB : (isDebitB ? 'بستانکار' : 'بدهکار');

    const isBalanced = Math.abs(adjustedAbsA - adjustedAbsB) < TOLERANCE;
    
    return (
        <div className="mt-8 border-t-2 border-gray-400 pt-6 break-inside-avoid">
             <h2 className="text-xl font-bold text-center mb-4">صورت مغایرت استاندارد</h2>
            <div className="flex gap-6">
                {/* Side A Reconciliation */}
                <div className="border border-gray-300 p-4 rounded-lg w-1/2">
                    <table className="w-full text-sm">
                        <tbody>
                            <tr>
                                <td className="font-bold pb-2 border-b border-gray-200">مانده طبق دفاتر {nameA} ({natureNameA})</td>
                                <td className="text-left font-mono pb-2 border-b border-gray-200">{currencyFormatter.format(balanceA.amount)}</td>
                            </tr>
                            <tr>
                                <td colSpan={2} className="font-semibold pt-2 text-green-700">اضافه می‌شود:</td>
                            </tr>
                            <tr>
                                <td className="pr-4">{addLabelA}</td>
                                <td className="text-left font-mono">{currencyFormatter.format(addAmountA)}</td>
                            </tr>
                             <tr>
                                <td colSpan={2} className="font-semibold pt-2 text-red-700">کسر می‌شود:</td>
                            </tr>
                             <tr>
                                <td className="pr-4">{lessLabelA}</td>
                                <td className="text-left font-mono">({currencyFormatter.format(lessAmountA)})</td>
                            </tr>
                            <tr className="border-t-2 border-gray-300 font-bold bg-gray-50">
                                <td className="pt-2">مانده تعدیل شده {nameA} ({adjustedTypeA})</td>
                                <td className="text-left font-mono pt-2">{currencyFormatter.format(adjustedAbsA)}</td>
                            </tr>
                        </tbody>
                    </table>
                </div>

                {/* Side B Reconciliation */}
                 <div className="border border-gray-300 p-4 rounded-lg w-1/2">
                    <table className="w-full text-sm">
                        <tbody>
                            <tr>
                                <td className="font-bold pb-2 border-b border-gray-200">مانده طبق دفاتر {nameB} ({natureNameB})</td>
                                <td className="text-left font-mono pb-2 border-b border-gray-200">{currencyFormatter.format(balanceB.amount)}</td>
                            </tr>
                            <tr>
                                <td colSpan={2} className="font-semibold pt-2 text-green-700">اضافه می‌شود:</td>
                            </tr>
                             <tr>
                                <td className="pr-4">{addLabelB}</td>
                                <td className="text-left font-mono">{currencyFormatter.format(addAmountB)}</td>
                            </tr>
                             <tr>
                                <td colSpan={2} className="font-semibold pt-2 text-red-700">کسر می‌شود:</td>
                            </tr>
                            <tr>
                                <td className="pr-4">{lessLabelB}</td>
                                <td className="text-left font-mono">({currencyFormatter.format(lessAmountB)})</td>
                            </tr>
                            <tr className="border-t-2 border-gray-300 font-bold bg-gray-50">
                                <td className="pt-2">مانده تعدیل شده {nameB} ({adjustedTypeB})</td>
                                <td className="text-left font-mono pt-2">{currencyFormatter.format(adjustedAbsB)}</td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </div>
            
            <div className={`mt-6 text-center p-4 rounded-lg border-2 ${isBalanced ? 'border-green-500 bg-green-50' : 'border-red-500 bg-red-50'}`}>
                {isBalanced ? (
                    <p className="font-bold text-lg text-green-800">
                        صورت مغایرت با موفقیت انجام شد. مانده‌های تعدیل شده برابر هستند.
                    </p>
                ) : (
                     <p className="font-bold text-lg text-red-800">
                        هشدار: مغایرت نهایی به مبلغ 
                        <span className="font-mono mx-1">{currencyFormatter.format(Math.abs(adjustedAbsA - adjustedAbsB))}</span>
                        وجود دارد.
                    </p>
                )}
            </div>

        </div>
    );
};

export const PrintLayout: React.FC<PrintLayoutProps> = ({ results, companyName, partyAName, partyBName, balances, printType }) => {
  const today = new Date().toLocaleDateString('fa-IR', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const totalsA = calculateTotals(results.unmatchedA);
  const totalsB = calculateTotals(results.unmatchedB);
  
  const hasTrackingData = useMemo(() => 
      results.unmatchedA.some(t => !!t.tracking) || results.unmatchedB.some(t => !!t.tracking),
  [results]);
  
  const hasBalances = balances && balances.balanceA && balances.balanceB;

  return (
    <div id="print-area" className="p-6 bg-white text-black w-full min-h-screen" dir="rtl" style={{ fontFamily: 'Vazirmatn, sans-serif' }}>
      <div className="w-full mx-auto border-2 border-gray-500 p-6">
        <header className="text-center mb-8 pb-4 border-b-2 border-gray-400">
          <h1 className="text-3xl font-bold">صورت مغایرت استاندارد</h1>
          <p className="text-lg mt-2">
            <strong>{companyName}</strong>
          </p>
          <p className="text-md mt-1">
            مابین <strong>{partyAName}</strong> و <strong>{partyBName}</strong>
          </p>
          <p className="text-sm text-gray-600 mt-2">تاریخ تهیه: {today}</p>
        </header>
        
        <main>
            {printType === 'full' && (
                <div className="mb-8">
                    <h2 className="text-xl font-bold text-center mb-4">اقلام باز (مغایرت)</h2>
                    <div className="flex gap-4 w-full items-start">
                        <UnmatchedTable transactions={results.unmatchedA} partyName={partyAName} totals={totalsA} showTracking={hasTrackingData} />
                        <UnmatchedTable transactions={results.unmatchedB} partyName={partyBName} totals={totalsB} showTracking={hasTrackingData} />
                    </div>
                </div>
            )}
          
            {hasBalances ? (
                <StandardReconciliationView 
                    nameA={partyAName}
                    nameB={partyBName}
                    balanceA={balances!.balanceA!}
                    balanceB={balances!.balanceB!}
                    unmatchedA={results.unmatchedA}
                    unmatchedB={results.unmatchedB}
                />
            ) : (
                printType === 'full' && <SimpleSummary totalsA={totalsA} totalsB={totalsB} nameA={partyAName} nameB={partyBName} />
            )}
        </main>

        <footer className="mt-24 text-sm text-gray-800 break-inside-avoid">
            <div className="flex justify-around">
              <div className="text-center">
                  <p className="mb-12 border-b border-gray-400 min-w-[150px]">&nbsp;</p>
                  <p className="font-semibold">تهیه کننده</p>
              </div>
              <div className="text-center">
                  <p className="mb-12 border-b border-gray-400 min-w-[150px]">&nbsp;</p>
                  <p className="font-semibold">تایید کننده</p>
              </div>
            </div>
        </footer>
      </div>
    </div>
  );
};
