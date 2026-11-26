import {
  callRpc,
  constantTimeEqual,
  createSupabaseAdmin,
  getLocalDateTimeParts,
  getOrCreateOwnerSettings,
  loadReminderEnv,
  type ClothingRow,
  type ItemType,
  type ReminderEnv,
  type TravelSessionRow,
  type UserSettingsRow,
  type WardrobeSummary,
} from "../_shared/supabaseAdmin.ts";
import {
  buildInlineKeyboard,
  cbButton,
  escapeHtml,
  sendMessage,
  truncateLabel,
  type TelegramInlineButton,
  type TelegramInlineKeyboardMarkup,
} from "../_shared/telegramApi.ts";

const ITEM_TYPE_AR: Record<ItemType, string> = {
  top: "قطع علوية",
  bottom: "سراويل",
  outerwear: "جاكيتات",
  shoes: "أحذية",
  underwear: "ملابس داخلية",
  socks: "جوارب",
  accessories: "إكسسوارات",
  other: "أخرى",
};

function parseDailyReminderMinutes(timeStr: string | null | undefined, fallback = 22 * 60): number {
  if (!timeStr) return fallback;
  const [hStr, mStr] = timeStr.split(":");
  const h = Number(hStr);
  const m = Number(mStr ?? 0);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return fallback;
  return h * 60 + m;
}

