# DEPLOYMENT.md — دليل النشر الكامل

> **ملاحظة مهمة:** رفع المشروع إلى GitHub أو استيراده في Lovable ينشر **الواجهة الأمامية فقط**. يجب إعداد قاعدة البيانات ونشر Edge Functions وتفعيل Webhook في Supabase بشكل مستقل.

## 1. إعداد Supabase
1. أنشئ مشروعاً في Supabase.
2. نفّذ `supabase/schema.sql` في SQL Editor (أو شغّل `supabase db push` لتطبيق `supabase/migrations/`).
3. أنشئ حسابك من `Authentication -> Users` وأغلق التسجيل العام (`Enable email signup = OFF`).
4. انسخ `UUID` الخاص بحسابك لاستخدامه كـ `OWNER_USER_ID`.

## 2. نشر Edge Functions
```bash
supabase login
supabase link --project-ref <YOUR_PROJECT_REF>

supabase secrets set \
  TELEGRAM_BOT_TOKEN=<TOKEN> \
  ALLOWED_TELEGRAM_ID=<YOUR_TELEGRAM_ID> \
  TELEGRAM_WEBHOOK_SECRET=<RANDOM_SECRET> \
  OWNER_USER_ID=<YOUR_AUTH_USER_UUID> \
  APP_URL=<YOUR_DEPLOYED_WEB_URL>

supabase functions deploy telegram-bot --no-verify-jwt
supabase functions deploy send-reminders --no-verify-jwt
```

## 3. تسجيل Telegram Webhook والأوامر
اضبط متغيرات البيئة محلياً ثم نفّذ:
```bash
node scripts/setup-telegram-webhook.mjs
```

## 4. جدولة التذكيرات (Cron)
يمكن جدولة `send-reminders` عبر `pg_cron` + `pg_net` في Supabase أو أي مجدول HTTP مجاني يستدعي الدالة كل ساعة أو عند الساعة 22:00 بتوقيت `Africa/Algiers`.

## 5. النشر على GitHub و Lovable
1. ارفع المستودع إلى GitHub (تأكد أن `.env.local` مستبعد عبر `.gitignore`).
2. استورد المستودع في Lovable وأضف:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `VITE_APP_NAME=Wardrobe OS`
3. تحقق من تسجيل الدخول، إضافة قطعة، واختبار `/start` و `/help` في بوت التلغرام.
