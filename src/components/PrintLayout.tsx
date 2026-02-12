
import React, { useMemo } from 'react';
import type { ReconciliationResult, Transaction, BalanceInfo, Balance } from '../types';

interface PrintLayoutProps {
  results: ReconciliationResult;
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
      acc.debit += Number(t.debit) || 0;
      acc.credit += Number(t.credit) || 0;
      return acc;
    },
    { debit: 0, credit: 0 }
  );
}

const UnmatchedTable: React.FC<{ transactions: Transaction[]; partyName: string, totals: Totals, showTracking: boolean }> = ({ transactions, partyName, totals, showTracking }) => {
  return (
    <div className="flex-1 min-w-0">
      <h3 className="text-center font-bold text-lg mb-2 py-2 bg-gray-200 border-x border-t border-gray-400">{partyName}</h3>
      <table className="w-full text-sm border-collapse border border-gray-400">
        <thead>
          <tr className="bg-gray-100">
            {showTracking && <th className="border border-gray-300 p-2 font-semibold">ردگیری</th>}
            <th className="border border-gray-300 p-2 font-semibold">تاریخ</th>
            <th className="border border-gray-300 p-2 font-semibold">شرح</th>
            <th className="border border-gray-300 p-2 font-semibold">بدهکار</th>
            <th className="border border-gray-300 p-2 font-semibold">بستانکار</th>
          </tr>
        </thead>
        <tbody>
          {transactions.length > 0 ? transactions.map((t, index) => (
            <tr key={t.id} className={index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
              {showTracking && <td className="border border-gray-300 p-2 text-center">{t.tracking || ''}</td>}
              <td className="border border-gray-300 p-2 text-center">{formatDateForPrint(t.date)}</td>
              <td className="border border-gray-300 p-2">{t.description}</td>
              <td className="border border-gray-300 p-2 text-left font-mono">{t.debit > 0 ? currencyFormatter.format(t.debit) : ''}</td>
              <td className="border border-gray-300 p-2 text-left font-mono">{t.credit > 0 ? currencyFormatter.format(t.credit) : ''}</td>
            </tr>
          )) : (
            <tr>
                <td colSpan={showTracking ? 5 : 4} className="text-center p-4 text-gray-500 border border-gray-300">موردی یافت نشد.</td>
            </tr>
          )}
        </tbody>
        <tfoot>
            <tr className="bg-gray-200 font-bold">
                <td colSpan={showTracking ? 3 : 2} className="border border-gray-300 p-2 text-center">جمع اقلام باز</td>
                <td className="border border-gray-300 p-2 text-left font-mono">{currencyFormatter.format(totals.debit)}</td>
                <td className="border border-gray-300 p-2 text-left font-mono">{currencyFormatter.format(totals.credit)}</td>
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
        <div className="mt-8 border-t-2 border-gray-400 pt-6">
            <h2 className="text-xl font-bold text-center mb-4">خلاصه وضعیت اقلام باز</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 text-center">
                <div className="border border-gray-300 rounded p-4">
                    <h4 className="font-bold text-lg mb-2">{nameA}</h4>
                    <p>جمع بدهکار باز: <span className="font-mono">{currencyFormatter.format(totalsA.debit)}</span></p>
                    <p>جمع بستانکار باز: <span className="font-mono">{currencyFormatter.format(totalsA.credit)}</span></p>
                    <p className="font-bold mt-2 border-t border-gray-300 pt-2">
                        خالص مغایرت: <span className="font-mono">{currencyFormatter.format(Math.abs(netA))} ({netA >= 0 ? 'بدهکار' : 'بستانکار'})</span>
                    </p>
                </div>
                 <div className="border border-gray-300 rounded p-4">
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

    // --- LOGIC CORRECTION ---
    // If Book Balance is DEBIT: Add Credits in Bank (missing in Book), Deduct Debits in Bank (missing in Book) is WRONG.
    // If Book Balance (Debit Nature):
    //    Add: Items that *increase* Debit (Debits in Bank not in Book).
    //    Less: Items that *decrease* Debit (Credits in Bank not in Book).
    //
    // Actually, it's easier to think about "What is in B but not in A".
    // Adjusted A = Balance A + (Unmatched B items matching A's nature) - (Unmatched B items opposite to A's nature).
    
    // Side A Calculations
    const isDebitA = balanceA.type === 'debit';
    const natureNameA = isDebitA ? 'بدهکار' : 'بستانکار';
    
    const addAmountA = isDebitA ? totalsB.debit : totalsB.credit; // If I am Debit, add unmatched Debits from other side
    const lessAmountA = isDebitA ? totalsB.credit : totalsB.debit; // If I am Debit, deduct unmatched Credits from other side
    const addLabelA = isDebitA ? `اقلام بدهکار باز در ${nameB}` : `اقلام بستانکار باز در ${nameB}`;
    const lessLabelA = isDebitA ? `اقلام بستانکار باز در ${nameB}` : `اقلام بدهکار باز در ${nameB}`;
    
    const adjustedValA = balanceA.amount + addAmountA - lessAmountA;
    const adjustedAbsA = Math.abs(adjustedValA);
    const adjustedTypeA = adjustedValA >= 0 ? natureNameA : (isDebitA ? 'بستانکار' : 'بدهکار');

    // Side B Calculations
    const isDebitB = balanceB.type === 'debit';
    const natureNameB = isDebitB ? 'بدهکار' : 'بستانکار';

    const addAmountB = isDebitB ? totalsA.debit : totalsA.credit;
    const lessAmountB = isDebitB ? totalsA.credit : totalsA.debit;
    const addLabelB = isDebitB ? `اقلام بدهکار باز در ${nameA}` : `اقلام بستانکار باز در ${nameA}`;
    const lessLabelB = isDebitB ? `اقلام بستانکار باز در ${nameA}` : `اقلام بدهکار باز در ${nameA}`;

    const adjustedValB = balanceB.amount + addAmountB - lessAmountB;
    const adjustedAbsB = Math.abs(adjustedValB);
    const adjustedTypeB = adjustedValB >= 0 ? natureNameB : (isDebitB ? 'بستانکار' : 'بدهکار');

    const difference = Math.abs(adjustedValA - adjustedValB); // Assuming nature matching logic (complex if one flips sign)
    // Simplified diff check: just check absolute adjusted amounts
    const isBalanced = Math.abs(adjustedAbsA - adjustedAbsB) < TOLERANCE;
    
    return (
        <div className="mt-8 border-t-2 border-gray-400 pt-6">
             <h2 className="text-xl font-bold text-center mb-4">صورت مغایرت بانکی (استاندارد)</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Side A Reconciliation */}
                <div className="border border-gray-300 p-4 rounded-lg">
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
                 <div className="border border-gray-300 p-4 rounded-lg">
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

export const PrintLayout: React.FC<PrintLayoutProps> = ({ results, partyAName, partyBName, balances, printType }) => {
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
    <div id="print-area" className="p-8 bg-white text-black" dir="rtl" style={{ fontFamily: 'Vazirmatn, sans-serif' }}>
      <div className="w-full max-w-4xl mx-auto border-2 border-gray-500 p-6">
        <header className="text-center mb-8 pb-4 border-b-2 border-gray-400">
          <h1 className="text-3xl font-bold">صورت مغایرت حساب</h1>
          <p className="text-lg mt-2">
            مابین <strong>{partyAName}</strong> و <strong>{partyBName}</strong>
          </p>
          <p className="text-sm text-gray-600">تاریخ تهیه: {today}</p>
        </header>
        
        <main>
            {printType === 'full' && (
                <>
                    <h2 className="text-xl font-bold text-center mb-4">اقلام باز (مغایرت)</h2>
                    <div className="flex flex-col md:flex-row-reverse gap-4">
                        <UnmatchedTable transactions={results.unmatchedA} partyName={partyAName} totals={totalsA} showTracking={hasTrackingData} />
                        <UnmatchedTable transactions={results.unmatchedB} partyName={partyBName} totals={totalsB} showTracking={hasTrackingData} />
                    </div>
                </>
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

        <footer className="mt-24 text-sm text-gray-800">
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
