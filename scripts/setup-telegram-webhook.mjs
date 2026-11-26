#!/usr/bin/env node
/**
 * Registers the Telegram Bot Webhook and all 22 slash commands for Wardrobe OS.
 * Usage:
 *   TELEGRAM_BOT_TOKEN=... SUPABASE_URL=... TELEGRAM_WEBHOOK_SECRET=... node scripts/setup-telegram-webhook.mjs [--drop-pending]
 * Automatically loads `.env.local` or `.env` if present in the workspace root.
 */

import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const BOT_COMMANDS = [
  { command: "start", description: "القائمة الرئيسية وحالة الخزانة" },
  { command: "add", description: "إضافة قطعة ملابس جديدة" },
  { command: "outfit", description: "اقتراح طقم ذكي حسب الجو والمناسبة" },
  { command: "wearing", description: "عرض وإدارة ما أرتديه الآن" },
  { command: "clothes", description: "تصفح كل الملابس" },
  { command: "clean", description: "الملابس النظيفة الجاهزة" },
  { command: "dirty", description: "الملابس المتسخة وحقيبة الغسيل" },
  { command: "laundry", description: "إدارة الغسيل والدفعات" },
  { command: "washed", description: "تسجيل الغسل والعودة للإقامة" },
  { command: "home", description: "الملابس الموجودة في البيت (بوسعادة)" },
  { command: "dorm", description: "الملابس الموجودة في الإقامة (بومرداس)" },
  { command: "travel", description: "التخطيط للسفر وتجهيز الحقيبة" },
  { command: "arrived", description: "تأكيد الوصول ونقل الملابس" },
  { command: "favorites", description: "الملابس والأطقم المفضلة" },
  { command: "history", description: "سجل اللبس والنشاطات الأخيرة" },
  { command: "stats", description: "إحصائيات الخزانة والاستهلاك" },
  { command: "shopping", description: "قائمة المشتريات والنواقص" },
  { command: "settings", description: "الإعدادات والموقع الحالي" },
  { command: "reminders", description: "التذكيرات الذكية وحالتها" },
  { command: "web", description: "فتح تطبيق الويب" },
  { command: "cancel", description: "إلغاء العملية الحالية" },
  { command: "help", description: "مركز المساعدة والأمثلة التفاعلية" },
];

function loadDotEnv(filePath) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

async function telegramPost(token, method, payload) {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!data.ok) {
    throw new Error(`Telegram ${method} failed (${data.error_code ?? res.status}): ${data.description ?? "unknown"}`);
  }
  return data.result;
}

async function main() {
  const cwd = process.cwd();
  loadDotEnv(path.join(cwd, ".env.local"));
  loadDotEnv(path.join(cwd, ".env"));

  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL)?.trim();
  const webhookSecret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
  const appUrl = process.env.APP_URL?.trim();
  const dropPending = process.argv.includes("--drop-pending");

  const missing = [];
  if (!botToken) missing.push("TELEGRAM_BOT_TOKEN");
  if (!supabaseUrl) missing.push("SUPABASE_URL");
  if (!webhookSecret) missing.push("TELEGRAM_WEBHOOK_SECRET");

  if (missing.length > 0) {
    console.error(`Missing required environment variables: ${missing.join(", ")}`);
    console.error(
      "Example:\n  TELEGRAM_BOT_TOKEN=... SUPABASE_URL=https://<ref>.supabase.co TELEGRAM_WEBHOOK_SECRET=... node scripts/setup-telegram-webhook.mjs",
    );
    process.exit(1);
  }

  const normalizedSupabaseUrl = supabaseUrl.replace(/\/$/, "");
  const webhookUrl = `${normalizedSupabaseUrl}/functions/v1/telegram-bot`;

  console.log(`Configuring Telegram webhook -> ${webhookUrl}`);
  await telegramPost(botToken, "setWebhook", {
    url: webhookUrl,
    secret_token: webhookSecret,
    allowed_updates: ["message", "callback_query"],
    drop_pending_updates: dropPending,
  });

  console.log(`Registering ${BOT_COMMANDS.length} bot commands...`);
  await telegramPost(botToken, "setMyCommands", {
    commands: BOT_COMMANDS,
  });

  if (appUrl && appUrl.startsWith("https://")) {
    console.log("Setting Telegram chat menu button...");
    await telegramPost(botToken, "setChatMenuButton", {
      menu_button: {
        type: "web_app",
        text: "فتح الخزانة",
        web_app: { url: appUrl },
      },
    });
  }

  const info = await telegramPost(botToken, "getWebhookInfo", {});
  console.log("Webhook configured successfully:");
  console.log(
    JSON.stringify(
      {
        url: info.url,
        has_custom_certificate: info.has_custom_certificate,
        pending_update_count: info.pending_update_count,
        allowed_updates: info.allowed_updates,
        last_error_message: info.last_error_message ?? null,
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error("Webhook setup failed:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});
