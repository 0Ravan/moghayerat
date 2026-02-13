
import React, { useState, useCallback, useMemo, useEffect } from 'react';
import { SignedIn, SignedOut, SignIn, UserButton } from "@clerk/clerk-react";
import { FileUpload } from './components/FileUpload';
import { ResultsDisplay } from './components/ResultsDisplay';
import { Instructions } from './components/Instructions';
import { ReconciliationOptions } from './components/ReconciliationOptions';
import { BalanceInput } from './components/BalanceInput';
import { PlanRequest } from './components/PlanRequest';
import { reconcileTransactions, performAdvancedSumMatching } from './services/reconciliationService';
import type { Transaction, ReconciliationResult, ReconciliationOptions as ReconOptionsType, BalanceInfo } from './types';
import { LogoIcon, SettingsIcon, ChevronRightIcon, ArrowLeftIcon } from './components/Icons';

const initialReconOptions: ReconOptionsType = {
  matchType: 'cross',
  useDate: false,
  dateWindow: 3,
  useTracking: false,
  groupingMode: 'monthly',
};

const Signature = () => (
  <div className="fixed bottom-4 right-4 z-50 animate-bounce-slow no-print pointer-events-none">
    <div className="glass-card px-3 py-1.5 rounded-full flex items-center gap-2 border border-white/5 bg-[#0f172a]/60 backdrop-blur-md">
      <div className="w-1.5 h-1.5 rounded-full bg-cyan-500 animate-pulse shadow-[0_0_8px_cyan]"></div>
      <p className="text-[10px] font-bold text-slate-300">طراحی و توسعه: مهدی روان</p>
    </div>
  </div>
);

// Particle Generator (Subtle Blue)
const Particles = () => {
    const [particles, setParticles] = useState<Array<{id: number, top: string, left: string, size: string, duration: string, delay: string}>>([]);

    useEffect(() => {
        const p = Array.from({ length: 20 }).map((_, i) => ({
            id: i,
            top: `${Math.random() * 100}%`,
            left: `${Math.random() * 100}%`,
            size: `${Math.random() * 3 + 1}px`,
            duration: `${Math.random() * 15 + 10}s`,
            delay: `${Math.random() * 5}s`
        }));
        setParticles(p);
    }, []);

    return (
        <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
             {particles.map(p => (
                 <div 
                    key={p.id}
                    className="absolute bg-blue-400 rounded-full opacity-5 animate-float"
                    style={{
                        top: p.top,
                        left: p.left,
                        width: p.size,
                        height: p.size,
                        animationDuration: p.duration,
                        animationDelay: p.delay
                    }}
                 />
             ))}
        </div>
    );
}

