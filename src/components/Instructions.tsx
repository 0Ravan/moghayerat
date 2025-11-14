
import React from 'react';

export const Instructions: React.FC = () => {
  return (
    <details className="bg-slate-800 border border-slate-700 rounded-lg p-4 cursor-pointer">
      <summary className="font-semibold text-lg text-slate-200">
        راهنمای آماده‌سازی فایل‌ها (اینجا کلیک کنید)
      </summary>
      <div className="mt-4 text-slate-400 space-y-2 prose prose-invert prose-p:my-1">
        <p>برای بهترین نتیجه، لطفاً اطمینان حاصل کنید که فایل‌های اکسل شما شرایط زیر را دارند:</p>
        <ul>
          <li><strong>سطر اول</strong> باید شامل عناوین ستون‌ها باشد.</li>
          <li>ستون‌های زیر برای پردازش ضروری هستند:
            <ul>
              <li><strong>تاریخ:</strong> ستونی با عنوان «تاریخ» یا `date`.</li>
              <li><strong>شرح:</strong> ستونی با عنوان «شرح» یا `description`.</li>
              <li><strong>بدهکار:</strong> ستونی با عنوان «بدهکار» یا `debit`.</li>
              <li><strong>بستانکار:</strong> ستونی با عنوان «بستانکار» یا `credit`.</li>
            </ul>
          </li>
          <li>سیستم به صورت هوشمند ستون‌ها را بر اساس این نام‌ها شناسایی می‌کند.</li>
          <li>مطمئن شوید که مقادیر عددی (بدهکار/بستانکار) بدون جداکننده هزارگان (کاما) و با فرمت عددی صحیح وارد شده باشند.</li>
        </ul>
      </div>
    </details>
  );
};
