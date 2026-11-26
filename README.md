# Wardrobe OS — خزانتي الذكية

> **«كل قطعة في مكانها، وكل يوم بطقم مناسب.»**

نظام شخصي متكامل لإدارة خزانة الملابس، تتبع الارتداء، الغسيل، والسفر بين الإقامة الجامعية في **بومرداس** والمنزل العائلي في **بوسعادة**، مع بوت تلغرام يعمل سحابياً عبر **Supabase Edge Functions** ومزامنة فورية مع واجهة الويب.

---

## التقنيات المستخدمة

- **الواجهة الأمامية:** React 18, Vite, TypeScript, Tailwind CSS, shadcn/ui, Lucide Icons, React Router, TanStack Query.
- **القاعدة الخلفية والتخزين:** Supabase PostgreSQL, Supabase Auth, Supabase Storage (`clothes-photos` خاص), Supabase Realtime, RPC Functions, Row Level Security (RLS).
- **بوت التلغرام والتذكيرات:** Supabase Edge Functions (Deno / TypeScript) + Telegram Bot API (Webhook).
- **الطقس:** Open-Meteo API المجاني (بدون مفتاح مدفوع).

---

## التشغيل المحلي

1. تثبيت الحزم:
   ```bash
   npm install
   ```
2. إنشاء ملف `.env.local` انطلاقاً من `.env.example`:
   ```env
   VITE_SUPABASE_URL=https://your-project-ref.supabase.co
   VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
   VITE_APP_NAME=Wardrobe OS
   ```
3. تشغيل خادم التطوير:
   ```bash
   npm run dev
   ```

---

## إعداد Supabase

1. أنشئ مشروعاً جديداً على [Supabase](https://supabase.com).
2. طبّق ملف `supabase/schema.sql` أو المايغريشنز داخل `supabase/migrations/` بالترتيب عبر SQL Editor أو `supabase db push`.
3. **المصادقة (Auth):** أنشئ حسابك الشخصي من لوحة Authentication -> Users، وعطّل Public Signups لحماية الخصوصية.
4. **التخزين (Storage):** تأكد من وجود Bucket خاص باسم `clothes-photos` (يتم إنشاؤه تلقائياً في `202611260003_storage_and_cron.sql`).

---

## إعداد بوت التلغرام (بدون خادم محلي)

1. أنشئ البوت عبر `@BotFather` واحصل على `TELEGRAM_BOT_TOKEN`.
2. احصل على معرفك الرقمي عبر `@userinfobot` (`ALLOWED_TELEGRAM_ID`).
3. أضف المتغيرات السرية في Supabase Edge Functions:
   - `TELEGRAM_BOT_TOKEN`
   - `ALLOWED_TELEGRAM_ID`
   - `TELEGRAM_WEBHOOK_SECRET`
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `OWNER_USER_ID` (معرف المستخدم UUID من Supabase Auth)
   - `APP_URL` (رابط موقعك المنشور)
4. انشر الدوال:
   ```bash
   supabase functions deploy telegram-bot --no-verify-jwt
   supabase functions deploy send-reminders --no-verify-jwt
   ```
5. سجّل Webhook وأوامر البوت:
   ```bash
   node scripts/setup-telegram-webhook.mjs
   ```

---

## نقل المشروع إلى Lovable

1. ارفع المشروع إلى GitHub (تأكد من وجود `.gitignore` وعدم رفع `.env.local`).
2. استورد المستودع في Lovable.
3. أضف `VITE_SUPABASE_URL` و `VITE_SUPABASE_ANON_KEY` في إعدادات البيئة داخل Lovable.
4. **تنبيه:** نقل الكود إلى Lovable ينشر الواجهة الأمامية فقط؛ يجب نشر `telegram-bot` و `send-reminders` وتطبيق قاعدة البيانات في Supabase بشكل منفصل كما هو موضح في `DEPLOYMENT.md`.