export default function App() {
  const [fileA, setFileA] = useState<{ name: string; data: Transaction[] } | null>(null);
  const [fileB, setFileB] = useState<{ name: string; data: Transaction[] } | null>(null);
  const [results, setResults] = useState<ReconciliationResult | null>(null);
  const [isReconciling, setIsReconciling] = useState<boolean>(false);
  const [isAdvancedReconciling, setIsAdvancedReconciling] = useState<boolean>(false);
  const [reconOptions, setReconOptions] = useState<ReconOptionsType>(initialReconOptions);
  const [balances, setBalances] = useState<BalanceInfo>({});
  
  // Simplified Naming State
  const [companyName, setCompanyName] = useState('شرکت نمونه');
  const [partyAName, setPartyAName] = useState('بانک / طرف حساب اول');
  const [partyBName, setPartyBName] = useState('دفاتر / طرف حساب دوم');
  
  // Sidebar State
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  
  // Plans Modal
  const [showPlans, setShowPlans] = useState(false);

  const calculateBalance = (data: Transaction[]) => {
      let totalDebit = 0;
      let totalCredit = 0;
      data.forEach(t => {
          totalDebit += t.debit;
          totalCredit += t.credit;
      });
      const diff = totalDebit - totalCredit;
      return {
          amount: Math.abs(diff),
          type: diff >= 0 ? 'debit' as const : 'credit' as const
      };
  };

  const handleFileA = (name: string, data: Transaction[]) => {
      setFileA({ name, data });
      const bal = calculateBalance(data);
      setBalances(prev => ({ ...prev, balanceA: bal }));
  };

  const handleFileB = (name: string, data: Transaction[]) => {
      setFileB({ name, data });
      const bal = calculateBalance(data);
      setBalances(prev => ({ ...prev, balanceB: bal }));
  };
  
  const filesLoaded = useMemo(() => fileA && fileB, [fileA, fileB]);
  const canReconcile = useMemo(() => filesLoaded && !isReconciling && !isAdvancedReconciling, [filesLoaded, isReconciling, isAdvancedReconciling]);

  useEffect(() => {
    if (filesLoaded && !results && !isSidebarOpen) {
        setShowGuide(true);
    } else {
        setShowGuide(false);
    }
  }, [filesLoaded, results, isSidebarOpen]);

  const handleReconcile = useCallback(() => {
    if (fileA && fileB) {
      setIsReconciling(true);
      setResults(null); 
      if (window.innerWidth < 768) {
        setIsSidebarOpen(false);
      }
      setTimeout(() => {
        const reconciliationResults = reconcileTransactions(fileA.data, fileB.data, reconOptions, balances);
        setResults(reconciliationResults);
        setIsReconciling(false);
      }, 600);
    }
  }, [fileA, fileB, reconOptions, balances]);

  const handleAdvancedReconcile = useCallback(() => {
    if (!results) return;

    setIsAdvancedReconciling(true);
    setTimeout(() => { 
        const { newMatches, updatedUnmatchedA, updatedUnmatchedB } = performAdvancedSumMatching(
            results.unmatchedA,
            results.unmatchedB,
            reconOptions
        );

        if (newMatches.length > 0) {
             setResults(prevResults => ({
                ...prevResults!,
                matched: [...prevResults!.matched, ...newMatches],
                unmatchedA: updatedUnmatchedA,
                unmatchedB: updatedUnmatchedB,
            }));
        }
       
        setIsAdvancedReconciling(false);
    }, 500);
  }, [results, reconOptions]);


  const handleReset = () => {
    if (window.confirm("آیا مطمئن هستید که می‌خواهید فرآیند را از ابتدا شروع کنید؟ تمام اطلاعات فعلی حذف خواهد شد.")) {
        setFileA(null);
        setFileB(null);
        setResults(null);
        setReconOptions(initialReconOptions);
        setBalances({});
        setIsSidebarOpen(false); 
    }
  };

  return (
    <>
      <SignedOut>
        <div className="min-h-screen bg-[#190F0F] flex items-center justify-center p-4 relative overflow-hidden font-[Vazirmatn]">
          {/* Custom Dark Background with Particles */}
          <div className="absolute inset-0 z-0 bg-radial-gradient from-[#2d1b1b] via-[#190F0F] to-black opacity-80"></div>
          <Particles />
          
          <div className="relative z-10 w-full max-w-md flex flex-col items-center">
             {/* Header Section */}
             <div className="mb-8 text-center animate-in slide-in-from-top-4 duration-700">
                <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-cyan-500/10 to-blue-600/10 border border-cyan-500/20 mb-6 shadow-[0_0_20px_rgba(6,182,212,0.1)]">
                    <LogoIcon className="w-8 h-8 text-cyan-400" />
                </div>
                <h1 className="text-2xl md:text-3xl font-black text-transparent bg-clip-text bg-gradient-to-r from-slate-100 via-cyan-100 to-slate-100 tracking-tight mb-2 drop-shadow-lg">
                   سامانه هوشمند مغایرت‌گیری روان
                </h1>
                <p className="text-slate-500 text-sm font-medium tracking-widest uppercase opacity-80">
                   نسخه جامع سازمانی
                </p>
             </div>

             {/* Notice Box */}
             <div className="w-full mb-6 p-4 bg-amber-900/10 border border-amber-600/30 rounded-xl animate-in zoom-in-95 duration-500 delay-75">
                 <p className="text-amber-400/90 text-[11px] leading-5 text-justify font-bold">
                    <span className="block mb-1 text-amber-300 text-center text-xs">⚠️ توجه مهم</span>
                    فقط افرادی که نام کاربری و رمز عبور را تهیه کرده‌اند مجاز به استفاده از این پنل می‌باشند. 
                    لذا برای تهیه اشتراک، لطفاً با شماره <span className="font-mono text-amber-200 mx-1">09388079797</span> در پیام‌رسان‌های داخلی/خارجی یا از طریق پیامک در ارتباط باشید و درخواست خود را ارسال نمایید.
                 </p>
             </div>

             {/* Clerk Login Component with Custom Appearance */}
             <div className="w-full animate-in zoom-in-95 duration-500 delay-100">
                <SignIn 
                  appearance={{
                    elements: {
                      socialButtonsRoot: "hidden",
                      dividerRow: "hidden",
                      footerAction: "hidden",
                      card: "bg-gray-900 shadow-2xl border border-gray-800 rounded-xl",
                      headerTitle: "text-white text-xl",
                      headerSubtitle: "text-gray-400",
                      formFieldLabel: "text-gray-300",
                      formFieldInput: "bg-gray-800 border-gray-700 text-white",
                      formButtonPrimary: "bg-blue-600 hover:bg-blue-700 text-white",
                      footer: "hidden" 
                    }
                  }}
                />
             </div>
             
             {/* Plan Request Button */}
             <div className="mt-6 w-full animate-in slide-in-from-bottom-2 delay-200">
                <button 
                    onClick={() => setShowPlans(true)}
                    className="w-full py-3 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 rounded-xl transition-all font-bold text-xs flex items-center justify-center gap-2 group"
                >
                    <span className="w-2 h-2 rounded-full bg-cyan-500 animate-pulse"></span>
                    تعرفه اشتراک و ثبت درخواست
                </button>
             </div>
             
             <div className="mt-8 text-center opacity-40 hover:opacity-100 transition-opacity duration-300">
                <p className="text-[10px] text-slate-500 font-mono">Protected by Clerk Security</p>
             </div>
          </div>
          
          <Signature />
          <PlanRequest isOpen={showPlans} onClose={() => setShowPlans(false)} />
        </div>
      </SignedOut>

      <SignedIn>
        <div className="min-h-screen relative overflow-hidden font-[Vazirmatn] text-slate-200 selection:bg-cyan-500/30 bg-[#0f172a] flex flex-row">
           
           {/* --- Navy Background --- */}
           <div className="fixed inset-0 z-0 pointer-events-none bg-[#0f172a]">
              <div className="absolute inset-0 bg-radial-gradient from-[#1e293b] via-[#0f172a] to-black opacity-80"></div>
              <Particles />
           </div>

           {/* --- Main Content Area --- */}
           <main className={`relative z-10 flex-1 p-4 md:p-8 overflow-y-auto h-screen custom-scrollbar transition-all duration-500 ease-in-out`}>
                {/* Header */}
                <header className="flex justify-between items-center mb-8 bg-[#1e293b]/80 backdrop-blur-md p-4 rounded-2xl border border-slate-700 shadow-xl">
                    <div className="flex items-center gap-4">
                         <div>
                             <h1 className="text-2xl font-black text-transparent bg-clip-text bg-gradient-to-r from-cyan-100 to-blue-400 tracking-tight drop-shadow-[0_0_10px_rgba(34,211,238,0.3)]">
                                سامانه مغایرت‌گیری
                             </h1>
                             <p className="text-[10px] text-slate-400 font-bold tracking-[0.3em] mt-1 opacity-70">Financial Reconciliation System</p>
                         </div>
                    </div>
                    <div>
                         <UserButton 
                            appearance={{
                                elements: {
                                    avatarBox: "w-10 h-10 border-2 border-slate-600 hover:border-cyan-400 transition-colors"
                                }
                            }}
                         />
                    </div>
                </header>

                {/* Content Switcher */}
                <div className="space-y-6 pb-20">
                    {!results ? (
                        <div className="animate-in slide-in-from-bottom-6 duration-700">
                             {/* Upload Area */}
                            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 mb-8 items-start">
                                <div className="w-full">
                                    <FileUpload 
                                        id="file-a" 
                                        title="فایل اول (راست)" 
                                        onFileParsed={handleFileA}
                                        fileData={fileA}
                                        onClear={() => { setFileA(null); setBalances(b => ({...b, balanceA: undefined})); }}
                                    />
                                </div>
                                <div className="w-full">
                                    <FileUpload 
                                        id="file-b" 
                                        title="فایل دوم (چپ)" 
                                        onFileParsed={handleFileB}
                                        fileData={fileB}
                                        onClear={() => { setFileB(null); setBalances(b => ({...b, balanceB: undefined})); }}
                                    />
                                </div>
                            </div>

                             {/* Loading State */}
                            {isReconciling && (
                                <div className="flex justify-center py-12">
                                    <div className="glass-card px-8 py-6 rounded-3xl flex flex-col items-center border border-cyan-500/20 bg-[#1e293b]/50">
                                        <div className="w-12 h-12 border-4 border-cyan-500/30 border-t-cyan-400 rounded-full animate-spin mb-4 shadow-[0_0_15px_cyan]"></div>
                                        <p className="text-cyan-300 font-bold animate-pulse">سیستم در حال پردازش اطلاعات...</p>
                                    </div>
                                </div>
                            )}

                            {!filesLoaded && !isReconciling && (
                                 <div className="opacity-70 hover:opacity-100 transition-opacity">
                                    <Instructions />
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className="animate-in zoom-in-95 duration-500">
                            <ResultsDisplay 
                                results={results} 
                                fileAName={partyAName}
                                fileBName={partyBName}
                                companyName={companyName}
                                onAdvancedReconcile={handleAdvancedReconcile}
                                isAdvancedReconciling={isAdvancedReconciling}
                                groupingMode={reconOptions.groupingMode}
                                allRowsA={fileA?.data || []}
                                allRowsB={fileB?.data || []}
                            />
                        </div>
                    )}
                </div>
           </main>

           {/* --- Settings Sidebar Container --- */}
           <aside 
                className={`
                    fixed inset-y-0 left-0 z-40 bg-[#0f172a]/95 backdrop-blur-2xl border-r border-slate-700 shadow-2xl
                    transition-all duration-500 ease-in-out flex flex-col overflow-hidden
                    md:relative md:inset-auto md:h-screen md:bg-[#0f172a]/80
                `}
                style={{ 
                    width: isSidebarOpen ? '24rem' : '0rem', 
                    opacity: isSidebarOpen ? 1 : 0,
                    pointerEvents: isSidebarOpen ? 'auto' : 'none'
                }}
           >
                <div className="p-6 h-full overflow-y-auto custom-scrollbar flex flex-col gap-6 w-[24rem]">
                     <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-3">
                            <div className="p-2 bg-gradient-to-br from-slate-800 to-black rounded-xl border border-slate-600 shadow-lg">
                                <LogoIcon className="w-6 h-6 text-cyan-400" />
                            </div>
                            <h2 className="text-lg font-bold text-slate-200 whitespace-nowrap">پنل تنظیمات</h2>
                        </div>
                        <button onClick={() => setIsSidebarOpen(false)} className="md:hidden text-slate-400 hover:text-white">
                            <ChevronRightIcon className="w-6 h-6" />
                        </button>
                    </div>

                    <div className={`space-y-6 transition-all duration-500 ${filesLoaded ? 'opacity-100 translate-y-0' : 'opacity-40 grayscale pointer-events-none'}`}>
                        
                        {/* Company Names Inputs - Simplified */}
                        <div className="glass-card p-4 rounded-2xl bg-[#1e293b]/40 border border-slate-700 flex flex-col gap-3">
                            <div className="flex items-center gap-2 pb-2 border-b border-slate-700">
                                 <div className="w-1.5 h-1.5 bg-cyan-400 rounded-full shadow-[0_0_10px_cyan]"></div>
                                 <h3 className="text-xs font-extrabold text-slate-300 uppercase tracking-wider">تعریف طرفین حساب</h3>
                            </div>
                            <div className="space-y-4">
                                 <div>
                                    <label className="text-[10px] text-slate-400 mb-1 block">نام شرکت (تهیه کننده):</label>
                                    <input 
                                        type="text" 
                                        value={companyName} 
                                        onChange={(e) => setCompanyName(e.target.value)} 
                                        className="w-full bg-slate-800 border border-slate-600 rounded px-2 py-1.5 text-xs text-white outline-none focus:border-cyan-500 focus:bg-slate-700 transition-colors"
                                    />
                                 </div>
                                 <div>
                                    <label className="text-[10px] text-slate-400 mb-1 block">عنوان فایل اول (راست):</label>
                                    <input 
                                        type="text" 
                                        value={partyAName} 
                                        onChange={(e) => setPartyAName(e.target.value)} 
                                        className="w-full bg-slate-800 border border-slate-600 rounded px-2 py-1.5 text-xs text-white outline-none focus:border-cyan-500 focus:bg-slate-700 transition-colors"
                                    />
                                 </div>
                                 <div>
                                    <label className="text-[10px] text-slate-400 mb-1 block">عنوان فایل دوم (چپ):</label>
                                    <input 
                                        type="text" 
                                        value={partyBName} 
                                        onChange={(e) => setPartyBName(e.target.value)} 
                                        className="w-full bg-slate-800 border border-slate-600 rounded px-2 py-1.5 text-xs text-white outline-none focus:border-cyan-500 focus:bg-slate-700 transition-colors"
                                    />
                                 </div>
                            </div>
                        </div>

                        {/* Balance Input Section */}
                        <div className="glass-card p-4 rounded-2xl bg-[#1e293b]/40 border border-slate-700">
                            <BalanceInput 
                                balances={balances}
                                onBalanceChange={setBalances}
                                fileAName={partyAName}
                                fileBName={partyBName}
                            />
                        </div>

                        {/* Options Section */}
                        <div className="glass-card p-4 rounded-2xl bg-[#1e293b]/40 border border-slate-700">
                            <ReconciliationOptions 
                                options={reconOptions}
                                onOptionsChange={setReconOptions}
                            />
                        </div>

                        {/* Action Buttons */}
                        <div className="pt-4 border-t border-slate-700 flex flex-col gap-3">
                            {filesLoaded && !results && (
                                <button 
                                    onClick={handleReconcile}
                                    disabled={!canReconcile}
                                    className="w-full py-3 bg-gradient-to-r from-cyan-700 to-blue-900 hover:from-cyan-600 hover:to-blue-800 text-white rounded-xl shadow-[0_0_20px_rgba(8,145,178,0.3)] transition-all font-bold text-sm active:scale-95 disabled:opacity-50 disabled:shadow-none relative overflow-hidden group"
                                >
                                    <span className="relative z-10">{isReconciling ? 'در حال پردازش...' : 'اجرای عملیات مغایرت‌گیری'}</span>
                                    <div className="absolute inset-0 bg-white/20 translate-x-[-100%] group-hover:animate-shimmer"></div>
                                </button>
                            )}
                            
                            {results && (
                                 <button 
                                    onClick={handleReconcile}
                                    className="w-full py-3 bg-slate-700 hover:bg-slate-600 text-white rounded-xl shadow-lg transition-all font-bold text-xs"
                                >
                                    اعمال مجدد تنظیمات
                                </button>
                            )}

                            {filesLoaded && (
                                <button onClick={handleReset} className="w-full py-3 bg-[#1e1e1e] hover:bg-red-900/30 text-slate-400 hover:text-red-400 border border-slate-700 hover:border-red-500/30 rounded-xl transition-all font-bold text-xs whitespace-nowrap">
                                    شروع مجدد / بارگذاری فایل جدید
                                </button>
                            )}
                        </div>
                    </div>
                    
                    {!filesLoaded && (
                        <div className="mt-auto p-4 rounded-xl bg-slate-800 border border-slate-700 text-center">
                            <p className="text-xs text-slate-400 leading-relaxed">
                                برای فعال شدن تنظیمات، لطفاً فایل‌های اکسل خود را در بخش مربوطه بارگذاری نمایید.
                            </p>
                        </div>
                    )}
                </div>
           </aside>

           {/* --- Floating Toggle Tab (Attached to Sidebar) --- */}
           <button
                onClick={() => setIsSidebarOpen(!isSidebarOpen)}
                className={`
                    fixed top-1/2 left-0 z-50 transform -translate-y-1/2 
                    flex items-center gap-2 py-3 px-2 rounded-r-xl border border-l-0 border-slate-700
                    transition-all duration-300 shadow-[0_0_20px_rgba(0,0,0,0.5)]
                    group hover:pl-4
                    ${isSidebarOpen 
                        ? 'translate-x-[24rem] bg-[#0f172a] text-cyan-400 border-cyan-500/30' 
                        : 'translate-x-0 bg-[#0f172a]/90 backdrop-blur-md text-slate-400 hover:text-white hover:bg-slate-800'}
                `}
                style={{ writingMode: 'vertical-rl' }}
           >
                {isSidebarOpen ? (
                     <ChevronRightIcon className="w-5 h-5 rotate-90 mb-1" />
                ) : (
                     <SettingsIcon className="w-5 h-5 mb-2 group-hover:animate-spin" />
                )}
                <span className="text-xs font-bold tracking-widest">
                    {isSidebarOpen ? 'بستن تنظیمات' : 'تنظیمات'}
                </span>
           </button>
           
           {/* --- Animated Guide Overlay --- */}
           {showGuide && (
               <div className="fixed top-1/2 left-16 z-50 transform -translate-y-1/2 flex items-center animate-bounce-slow pointer-events-none">
                   <div className="bg-cyan-700 text-white text-xs font-bold px-4 py-2 rounded-lg shadow-[0_0_15px_rgba(8,145,178,0.6)] relative whitespace-nowrap">
                       لطفا برای ادامه مسیر به تنظیمات بروید
                       <div className="absolute left-[-6px] top-1/2 transform -translate-y-1/2 w-0 h-0 border-t-[6px] border-t-transparent border-r-[8px] border-r-cyan-700 border-b-[6px] border-b-transparent"></div>
                   </div>
                   <ArrowLeftIcon className="w-12 h-12 text-cyan-500 ml-2 animate-pulse" />
               </div>
           )}

          <Signature />
        </div>
      </SignedIn>
    </>
  );
}