function getIsoWeekKey(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  const dayNum = dt.getUTCDay() || 7;
  dt.setUTCDate(dt.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((dt.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${dt.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

async function tryClaimReminder(
  supabase: ReturnType<typeof createSupabaseAdmin>,
  userId: string,
  reminderType: string,
  reminderKey: string,
): Promise<boolean> {
  const { error } = await supabase.from("reminder_logs").insert({
    user_id: userId,
    reminder_type: reminderType,
    reminder_key: reminderKey,
  });

  if (!error) return true;
  if (error.code === "23505") return false;
  throw new Error(`reminder_logs insert failed: ${error.message}`);
}

async function releaseReminderClaim(
  supabase: ReturnType<typeof createSupabaseAdmin>,
  userId: string,
  reminderType: string,
  reminderKey: string,
): Promise<void> {
  try {
    await supabase
      .from("reminder_logs")
      .delete()
      .eq("user_id", userId)
      .eq("reminder_type", reminderType)
      .eq("reminder_key", reminderKey);
  } catch {
    // Ignore cleanup error
  }
}

async function sendDedupedReminder(
  supabase: ReturnType<typeof createSupabaseAdmin>,
  botToken: string,
  userId: string,
  chatId: number,
  reminderType: string,
  reminderKey: string,
  htmlText: string,
  keyboard?: TelegramInlineKeyboardMarkup,
): Promise<boolean> {
  const claimed = await tryClaimReminder(supabase, userId, reminderType, reminderKey);
  if (!claimed) return false;

  try {
    await sendMessage(botToken, chatId, htmlText, keyboard);
    return true;
  } catch (err) {
    await releaseReminderClaim(supabase, userId, reminderType, reminderKey);
    throw err;
  }
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === "GET") {
    return new Response(JSON.stringify({ ok: true, service: "wardrobe-os-send-reminders" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ ok: false, error: "Method not allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json" },
    });
  }

  let env: ReminderEnv;
  try {
    env = loadReminderEnv();
  } catch (err) {
    return new Response(
      JSON.stringify({ ok: false, error: err instanceof Error ? err.message : "Configuration error" }),
      { status: 500, headers: { "Content-Type": "application/json" } },
    );
  }

  // Verify REMINDER_CRON_SECRET via x-cron-secret or Authorization: Bearer
  const cronHeader = req.headers.get("x-cron-secret")?.trim() ?? "";
  const authHeader = req.headers.get("authorization")?.trim() ?? "";
  const bearerSecret = authHeader.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : "";
  const providedSecret = cronHeader || bearerSecret;

  if (!providedSecret || !constantTimeEqual(providedSecret, env.reminderCronSecret)) {
    return new Response(JSON.stringify({ ok: false, error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const supabase = createSupabaseAdmin(env.supabaseUrl, env.supabaseServiceRoleKey);

  try {
    const ownerSettings = await getOrCreateOwnerSettings(
      supabase,
      env.ownerUserId,
      env.allowedTelegramId,
    );

    const { data: settingsRows, error: settingsErr } = await supabase
      .from("user_settings")
      .select("*")
      .not("telegram_id", "is", null);

    if (settingsErr) {
      throw new Error(`Failed loading user_settings: ${settingsErr.message}`);
    }

    const users: UserSettingsRow[] =
      settingsRows && settingsRows.length > 0
        ? (settingsRows as UserSettingsRow[])
        : [ownerSettings];

    const results: Array<{ user_id: string; sent: string[]; skipped: string[] }> = [];
    const now = new Date();

    for (const settings of users) {
      const chatId =
        settings.telegram_id ??
        (settings.user_id === env.ownerUserId ? env.allowedTelegramId : null);
      if (!chatId || Number.isNaN(chatId)) continue;

      const sent: string[] = [];
      const skipped: string[] = [];
      const local = getLocalDateTimeParts(now, settings.timezone || "Africa/Algiers");
      const isoWeek = getIsoWeekKey(local.dateKey);
      const locationAr =
        settings.current_location === "dorm"
          ? `الإقامة (${settings.university_city || "بومرداس"})`
          : `البيت (${settings.home_city || "بوسعادة"})`;

      const { data: clothesRows, error: clothesErr } = await supabase
        .from("clothes")
        .select("*")
        .eq("user_id", settings.user_id);

      if (clothesErr) {
        throw new Error(`Failed loading clothes: ${clothesErr.message}`);
      }
      const items = (clothesRows ?? []) as ClothingRow[];

      // 1. End-of-day wearing reminder (default 22:00 Africa/Algiers)
      if (settings.daily_reminder_enabled) {
        const targetMins = parseDailyReminderMinutes(settings.daily_reminder_time, 22 * 60);
        const wearingItems = items.filter((i) => i.status === "wearing");
        if (local.totalMinutes >= targetMins && wearingItems.length > 0) {
          const listText = wearingItems
            .slice(0, 8)
            .map((it, idx) => `${idx + 1}. <b>${escapeHtml(it.name)}</b> (${it.wear_count}/${it.max_wears})`)
            .join("\n");

          const rows: TelegramInlineButton[][] = wearingItems.slice(0, 4).map((it) => [
            cbButton(`🔄 ${truncateLabel(it.name, 14)} نظيف`, `rm:c:${it.id}`),
            cbButton(`🧺 ${truncateLabel(it.name, 14)} متسخ`, `rm:d:${it.id}`),
          ]);
          rows.push([
            cbButton("✅ الكل نظيف للخزانة", "rm:ac"),
            cbButton("🧺 الكل متسخ", "rm:ad"),
          ]);
          rows.push([
            cbButton("👤 إدارة ما أرتديه", "menu:wearing"),
            cbButton("🏠 الرئيسية", "menu:home"),
          ]);

          const body =
            "🌙 <b>تذكير نهاية اليوم</b>\n\n" +
            "راك ما زلت مسجل بلي لابس هذه الملابس، واش حالتها الآن؟\n\n" +
            listText;

          const didSend = await sendDedupedReminder(
            supabase,
            env.telegramBotToken,
            settings.user_id,
            chatId,
            "daily_wearing",
            local.dateKey,
            body,
            buildInlineKeyboard(rows),
          );
          if (didSend) sent.push("daily_wearing");
          else skipped.push("daily_wearing");
        }
      }

      // 2. Low clean stock reminder at current_location (08:00 - 21:59)
      if (settings.low_stock_reminder_enabled && local.hour >= 8 && local.hour <= 21 && items.length > 0) {
        const summary = await callRpc<WardrobeSummary>(supabase, "get_wardrobe_summary", {
          p_user_id: settings.user_id,
        });

        const coreTypes: ItemType[] = ["top", "bottom", "underwear", "socks"];
        const lowTypes = (summary.low_stock_types ?? []).filter(
          (entry) => coreTypes.includes(entry.item_type) && entry.total_count > 0,
        );

        const cleanAtCurrent = items.filter(
          (i) => i.location === settings.current_location && i.status === "clean",
        );
        const hasUniClothes = items.some((i) =>
          (i.categories?.length ? i.categories : [i.category]).includes("university"),
        );
        const uniCleanCount = cleanAtCurrent.filter((i) =>
          (i.categories?.length ? i.categories : [i.category]).includes("university"),
        ).length;
        const uniLow = settings.current_location === "dorm" && hasUniClothes && uniCleanCount <= 1;

        if (lowTypes.length > 0 || uniLow) {
          const details: string[] = lowTypes.map(
            (t) =>
              `• ${ITEM_TYPE_AR[t.item_type] ?? t.item_type}: متبقي <b>${t.clean_count}</b> نظيفة فقط (الحد: ${t.threshold})`,
          );
          if (uniLow) {
            details.push(`• ملابس الجامعة النظيفة في الإقامة: متبقي <b>${uniCleanCount}</b> فقط`);
          }

          const body =
            `⚠️ <b>تنبيه نقص الملابس النظيفة</b>\n\n` +
            `بقالك عدد قليل من الملابس النظيفة في <b>${escapeHtml(locationAr)}</b>.\n\n` +
            details.join("\n");

          const didSend = await sendDedupedReminder(
            supabase,
            env.telegramBotToken,
            settings.user_id,
            chatId,
            "low_stock",
            `${local.dateKey}:${settings.current_location}`,
            body,
            buildInlineKeyboard([
              [cbButton("🧺 إدارة الغسيل", "menu:laundry"), cbButton("🛒 قائمة النواقص", "menu:shopping")],
              [cbButton("🏠 القائمة الرئيسية", "menu:home")],
            ]),
          );
          if (didSend) sent.push("low_stock");
          else skipped.push("low_stock");
        }
      }

      // 3. Accumulated dirty clothes reminder (09:00 - 21:59, once per ISO week)
      if (settings.laundry_reminder_enabled && local.hour >= 9 && local.hour <= 21) {
        const dirtyDormCount = items.filter(
          (i) => i.status === "dirty" && i.location === "dorm",
        ).length;
        const inLaundryBagCount = items.filter((i) => i.location === "laundry_bag").length;
        const dirtyThreshold = Math.max(4, (settings.low_stock_threshold ?? 3) + 2);

        if (dirtyDormCount >= dirtyThreshold || inLaundryBagCount >= 6) {
          const body =
            "🧺 <b>تذكير الغسيل</b>\n\n" +
            `تراكمت عندك <b>${dirtyDormCount}</b> قطعة متسخة في الإقامة` +
            (inLaundryBagCount > 0 ? ` و<b>${inLaundryBagCount}</b> قطعة في حقيبة الغسيل` : "") +
            ".\nجهّز حقيبة الغسيل لرحلة بوسعادة القادمة!";

          const didSend = await sendDedupedReminder(
            supabase,
            env.telegramBotToken,
            settings.user_id,
            chatId,
            "laundry_accumulated",
            isoWeek,
            body,
            buildInlineKeyboard([
              [cbButton("🧺 ضع المتسخ في الحقيبة", "lb:nall")],
              [cbButton("🧼 إدارة الغسيل", "menu:laundry"), cbButton("🧳 تخطيط رحلة", "menu:travel")],
            ]),
          );
          if (didSend) sent.push("laundry_accumulated");
          else skipped.push("laundry_accumulated");
        }
      }

      // 4. Upcoming planned travel reminder (today or tomorrow)
      if (settings.travel_reminder_enabled && local.hour >= 8 && local.hour <= 21) {
        const { data: travels, error: trErr } = await supabase
          .from("travel_sessions")
          .select("*")
          .eq("user_id", settings.user_id)
          .in("status", ["planning", "packed"])
          .in("planned_date", [local.dateKey, local.tomorrowDateKey]);

        if (trErr) {
          throw new Error(`Failed loading travel_sessions: ${trErr.message}`);
        }

        for (const trip of (travels ?? []) as TravelSessionRow[]) {
          const whenKey = trip.planned_date === local.dateKey ? "today" : "tomorrow";
          const whenAr = whenKey === "today" ? "اليوم" : "غداً";
          const originAr = trip.origin === "dorm" ? "الإقامة (بومرداس)" : "البيت (بوسعادة)";
          const destAr = trip.destination === "home" ? "البيت (بوسعادة)" : "الإقامة (بومرداس)";

          const body =
            `🧳 <b>تذكير السفر (${whenAr})</b>\n\n` +
            `رحلتك المخططة من <b>${originAr}</b> إلى <b>${destAr}</b> بتاريخ <code>${trip.planned_date}</code>.\n` +
            `رايح ل${destAr}؟ نعاونك تجهز حقيبتك، وما تنساش تأكد وصولك قبل تحديث مكان الملابس.`;

          const didSend = await sendDedupedReminder(
            supabase,
            env.telegramBotToken,
            settings.user_id,
            chatId,
            "travel_upcoming",
            `${trip.id}:${whenKey}`,
            body,
            buildInlineKeyboard([
              [cbButton("🎒 فتح قائمة التحضير", `tr:v:${trip.id}`)],
              [cbButton("✅ تأكيد الوصول", `tr:arr:${trip.id}`), cbButton("🏠 الرئيسية", "menu:home")],
            ]),
          );
          if (didSend) sent.push(`travel_upcoming:${trip.id}`);
          else skipped.push(`travel_upcoming:${trip.id}`);
        }
      }

      results.push({ user_id: settings.user_id, sent, skipped });
    }

    return new Response(
      JSON.stringify({ ok: true, checked_users: users.length, results }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  } catch (err) {
    return new Response(
      JSON.stringify({
        ok: false,
        error: err instanceof Error ? err.message : "Reminder processing failed",
      }),
      { status: 500, headers: { "Content-Type": "application/json" } },
    );
  }
});
