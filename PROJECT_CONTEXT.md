# PROJECT_CONTEXT.md — Wardrobe OS (خزانتي الذكية)

## هوية المشروع
- **الاسم:** Wardrobe OS — خزانتي الذكية
- **الشعار:** «كل قطعة في مكانها، وكل يوم بطقم مناسب.»
- **الهدف:** تطبيق شخصي حقيقي لإدارة الملابس بين الإقامة الجامعية والبيت العائلي مع بوت تلغرام متزامن لحظياً.

## سياق المستخدم
- طالب جامعي جزائري يدرس ويسكن في الإقامة الجامعية في **بومرداس**.
- المنزل العائلي في **بوسعادة** (يعود إليه كل أسبوعين إلى شهر تقريباً).
- تُجمع الملابس المتسخة في الإقامة، وتُغسل في البيت عند العودة، ثم تُعاد القطع النظيفة المختارة إلى الإقامة مع إمكانية ترك قطع أخرى في البيت دون خلطها بملابس البيت الدائمة.
- التصنيفات الأساسية: الجامعة (`university`)، الرياضة (`sport`)، الإقامة (`dorm`)، الخروج (`casual`)، النوم (`sleep`)، المناسبات الرسمية (`formal`).

## المعمارية
- **Frontend:** React + Vite + TypeScript + Tailwind CSS + shadcn/ui + React Router + TanStack Query (Arabic RTL, Mobile-First, Light/Dark Mode).
- **Backend:** Supabase PostgreSQL + RLS + RPC Functions (`wear_clothing_item`, `wear_outfit`, `remove_worn_item`, `remove_all_worn_items`, `create_laundry_batch`, `update_laundry_batch_stage`, `create_travel_session`, `toggle_travel_item_packed`, `confirm_travel_arrival`, `cancel_travel_session`, `get_wardrobe_summary`).
- **Storage:** Private bucket `clothes-photos` مع Signed URLs وضغط الصور.
- **Telegram Bot:** `supabase/functions/telegram-bot/index.ts` يعمل عبر Webhook مع حماية `TELEGRAM_WEBHOOK_SECRET` و `ALLOWED_TELEGRAM_ID` و `processed_telegram_updates`.
- **Reminders:** `supabase/functions/send-reminders/index.ts` بتوقيت `Africa/Algiers`.
- **AI Policy:** محرك اقتراح أطقم محلي (`src/lib/outfit-engine.ts` و `supabase/functions/_shared/outfitScorer.ts`) بدون خدمات ذكاء اصطناعي مدفوعة، مع واجهة `OutfitRecommendationProvider` قابلة للتوسعة مستقبلاً.
