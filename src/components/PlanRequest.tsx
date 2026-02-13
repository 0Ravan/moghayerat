
import React, { useState } from 'react';
import { CheckCircleIcon } from './Icons';

interface PlanRequestProps {
    isOpen: boolean;
    onClose: () => void;
}

export const PlanRequest: React.FC<PlanRequestProps> = ({ isOpen, onClose }) => {
    const [step, setStep] = useState<'plans' | 'form'>('plans');
    const [selectedPlan, setSelectedPlan] = useState<string>('');
    const [formData, setFormData] = useState({ firstName: '', lastName: '', mobile: '' });
    const [submitted, setSubmitted] = useState(false);

    if (!isOpen) return null;

    const handlePlanSelect = (plan: string) => {
        setSelectedPlan(plan);
        setStep('form');
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        setSubmitted(true);
        // Simulate API call
        setTimeout(() => {
            // Usually we would close or reset here, but we show success message
        }, 1000);
    };

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-300 font-[Vazirmatn]" dir="rtl">
            <div className="bg-[#1e293b] border border-slate-700 w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
                <div className="p-4 border-b border-slate-700 flex justify-between items-center bg-[#0f172a]">
                    <h2 className="text-lg font-bold text-white">
                        {submitted ? 'درخواست ثبت شد' : (step === 'plans' ? 'انتخاب طرح اشتراک' : 'تکمیل اطلاعات')}
                    </h2>
                    <button onClick={onClose} className="text-slate-400 hover:text-white transition-colors">
                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-6 h-6">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                        </svg>
                    </button>
                </div>

                <div className="p-6 overflow-y-auto custom-scrollbar">
                    {submitted ? (
                        <div className="flex flex-col items-center justify-center py-10 text-center">
                            <div className="w-16 h-16 bg-green-500/20 rounded-full flex items-center justify-center mb-4">
                                <CheckCircleIcon className="w-10 h-10 text-green-500" />
                            </div>
                            <h3 className="text-xl font-bold text-white mb-2">درخواست شما با موفقیت ثبت شد</h3>
                            <p className="text-slate-400 max-w-md text-sm leading-relaxed">
                                اطلاعات شما برای تیم پشتیبانی ارسال گردید. همکاران ما در اسرع وقت جهت فعال‌سازی حساب کاربری با شماره <span className="font-mono text-cyan-400 mx-1">{formData.mobile}</span> تماس خواهند گرفت.
                            </p>
                            <button onClick={onClose} className="mt-8 px-6 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg transition-colors text-sm font-bold">
                                بازگشت به صفحه ورود
                            </button>
                        </div>
                    ) : step === 'plans' ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            {/* Plan 1 */}
                            <div 
                                onClick={() => handlePlanSelect('پایه - ۱ ماهه')}
                                className="bg-slate-800/50 border border-slate-700 hover:border-cyan-500 p-6 rounded-xl cursor-pointer transition-all hover:bg-slate-800 group relative overflow-hidden"
                            >
                                <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-cyan-500 to-transparent opacity-0 group-hover:opacity-100 transition-opacity"></div>
                                <h3 className="text-xl font-bold text-white mb-2">طرح پایه</h3>
                                <p className="text-cyan-400 font-mono text-lg mb-4">۱,۵۰۰,۰۰۰ <span className="text-xs text-slate-500 mr-1">تومان / ماهانه</span></p>
                                <ul className="space-y-3 text-sm text-slate-400 mb-6">
                                    <li className="flex items-center gap-2"><CheckCircleIcon className="w-4 h-4 text-cyan-500"/> مغایرت‌گیری نامحدود</li>
                                    <li className="flex items-center gap-2"><CheckCircleIcon className="w-4 h-4 text-cyan-500"/> خروجی اکسل استاندارد</li>
                                    <li className="flex items-center gap-2"><CheckCircleIcon className="w-4 h-4 text-cyan-500"/> پشتیبانی تیکتینگ</li>
                                </ul>
                                <button className="w-full py-2 bg-cyan-500/10 text-cyan-400 group-hover:bg-cyan-600 group-hover:text-white rounded-lg transition-all font-bold text-sm">انتخاب طرح</button>
                            </div>

                            {/* Plan 2 */}
                            <div 
                                onClick={() => handlePlanSelect('حرفه‌ای - ۱ ساله')}
                                className="bg-slate-800/50 border border-slate-700 hover:border-amber-500 p-6 rounded-xl cursor-pointer transition-all hover:bg-slate-800 group relative overflow-hidden"
                            >
                                <div className="absolute top-0 right-0 bg-amber-500 text-black text-[10px] font-bold px-3 py-1 rounded-bl-lg">پیشنهاد ویژه</div>
                                <h3 className="text-xl font-bold text-white mb-2">طرح سازمانی</h3>
                                <p className="text-amber-400 font-mono text-lg mb-4">۱۲,۰۰۰,۰۰۰ <span className="text-xs text-slate-500 mr-1">تومان / سالانه</span></p>
                                <ul className="space-y-3 text-sm text-slate-400 mb-6">
                                    <li className="flex items-center gap-2"><CheckCircleIcon className="w-4 h-4 text-amber-500"/> تمام امکانات طرح پایه</li>
                                    <li className="flex items-center gap-2"><CheckCircleIcon className="w-4 h-4 text-amber-500"/> هوش مصنوعی (Gemini)</li>
                                    <li className="flex items-center gap-2"><CheckCircleIcon className="w-4 h-4 text-amber-500"/> گزارشات تحلیلی اختصاصی</li>
                                    <li className="flex items-center gap-2"><CheckCircleIcon className="w-4 h-4 text-amber-500"/> پشتیبانی تلفنی VIP</li>
                                </ul>
                                <button className="w-full py-2 bg-amber-500/10 text-amber-400 group-hover:bg-amber-600 group-hover:text-black rounded-lg transition-all font-bold text-sm">انتخاب طرح</button>
                            </div>
                        </div>
                    ) : (
                        <form onSubmit={handleSubmit} className="space-y-4 max-w-md mx-auto">
                            <div className="text-center mb-6 bg-slate-800/50 p-3 rounded-lg border border-slate-700">
                                <p className="text-xs text-slate-400 mb-1">طرح انتخاب شده:</p>
                                <p className="text-base font-bold text-cyan-400">{selectedPlan}</p>
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-400 mb-1">نام</label>
                                <input required type="text" value={formData.firstName} onChange={e => setFormData({...formData, firstName: e.target.value})} className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white focus:border-cyan-500 outline-none transition-colors text-sm" />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-400 mb-1">نام خانوادگی</label>
                                <input required type="text" value={formData.lastName} onChange={e => setFormData({...formData, lastName: e.target.value})} className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white focus:border-cyan-500 outline-none transition-colors text-sm" />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-400 mb-1">شماره موبایل</label>
                                <input required type="tel" dir="ltr" placeholder="09xxxxxxxxx" value={formData.mobile} onChange={e => setFormData({...formData, mobile: e.target.value})} className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white focus:border-cyan-500 outline-none transition-colors text-center font-mono text-sm" />
                            </div>
                            <div className="pt-4 flex gap-3">
                                <button type="button" onClick={() => setStep('plans')} className="flex-1 py-2 bg-slate-800 text-slate-300 rounded-lg hover:bg-slate-700 text-sm font-medium border border-slate-700">بازگشت</button>
                                <button type="submit" className="flex-[2] py-2 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white rounded-lg font-bold text-sm shadow-lg shadow-cyan-900/20">ثبت درخواست</button>
                            </div>
                        </form>
                    )}
                </div>
            </div>
        </div>
    );
};
