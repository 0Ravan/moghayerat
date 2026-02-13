
# Change Log
تمامی تغییرات پروژه در این فایل ثبت می‌شود تا از نگهداری امکانات قبلی و مسیر توسعه اطمینان حاصل شود.

## [2024-05-28] - feat: implemented custom Clerk UI, particles background, and dynamic table widths
- **Custom Login Form**: Replaced generic Clerk `<SignIn />` with a fully custom, single-step form using `useSignIn` hook.
  - Matches the dark theme (`#251A1A` card, `#190F0F` inputs).
  - Removed all social login and sign-up buttons.
  - Added a yellow warning notice box.
- **Dynamic Table Widths**: Refactored `TransactionTable.tsx` to use `table-auto` instead of `table-fixed`.
  - Columns (Date, Amount, Row, Tracking) now use `whitespace-nowrap` to auto-fit content.
  - Description column header set to `w-full` to take remaining space, while data cells remain fixed at `300px` with truncation.
- **Visual Enhancements**: Added animated particles background to the main app dashboard.

## [2024-05-28] - حذف تعرفه اشتراک (Removed Plan Request)
- **پاکسازی صفحه ورود**: دکمه و مودال درخواست اشتراک از صفحه ورود حذف شد تا تمرکز بر ورود کاربران باشد.
- **ورود استاندارد**: استفاده از فرم استاندارد Clerk (ابتدا ایمیل/نام کاربری) بدون نمایش کادر رمز عبور در مرحله اول.

## [2024-05-28] - به‌روزرسانی صفحه ورود و درخواست اشتراک (Login UI & Plan Request)
- **متن هشدار (Notice Box)**: اضافه شدن کادر توضیحات در صفحه ورود برای اطلاع‌رسانی نحوه دریافت نام کاربری.
- **درخواست اشتراک**: اضافه شدن دکمه و مودال `PlanRequest` جهت نمایش دو پلن (پایه و سازمانی) و فرم ثبت درخواست (نام و موبایل).
- **امضا (Signature)**: اضافه شدن امضای توسعه‌دهنده به صفحه ورود.

## [2024-05-28] - ثابت کردن عرض ستون شرح (Fixed Description Width)
- **عرض ثابت ۳۰۰ پیکسل**: ستون شرح در تمامی جداول (تطبیق یافته، مغایرت، آینه‌ای) دارای عرض ثابت `300px` شد.
- **شکستن متن**: خاصیت `whitespace-nowrap` از ستون شرح حذف و `break-words` اضافه شد تا متن‌های طولانی باعث بهم ریختگی نشوند.
- **سایر ستون‌ها**: بقیه ستون‌ها همچنان به صورت Auto-Fit باقی ماندند.

## [2024-05-28] - طراحی اختصاصی صفحه ورود (Custom UI for Clerk Login)
- **استایل‌دهی**: تغییر پس‌زمینه صفحه ورود به `#190F0F` و اضافه کردن کانتینر مرکزی با افکت‌های بصری.
- **مخفی‌سازی دکمه‌ها**: استفاده از `appearance` در Clerk برای مخفی کردن دکمه‌های ورود با گوگل (`socialButtonsRoot: "hidden"`) و لینک ثبت‌نام.
- **متن سفارشی**: اضافه شدن عنوان "سامانه هوشمند مغایرت‌گیری روان" به صفحه ورود.

## [2024-05-28] - افزودن سیستم احراز هویت Clerk (Added Clerk Auth)
- **دیوار ورود (Login Wall)**: اضافه شدن `ClerkProvider` و کامپوننت‌های `SignIn/SignedOut` در `App.tsx` برای محافظت از اپلیکیشن.
- **حذف ثبت‌نام (No Sign-Up)**: گزینه ثبت‌نام در صفحه ورود مخفی شد (`footerAction: "hidden"`).
- **پروفایل کاربری**: اضافه شدن `UserButton` به هدر برنامه.

## [2024-05-28] - بهینه‌سازی عرض ستون‌ها (Smart Column Sizing)
- **Auto-Fit**: تمامی ستون‌ها به صورت پویا بر اساس محتوا تغییر سایز می‌دهند (به جز شرح).
- **Compact UI**: کاهش پدینگ سلول‌ها برای نمایش اطلاعات بیشتر.
