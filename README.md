# سیستم مغایرت‌گیری (Moghayerat)

ابزار مغایرت‌گیری حسابداری و بانکی: دو لیست تراکنش (دفتر و بانک) را تطبیق می‌دهد و مغایرت‌ها را نشان می‌دهد.

## ساختار پروژه

| مسیر | توضیح |
|---|---|
| `packages/core` | موتور تطبیق (TypeScript خالص، بدون وابستگی به UI) + تست و بنچمارک |
| `src/` + `index.html` | فرانت‌اند React/Vite (حالت مرورگر، بدون سرور) |
| `apps/api` | بک‌اند چندشرکتی: Fastify + PostgreSQL (Row Level Security) + Worker |
| `netlify/functions` | پراکسی Gemini (اختیاری) |
| `docker-compose.yml` | اجرای کامل بک‌اند با یک دستور |

## راه‌اندازی سریع

### حالت ۱: فقط فرانت‌اند (بدون سرور)
```bash
cp .env.example .env     # VITE_CLERK_PUBLISHABLE_KEY را تنظیم کنید
npm install
npm run dev
```

### حالت ۲: بک‌اند کامل (چندشرکتی)
در Clerk باید JWT template/Session token شامل `org_id` و `org_role` باشد (Organizations فعال).
```bash
cp .env.example .env     # JWT_SECRET یا JWKS_URL را تنظیم کنید
docker compose up --build
curl localhost:8080/healthz
```

### تست
```bash
npm test      # موتور (بدون نیاز به دیتابیس) + API (نیاز به PostgreSQL)
```
تست‌های API به یک PostgreSQL نیاز دارند. به‌صورت پیش‌فرض آدرس `postgres://postgres:pg@localhost:5433/postgres` است
(`TEST_PG_SUPERUSER_URL` برای تغییر). برای اجرای سریع:
`docker run -d -e POSTGRES_PASSWORD=pg -p 5433:5432 postgres:16`

## معماری بک‌اند

- **چندشرکتی:** همه جدول‌ها `org_id` دارند و با Row Level Security در PostgreSQL محافظت می‌شوند. هر درخواست در یک تراکنش با `app.org_id` همان شرکت اجرا می‌شود؛ حتی با باگ در کد، داده شرکت‌ها قاطی نمی‌شود.
  > کاربر دیتابیس runtime **نباید** superuser باشد، وگرنه RLS دور زده می‌شود (docker-compose این را رعایت می‌کند).
- **احراز هویت:** JWT. با `JWKS_URL` (مثلاً Clerk) یا `JWT_SECRET` (self-host/توسعه). claimهای `org_id` و `org_role` لازم‌اند. نقش‌ها: `admin`، `accountant` (نوشتن)، `viewer` (فقط خواندن).
- **پردازش:** درخواست `run` کار را در صف (جدول `sessions`، با `FOR UPDATE SKIP LOCKED`) قرار می‌دهد و Worker آن را اجرا می‌کند. می‌توان چند نمونه API/Worker اجرا کرد. هر شرکت سقف کار همزمان (`max_concurrent_jobs`) و سقف ردیف (`max_rows_per_session`) دارد.
- **همکاری همزمان:** هر تغییر دستی با `version` جلسه کنترل می‌شود (optimistic locking)؛ تغییر هم‌زمان خطای 409 می‌دهد. هر تراکنش حداکثر در یک تطبیق است (UNIQUE در دیتابیس).
- **ممیزی:** همه تغییرات در `audit_log` ثبت می‌شوند (`GET /audit`).
- مبالغ به‌صورت **ریال صحیح** (`bigint`) ذخیره می‌شوند.

### API

| متد | مسیر | توضیح |
|---|---|---|
| POST | `/sessions` | ایجاد جلسه `{name, options}` |
| GET | `/sessions`, `/sessions/:id` | لیست / وضعیت و شمارنده‌ها |
| POST | `/sessions/:id/transactions` | افزودن ردیف‌ها `{side:'A'|'B', rows:[…]}` (حداکثر ۲۰هزار در هر درخواست) |
| POST | `/sessions/:id/run` | قرار دادن در صف پردازش |
| GET | `/sessions/:id/result?section=matches|unmatchedA|unmatchedB&limit&offset` | نتیجه با صفحه‌بندی |
| POST | `/sessions/:id/matches` | تطبیق دستی `{version, a:[ids], b:[ids]}` |
| DELETE | `/sessions/:id/matches/:matchId?version=` | لغو تطبیق |
| GET | `/audit?sessionId=` | گزارش ممیزی |

## وضعیت و محدودیت‌های فعلی
- فرانت‌اند به API متصل شد (`src/services/apiClient.ts`). با تنظیم `VITE_API_URL` پردازش در سرور انجام می‌شود (کاربر باید یک «سازمان» فعال در Clerk داشته باشد و `CORS_ORIGINS` در API تنظیم شده باشد). اگر سرور در دسترس نباشد، به‌صورت خودکار پردازش در مرورگر انجام می‌شود. بدون `VITE_API_URL` همه‌چیز مثل قبل در مرورگر اجرا می‌شود.
- دکمه «تطبیق پیشرفته» و تطبیق/لغو دستی در UI هنوز محلی‌اند و در سرور ذخیره نمی‌شوند (endpointهای آن در API آماده است).
- فایل اکسل سمت کلاینت خوانده و به‌صورت JSON ارسال می‌شود (آپلود مستقیم به S3 و پارس سمت سرور در مراحل بعد).
- تطبیق چند‌به‌چند (many-to-many) پیاده‌سازی نشده؛ یک‌به‌چند و چند‌به‌یک موجودند.
- صورتحساب/پلن‌ها و SSE پیشرفت هنوز اضافه نشده‌اند.
