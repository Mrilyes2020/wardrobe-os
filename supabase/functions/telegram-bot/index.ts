import { renderHelpPage } from "../_shared/helpCenter.ts";
import { buildComboSignature, recommendOutfit, type OutfitSlot } from "../_shared/outfitScorer.ts";
import {
  callRpc,
  claimTelegramUpdate,
  clearBotSession,
  constantTimeEqual,
  createSupabaseAdmin,
  deleteClothingPhoto,
  getBotSession,
  getOrCreateOwnerSettings,
  getSignedPhotoUrl,
  loadBotEnv,
  uploadClothingPhoto,
  upsertBotSession,
  type ActivityLogRow,
  type BotEnv,
  type BotSessionRow,
  type Category,
  type ClothingLocation,
  type ClothingRow,
  type ClothingStatus,
  type ItemType,
  type LaundryBatchItemRow,
  type LaundryBatchRow,
  type OutfitRow,
  type OutfitWithItemsRow,
  type RpcActionResult,
  type Season,
  type ShoppingItemRow,
  type TravelItemRow,
  type TravelLocation,
  type TravelSessionRow,
  type UserSettingsRow,
  type WardrobeSummary,
  type WearHistoryRow,
} from "../_shared/supabaseAdmin.ts";
import {
  answerCallbackQuery,
  buildInlineKeyboard,
  cbButton,
  editOrSend,
  escapeHtml,
  getTelegramFileBytes,
  sendMessage,
  sendPhoto,
  truncateLabel,
  urlButton,
  type TelegramInlineButton,
  type TelegramMessage,
  type TelegramUpdate,
} from "../_shared/telegramApi.ts";
import { planReturnToDorm, planTripToHome } from "../_shared/travelPlanner.ts";
import { fetchCityWeather } from "../_shared/weatherClient.ts";

const ITEM_TYPE_META: Record<ItemType, { label: string; emoji: string; defaultMaxWears: number }> = {
  top: { label: "قطعة علوية", emoji: "👕", defaultMaxWears: 2 },
  bottom: { label: "سروال / بنطلون", emoji: "👖", defaultMaxWears: 4 },
  outerwear: { label: "جاكيت / معطف", emoji: "🧥", defaultMaxWears: 6 },
  shoes: { label: "حذاء", emoji: "👟", defaultMaxWears: 10 },
  underwear: { label: "ملابس داخلية", emoji: "🩲", defaultMaxWears: 1 },
  socks: { label: "جوارب", emoji: "🧦", defaultMaxWears: 1 },
  accessories: { label: "إكسسوارات", emoji: "🧢", defaultMaxWears: 8 },
  other: { label: "أخرى", emoji: "👔", defaultMaxWears: 2 },
};

const CATEGORY_META: Record<Category, { label: string; emoji: string }> = {
  university: { label: "الجامعة", emoji: "🎓" },
  casual: { label: "كاجوال", emoji: "😎" },
  dorm: { label: "الإقامة", emoji: "🏠" },
  sport: { label: "الرياضة", emoji: "⚽" },
  sleep: { label: "النوم", emoji: "🌙" },
  formal: { label: "رسمي", emoji: "🤵" },
};

const LOCATION_META: Record<ClothingLocation, { label: string; shortLabel: string; emoji: string }> = {
  dorm: { label: "الإقامة الجامعية (بومرداس)", shortLabel: "الإقامة", emoji: "🏢" },
  home: { label: "البيت (بوسعادة)", shortLabel: "البيت", emoji: "🏡" },
  laundry_bag: { label: "حقيبة الغسيل", shortLabel: "حقيبة الغسيل", emoji: "🧺" },
  travel_bag: { label: "حقيبة السفر", shortLabel: "حقيبة السفر", emoji: "🎒" },
};

const STATUS_META: Record<ClothingStatus, { label: string; emoji: string }> = {
  clean: { label: "نظيفة", emoji: "✅" },
  wearing: { label: "أرتديها الآن", emoji: "👤" },
  dirty: { label: "متسخة", emoji: "🧺" },
  washing: { label: "قيد الغسيل", emoji: "🫧" },
  drying: { label: "قيد التجفيف", emoji: "☀️" },
};

const SEASON_META: Record<Season, { label: string; emoji: string }> = {
  all_seasons: { label: "كل الفصول", emoji: "🌤️" },
  summer: { label: "صيفي", emoji: "☀️" },
  winter: { label: "شتوي", emoji: "❄️" },
  spring: { label: "ربيعي", emoji: "🌱" },
  autumn: { label: "خريفي", emoji: "🍂" },
};

const COLORS_LIST: Array<{ value: string; label: string; emoji: string }> = [
  { value: "black", label: "أسود", emoji: "⬛" },
  { value: "white", label: "أبيض", emoji: "⬜" },
  { value: "navy", label: "كحلي", emoji: "🟦" },
  { value: "denim", label: "جينز", emoji: "👖" },
  { value: "blue", label: "أزرق", emoji: "🔵" },
  { value: "gray", label: "رمادي", emoji: "🌫️" },
  { value: "beige", label: "بيج", emoji: "🟨" },
  { value: "brown", label: "بني", emoji: "🟫" },
  { value: "olive", label: "زيتوني", emoji: "🫒" },
  { value: "green", label: "أخضر", emoji: "🟢" },
  { value: "burgundy", label: "عنابي", emoji: "🍷" },
  { value: "red", label: "أحمر", emoji: "🔴" },
];

const COLOR_LABEL_MAP: Record<string, string> = Object.fromEntries(
  COLORS_LIST.map((c) => [c.value, `${c.emoji} ${c.label}`]),
);

const LAUNDRY_STATUS_AR: Record<string, string> = {
  packing: "قيد التجهيز",
  in_bag: "في حقيبة الغسيل",
  at_home: "وصلت للبيت",
  washing: "قيد الغسيل",
  drying: "قيد التجفيف",
  washed: "مغسولة وجاهزة",
  returned: "عادت للإقامة",
  cancelled: "ملغاة",
};

interface AddDraft {
  image_path?: string | null;
  name?: string;
  item_type?: ItemType;
  categories?: Category[];
  color?: string;
  season?: Season;
  location?: ClothingLocation;
  status?: ClothingStatus;
  max_wears?: number;
  quick_mode?: boolean;
}

interface BotContext {
  env: BotEnv;
  supabase: ReturnType<typeof createSupabaseAdmin>;
  chatId: number;
  updateId: number;
  messageId?: number;
  settings: UserSettingsRow;
}

function getColorLabel(color: string): string {
  return COLOR_LABEL_MAP[color] ?? color;
}

function getWearIndicator(item: Pick<ClothingRow, "wear_count" | "max_wears" | "status">): string {
  if (item.status === "clean" && item.wear_count >= item.max_wears) {
    return `🟠 ${item.wear_count}/${item.max_wears} (ينصح بغسله)`;
  }
  return `${item.wear_count}/${item.max_wears}`;
}

function formatClothingSummaryCard(item: ClothingRow): string {
  const tMeta = ITEM_TYPE_META[item.item_type] ?? ITEM_TYPE_META.other;
  const sMeta = STATUS_META[item.status] ?? STATUS_META.clean;
  const lMeta = LOCATION_META[item.location] ?? LOCATION_META.dorm;
  const seaMeta = SEASON_META[item.season] ?? SEASON_META.all_seasons;
  const cats = (item.categories?.length ? item.categories : [item.category])
    .map((c) => `${CATEGORY_META[c]?.emoji ?? ""} ${CATEGORY_META[c]?.label ?? c}`)
    .join("، ");

  return (
    `${tMeta.emoji} <b>${escapeHtml(item.name)}</b> ${item.is_favorite ? "⭐" : ""}\n` +
    `• النوع: ${tMeta.label}\n` +
    `• التصنيفات: ${cats}\n` +
    `• اللون: ${escapeHtml(getColorLabel(item.color))} | الفصل: ${seaMeta.emoji} ${seaMeta.label}\n` +
    `• الموقع: ${lMeta.emoji} ${lMeta.label}\n` +
    `• الحالة: ${sMeta.emoji} ${sMeta.label}\n` +
    `• عداد اللبس: ${getWearIndicator(item)}\n` +
    `• الإجمالي: لبس ${item.total_wears} مرة | غسل ${item.total_washes} مرة` +
    (item.notes ? `\n• ملاحظات: ${escapeHtml(item.notes)}` : "")
  );
}

async function logActivity(
  ctx: BotContext,
  actionType: string,
  summary: string,
  clothingId: string | null = null,
  metadata: Record<string, unknown> = {},
): Promise<void> {
  await ctx.supabase.from("activity_logs").insert({
    user_id: ctx.env.ownerUserId,
    clothing_id: clothingId,
    action_type: actionType,
    source: "telegram",
    summary,
    metadata,
  });
}

// ============================================================================
// MAIN MENU & NAVIGATION
// ============================================================================

async function showMainMenu(ctx: BotContext, edit = false): Promise<void> {
  const summary = await callRpc<WardrobeSummary>(ctx.supabase, "get_wardrobe_summary", {
    p_user_id: ctx.env.ownerUserId,
  });
  const locAr =
    ctx.settings.current_location === "dorm"
      ? `🏢 الإقامة (${escapeHtml(ctx.settings.university_city || "بومرداس")})`
      : `🏡 البيت (${escapeHtml(ctx.settings.home_city || "بوسعادة")})`;

  const hour = new Date().getUTCHours() + 1;
  const greeting =
    hour >= 5 && hour < 13
      ? "صباح الخير! واش راك حاب تلبس اليوم؟"
      : hour >= 13 && hour < 18
      ? "مساء الخير! خزانتك منظمة وجاهزة."
      : "أمسية طيبة! تفقد ملابسك قبل النوم.";

  const text =
    `<b>👔 Wardrobe OS — خزانتي الذكية</b>\n` +
    `<i>${greeting}</i>\n\n` +
    `📍 موقعك الحالي: <b>${locAr}</b>\n` +
    `📊 الإجمالي: <b>${summary.total_items}</b> قطعة | ⭐ مفضلة: <b>${summary.favorites_count}</b>\n` +
    `✅ نظيفة: <b>${summary.clean_count}</b> (هنا: ${summary.clean_at_current_location})\n` +
    `👤 تلبس الآن: <b>${summary.wearing_count}</b> | 🧺 متسخة: <b>${summary.dirty_count}</b>\n` +
    `🎒 حقيبة الغسيل: <b>${summary.in_laundry_bag_count}</b> | السفر: <b>${summary.in_travel_bag_count}</b>` +
    (summary.needs_wash_soon_count > 0
      ? `\n🟠 تحتاج غسيل قريباً: <b>${summary.needs_wash_soon_count}</b>`
      : "");

  const rows: TelegramInlineButton[][] = [
    [cbButton("✨ اقترح لي لبسة اليوم", "menu:outfit"), cbButton("👤 ما أرتديه الآن", "menu:wearing")],
    [cbButton("👕 تصفح الملابس", "menu:clothes:all:0"), cbButton("➕ إضافة قطعة", "menu:add")],
    [cbButton("✅ النظيفة الجاهزة", "menu:clothes:clean:0"), cbButton("🧺 الغسيل والدفعات", "menu:laundry")],
    [cbButton("🧳 السفر (بومرداس⇄بوسعادة)", "menu:travel")],
    [cbButton("🏢 الإقامة", "menu:clothes:dorm:0"), cbButton("🏡 البيت", "menu:clothes:home:0")],
    [cbButton("⭐ المفضلة", "menu:favorites"), cbButton("🛒 المشتريات", "menu:shopping")],
    [cbButton("📊 الإحصائيات والسجل", "menu:stats"), cbButton("⚙️ الإعدادات", "menu:settings")],
    [cbButton("🔔 التذكيرات", "menu:reminders"), cbButton("❓ المساعدة", "help:home")],
  ];

  if (ctx.env.appUrl && ctx.env.appUrl.startsWith("https://")) {
    rows.push([urlButton("🌐 فتح تطبيق الويب", ctx.env.appUrl)]);
  } else {
    rows.push([cbButton("🌐 رابط تطبيق الويب", "menu:web")]);
  }

  const kb = buildInlineKeyboard(rows);
  if (edit) {
    await editOrSend(ctx.env.telegramBotToken, ctx.chatId, ctx.messageId, text, kb);
  } else {
    await sendMessage(ctx.env.telegramBotToken, ctx.chatId, text, kb);
  }
}

// ============================================================================
// CLOTHES LISTING, DETAIL VIEW & ITEM ACTIONS
// ============================================================================

async function showClothesList(
  ctx: BotContext,
  filter: string,
  page: number,
  edit = true,
): Promise<void> {
  const PAGE_SIZE = 6;
  let query = ctx.supabase
    .from("clothes")
    .select("*", { count: "exact" })
    .eq("user_id", ctx.env.ownerUserId)
    .order("updated_at", { ascending: false });

  let title = "👕 كل الملابس";
  if (filter === "clean") {
    query = query.eq("status", "clean");
    title = "✅ الملابس النظيفة";
  } else if (filter === "dirty") {
    query = query.or("status.eq.dirty,location.eq.laundry_bag");
    title = "🧺 المتسخة وحقيبة الغسيل";
  } else if (filter === "dorm") {
    query = query.eq("location", "dorm");
    title = "🏢 ملابس الإقامة (بومرداس)";
  } else if (filter === "home") {
    query = query.eq("location", "home");
    title = "🏡 ملابس البيت (بوسعادة)";
  } else if (filter === "fav") {
    query = query.eq("is_favorite", true);
    title = "⭐ القطع المفضلة";
  }

  const safePage = Math.max(0, page);
  const from = safePage * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;
  const { data, count, error } = await query.range(from, to);

  if (error) throw new Error(error.message);

  const items = (data ?? []) as ClothingRow[];
  const total = count ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  if (items.length === 0) {
    const emptyText = `<b>${title}</b>\n\nلا توجد قطع مطابقة حالياً.`;
    const emptyKb = buildInlineKeyboard([
      [cbButton("➕ إضافة قطعة", "menu:add")],
      [cbButton("🏠 القائمة الرئيسية", "menu:home")],
    ]);
    await editOrSend(ctx.env.telegramBotToken, ctx.chatId, edit ? ctx.messageId : undefined, emptyText, emptyKb);
    return;
  }

  const lines = items
    .map((it, idx) => {
      const sEmoji = STATUS_META[it.status]?.emoji ?? "";
      const lShort = LOCATION_META[it.location]?.shortLabel ?? it.location;
      return `${from + idx + 1}. ${sEmoji} <b>${escapeHtml(it.name)}</b> — ${lShort} (${it.wear_count}/${it.max_wears})`;
    })
    .join("\n");

  const rows: TelegramInlineButton[][] = items.map((it) => {
    const tEmoji = ITEM_TYPE_META[it.item_type]?.emoji ?? "👕";
    const sEmoji = STATUS_META[it.status]?.emoji ?? "";
    return [cbButton(`${tEmoji} ${truncateLabel(it.name, 22)} ${sEmoji}`, `ci:v:${it.id}`)];
  });

  const navRow: TelegramInlineButton[] = [];
  if (safePage > 0) navRow.push(cbButton("⬅️ السابق", `menu:clothes:${filter}:${safePage - 1}`));
  if (safePage + 1 < totalPages) navRow.push(cbButton("التالي ➡️", `menu:clothes:${filter}:${safePage + 1}`));
  if (navRow.length > 0) rows.push(navRow);

  rows.push([
    cbButton("الكل", "menu:clothes:all:0"),
    cbButton("نظيفة", "menu:clothes:clean:0"),
    cbButton("متسخة", "menu:clothes:dirty:0"),
  ]);
  rows.push([cbButton("🏠 القائمة الرئيسية", "menu:home")]);

  const body = `<b>${title}</b> (${total} قطعة — صفحة ${safePage + 1}/${totalPages})\n\n${lines}\n\nاضغط على أي قطعة للتفاصيل والإجراءات:`;
  await editOrSend(
    ctx.env.telegramBotToken,
    ctx.chatId,
    edit ? ctx.messageId : undefined,
    body,
    buildInlineKeyboard(rows),
  );
}

async function showClothingDetail(
  ctx: BotContext,
  clothingId: string,
  sendAsPhoto = true,
): Promise<void> {
  const { data, error } = await ctx.supabase
    .from("clothes")
    .select("*")
    .eq("id", clothingId)
    .eq("user_id", ctx.env.ownerUserId)
    .maybeSingle();

  if (error || !data) {
    await editOrSend(
      ctx.env.telegramBotToken,
      ctx.chatId,
      ctx.messageId,
      "❌ لم يتم العثور على هذه القطعة.",
      buildInlineKeyboard([[cbButton("🏠 القائمة الرئيسية", "menu:home")]]),
    );
    return;
  }

  const item = data as ClothingRow;
  const caption = formatClothingSummaryCard(item);
  const rows: TelegramInlineButton[][] = [];

  if (item.status === "wearing") {
    rows.push([
      cbButton("🔄 أعدها للخزانة", `rm:c:${item.id}`),
      cbButton("🧺 أصبحت متسخة", `rm:d:${item.id}`),
    ]);
  } else {
    rows.push([
      cbButton("👕 سألبسها", `ci:w:${item.id}`),
      item.status === "dirty"
        ? cbButton("✅ تحديد كنظيفة", `ci:cl:${item.id}`)
        : cbButton("🧺 أصبحت متسخة", `ci:dy:${item.id}`),
    ]);
  }

  rows.push([
    cbButton("📍 تغيير الموقع", `ci:loc:${item.id}`),
    cbButton("✏️ تعديل البيانات", `ci:ed:${item.id}`),
  ]);
  rows.push([
    cbButton(item.is_favorite ? "💔 إزالة من المفضلة" : "⭐ إضافة للمفضلة", `ci:fv:${item.id}`),
    cbButton("🗑️ حذف القطعة", `ci:dl:${item.id}`),
  ]);
  rows.push([
    cbButton("🔙 القائمة", "menu:clothes:all:0"),
    cbButton("🏠 الرئيسية", "menu:home"),
  ]);

  const kb = buildInlineKeyboard(rows);
  if (sendAsPhoto && item.image_path) {
    const signedUrl = await getSignedPhotoUrl(ctx.supabase, item.image_path, 3600);
    if (signedUrl) {
      await sendPhoto(ctx.env.telegramBotToken, ctx.chatId, signedUrl, caption, kb);
      return;
    }
  }
  await editOrSend(ctx.env.telegramBotToken, ctx.chatId, ctx.messageId, caption, kb);
}

async function handleWearSingleItem(
  ctx: BotContext,
  clothingId: string,
  force: boolean,
): Promise<void> {
  const res = await callRpc<RpcActionResult>(ctx.supabase, "wear_clothing_item", {
    p_clothing_id: clothingId,
    p_occasion: null,
    p_outfit_id: null,
    p_force: force,
    p_source: "telegram",
    p_idempotency_key: `tg:${ctx.updateId}`,
    p_user_id: ctx.env.ownerUserId,
  });

  if (res.requires_force || res.requires_confirmation) {
    const itemName = res.item?.name ? escapeHtml(res.item.name) : "القطعة";
    await sendMessage(
      ctx.env.telegramBotToken,
      ctx.chatId,
      `⚠️ <b>تنبيه قبل ارتداء ${itemName}</b>\n\n${escapeHtml(res.warning ?? res.message ?? "تحتاج القطعة إلى غسيل.")}\nهل تريد ارتداءها على أي حال؟`,
      buildInlineKeyboard([
        [cbButton("⚠️ البسها على أي حال", `ci:wf:${clothingId}`)],
        [cbButton("🔙 رجوع للقطعة", `ci:v:${clothingId}`), cbButton("🏠 الرئيسية", "menu:home")],
      ]),
    );
    return;
  }

  if (!res.ok && !res.success) {
    await sendMessage(
      ctx.env.telegramBotToken,
      ctx.chatId,
      `❌ تعذر تسجيل اللبس: ${escapeHtml(res.message ?? "خطأ غير متوقع")}`,
    );
    return;
  }

  const item = res.item;
  const note = res.already_wearing
    ? `ℹ️ القطعة <b>${escapeHtml(item?.name ?? "")}</b> مسجلة كملبوسة مسبقاً (لم يتم احتساب تكرار).`
    : `✅ تم تسجيل ارتداء <b>${escapeHtml(item?.name ?? "")}</b> (${item?.wear_count ?? 0}/${item?.max_wears ?? 1}).` +
      (res.warning ? `\n⚠️ ${escapeHtml(res.warning)}` : "");

  await sendMessage(
    ctx.env.telegramBotToken,
    ctx.chatId,
    note,
    buildInlineKeyboard([
      [cbButton("👤 عرض ما أرتديه", "menu:wearing"), cbButton("👁️ عرض القطعة", `ci:v:${clothingId}`)],
      [cbButton("🏠 القائمة الرئيسية", "menu:home")],
    ]),
  );
}

// ============================================================================
// WEARING NOW & REMOVAL
// ============================================================================

async function showWearingNow(ctx: BotContext, edit = true): Promise<void> {
  const { data, error } = await ctx.supabase
    .from("clothes")
    .select("*")
    .eq("user_id", ctx.env.ownerUserId)
    .eq("status", "wearing")
    .order("last_worn_at", { ascending: false });

  if (error) throw new Error(error.message);
  const items = (data ?? []) as ClothingRow[];

  if (items.length === 0) {
    await editOrSend(
      ctx.env.telegramBotToken,
      ctx.chatId,
      edit ? ctx.messageId : undefined,
      "👤 <b>ما أرتديه الآن</b>\n\nلا توجد أي قطع مسجلة عليك حالياً.",
      buildInlineKeyboard([
        [cbButton("✨ اقترح لي طقماً", "menu:outfit"), cbButton("👕 تصفح النظيفة", "menu:clothes:clean:0")],
        [cbButton("🏠 القائمة الرئيسية", "menu:home")],
      ]),
    );
    return;
  }

  const lines = items
    .map(
      (it, idx) =>
        `${idx + 1}. ${ITEM_TYPE_META[it.item_type]?.emoji ?? "👕"} <b>${escapeHtml(it.name)}</b> — العداد: ${it.wear_count}/${it.max_wears}`,
    )
    .join("\n");

  const rows: TelegramInlineButton[][] = items.slice(0, 6).map((it) => [
    cbButton(`🔄 ${truncateLabel(it.name, 14)} نظيف`, `rm:c:${it.id}`),
    cbButton(`🧺 ${truncateLabel(it.name, 14)} متسخ`, `rm:d:${it.id}`),
  ]);

  rows.push([
    cbButton("✅ أعد الكل نظيفاً", "rm:ac"),
    cbButton("🧺 الكل متسخ", "rm:ad"),
  ]);
  rows.push([cbButton("🏠 القائمة الرئيسية", "menu:home")]);

  await editOrSend(
    ctx.env.telegramBotToken,
    ctx.chatId,
    edit ? ctx.messageId : undefined,
    `👤 <b>ما أرتديه الآن (${items.length} قطعة)</b>\n\n${lines}\n\nاختر حالة كل قطعة عند الخلع:`,
    buildInlineKeyboard(rows),
  );
}

async function handleRemoveWornSingle(
  ctx: BotContext,
  clothingId: string,
  finalStatus: "clean" | "dirty",
): Promise<void> {
  const res = await callRpc<RpcActionResult>(ctx.supabase, "remove_worn_item", {
    p_clothing_id: clothingId,
    p_final_status: finalStatus,
    p_notes: null,
    p_source: "telegram",
    p_user_id: ctx.env.ownerUserId,
  });

  if (!res.ok && !res.success) {
    await sendMessage(ctx.env.telegramBotToken, ctx.chatId, `❌ ${escapeHtml(res.message ?? "تعذر التحديث")}`);
    return;
  }

  const name = escapeHtml(res.item?.name ?? "القطعة");
  const statusAr = finalStatus === "clean" ? "نظيفة للخزانة ✅" : "متسخة وتحتاج غسيل 🧺";
  let msg = `تم تسجيل خلع <b>${name}</b> (${statusAr}).`;
  if (res.reached_max_wears && finalStatus === "clean") {
    msg += `\n🟠 <i>${escapeHtml(res.max_wears_notice ?? "وصلت القطعة للحد الأقصى للبس — يُنصح بغسلها قريباً.")}</i>`;
  }

  await sendMessage(
    ctx.env.telegramBotToken,
    ctx.chatId,
    msg,
    buildInlineKeyboard([
      [cbButton("👤 باقي ما أرتديه", "menu:wearing"), cbButton("🏠 الرئيسية", "menu:home")],
    ]),
  );
}

async function handleRemoveAllWorn(ctx: BotContext, finalStatus: "clean" | "dirty"): Promise<void> {
  const { data } = await ctx.supabase
    .from("clothes")
    .select("id")
    .eq("user_id", ctx.env.ownerUserId)
    .eq("status", "wearing");

  const ids = (data ?? []).map((r) => ({
    clothing_id: r.id as string,
    final_status: finalStatus,
  }));

  if (ids.length === 0) {
    await showWearingNow(ctx, true);
    return;
  }

  const res = await callRpc<RpcActionResult>(ctx.supabase, "remove_all_worn_items", {
    p_items: ids,
    p_source: "telegram",
    p_user_id: ctx.env.ownerUserId,
  });

  const reachedCount = Array.isArray(res.reached_max_wears_ids)
    ? res.reached_max_wears_ids.length
    : 0;
  const label = finalStatus === "clean" ? "نظيفة ✅" : "متسخة 🧺";

  await editOrSend(
    ctx.env.telegramBotToken,
    ctx.chatId,
    ctx.messageId,
    `✅ تم تسجيل خلع جميع القطع (<b>${res.removed_count ?? ids.length}</b>) بحالة <b>${label}</b>.` +
      (reachedCount > 0 ? `\n🟠 تنبيه: ${reachedCount} قطعة وصلت للحد الأقصى للبس.` : ""),
    buildInlineKeyboard([[cbButton("🏠 القائمة الرئيسية", "menu:home")]]),
  );
}

// ============================================================================
// ADD CLOTHING WIZARD & QUICK ADD MODE (/add + photo)
// ============================================================================

async function startAddWizard(
  ctx: BotContext,
  initialDraft: AddDraft = {},
  edit = false,
): Promise<void> {
  const draft: AddDraft = {
    categories: initialDraft.categories ?? ["casual"],
    quick_mode: initialDraft.quick_mode ?? false,
    ...initialDraft,
  };

  if (draft.image_path && draft.name) {
    await upsertBotSession(ctx.supabase, ctx.chatId, ctx.env.ownerUserId, "add_type", draft as Record<string, unknown>);
    await sendAddTypeStep(ctx, draft, edit);
    return;
  }

  if (draft.image_path) {
    await upsertBotSession(ctx.supabase, ctx.chatId, ctx.env.ownerUserId, "add_name", draft as Record<string, unknown>);
    await sendMessage(
      ctx.env.telegramBotToken,
      ctx.chatId,
      `📸 تم حفظ الصورة بنجاح!\n\nأرسل الآن <b>اسم القطعة</b> (مثال: هودي أسود جامعي):` +
        (draft.quick_mode ? "\n⚡ <i>الوضع السريع مفعّل</i>" : ""),
      buildInlineKeyboard([
        [cbButton(draft.quick_mode ? "⚡ الوضع السريع: مفعّل" : "⚡ تفعيل الوضع السريع", "add:qm")],
        [cbButton("❌ إلغاء", "add:cancel")],
      ]),
    );
    return;
  }

  await upsertBotSession(ctx.supabase, ctx.chatId, ctx.env.ownerUserId, "add_photo", draft as Record<string, unknown>);
  await editOrSend(
    ctx.env.telegramBotToken,
    ctx.chatId,
    edit ? ctx.messageId : undefined,
    `➕ <b>إضافة قطعة ملابس جديدة</b>\n\n` +
      `أرسل <b>صورة القطعة</b> الآن (يمكنك كتابة اسمها في وصف الصورة)، أو اختر المتابعة بدون صورة.\n` +
      `⚡ الوضع السريع الحالي: <b>${draft.quick_mode ? "مفعّل" : "عادي"}</b>`,
    buildInlineKeyboard([
      [cbButton("⏭️ متابعة بدون صورة", "add:skip_photo")],
      [cbButton(draft.quick_mode ? "⚡ إيقاف الوضع السريع" : "⚡ تفعيل الوضع السريع", "add:qm")],
      [cbButton("❌ إلغاء", "add:cancel")],
    ]),
  );
}

async function sendAddTypeStep(ctx: BotContext, draft: AddDraft, edit = true): Promise<void> {
  const rows: TelegramInlineButton[][] = [
    [cbButton("👕 قطعة علوية", "add:t:top"), cbButton("👖 سروال / بنطلون", "add:t:bottom")],
    [cbButton("🧥 جاكيت / معطف", "add:t:outerwear"), cbButton("👟 حذاء", "add:t:shoes")],
    [cbButton("🩲 ملابس داخلية", "add:t:underwear"), cbButton("🧦 جوارب", "add:t:socks")],
    [cbButton("🧢 إكسسوارات", "add:t:accessories"), cbButton("👔 أخرى", "add:t:other")],
    [cbButton(draft.quick_mode ? "⚡ الوضع السريع: مفعّل" : "⚡ تفعيل الوضع السريع", "add:qm")],
    [cbButton("❌ إلغاء", "add:cancel")],
  ];
  await editOrSend(
    ctx.env.telegramBotToken,
    ctx.chatId,
    edit ? ctx.messageId : undefined,
    `📝 القطعة: <b>${escapeHtml(draft.name ?? "")}</b>\n\nاختر <b>نوع القطعة</b>:`,
    buildInlineKeyboard(rows),
  );
}

async function sendAddCategoriesStep(ctx: BotContext, draft: AddDraft, edit = true): Promise<void> {
  const selected = new Set(draft.categories ?? ["casual"]);
  const cats = Object.entries(CATEGORY_META) as Array<[Category, { label: string; emoji: string }]>;
  const rows: TelegramInlineButton[][] = [];
  for (let i = 0; i < cats.length; i += 2) {
    const pair = cats.slice(i, i + 2).map(([key, meta]) => {
      const checked = selected.has(key) ? "✅ " : "";
      return cbButton(`${checked}${meta.emoji} ${meta.label}`, `add:c:${key}`);
    });
    rows.push(pair);
  }
  rows.push([cbButton("➡️ متابعة لاختيار اللون", "add:c_ok")]);
  rows.push([cbButton("❌ إلغاء", "add:cancel")]);

  await editOrSend(
    ctx.env.telegramBotToken,
    ctx.chatId,
    edit ? ctx.messageId : undefined,
    `🏷️ اختر <b>التصنيفات</b> (يمكنك تحديد أكثر من تصنيف):\n` +
      `المحدد حالياً: <b>${[...selected].map((c) => CATEGORY_META[c]?.label ?? c).join("، ") || "لا شيء"}</b>`,
    buildInlineKeyboard(rows),
  );
}

async function sendAddColorStep(ctx: BotContext, edit = true): Promise<void> {
  const rows: TelegramInlineButton[][] = [];
  for (let i = 0; i < COLORS_LIST.length; i += 3) {
    rows.push(
      COLORS_LIST.slice(i, i + 3).map((c) => cbButton(`${c.emoji} ${c.label}`, `add:cl:${c.value}`)),
    );
  }
  rows.push([cbButton("❌ إلغاء", "add:cancel")]);
  await editOrSend(
    ctx.env.telegramBotToken,
    ctx.chatId,
    edit ? ctx.messageId : undefined,
    "🎨 اختر <b>لون القطعة</b>:",
    buildInlineKeyboard(rows),
  );
}

async function sendAddSeasonStep(ctx: BotContext, edit = true): Promise<void> {
  await editOrSend(
    ctx.env.telegramBotToken,
    ctx.chatId,
    edit ? ctx.messageId : undefined,
    "🌤️ اختر <b>الفصل المناسب</b>:",
    buildInlineKeyboard([
      [cbButton("🌤️ كل الفصول", "add:s:all_seasons")],
      [cbButton("☀️ صيفي", "add:s:summer"), cbButton("❄️ شتوي", "add:s:winter")],
      [cbButton("🌱 ربيعي", "add:s:spring"), cbButton("🍂 خريفي", "add:s:autumn")],
      [cbButton("❌ إلغاء", "add:cancel")],
    ]),
  );
}

async function sendAddLocationStep(ctx: BotContext, edit = true): Promise<void> {
  await editOrSend(
    ctx.env.telegramBotToken,
    ctx.chatId,
    edit ? ctx.messageId : undefined,
    "📍 أين توجد القطعة حالياً؟",
    buildInlineKeyboard([
      [cbButton("🏢 الإقامة (بومرداس)", "add:l:dorm"), cbButton("🏡 البيت (بوسعادة)", "add:l:home")],
      [cbButton("🧺 حقيبة الغسيل", "add:l:laundry_bag"), cbButton("🎒 حقيبة السفر", "add:l:travel_bag")],
      [cbButton("❌ إلغاء", "add:cancel")],
    ]),
  );
}

async function sendAddStatusStep(ctx: BotContext, edit = true): Promise<void> {
  await editOrSend(
    ctx.env.telegramBotToken,
    ctx.chatId,
    edit ? ctx.messageId : undefined,
    "🏷️ ما هي <b>حالة القطعة</b> الآن؟",
    buildInlineKeyboard([
      [cbButton("✅ نظيفة", "add:st:clean"), cbButton("🧺 متسخة", "add:st:dirty")],
      [cbButton("👤 أرتديها الآن", "add:st:wearing"), cbButton("🫧 قيد الغسيل", "add:st:washing")],
      [cbButton("❌ إلغاء", "add:cancel")],
    ]),
  );
}

async function sendAddMaxWearsStep(ctx: BotContext, draft: AddDraft, edit = true): Promise<void> {
  const itemType = draft.item_type ?? "other";
  const rec = ITEM_TYPE_META[itemType].defaultMaxWears;
  const labelBtn = (n: number) => cbButton(n === rec ? `⭐ ${n} (موصى به)` : `${n}`, `add:mw:${n}`);

  await editOrSend(
    ctx.env.telegramBotToken,
    ctx.chatId,
    edit ? ctx.messageId : undefined,
    `🔢 كم مرة يمكن ارتداء القطعة قبل الغسيل (<code>max_wears</code>)؟\n` +
      `الموصى به لنوع <b>${ITEM_TYPE_META[itemType].label}</b>: <b>${rec}</b>`,
    buildInlineKeyboard([
      [labelBtn(1), labelBtn(2), labelBtn(3), labelBtn(4)],
      [labelBtn(5), labelBtn(6), labelBtn(8), labelBtn(10)],
      [cbButton("⌨️ رقم مخصص", "add:mw_cust"), cbButton("❌ إلغاء", "add:cancel")],
    ]),
  );
}

async function sendAddPreviewStep(ctx: BotContext, draft: AddDraft, edit = true): Promise<void> {
  const itemType = draft.item_type ?? "other";
  const cats = draft.categories?.length ? draft.categories : ["casual"];
  const season = draft.season ?? "all_seasons";
  const location = draft.location ?? ctx.settings.current_location;
  const status = draft.status ?? "clean";
  const maxWears = draft.max_wears ?? ITEM_TYPE_META[itemType].defaultMaxWears;

  const summary =
    `📋 <b>مراجعة قبل الحفظ</b>\n\n` +
    `• الاسم: <b>${escapeHtml(draft.name ?? "قطعة جديدة")}</b>\n` +
    `• النوع: ${ITEM_TYPE_META[itemType].emoji} ${ITEM_TYPE_META[itemType].label}\n` +
    `• التصنيفات: ${cats.map((c) => CATEGORY_META[c]?.label ?? c).join("، ")}\n` +
    `• اللون: ${escapeHtml(getColorLabel(draft.color ?? "black"))}\n` +
    `• الفصل: ${SEASON_META[season].emoji} ${SEASON_META[season].label}\n` +
    `• الموقع: ${LOCATION_META[location].emoji} ${LOCATION_META[location].label}\n` +
    `• الحالة: ${STATUS_META[status].emoji} ${STATUS_META[status].label}\n` +
    `• الحد الأقصى للبس: <b>${maxWears}</b>`;

  const kb = buildInlineKeyboard([
    [cbButton("✅ تأكيد وحفظ القطعة", "add:save")],
    [cbButton("❌ إلغاء", "add:cancel")],
  ]);

  if (draft.image_path) {
    const signed = await getSignedPhotoUrl(ctx.supabase, draft.image_path, 1800);
    if (signed) {
      await sendPhoto(ctx.env.telegramBotToken, ctx.chatId, signed, summary, kb);
      return;
    }
  }
  await editOrSend(ctx.env.telegramBotToken, ctx.chatId, edit ? ctx.messageId : undefined, summary, kb);
}

async function commitAddDraft(ctx: BotContext, draft: AddDraft): Promise<void> {
  const itemType = draft.item_type ?? "other";
  const cats = draft.categories?.length ? draft.categories : (["casual"] as Category[]);
  const payload = {
    user_id: ctx.env.ownerUserId,
    name: (draft.name ?? "قطعة ملابس").trim(),
    image_path: draft.image_path ?? null,
    image_url: null,
    item_type: itemType,
    category: cats[0],
    categories: cats,
    color: draft.color ?? "black",
    season: draft.season ?? "all_seasons",
    location: draft.location ?? ctx.settings.current_location,
    status: draft.status ?? "clean",
    wear_count: draft.status === "wearing" ? 1 : 0,
    total_wears: draft.status === "wearing" ? 1 : 0,
    max_wears: Math.max(1, draft.max_wears ?? ITEM_TYPE_META[itemType].defaultMaxWears),
    last_worn_at: draft.status === "wearing" ? new Date().toISOString() : null,
  };

  const { data, error } = await ctx.supabase
    .from("clothes")
    .insert(payload)
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(`فشل حفظ القطعة: ${error?.message ?? "unknown"}`);
  }

  const created = data as ClothingRow;
  await logActivity(ctx, "add", `تمت إضافة ${created.name} عبر تيليغرام`, created.id, {
    item_type: created.item_type,
    location: created.location,
  });
  await clearBotSession(ctx.supabase, ctx.chatId);

  await sendMessage(
    ctx.env.telegramBotToken,
    ctx.chatId,
    `🎉 تمت إضافة <b>${escapeHtml(created.name)}</b> إلى خزانتك بنجاح!`,
    buildInlineKeyboard([
      [cbButton("👕 سألبسها الآن", `ci:w:${created.id}`), cbButton("👁️ عرض التفاصيل", `ci:v:${created.id}`)],
      [cbButton("➕ إضافة قطعة أخرى", "menu:add"), cbButton("🏠 القائمة الرئيسية", "menu:home")],
    ]),
  );
}

async function cancelCurrentFlow(ctx: BotContext, edit = false): Promise<void> {
  const session = await getBotSession(ctx.supabase, ctx.chatId);
  if (session?.step?.startsWith("add_") && typeof session.temp_data?.image_path === "string") {
    await deleteClothingPhoto(ctx.supabase, session.temp_data.image_path);
  }
  await clearBotSession(ctx.supabase, ctx.chatId);
  const text = "✅ تم إلغاء العملية الحالية وتنظيف الجلسة.";
  const kb = buildInlineKeyboard([[cbButton("🏠 القائمة الرئيسية", "menu:home")]]);
  if (edit) {
    await editOrSend(ctx.env.telegramBotToken, ctx.chatId, ctx.messageId, text, kb);
  } else {
    await sendMessage(ctx.env.telegramBotToken, ctx.chatId, text, kb);
  }
}

// ============================================================================
// SMART OUTFIT FLOW (/outfit)
// ============================================================================

async function showOutfitOccasionPrompt(ctx: BotContext, edit = true): Promise<void> {
  await editOrSend(
    ctx.env.telegramBotToken,
    ctx.chatId,
    edit ? ctx.messageId : undefined,
    "✨ <b>اقتراح طقم اليوم</b>\n\nوين رايح اليوم؟ اختر المناسبة:",
    buildInlineKeyboard([
      [cbButton("🎓 الجامعة", "of:occ:university"), cbButton("😎 كاجوال / خروج", "of:occ:casual")],
      [cbButton("🏠 الإقامة", "of:occ:dorm"), cbButton("⚽ الرياضة", "of:occ:sport")],
      [cbButton("🌙 النوم", "of:occ:sleep"), cbButton("🤵 رسمي", "of:occ:formal")],
      [cbButton("⭐ الأطقم المفضلة المحفوظة", "of:favs")],
      [cbButton("🏠 القائمة الرئيسية", "menu:home")],
    ]),
  );
}

async function fetchOutfitContextData(ctx: BotContext): Promise<{
  clothes: ClothingRow[];
  favOutfits: OutfitWithItemsRow[];
}> {
  const [{ data: clothesData }, { data: outfitsData }] = await Promise.all([
    ctx.supabase.from("clothes").select("*").eq("user_id", ctx.env.ownerUserId),
    ctx.supabase
      .from("outfits")
      .select("*, outfit_items(clothing_id)")
      .eq("user_id", ctx.env.ownerUserId)
      .eq("is_favorite", true),
  ]);

  const clothes = (clothesData ?? []) as ClothingRow[];
  const byId = new Map(clothes.map((c) => [c.id, c]));
  const favOutfits: OutfitWithItemsRow[] = ((outfitsData ?? []) as Array<
    OutfitRow & { outfit_items?: Array<{ clothing_id: string }> }
  >).map((o) => ({
    ...o,
    items: (o.outfit_items ?? [])
      .map((oi) => byId.get(oi.clothing_id))
      .filter((x): x is ClothingRow => Boolean(x)),
  }));

  return { clothes, favOutfits };
}

async function generateAndShowOutfit(
  ctx: BotContext,
  occasion: Category,
  options: {
    excludeCombos?: string[];
    lockedBySlot?: Partial<Record<OutfitSlot, string>>;
    swapSlot?: OutfitSlot;
    edit?: boolean;
  } = {},
): Promise<void> {
  const { clothes, favOutfits } = await fetchOutfitContextData(ctx);
  const city =
    ctx.settings.current_location === "dorm"
      ? ctx.settings.university_city || "Boumerdes"
      : ctx.settings.home_city || "Bou Saada";
  const weather = await fetchCityWeather(city);

  const byId = new Map(clothes.map((c) => [c.id, c]));
  const lockedItems: Partial<Record<OutfitSlot, ClothingRow>> = {};
  const excludeItemIds: string[] = [];

  if (options.lockedBySlot) {
    for (const [slot, id] of Object.entries(options.lockedBySlot) as Array<[OutfitSlot, string]>) {
      if (slot === options.swapSlot) {
        excludeItemIds.push(id);
      } else {
        const found = byId.get(id);
        if (found && found.status === "clean" && found.location === ctx.settings.current_location) {
          lockedItems[slot] = found;
        }
      }
    }
  }

  const rec = recommendOutfit({
    items: clothes,
    occasion,
    currentLocation: ctx.settings.current_location,
    weather,
    favoriteOutfits: favOutfits,
    excludeComboSignatures: options.excludeCombos ?? [],
    excludeItemIds,
    lockedItems,
  });

  if (rec.orderedItems.length === 0) {
    const locName =
      ctx.settings.current_location === "dorm" ? "الإقامة (بومرداس)" : "البيت (بوسعادة)";
    await editOrSend(
      ctx.env.telegramBotToken,
      ctx.chatId,
      options.edit ? ctx.messageId : undefined,
      `😔 لا توجد ملابس نظيفة كافية في <b>${locName}</b> لهذه المناسبة.` +
        (rec.overLimitWarnings.length > 0
          ? `\n🟠 توجد ${rec.overLimitWarnings.length} قطعة نظيفة وصلت للحد الأقصى للبس وتحتاج غسيلاً.`
          : ""),
      buildInlineKeyboard([
        [cbButton("🔄 اختيار مناسبة أخرى", "menu:outfit"), cbButton("🧺 عرض الغسيل", "menu:laundry")],
        [cbButton("🏠 القائمة الرئيسية", "menu:home")],
      ]),
    );
    return;
  }

  const slotMap: Partial<Record<OutfitSlot, string>> = {};
  for (const [s, it] of Object.entries(rec.items) as Array<[OutfitSlot, ClothingRow | undefined]>) {
    if (it) slotMap[s] = it.id;
  }
  const sig = buildComboSignature(rec.items);
  const nextExcludes = [...new Set([...(options.excludeCombos ?? []), sig])].slice(-6);

  await upsertBotSession(ctx.supabase, ctx.chatId, ctx.env.ownerUserId, "outfit_preview", {
    occasion,
    slot_map: slotMap,
    item_ids: rec.orderedItems.map((i) => i.id),
    matched_outfit_id: rec.matchedFavoriteOutfitId ?? null,
    exclude_combos: nextExcludes,
  });

  const occMeta = CATEGORY_META[occasion];
  const weatherHeader = weather
    ? `${weather.emoji} طقس ${weather.cityAr}: <b>${weather.temperatureC}°م</b> (${weather.conditionAr})\n💡 <i>${escapeHtml(weather.clothingAdviceAr)}</i>\n\n`
    : "";

  const piecesText = rec.orderedItems
    .map(
      (it) =>
        `• ${ITEM_TYPE_META[it.item_type]?.emoji ?? "👕"} <b>${escapeHtml(it.name)}</b> (${escapeHtml(getColorLabel(it.color))} • ${it.wear_count}/${it.max_wears})`,
    )
    .join("\n");

  const missingNote =
    rec.missingParts.length > 0
      ? `\n⚠️ ينقص هذا الطقم: ${rec.missingParts.map((m) => ITEM_TYPE_META[m]?.label ?? m).join("، ")}`
      : "";

  const body =
    `✨ <b>طقم مقترح لمناسبة ${occMeta.emoji} ${occMeta.label}</b>\n\n` +
    weatherHeader +
    `${piecesText}\n\n` +
    `🧠 ${escapeHtml(rec.explanationAr)}` +
    missingNote;

  await editOrSend(
    ctx.env.telegramBotToken,
    ctx.chatId,
    options.edit ? ctx.messageId : undefined,
    body,
    buildInlineKeyboard([
      [cbButton("✅ سألبس هذا الطقم", "of:wr")],
      [cbButton("🔄 اقتراح آخر", "of:alt"), cbButton("🔁 تغيير قطعة واحدة", "of:swm")],
      [cbButton("⭐ حفظ في المفضلة", "of:sav"), cbButton("📋 عرض التفاصيل", "of:det")],
      [cbButton("🔙 رجوع", "menu:outfit"), cbButton("🏠 الرئيسية", "menu:home")],
    ]),
  );
}

// ============================================================================
// LAUNDRY & WASHED FLOWS (/laundry, /washed)
// ============================================================================

async function showLaundryDashboard(ctx: BotContext, edit = true): Promise<void> {
  const [{ data: dirtyRows }, { data: activeBatches }] = await Promise.all([
    ctx.supabase
      .from("clothes")
      .select("*")
      .eq("user_id", ctx.env.ownerUserId)
      .or("status.eq.dirty,location.eq.laundry_bag")
      .order("updated_at", { ascending: false }),
    ctx.supabase
      .from("laundry_batches")
      .select("*")
      .eq("user_id", ctx.env.ownerUserId)
      .not("status", "in", "(returned,cancelled)")
      .order("created_at", { ascending: false })
      .limit(5),
  ]);

  const dirty = (dirtyRows ?? []) as ClothingRow[];
  const batches = (activeBatches ?? []) as LaundryBatchRow[];
  const dirtyDorm = dirty.filter((d) => d.location === "dorm");

  let text = `🧺 <b>إدارة الغسيل (بومرداس ⇄ بوسعادة)</b>\n\n`;
  text += `• قطع متسخة في الإقامة جاهزة للحقيبة: <b>${dirtyDorm.length}</b>\n`;
  text += `• إجمالي المتسخة / بحقيبة الغسيل: <b>${dirty.length}</b>\n`;
  text += `• دفعات غسيل نشطة: <b>${batches.length}</b>\n`;

  if (batches.length > 0) {
    text += "\n<b>الدفعات النشطة:</b>\n";
    for (const b of batches) {
      text += `• دفعة #${b.id.slice(0, 6)} — ${LAUNDRY_STATUS_AR[b.status] ?? b.status}\n`;
    }
  }

  const rows: TelegramInlineButton[][] = [];
  if (dirtyDorm.length > 0) {
    rows.push([cbButton(`➕ تجهيز دفعة بكل المتسخ (${dirtyDorm.length})`, "lb:nall")]);
    rows.push([cbButton("☑️ اختيار قطع محددة للغسيل", "lb:pick")]);
  }
  for (const b of batches.slice(0, 3)) {
    rows.push([
      cbButton(`🧺 إدارة دفعة #${b.id.slice(0, 6)} (${LAUNDRY_STATUS_AR[b.status] ?? b.status})`, `lb:v:${b.id}`),
    ]);
  }
  rows.push([cbButton("🏠 القائمة الرئيسية", "menu:home")]);

  await editOrSend(
    ctx.env.telegramBotToken,
    ctx.chatId,
    edit ? ctx.messageId : undefined,
    text,
    buildInlineKeyboard(rows),
  );
}

async function showLaundryBatchDetail(
  ctx: BotContext,
  batchId: string,
  edit = true,
): Promise<void> {
  const [{ data: batch }, { data: batchItems }] = await Promise.all([
    ctx.supabase
      .from("laundry_batches")
      .select("*")
      .eq("id", batchId)
      .eq("user_id", ctx.env.ownerUserId)
      .maybeSingle(),
    ctx.supabase
      .from("laundry_batch_items")
      .select("*, clothes(*)")
      .eq("batch_id", batchId),
  ]);

  if (!batch) {
    await editOrSend(
      ctx.env.telegramBotToken,
      ctx.chatId,
      ctx.messageId,
      "❌ لم يتم العثور على دفعة الغسيل.",
      buildInlineKeyboard([[cbButton("🔙 رجوع", "menu:laundry")]]),
    );
    return;
  }

  const b = batch as LaundryBatchRow;
  const items = (batchItems ?? []) as LaundryBatchItemRow[];
  const lines = items
    .map((bi, idx) => {
      const name = bi.clothes?.name ?? bi.clothing_id.slice(0, 8);
      return `${idx + 1}. <b>${escapeHtml(name)}</b> — ${bi.item_state}`;
    })
    .join("\n");

  const rows: TelegramInlineButton[][] = [];
  if (b.status !== "returned" && b.status !== "cancelled") {
    if (b.status === "in_bag" || b.status === "packing") {
      rows.push([cbButton("🏡 وصلت للبيت", `lb:st:arr:${b.id}`)]);
    }
    if (b.status === "in_bag" || b.status === "at_home") {
      rows.push([cbButton("🫧 بدء الغسيل", `lb:st:wsh:${b.id}`)]);
    }
    if (b.status === "washing" || b.status === "at_home") {
      rows.push([cbButton("☀️ قيد التجفيف", `lb:st:dry:${b.id}`)]);
    }
    if (["in_bag", "at_home", "washing", "drying"].includes(b.status)) {
      rows.push([
        cbButton("✅ تم الغسل (الكل)", `lb:st:fin:${b.id}`),
        cbButton("☑️ غسل قطع محددة", "lb:sel_fin"),
      ]);
    }
    rows.push([
      cbButton("🏢 إرجاع للإقامة (الكل)", `lb:st:ret:${b.id}`),
      cbButton("☑️ إرجاع قطع محددة", "lb:sel_ret"),
    ]);
    rows.push([cbButton("🚀 تم الغسيل والعودة للإقامة", `lb:st:war:${b.id}`)]);
  }
  rows.push([cbButton("🔙 إدارة الغسيل", "menu:laundry"), cbButton("🏠 الرئيسية", "menu:home")]);

  await upsertBotSession(ctx.supabase, ctx.chatId, ctx.env.ownerUserId, "laundry_batch_view", {
    batch_id: b.id,
    items: items.map((i) => ({
      id: i.clothing_id,
      name: i.clothes?.name ?? "قطعة",
      state: i.item_state,
    })),
    selected_ids: [],
  });

  await editOrSend(
    ctx.env.telegramBotToken,
    ctx.chatId,
    edit ? ctx.messageId : undefined,
    `🧺 <b>دفعة الغسيل #${b.id.slice(0, 6)}</b>\n` +
      `الحالة: <b>${LAUNDRY_STATUS_AR[b.status] ?? b.status}</b>\n` +
      `القطع (${items.length}):\n${lines}`,
    buildInlineKeyboard(rows),
  );
}

async function runLaundryStageAction(
  ctx: BotContext,
  batchId: string,
  action:
    | "arrived_home"
    | "start_washing"
    | "mark_drying"
    | "finish_washing"
    | "return_to_dorm"
    | "washed_and_returned",
  clothingIds: string[] | null = null,
): Promise<void> {
  const res = await callRpc<RpcActionResult>(ctx.supabase, "update_laundry_batch_stage", {
    p_batch_id: batchId,
    p_action: action,
    p_clothing_ids: clothingIds,
    p_source: "telegram",
    p_user_id: ctx.env.ownerUserId,
  });

  if (!res.ok && !res.success) {
    await sendMessage(ctx.env.telegramBotToken, ctx.chatId, `❌ ${escapeHtml(res.message ?? "تعذر تحديث الدفعة")}`);
    return;
  }

  const msg =
    action === "washed_and_returned"
      ? `✅ تم تسجيل الغسيل بنجاح وإعادة <b>${res.affected_count ?? 0}</b> قطعة نظيفة إلى الإقامة (تم تصفير عداد اللبس لـ ${res.washed_count ?? 0} قطعة).`
      : `✅ تم تحديث دفعة الغسيل (${res.affected_count ?? 0} قطعة${res.washed_count ? `، غُسل ${res.washed_count}` : ""}).`;

  await sendMessage(
    ctx.env.telegramBotToken,
    ctx.chatId,
    msg,
    buildInlineKeyboard([
      [cbButton("🧺 عرض الدفعة", `lb:v:${batchId}`), cbButton("🏠 القائمة الرئيسية", "menu:home")],
    ]),
  );
}

// ============================================================================
// TRAVEL & ARRIVAL FLOWS (/travel, /arrived)
// ============================================================================

async function showTravelHome(ctx: BotContext, edit = true): Promise<void> {
  const { data: activeTrips } = await ctx.supabase
    .from("travel_sessions")
    .select("*")
    .eq("user_id", ctx.env.ownerUserId)
    .in("status", ["planning", "packed"])
    .order("created_at", { ascending: false })
    .limit(3);

  const trips = (activeTrips ?? []) as TravelSessionRow[];
  const rows: TelegramInlineButton[][] = [];

  for (const t of trips) {
    const dir = t.destination === "home" ? "بومرداس ← بوسعادة" : "بوسعادة ← بومرداس";
    rows.push([cbButton(`🎒 فتح رحلة: ${dir}`, `tr:v:${t.id}`)]);
    rows.push([cbButton(`✅ تأكيد الوصول (${dir})`, `tr:arr:${t.id}`)]);
  }

  rows.push([cbButton("🏡 السفر إلى البيت (بوسعادة)", "tr:new:home")]);
  rows.push([cbButton("🏢 العودة للإقامة (بومرداس)", "tr:new:dorm")]);
  rows.push([cbButton("🏠 القائمة الرئيسية", "menu:home")]);

  const activeText =
    trips.length > 0
      ? `\nلديك <b>${trips.length}</b> رحلة نشطة حالياً.`
      : "\nلا توجد رحلة نشطة حالياً.";

  await editOrSend(
    ctx.env.telegramBotToken,
    ctx.chatId,
    edit ? ctx.messageId : undefined,
    `🧳 <b>تخطيط السفر بين بومرداس وبوسعادة</b>\n` +
      `موقعك الحالي: <b>${ctx.settings.current_location === "dorm" ? "الإقامة (بومرداس)" : "البيت (بوسعادة)"}</b>${activeText}\n\n` +
      `<i>⚠️ تذكير: لا يتغير موقع ملابسك النهائي إلا بعد تأكيد الوصول (/arrived).</i>`,
    buildInlineKeyboard(rows),
  );
}

async function createPlannedTrip(
  ctx: BotContext,
  destination: TravelLocation,
  durationDays: number | null,
): Promise<void> {
  const origin: TravelLocation = destination === "home" ? "dorm" : "home";
  const { data: allClothes } = await ctx.supabase
    .from("clothes")
    .select("*")
    .eq("user_id", ctx.env.ownerUserId);

  const items = (allClothes ?? []) as ClothingRow[];
  const weather = await fetchCityWeather(
    destination === "dorm"
      ? ctx.settings.university_city || "Boumerdes"
      : ctx.settings.home_city || "Bou Saada",
  );

  let planItems: Array<{ clothing_id: string; item_role: "dirty_laundry" | "clean_carry" | "keep_at_origin"; is_packed: boolean }> = [];
  let summaryAr = "";

  if (destination === "home") {
    const plan = planTripToHome(items);
    summaryAr = plan.summaryAr;
    planItems = [
      ...plan.dirtyForLaundry.map((i) => ({
        clothing_id: i.id,
        item_role: "dirty_laundry" as const,
        is_packed: false,
      })),
      ...plan.cleanToCarry.map((i) => ({
        clothing_id: i.id,
        item_role: "clean_carry" as const,
        is_packed: false,
      })),
    ];
  } else {
    const plan = planReturnToDorm(items, durationDays ?? 14, weather);
    summaryAr = plan.summaryAr;
    planItems = plan.recommendedItems.map((i) => ({
      clothing_id: i.id,
      item_role: "clean_carry" as const,
      is_packed: false,
    }));
  }

  const today = new Date().toISOString().slice(0, 10);
  const res = await callRpc<RpcActionResult>(ctx.supabase, "create_travel_session", {
    p_origin: origin,
    p_destination: destination,
    p_planned_date: today,
    p_duration_days: durationDays,
    p_items: planItems,
    p_notes: null,
    p_source: "telegram",
    p_user_id: ctx.env.ownerUserId,
  });

  if (!res.ok && !res.success) {
    throw new Error(res.message ?? "تعذر إنشاء جلسة السفر");
  }

  const travelId = res.travel_id ?? res.travel_session?.id;
  await sendMessage(
    ctx.env.telegramBotToken,
    ctx.chatId,
    `🧳 <b>${destination === "home" ? "رايح لبوسعادة؟ نعاونك تجهز حقيبتك." : "جاهز للعودة إلى بومرداس!"}</b>\n\n${summaryAr}`,
  );
  if (travelId) {
    await showTravelChecklist(ctx, travelId, false);
  }
}

async function showTravelChecklist(
  ctx: BotContext,
  travelId: string,
  edit = true,
): Promise<void> {
  const [{ data: tripRow }, { data: tItems }] = await Promise.all([
    ctx.supabase
      .from("travel_sessions")
      .select("*")
      .eq("id", travelId)
      .eq("user_id", ctx.env.ownerUserId)
      .maybeSingle(),
    ctx.supabase
      .from("travel_items")
      .select("*, clothes(*)")
      .eq("travel_id", travelId),
  ]);

  if (!tripRow) {
    await editOrSend(
      ctx.env.telegramBotToken,
      ctx.chatId,
      ctx.messageId,
      "❌ لم يتم العثور على جلسة السفر.",
      buildInlineKeyboard([[cbButton("🔙 رجوع", "menu:travel")]]),
    );
    return;
  }

  const trip = tripRow as TravelSessionRow;
  const items = (tItems ?? []) as TravelItemRow[];
  const packedCount = items.filter((i) => i.is_packed).length;

  await upsertBotSession(ctx.supabase, ctx.chatId, ctx.env.ownerUserId, "travel_checklist", {
    travel_id: trip.id,
    items: items.map((i) => ({
      clothing_id: i.clothing_id,
      name: i.clothes?.name ?? "قطعة",
      is_packed: i.is_packed,
      item_role: i.item_role,
    })),
  });

  const dir =
    trip.destination === "home"
      ? "الإقامة (بومرداس) ➔ البيت (بوسعادة)"
      : "البيت (بوسعادة) ➔ الإقامة (بومرداس)";

  const rows: TelegramInlineButton[][] = items.slice(0, 12).map((ti, idx) => {
    const mark = ti.is_packed ? "✅" : "⬜";
    const roleTag = ti.item_role === "dirty_laundry" ? "🧺" : "👕";
    const name = ti.clothes?.name ?? ti.clothing_id.slice(0, 8);
    return [cbButton(`${mark} ${roleTag} ${truncateLabel(name, 24)}`, `tr:tg:${idx}`)];
  });

  if (trip.status !== "arrived" && trip.status !== "cancelled") {
    rows.push([cbButton("✅ تأكيد الوصول ونقل الملابس", `tr:arr:${trip.id}`)]);
    rows.push([cbButton("❌ إلغاء الرحلة واسترجاع المواقع", `tr:cnc:${trip.id}`)]);
  }
  rows.push([cbButton("🔙 السفر", "menu:travel"), cbButton("🏠 الرئيسية", "menu:home")]);

  const listSummary =
    items.length === 0
      ? "لا توجد قطع مضافة في هذه القائمة."
      : `تم تحضير <b>${packedCount}</b> من <b>${items.length}</b> قطعة في حقيبة السفر.\nاضغط على أي قطعة لتبديل حالتها:`;

  await editOrSend(
    ctx.env.telegramBotToken,
    ctx.chatId,
    edit ? ctx.messageId : undefined,
    `🎒 <b>قائمة الحقيبة: ${dir}</b>\nالحالة: <b>${trip.status}</b>\n\n${listSummary}`,
    buildInlineKeyboard(rows),
  );
}

// ============================================================================
// FAVORITES, HISTORY, STATS, SHOPPING, SETTINGS, REMINDERS
// ============================================================================

async function showFavorites(ctx: BotContext, edit = true): Promise<void> {
  const [{ data: favClothes }, { data: favOutfits }] = await Promise.all([
    ctx.supabase
      .from("clothes")
      .select("*")
      .eq("user_id", ctx.env.ownerUserId)
      .eq("is_favorite", true)
      .order("updated_at", { ascending: false })
      .limit(8),
    ctx.supabase
      .from("outfits")
      .select("*, outfit_items(clothing_id)")
      .eq("user_id", ctx.env.ownerUserId)
      .eq("is_favorite", true)
      .order("created_at", { ascending: false })
      .limit(5),
  ]);

  const clothes = (favClothes ?? []) as ClothingRow[];
  const outfits = (favOutfits ?? []) as Array<OutfitRow & { outfit_items?: Array<{ clothing_id: string }> }>;

  let text = `⭐ <b>المفضلة</b>\n\n`;
  text += `<b>القطع المفضلة (${clothes.length}):</b>\n`;
  text += clothes.length
    ? clothes.map((c, i) => `${i + 1}. ${ITEM_TYPE_META[c.item_type]?.emoji ?? ""} ${escapeHtml(c.name)} (${STATUS_META[c.status]?.emoji ?? ""})`).join("\n")
    : "لا توجد قطع مفضلة بعد.";

  text += `\n\n<b>الأطقم المفضلة (${outfits.length}):</b>\n`;
  text += outfits.length
    ? outfits.map((o, i) => `${i + 1}. ${CATEGORY_META[o.occasion]?.emoji ?? ""} ${escapeHtml(o.name)} (${o.outfit_items?.length ?? 0} قطع)`).join("\n")
    : "لا توجد أطقم مفضلة بعد.";

  const rows: TelegramInlineButton[][] = [
    ...clothes.slice(0, 4).map((c) => [cbButton(`👁️ ${truncateLabel(c.name, 22)}`, `ci:v:${c.id}`)]),
    ...outfits.slice(0, 3).map((o) => [cbButton(`✨ لبس طقم: ${truncateLabel(o.name, 20)}`, `of:fw:${o.id}`)]),
    [cbButton("🏠 القائمة الرئيسية", "menu:home")],
  ];

  await editOrSend(ctx.env.telegramBotToken, ctx.chatId, edit ? ctx.messageId : undefined, text, buildInlineKeyboard(rows));
}

async function showHistory(ctx: BotContext, edit = true): Promise<void> {
  const [{ data: wears }, { data: logs }] = await Promise.all([
    ctx.supabase
      .from("wear_history")
      .select("*, clothes(name, item_type)")
      .eq("user_id", ctx.env.ownerUserId)
      .order("worn_at", { ascending: false })
      .limit(6),
    ctx.supabase
      .from("activity_logs")
      .select("*")
      .eq("user_id", ctx.env.ownerUserId)
      .order("created_at", { ascending: false })
      .limit(6),
  ]);

  const wearRows = (wears ?? []) as WearHistoryRow[];
  const logRows = (logs ?? []) as ActivityLogRow[];

  let text = `📜 <b>سجل اللبس والنشاطات الأخيرة</b>\n\n<b>آخر مرات اللبس:</b>\n`;
  text += wearRows.length
    ? wearRows
        .map((w) => {
          const d = new Date(w.worn_at).toLocaleDateString("ar-DZ", { timeZone: "Africa/Algiers" });
          const st = w.removed_at ? (w.final_status === "dirty" ? "🧺 متسخ" : "✅ نظيف") : "👤 ما زال ملبوساً";
          return `• ${escapeHtml(w.clothes?.name ?? "قطعة")} (${d}) — ${st}`;
        })
        .join("\n")
    : "لا يوجد سجل لبس بعد.";

  text += `\n\n<b>آخر الحركات:</b>\n`;
  text += logRows.length
    ? logRows
        .map((l) => `• [${l.source === "telegram" ? "بوت" : l.source === "web" ? "ويب" : "نظام"}] ${escapeHtml(l.summary)}`)
        .join("\n")
    : "لا توجد نشاطات مسجلة بعد.";

  await editOrSend(
    ctx.env.telegramBotToken,
    ctx.chatId,
    edit ? ctx.messageId : undefined,
    text,
    buildInlineKeyboard([[cbButton("📊 الإحصائيات", "menu:stats"), cbButton("🏠 الرئيسية", "menu:home")]]),
  );
}

async function showStats(ctx: BotContext, edit = true): Promise<void> {
  const summary = await callRpc<WardrobeSummary>(ctx.supabase, "get_wardrobe_summary", {
    p_user_id: ctx.env.ownerUserId,
  });

  const topText =
    summary.top_worn_items?.length > 0
      ? summary.top_worn_items
          .map((t, i) => `${i + 1}. ${escapeHtml(t.name)} — ${t.total_wears} لبسة (${t.total_washes} غسلة)`)
          .join("\n")
      : "لا توجد بيانات كافية بعد.";

  const lowText =
    summary.low_stock_types?.length > 0
      ? summary.low_stock_types
          .map((l) => `• ${ITEM_TYPE_META[l.item_type]?.label ?? l.item_type}: ${l.clean_count} نظيفة`)
          .join("\n")
      : "✅ المخزون النظيف جيد في جميع الأنواع.";

  const text =
    `📊 <b>إحصائيات الخزانة</b>\n\n` +
    `• إجمالي الملابس: <b>${summary.total_items}</b> | الأطقم المحفوظة: <b>${summary.outfits_count}</b>\n` +
    `• نظيفة: <b>${summary.clean_count}</b> | ملبوسة: <b>${summary.wearing_count}</b> | متسخة: <b>${summary.dirty_count}</b>\n` +
    `• في الإقامة: <b>${summary.at_dorm_count}</b> | في البيت: <b>${summary.at_home_count}</b>\n` +
    `• إجمالي مرات اللبس: <b>${summary.total_wears_sum}</b> | الغسل: <b>${summary.total_washes_sum}</b>\n\n` +
    `<b>🏆 الأكثر ارتداءً:</b>\n${topText}\n\n` +
    `<b>⚠️ حالة المخزون بالموقع الحالي:</b>\n${lowText}`;

  await editOrSend(
    ctx.env.telegramBotToken,
    ctx.chatId,
    edit ? ctx.messageId : undefined,
    text,
    buildInlineKeyboard([
      [cbButton("📜 سجل الحركات", "menu:history"), cbButton("🏠 القائمة الرئيسية", "menu:home")],
    ]),
  );
}

async function showShoppingList(ctx: BotContext, edit = true): Promise<void> {
  const { data } = await ctx.supabase
    .from("shopping_list")
    .select("*")
    .eq("user_id", ctx.env.ownerUserId)
    .eq("is_purchased", false)
    .order("created_at", { ascending: false })
    .limit(10);

  const items = (data ?? []) as ShoppingItemRow[];
  const lines = items.length
    ? items
        .map((it, idx) => {
          const prio = it.priority === "high" ? "🔴" : it.priority === "medium" ? "🟠" : "⚪";
          const price = it.estimated_price_dzd ? ` — ~${it.estimated_price_dzd} دج` : "";
          return `${idx + 1}. ${prio} <b>${escapeHtml(it.name)}</b>${price}`;
        })
        .join("\n")
    : "قائمة المشتريات فارغة حالياً.";

  const rows: TelegramInlineButton[][] = [
    ...items.slice(0, 5).map((it) => [cbButton(`✅ تم شراء: ${truncateLabel(it.name, 22)}`, `sh:buy:${it.id}`)]),
    [cbButton("➕ إضافة لقائمة المشتريات", "sh:add"), cbButton("💡 اقتراح نواقص", "sh:sug")],
    [cbButton("🏠 القائمة الرئيسية", "menu:home")],
  ];

  await editOrSend(
    ctx.env.telegramBotToken,
    ctx.chatId,
    edit ? ctx.messageId : undefined,
    `🛒 <b>قائمة المشتريات والنواقص</b>\n\n${lines}`,
    buildInlineKeyboard(rows),
  );
}

async function showSettings(ctx: BotContext, edit = true): Promise<void> {
  const s = ctx.settings;
  const locText = s.current_location === "dorm" ? "🏢 الإقامة (بومرداس)" : "🏡 البيت (بوسعادة)";
  const text =
    `⚙️ <b>الإعدادات والتذكيرات</b>\n\n` +
    `• الموقع الحالي: <b>${locText}</b>\n` +
    `• مدينة الجامعة: ${escapeHtml(s.university_city)} | البيت: ${escapeHtml(s.home_city)}\n` +
    `• المنطقة الزمنية: <code>${escapeHtml(s.timezone)}</code> (توقيت التذكير: ${s.daily_reminder_time})\n` +
    `• حد تنبيه النقص: <b>${s.low_stock_threshold}</b> قطع\n\n` +
    `<b>حالة التذكيرات:</b>\n` +
    `• تذكير المساء اليومي: ${s.daily_reminder_enabled ? "✅ مفعّل" : "❌ متوقف"}\n` +
    `• تنبيه نقص النظيف: ${s.low_stock_reminder_enabled ? "✅ مفعّل" : "❌ متوقف"}\n` +
    `• تذكير تراكم الغسيل: ${s.laundry_reminder_enabled ? "✅ مفعّل" : "❌ متوقف"}\n` +
    `• تذكير السفر: ${s.travel_reminder_enabled ? "✅ مفعّل" : "❌ متوقف"}`;

  await editOrSend(
    ctx.env.telegramBotToken,
    ctx.chatId,
    edit ? ctx.messageId : undefined,
    text,
    buildInlineKeyboard([
      [
        cbButton(s.current_location === "dorm" ? "✅ أنا في الإقامة" : "🏢 التحويل للإقامة", "st:loc:dorm"),
        cbButton(s.current_location === "home" ? "✅ أنا في البيت" : "🏡 التحويل للبيت", "st:loc:home"),
      ],
      [
        cbButton(`🌙 المساء: ${s.daily_reminder_enabled ? "مفعّل" : "متوقف"}`, "st:tog:daily"),
        cbButton(`⚠️ النقص: ${s.low_stock_reminder_enabled ? "مفعّل" : "متوقف"}`, "st:tog:low"),
      ],
      [
        cbButton(`🧺 الغسيل: ${s.laundry_reminder_enabled ? "مفعّل" : "متوقف"}`, "st:tog:laundry"),
        cbButton(`🧳 السفر: ${s.travel_reminder_enabled ? "مفعّل" : "متوقف"}`, "st:tog:travel"),
      ],
      [cbButton("🏠 القائمة الرئيسية", "menu:home")],
    ]),
  );
}

// ============================================================================
// TEXT & PHOTO MESSAGE ROUTER
// ============================================================================

async function handlePhotoMessage(ctx: BotContext, message: TelegramMessage): Promise<void> {
  const photos = message.photo ?? [];
  const best = photos[photos.length - 1];
  if (!best) return;

  const session = await getBotSession(ctx.supabase, ctx.chatId);
  const existingQuick = Boolean(session?.temp_data?.quick_mode);
  if (session?.step?.startsWith("add_") && typeof session.temp_data?.image_path === "string") {
    await deleteClothingPhoto(ctx.supabase, session.temp_data.image_path);
  }

  const file = await getTelegramFileBytes(ctx.env.telegramBotToken, best.file_id);
  const imagePath = await uploadClothingPhoto(
    ctx.supabase,
    ctx.env.ownerUserId,
    file.bytes,
    file.contentType,
    file.ext,
  );

  const captionName = message.caption?.trim() || undefined;
  await startAddWizard(ctx, {
    image_path: imagePath,
    name: captionName,
    quick_mode: existingQuick,
  });
}

async function handleTextCommand(ctx: BotContext, rawText: string): Promise<void> {
  const cmd = rawText.trim().split(/\s+/)[0].split("@")[0].toLowerCase();

  switch (cmd) {
    case "/start":
      await showMainMenu(ctx, false);
      return;
    case "/add":
      await startAddWizard(ctx, {}, false);
      return;
    case "/outfit":
      await showOutfitOccasionPrompt(ctx, false);
      return;
    case "/wearing":
      await showWearingNow(ctx, false);
      return;
    case "/clothes":
      await showClothesList(ctx, "all", 0, false);
      return;
    case "/clean":
      await showClothesList(ctx, "clean", 0, false);
      return;
    case "/dirty":
      await showClothesList(ctx, "dirty", 0, false);
      return;
    case "/home":
      await showClothesList(ctx, "home", 0, false);
      return;
    case "/dorm":
      await showClothesList(ctx, "dorm", 0, false);
      return;
    case "/laundry":
      await showLaundryDashboard(ctx, false);
      return;
    case "/washed": {
      const { data: batches } = await ctx.supabase
        .from("laundry_batches")
        .select("*")
        .eq("user_id", ctx.env.ownerUserId)
        .not("status", "in", "(returned,cancelled)")
        .order("created_at", { ascending: false })
        .limit(1);

      const latest = (batches?.[0] as LaundryBatchRow | undefined) ?? null;
      if (latest) {
        await showLaundryBatchDetail(ctx, latest.id, false);
      } else {
        await showLaundryDashboard(ctx, false);
      }
      return;
    }
    case "/travel":
      await showTravelHome(ctx, false);
      return;
    case "/arrived": {
      const { data: active } = await ctx.supabase
        .from("travel_sessions")
        .select("*")
        .eq("user_id", ctx.env.ownerUserId)
        .in("status", ["planning", "packed"])
        .order("created_at", { ascending: false })
        .limit(1);

      const trip = (active?.[0] as TravelSessionRow | undefined) ?? null;
      if (!trip) {
        await sendMessage(
          ctx.env.telegramBotToken,
          ctx.chatId,
          "ℹ️ لا توجد رحلة نشطة لتأكيد وصولها حالياً.",
          buildInlineKeyboard([[cbButton("🧳 تخطيط رحلة جديدة", "menu:travel"), cbButton("🏠 الرئيسية", "menu:home")]]),
        );
        return;
      }
      const res = await callRpc<RpcActionResult>(ctx.supabase, "confirm_travel_arrival", {
        p_travel_id: trip.id,
        p_source: "telegram",
        p_user_id: ctx.env.ownerUserId,
      });
      const destAr = trip.destination === "home" ? "البيت (بوسعادة)" : "الإقامة (بومرداس)";
      await sendMessage(
        ctx.env.telegramBotToken,
        ctx.chatId,
        `✅ تم تأكيد وصولك إلى <b>${destAr}</b> ونقل <b>${res.moved_count ?? 0}</b> قطعة محضرة في الحقيبة.`,
        buildInlineKeyboard([[cbButton("🏠 القائمة الرئيسية", "menu:home")]]),
      );
      return;
    }
    case "/favorites":
      await showFavorites(ctx, false);
      return;
    case "/history":
      await showHistory(ctx, false);
      return;
    case "/stats":
      await showStats(ctx, false);
      return;
    case "/shopping":
      await showShoppingList(ctx, false);
      return;
    case "/settings":
    case "/reminders":
      await showSettings(ctx, false);
      return;
    case "/web": {
      if (ctx.env.appUrl && ctx.env.appUrl.startsWith("https://")) {
        await sendMessage(
          ctx.env.telegramBotToken,
          ctx.chatId,
          "🌐 <b>تطبيق Wardrobe OS على الويب</b>\nاضغط الزر بالأسفل لفتح الخزانة:",
          buildInlineKeyboard([
            [urlButton("🌐 فتح التطبيق", ctx.env.appUrl)],
            [cbButton("🏠 القائمة الرئيسية", "menu:home")],
          ]),
        );
      } else {
        await sendMessage(
          ctx.env.telegramBotToken,
          ctx.chatId,
          "ℹ️ لم يتم ضبط رابط <code>APP_URL</code> بعد في إعدادات Edge Function.",
          buildInlineKeyboard([[cbButton("🏠 القائمة الرئيسية", "menu:home")]]),
        );
      }
      return;
    }
    case "/cancel":
      await cancelCurrentFlow(ctx, false);
      return;
    case "/help": {
      const page = renderHelpPage("home");
      await sendMessage(ctx.env.telegramBotToken, ctx.chatId, page.bodyHtml, page.keyboard);
      return;
    }
    default:
      await sendMessage(
        ctx.env.telegramBotToken,
        ctx.chatId,
        "❓ أمر غير معروف. استخدم القائمة الرئيسية أو أرسل /help",
        buildInlineKeyboard([[cbButton("🏠 القائمة الرئيسية", "menu:home"), cbButton("❓ المساعدة", "help:home")]]),
      );
  }
}

async function handleSessionTextInput(
  ctx: BotContext,
  session: BotSessionRow,
  text: string,
): Promise<boolean> {
  const cleanText = text.trim();
  if (!cleanText) return false;

  if (session.step === "add_name") {
    const draft = { ...(session.temp_data as AddDraft), name: cleanText };
    await upsertBotSession(ctx.supabase, ctx.chatId, ctx.env.ownerUserId, "add_type", draft);
    await sendAddTypeStep(ctx, draft, false);
    return true;
  }

  if (session.step === "add_max_wears_custom") {
    const n = Number(cleanText);
    if (!Number.isInteger(n) || n < 1 || n > 50) {
      await sendMessage(ctx.env.telegramBotToken, ctx.chatId, "⚠️ أدخل رقماً صحيحاً بين 1 و 50:");
      return true;
    }
    const draft = { ...(session.temp_data as AddDraft), max_wears: n };
    await upsertBotSession(ctx.supabase, ctx.chatId, ctx.env.ownerUserId, "add_preview", draft);
    await sendAddPreviewStep(ctx, draft, false);
    return true;
  }

  if (session.step === "travel_custom_days") {
    const days = Number(cleanText);
    if (!Number.isInteger(days) || days < 1 || days > 90) {
      await sendMessage(ctx.env.telegramBotToken, ctx.chatId, "⚠️ أدخل عدد أيام صحيح (من 1 إلى 90):");
      return true;
    }
    const destination = (session.temp_data?.destination as TravelLocation) || "dorm";
    await clearBotSession(ctx.supabase, ctx.chatId);
    await createPlannedTrip(ctx, destination, days);
    return true;
  }

  if (session.step === "shopping_add_name") {
    const { error } = await ctx.supabase.from("shopping_list").insert({
      user_id: ctx.env.ownerUserId,
      name: cleanText,
      item_type: "other",
      priority: "medium",
    });
    if (error) throw new Error(error.message);
    await clearBotSession(ctx.supabase, ctx.chatId);
    await sendMessage(ctx.env.telegramBotToken, ctx.chatId, `✅ تمت إضافة <b>${escapeHtml(cleanText)}</b> إلى قائمة المشتريات.`);
    await showShoppingList(ctx, false);
    return true;
  }

  if (session.step === "edit_name" && typeof session.temp_data?.clothing_id === "string") {
    const id = session.temp_data.clothing_id;
    await ctx.supabase
      .from("clothes")
      .update({ name: cleanText })
      .eq("id", id)
      .eq("user_id", ctx.env.ownerUserId);
    await logActivity(ctx, "update", `تم تعديل اسم القطعة إلى ${cleanText}`, id);
    await clearBotSession(ctx.supabase, ctx.chatId);
    await showClothingDetail(ctx, id, false);
    return true;
  }

  if (session.step === "edit_max_wears" && typeof session.temp_data?.clothing_id === "string") {
    const n = Number(cleanText);
    if (!Number.isInteger(n) || n < 1 || n > 50) {
      await sendMessage(ctx.env.telegramBotToken, ctx.chatId, "⚠️ أدخل رقماً صحيحاً بين 1 و 50:");
      return true;
    }
    const id = session.temp_data.clothing_id;
    await ctx.supabase
      .from("clothes")
      .update({ max_wears: n })
      .eq("id", id)
      .eq("user_id", ctx.env.ownerUserId);
    await logActivity(ctx, "update", `تم تعديل الحد الأقصى للبس إلى ${n}`, id);
    await clearBotSession(ctx.supabase, ctx.chatId);
    await showClothingDetail(ctx, id, false);
    return true;
  }

  return false;
}

// ============================================================================
// CALLBACK QUERY ROUTER
// ============================================================================

async function handleCallback(ctx: BotContext, data: string): Promise<void> {
  // Help center
  if (data.startsWith("help:")) {
    const page = renderHelpPage(data.slice(5));
    await editOrSend(ctx.env.telegramBotToken, ctx.chatId, ctx.messageId, page.bodyHtml, page.keyboard);
    return;
  }

  // Main menu shortcuts
  if (data === "menu:home") {
    await showMainMenu(ctx, true);
    return;
  }
  if (data === "menu:outfit") {
    await showOutfitOccasionPrompt(ctx, true);
    return;
  }
  if (data === "menu:wearing") {
    await showWearingNow(ctx, true);
    return;
  }
  if (data === "menu:add") {
    await startAddWizard(ctx, {}, true);
    return;
  }
  if (data === "menu:laundry") {
    await showLaundryDashboard(ctx, true);
    return;
  }
  if (data === "menu:travel") {
    await showTravelHome(ctx, true);
    return;
  }
  if (data === "menu:favorites") {
    await showFavorites(ctx, true);
    return;
  }
  if (data === "menu:shopping") {
    await showShoppingList(ctx, true);
    return;
  }
  if (data === "menu:stats") {
    await showStats(ctx, true);
    return;
  }
  if (data === "menu:history") {
    await showHistory(ctx, true);
    return;
  }
  if (data === "menu:settings" || data === "menu:reminders") {
    await showSettings(ctx, true);
    return;
  }
  if (data === "menu:web") {
    await handleTextCommand(ctx, "/web");
    return;
  }
  if (data.startsWith("menu:clothes:")) {
    const [, , filter, pageStr] = data.split(":");
    await showClothesList(ctx, filter || "all", Number(pageStr ?? 0) || 0, true);
    return;
  }

  // Add Wizard callbacks
  if (data.startsWith("add:")) {
    const session = await getBotSession(ctx.supabase, ctx.chatId);
    const draft = (session?.temp_data ?? {}) as AddDraft;

    if (data === "add:cancel") {
      await cancelCurrentFlow(ctx, true);
      return;
    }
    if (data === "add:qm") {
      const nextDraft = { ...draft, quick_mode: !draft.quick_mode };
      await upsertBotSession(ctx.supabase, ctx.chatId, ctx.env.ownerUserId, session?.step ?? "add_photo", nextDraft);
      if (session?.step === "add_type") await sendAddTypeStep(ctx, nextDraft, true);
      else await startAddWizard(ctx, nextDraft, true);
      return;
    }
    if (data === "add:skip_photo") {
      await upsertBotSession(ctx.supabase, ctx.chatId, ctx.env.ownerUserId, "add_name", draft);
      await editOrSend(
        ctx.env.telegramBotToken,
        ctx.chatId,
        ctx.messageId,
        "📝 أرسل الآن <b>اسم القطعة</b> (مثال: تيشيرت أبيض قطن):",
        buildInlineKeyboard([[cbButton("❌ إلغاء", "add:cancel")]]),
      );
      return;
    }
    if (data.startsWith("add:t:")) {
      const itemType = data.slice(6) as ItemType;
      const nextDraft: AddDraft = { ...draft, item_type: itemType, categories: draft.categories ?? ["casual"] };
      await upsertBotSession(ctx.supabase, ctx.chatId, ctx.env.ownerUserId, "add_categories", nextDraft);
      await sendAddCategoriesStep(ctx, nextDraft, true);
      return;
    }
    if (data.startsWith("add:c:")) {
      const cat = data.slice(6) as Category;
      const set = new Set(draft.categories ?? ["casual"]);
      if (set.has(cat) && set.size > 1) set.delete(cat);
      else set.add(cat);
      const nextDraft: AddDraft = { ...draft, categories: [...set] };
      await upsertBotSession(ctx.supabase, ctx.chatId, ctx.env.ownerUserId, "add_categories", nextDraft);
      await sendAddCategoriesStep(ctx, nextDraft, true);
      return;
    }
    if (data === "add:c_ok") {
      await upsertBotSession(ctx.supabase, ctx.chatId, ctx.env.ownerUserId, "add_color", draft);
      await sendAddColorStep(ctx, true);
      return;
    }
    if (data.startsWith("add:cl:")) {
      const color = data.slice(7);
      const nextDraft: AddDraft = { ...draft, color };
      if (nextDraft.quick_mode) {
        const itemType = nextDraft.item_type ?? "other";
        const quickDraft: AddDraft = {
          ...nextDraft,
          season: "all_seasons",
          location: ctx.settings.current_location,
          status: "clean",
          max_wears: ITEM_TYPE_META[itemType].defaultMaxWears,
        };
        await upsertBotSession(ctx.supabase, ctx.chatId, ctx.env.ownerUserId, "add_preview", quickDraft);
        await sendAddPreviewStep(ctx, quickDraft, true);
        return;
      }
      await upsertBotSession(ctx.supabase, ctx.chatId, ctx.env.ownerUserId, "add_season", nextDraft);
      await sendAddSeasonStep(ctx, true);
      return;
    }
    if (data.startsWith("add:s:")) {
      const nextDraft: AddDraft = { ...draft, season: data.slice(6) as Season };
      await upsertBotSession(ctx.supabase, ctx.chatId, ctx.env.ownerUserId, "add_location", nextDraft);
      await sendAddLocationStep(ctx, true);
      return;
    }
    if (data.startsWith("add:l:")) {
      const nextDraft: AddDraft = { ...draft, location: data.slice(6) as ClothingLocation };
      await upsertBotSession(ctx.supabase, ctx.chatId, ctx.env.ownerUserId, "add_status", nextDraft);
      await sendAddStatusStep(ctx, true);
      return;
    }
    if (data.startsWith("add:st:")) {
      const nextDraft: AddDraft = { ...draft, status: data.slice(7) as ClothingStatus };
      await upsertBotSession(ctx.supabase, ctx.chatId, ctx.env.ownerUserId, "add_max_wears", nextDraft);
      await sendAddMaxWearsStep(ctx, nextDraft, true);
      return;
    }
    if (data === "add:mw_cust") {
      await upsertBotSession(ctx.supabase, ctx.chatId, ctx.env.ownerUserId, "add_max_wears_custom", draft);
      await editOrSend(
        ctx.env.telegramBotToken,
        ctx.chatId,
        ctx.messageId,
        "⌨️ أرسل رقم الحد الأقصى للبس قبل الغسيل (من 1 إلى 50):",
        buildInlineKeyboard([[cbButton("❌ إلغاء", "add:cancel")]]),
      );
      return;
    }
    if (data.startsWith("add:mw:")) {
      const mw = Math.max(1, Number(data.slice(7)) || 1);
      const nextDraft: AddDraft = { ...draft, max_wears: mw };
      await upsertBotSession(ctx.supabase, ctx.chatId, ctx.env.ownerUserId, "add_preview", nextDraft);
      await sendAddPreviewStep(ctx, nextDraft, true);
      return;
    }
    if (data === "add:save") {
      await commitAddDraft(ctx, draft);
      return;
    }
  }

  // Clothing item view & actions
  if (data.startsWith("ci:")) {
    const parts = data.split(":");
    const action = parts[1];
    const id = parts[2];

    if (action === "v") {
      await showClothingDetail(ctx, id, true);
      return;
    }
    if (action === "w") {
      await handleWearSingleItem(ctx, id, false);
      return;
    }
    if (action === "wf") {
      await handleWearSingleItem(ctx, id, true);
      return;
    }
    if (action === "dy" || action === "cl") {
      const newStatus: ClothingStatus = action === "dy" ? "dirty" : "clean";
      await ctx.supabase
        .from("clothes")
        .update({ status: newStatus })
        .eq("id", id)
        .eq("user_id", ctx.env.ownerUserId);
      await logActivity(ctx, "status_change", `تغيير الحالة إلى ${STATUS_META[newStatus].label}`, id);
      await showClothingDetail(ctx, id, false);
      return;
    }
    if (action === "fv") {
      const { data: row } = await ctx.supabase
        .from("clothes")
        .select("is_favorite")
        .eq("id", id)
        .eq("user_id", ctx.env.ownerUserId)
        .maybeSingle();
      if (row) {
        await ctx.supabase
          .from("clothes")
          .update({ is_favorite: !row.is_favorite })
          .eq("id", id)
          .eq("user_id", ctx.env.ownerUserId);
      }
      await showClothingDetail(ctx, id, false);
      return;
    }
    if (action === "loc") {
      await editOrSend(
        ctx.env.telegramBotToken,
        ctx.chatId,
        ctx.messageId,
        "📍 اختر الموقع الجديد للقطعة:",
        buildInlineKeyboard([
          [cbButton("🏢 الإقامة (بومرداس)", `ci:sl:0:${id}`), cbButton("🏡 البيت (بوسعادة)", `ci:sl:1:${id}`)],
          [cbButton("🧺 حقيبة الغسيل", `ci:sl:2:${id}`), cbButton("🎒 حقيبة السفر", `ci:sl:3:${id}`)],
          [cbButton("🔙 رجوع", `ci:v:${id}`)],
        ]),
      );
      return;
    }
    if (action === "sl") {
      const locs: ClothingLocation[] = ["dorm", "home", "laundry_bag", "travel_bag"];
      const loc = locs[Number(parts[2])] ?? "dorm";
      const targetId = parts[3];
      await ctx.supabase
        .from("clothes")
        .update({ location: loc })
        .eq("id", targetId)
        .eq("user_id", ctx.env.ownerUserId);
      await logActivity(ctx, "location_change", `نقل القطعة إلى ${LOCATION_META[loc].label}`, targetId);
      await showClothingDetail(ctx, targetId, false);
      return;
    }
    if (action === "ed") {
      await upsertBotSession(ctx.supabase, ctx.chatId, ctx.env.ownerUserId, "edit_menu", {
        clothing_id: id,
      });
      await editOrSend(
        ctx.env.telegramBotToken,
        ctx.chatId,
        ctx.messageId,
        "✏️ <b>تعديل بيانات القطعة</b>\nاختر الحقل الذي تريد تعديله:",
        buildInlineKeyboard([
          [cbButton("📝 تعديل الاسم", "ed:name"), cbButton("🔢 تعديل الحد الأقصى للبس", "ed:max")],
          [cbButton("🔄 تصفير عداد اللبس", "ed:reset_wc")],
          [cbButton("🔙 رجوع للقطعة", `ci:v:${id}`)],
        ]),
      );
      return;
    }
    if (action === "dl") {
      await editOrSend(
        ctx.env.telegramBotToken,
        ctx.chatId,
        ctx.messageId,
        "🗑️ هل أنت متأكد من <b>حذف هذه القطعة نهائياً</b>؟ سيتم حذف صورتها وسجلها المرتبط.",
        buildInlineKeyboard([
          [cbButton("⚠️ نعم، احذفها نهائياً", `ci:dc:${id}`)],
          [cbButton("🔙 تراجع", `ci:v:${id}`)],
        ]),
      );
      return;
    }
    if (action === "dc") {
      const { data: item } = await ctx.supabase
        .from("clothes")
        .select("*")
        .eq("id", id)
        .eq("user_id", ctx.env.ownerUserId)
        .maybeSingle();

      if (item) {
        const row = item as ClothingRow;
        await ctx.supabase
          .from("clothes")
          .delete()
          .eq("id", id)
          .eq("user_id", ctx.env.ownerUserId);
        await deleteClothingPhoto(ctx.supabase, row.image_path);
        await logActivity(ctx, "delete", `تم حذف ${row.name} عبر تيليغرام`, null, { deleted_id: id });
      }
      await editOrSend(
        ctx.env.telegramBotToken,
        ctx.chatId,
        ctx.messageId,
        "✅ تم حذف القطعة وصورتها بنجاح.",
        buildInlineKeyboard([[cbButton("👕 تصفح الملابس", "menu:clothes:all:0"), cbButton("🏠 الرئيسية", "menu:home")]]),
      );
      return;
    }
  }

  // Edit field callbacks
  if (data.startsWith("ed:")) {
    const session = await getBotSession(ctx.supabase, ctx.chatId);
    const id = session?.temp_data?.clothing_id as string | undefined;
    if (!id) {
      await showMainMenu(ctx, true);
      return;
    }
    if (data === "ed:name") {
      await upsertBotSession(ctx.supabase, ctx.chatId, ctx.env.ownerUserId, "edit_name", { clothing_id: id });
      await editOrSend(ctx.env.telegramBotToken, ctx.chatId, ctx.messageId, "📝 أرسل الاسم الجديد للقطعة:");
      return;
    }
    if (data === "ed:max") {
      await upsertBotSession(ctx.supabase, ctx.chatId, ctx.env.ownerUserId, "edit_max_wears", { clothing_id: id });
      await editOrSend(ctx.env.telegramBotToken, ctx.chatId, ctx.messageId, "🔢 أرسل رقم الحد الأقصى للبس الجديد (1-50):");
      return;
    }
    if (data === "ed:reset_wc") {
      await ctx.supabase
        .from("clothes")
        .update({ wear_count: 0 })
        .eq("id", id)
        .eq("user_id", ctx.env.ownerUserId);
      await logActivity(ctx, "update", "تم تصفير عداد اللبس يدوياً", id);
      await clearBotSession(ctx.supabase, ctx.chatId);
      await showClothingDetail(ctx, id, false);
      return;
    }
  }

  // Remove worn callbacks
  if (data === "rm:ac") {
    await handleRemoveAllWorn(ctx, "clean");
    return;
  }
  if (data === "rm:ad") {
    await handleRemoveAllWorn(ctx, "dirty");
    return;
  }
  if (data.startsWith("rm:c:") || data.startsWith("rm:d:")) {
    const status = data.startsWith("rm:c:") ? "clean" : "dirty";
    const id = data.slice(5);
    await handleRemoveWornSingle(ctx, id, status);
    return;
  }

  // Smart Outfit callbacks
  if (data.startsWith("of:")) {
    if (data.startsWith("of:occ:")) {
      const occasion = data.slice(7) as Category;
      await generateAndShowOutfit(ctx, occasion, { edit: true });
      return;
    }
    if (data === "of:favs") {
      await showFavorites(ctx, true);
      return;
    }
    if (data.startsWith("of:fw:")) {
      const outfitId = data.slice(6);
      const { data: oiRows } = await ctx.supabase
        .from("outfit_items")
        .select("clothing_id")
        .eq("outfit_id", outfitId);
      const ids = (oiRows ?? []).map((r) => r.clothing_id as string);
      const res = await callRpc<RpcActionResult>(ctx.supabase, "wear_outfit", {
        p_clothing_ids: ids,
        p_occasion: null,
        p_outfit_id: outfitId,
        p_force: false,
        p_source: "telegram",
        p_user_id: ctx.env.ownerUserId,
      });
      if (res.requires_force || res.requires_confirmation) {
        await upsertBotSession(ctx.supabase, ctx.chatId, ctx.env.ownerUserId, "outfit_preview", {
          item_ids: ids,
          matched_outfit_id: outfitId,
        });
        await sendMessage(
          ctx.env.telegramBotToken,
          ctx.chatId,
          `⚠️ ${escapeHtml(res.warning ?? "بعض قطع الطقم وصلت للحد الأقصى أو متسخة.")}`,
          buildInlineKeyboard([[cbButton("⚠️ البس الطقم على أي حال", "of:wf")], [cbButton("🏠 الرئيسية", "menu:home")]]),
        );
        return;
      }
      await sendMessage(
        ctx.env.telegramBotToken,
        ctx.chatId,
        `✅ تم تسجيل ارتداء الطقم (${res.worn_count ?? ids.length} قطعة).`,
        buildInlineKeyboard([[cbButton("👤 ما أرتديه الآن", "menu:wearing"), cbButton("🏠 الرئيسية", "menu:home")]]),
      );
      return;
    }

    const session = await getBotSession(ctx.supabase, ctx.chatId);
    const td = session?.temp_data ?? {};
    const occasion = (td.occasion as Category) || "casual";
    const slotMap = (td.slot_map as Partial<Record<OutfitSlot, string>>) ?? {};
    const itemIds = (td.item_ids as string[]) ?? [];
    const matchedOutfitId = (td.matched_outfit_id as string | null) ?? null;
    const excludes = (td.exclude_combos as string[]) ?? [];

    if (data === "of:alt") {
      await generateAndShowOutfit(ctx, occasion, { excludeCombos: excludes, edit: true });
      return;
    }
    if (data === "of:swm") {
      const slotButtons: TelegramInlineButton[] = [];
      if (slotMap.top) slotButtons.push(cbButton("👕 تغيير العلوي", "of:sw:top"));
      if (slotMap.bottom) slotButtons.push(cbButton("👖 تغيير السروال", "of:sw:bottom"));
      if (slotMap.shoes) slotButtons.push(cbButton("👟 تغيير الحذاء", "of:sw:shoes"));
      if (slotMap.outerwear) slotButtons.push(cbButton("🧥 تغيير الجاكيت", "of:sw:outerwear"));
      await editOrSend(
        ctx.env.telegramBotToken,
        ctx.chatId,
        ctx.messageId,
        "🔁 أي قطعة تريد تبديلها في هذا الطقم؟",
        buildInlineKeyboard([slotButtons.slice(0, 2), slotButtons.slice(2, 4), [cbButton("🔙 رجوع", "menu:outfit")]]),
      );
      return;
    }
    if (data.startsWith("of:sw:")) {
      const swapSlot = data.slice(6) as OutfitSlot;
      await generateAndShowOutfit(ctx, occasion, {
        lockedBySlot: slotMap,
        swapSlot,
        excludeCombos: excludes,
        edit: true,
      });
      return;
    }
    if (data === "of:sav") {
      if (itemIds.length === 0) {
        await showOutfitOccasionPrompt(ctx, true);
        return;
      }
      const occLabel = CATEGORY_META[occasion]?.label ?? occasion;
      const { data: outfitRow, error: outErr } = await ctx.supabase
        .from("outfits")
        .insert({
          user_id: ctx.env.ownerUserId,
          name: `طقم ${occLabel} (${new Date().toLocaleDateString("ar-DZ", { timeZone: "Africa/Algiers" })})`,
          occasion,
          is_favorite: true,
        })
        .select("*")
        .single();
      if (outErr || !outfitRow) throw new Error(outErr?.message ?? "Failed saving outfit");
      await ctx.supabase.from("outfit_items").insert(
        itemIds.map((cid) => ({ outfit_id: outfitRow.id, clothing_id: cid })),
      );
      await sendMessage(
        ctx.env.telegramBotToken,
        ctx.chatId,
        `⭐ تم حفظ الطقم في المفضلة بنجاح!`,
        buildInlineKeyboard([[cbButton("⭐ عرض المفضلة", "menu:favorites"), cbButton("🏠 الرئيسية", "menu:home")]]),
      );
      return;
    }
    if (data === "of:det") {
      if (itemIds.length === 0) {
        await showOutfitOccasionPrompt(ctx, true);
        return;
      }
      const { data: rows } = await ctx.supabase
        .from("clothes")
        .select("*")
        .eq("user_id", ctx.env.ownerUserId)
        .in("id", itemIds);
      const details = ((rows ?? []) as ClothingRow[])
        .map((it) => formatClothingSummaryCard(it))
        .join("\n\n──────────\n\n");
      await editOrSend(
        ctx.env.telegramBotToken,
        ctx.chatId,
        ctx.messageId,
        `📋 <b>تفاصيل قطع الطقم:</b>\n\n${details}`,
        buildInlineKeyboard([
          [cbButton("✅ سألبس هذا الطقم", "of:wr")],
          [cbButton("🔄 اقتراح آخر", "of:alt"), cbButton("🏠 الرئيسية", "menu:home")],
        ]),
      );
      return;
    }
    if (data === "of:wr" || data === "of:wf") {
      if (itemIds.length === 0) {
        await showOutfitOccasionPrompt(ctx, true);
        return;
      }
      const res = await callRpc<RpcActionResult>(ctx.supabase, "wear_outfit", {
        p_clothing_ids: itemIds,
        p_occasion: occasion,
        p_outfit_id: matchedOutfitId,
        p_force: data === "of:wf",
        p_source: "telegram",
        p_user_id: ctx.env.ownerUserId,
      });
      if (res.requires_force || res.requires_confirmation) {
        const list = (res.warning_items ?? [])
          .map((w) => `• ${escapeHtml(w.name)} (${w.wear_count}/${w.max_wears})`)
          .join("\n");
        await sendMessage(
          ctx.env.telegramBotToken,
          ctx.chatId,
          `⚠️ <b>تنبيه قبل ارتداء الطقم</b>\n\nالقطع التالية تحتاج انتباهاً:\n${list}\n\nهل تريد المتابعة؟`,
          buildInlineKeyboard([
            [cbButton("⚠️ البس الطقم على أي حال", "of:wf")],
            [cbButton("🔄 اقتراح آخر", "of:alt"), cbButton("🏠 الرئيسية", "menu:home")],
          ]),
        );
        return;
      }
      await clearBotSession(ctx.supabase, ctx.chatId);
      await sendMessage(
        ctx.env.telegramBotToken,
        ctx.chatId,
        `✅ تم تسجيل ارتداء الطقم بالكامل (${res.worn_count ?? itemIds.length} قطعة)!`,
        buildInlineKeyboard([
          [cbButton("👤 ما أرتديه الآن", "menu:wearing"), cbButton("🏠 القائمة الرئيسية", "menu:home")],
        ]),
      );
      return;
    }
  }

  // Laundry callbacks
  if (data.startsWith("lb:")) {
    if (data === "lb:nall") {
      const { data: dirtyDorm } = await ctx.supabase
        .from("clothes")
        .select("id")
        .eq("user_id", ctx.env.ownerUserId)
        .eq("status", "dirty")
        .eq("location", "dorm");
      const ids = (dirtyDorm ?? []).map((r) => r.id as string);
      if (ids.length === 0) {
        await showLaundryDashboard(ctx, true);
        return;
      }
      const res = await callRpc<RpcActionResult>(ctx.supabase, "create_laundry_batch", {
        p_clothing_ids: ids,
        p_notes: null,
        p_source: "telegram",
        p_user_id: ctx.env.ownerUserId,
      });
      if (!res.ok && !res.success) {
        await sendMessage(ctx.env.telegramBotToken, ctx.chatId, `❌ ${escapeHtml(res.message ?? "تعذر إنشاء الدفعة")}`);
        return;
      }
      const bId = res.batch_id ?? res.batch?.id;
      if (bId) await showLaundryBatchDetail(ctx, bId, true);
      return;
    }
    if (data === "lb:pick") {
      const { data: dirtyDorm } = await ctx.supabase
        .from("clothes")
        .select("id, name")
        .eq("user_id", ctx.env.ownerUserId)
        .eq("status", "dirty")
        .eq("location", "dorm")
        .limit(12);
      const list = (dirtyDorm ?? []) as Array<{ id: string; name: string }>;
      await upsertBotSession(ctx.supabase, ctx.chatId, ctx.env.ownerUserId, "laundry_pick", {
        items: list,
        selected_ids: list.map((x) => x.id),
      });
      const rows = list.map((it, idx) => [cbButton(`✅ ${truncateLabel(it.name, 26)}`, `lb:pk:${idx}`)]);
      rows.push([cbButton("📦 إنشاء الدفعة بالقطع المحددة", "lb:mk")]);
      rows.push([cbButton("🔙 رجوع", "menu:laundry")]);
      await editOrSend(ctx.env.telegramBotToken, ctx.chatId, ctx.messageId, "☑️ حدد القطع لإضافتها لدفعة الغسيل:", buildInlineKeyboard(rows));
      return;
    }
    if (data.startsWith("lb:pk:")) {
      const idx = Number(data.slice(6));
      const session = await getBotSession(ctx.supabase, ctx.chatId);
      const list = (session?.temp_data?.items as Array<{ id: string; name: string }>) ?? [];
      const selected = new Set((session?.temp_data?.selected_ids as string[]) ?? []);
      const target = list[idx];
      if (target) {
        if (selected.has(target.id)) selected.delete(target.id);
        else selected.add(target.id);
        await upsertBotSession(ctx.supabase, ctx.chatId, ctx.env.ownerUserId, "laundry_pick", {
          items: list,
          selected_ids: [...selected],
        });
      }
      const rows = list.map((it, i) => [
        cbButton(`${selected.has(it.id) ? "✅" : "⬜"} ${truncateLabel(it.name, 26)}`, `lb:pk:${i}`),
      ]);
      rows.push([cbButton(`📦 إنشاء الدفعة (${selected.size})`, "lb:mk")]);
      rows.push([cbButton("🔙 رجوع", "menu:laundry")]);
      await editOrSend(ctx.env.telegramBotToken, ctx.chatId, ctx.messageId, "☑️ حدد القطع لإضافتها لدفعة الغسيل:", buildInlineKeyboard(rows));
      return;
    }
    if (data === "lb:mk") {
      const session = await getBotSession(ctx.supabase, ctx.chatId);
      const selected = (session?.temp_data?.selected_ids as string[]) ?? [];
      if (selected.length === 0) {
        await sendMessage(ctx.env.telegramBotToken, ctx.chatId, "⚠️ اختر قطعة واحدة على الأقل.");
        return;
      }
      const res = await callRpc<RpcActionResult>(ctx.supabase, "create_laundry_batch", {
        p_clothing_ids: selected,
        p_notes: null,
        p_source: "telegram",
        p_user_id: ctx.env.ownerUserId,
      });
      await clearBotSession(ctx.supabase, ctx.chatId);
      const bId = res.batch_id ?? res.batch?.id;
      if (bId) await showLaundryBatchDetail(ctx, bId, true);
      return;
    }
    if (data.startsWith("lb:v:")) {
      await showLaundryBatchDetail(ctx, data.slice(5), true);
      return;
    }
    if (data.startsWith("lb:st:")) {
      const [, , stageCode, batchId] = data.split(":");
      const actionMap: Record<
        string,
        "arrived_home" | "start_washing" | "mark_drying" | "finish_washing" | "return_to_dorm" | "washed_and_returned"
      > = {
        arr: "arrived_home",
        wsh: "start_washing",
        dry: "mark_drying",
        fin: "finish_washing",
        ret: "return_to_dorm",
        war: "washed_and_returned",
      };
      const act = actionMap[stageCode];
      if (act) {
        await runLaundryStageAction(ctx, batchId, act, null);
      }
      return;
    }
    if (data === "lb:sel_fin" || data === "lb:sel_ret") {
      const mode = data === "lb:sel_fin" ? "fin" : "ret";
      const session = await getBotSession(ctx.supabase, ctx.chatId);
      const items = (session?.temp_data?.items as Array<{ id: string; name: string; state: string }>) ?? [];
      const batchId = session?.temp_data?.batch_id as string | undefined;
      if (!batchId || items.length === 0) {
        await showLaundryDashboard(ctx, true);
        return;
      }
      await upsertBotSession(ctx.supabase, ctx.chatId, ctx.env.ownerUserId, `laundry_sel_${mode}`, {
        batch_id: batchId,
        items,
        selected_ids: [],
      });
      const rows = items.slice(0, 12).map((it, idx) => [
        cbButton(`⬜ ${truncateLabel(it.name, 26)}`, `lb:s${mode === "fin" ? "f" : "r"}:${idx}`),
      ]);
      rows.push([
        cbButton(
          mode === "fin" ? "✅ تأكيد غسل المحدد فقط" : "🏢 إرجاع المحدد للإقامة فقط",
          mode === "fin" ? "lb:do_fin" : "lb:do_ret",
        ),
      ]);
      rows.push([cbButton("🔙 رجوع للدفعة", `lb:v:${batchId}`)]);
      await editOrSend(ctx.env.telegramBotToken, ctx.chatId, ctx.messageId, "☑️ حدد القطع المطلوبة فقط:", buildInlineKeyboard(rows));
      return;
    }
    if (data.startsWith("lb:sf:") || data.startsWith("lb:sr:")) {
      const mode = data.startsWith("lb:sf:") ? "f" : "r";
      const idx = Number(data.slice(6));
      const session = await getBotSession(ctx.supabase, ctx.chatId);
      const batchId = session?.temp_data?.batch_id as string | undefined;
      const items = (session?.temp_data?.items as Array<{ id: string; name: string; state: string }>) ?? [];
      const selected = new Set((session?.temp_data?.selected_ids as string[]) ?? []);
      if (batchId && items[idx]) {
        if (selected.has(items[idx].id)) selected.delete(items[idx].id);
        else selected.add(items[idx].id);
        await upsertBotSession(ctx.supabase, ctx.chatId, ctx.env.ownerUserId, session?.step ?? "laundry_sel", {
          batch_id: batchId,
          items,
          selected_ids: [...selected],
        });
        const rows = items.slice(0, 12).map((it, i) => [
          cbButton(`${selected.has(it.id) ? "✅" : "⬜"} ${truncateLabel(it.name, 26)}`, `lb:s${mode}:${i}`),
        ]);
        rows.push([
          cbButton(
            mode === "f" ? `✅ تأكيد غسل (${selected.size})` : `🏢 إرجاع (${selected.size}) للإقامة`,
            mode === "f" ? "lb:do_fin" : "lb:do_ret",
          ),
        ]);
        rows.push([cbButton("🔙 رجوع للدفعة", `lb:v:${batchId}`)]);
        await editOrSend(ctx.env.telegramBotToken, ctx.chatId, ctx.messageId, "☑️ حدد القطع المطلوبة فقط:", buildInlineKeyboard(rows));
      }
      return;
    }
    if (data === "lb:do_fin" || data === "lb:do_ret") {
      const session = await getBotSession(ctx.supabase, ctx.chatId);
      const batchId = session?.temp_data?.batch_id as string | undefined;
      const selected = (session?.temp_data?.selected_ids as string[]) ?? [];
      if (!batchId || selected.length === 0) {
        await sendMessage(ctx.env.telegramBotToken, ctx.chatId, "⚠️ حدد قطعة واحدة على الأقل.");
        return;
      }
      await runLaundryStageAction(
        ctx,
        batchId,
        data === "lb:do_fin" ? "finish_washing" : "return_to_dorm",
        selected,
      );
      return;
    }
  }

  // Travel callbacks
  if (data.startsWith("tr:")) {
    if (data === "tr:new:home") {
      await createPlannedTrip(ctx, "home", null);
      return;
    }
    if (data === "tr:new:dorm") {
      await upsertBotSession(ctx.supabase, ctx.chatId, ctx.env.ownerUserId, "travel_choose_dur", {
        destination: "dorm",
      });
      await editOrSend(
        ctx.env.telegramBotToken,
        ctx.chatId,
        ctx.messageId,
        "📅 ما هي <b>المدة المتوقعة</b> لإقامتك في بومرداس؟",
        buildInlineKeyboard([
          [cbButton("أسبوع (7 أيام)", "tr:dur:7"), cbButton("أسبوعان (14 يوماً)", "tr:dur:14")],
          [cbButton("شهر (30 يوماً)", "tr:dur:30"), cbButton("⌨️ مدة مخصصة", "tr:dur:cust")],
          [cbButton("🔙 رجوع", "menu:travel")],
        ]),
      );
      return;
    }
    if (data === "tr:dur:cust") {
      await upsertBotSession(ctx.supabase, ctx.chatId, ctx.env.ownerUserId, "travel_custom_days", {
        destination: "dorm",
      });
      await editOrSend(ctx.env.telegramBotToken, ctx.chatId, ctx.messageId, "⌨️ أرسل عدد الأيام (مثال: 21):");
      return;
    }
    if (data.startsWith("tr:dur:")) {
      const days = Math.max(1, Number(data.slice(7)) || 14);
      await createPlannedTrip(ctx, "dorm", days);
      return;
    }
    if (data.startsWith("tr:v:")) {
      await showTravelChecklist(ctx, data.slice(5), true);
      return;
    }
    if (data.startsWith("tr:tg:")) {
      const idx = Number(data.slice(6));
      const session = await getBotSession(ctx.supabase, ctx.chatId);
      const travelId = session?.temp_data?.travel_id as string | undefined;
      const items = (session?.temp_data?.items as Array<{
        clothing_id: string;
        is_packed: boolean;
      }>) ?? [];
      const target = items[idx];
      if (!travelId || !target) {
        await showTravelHome(ctx, true);
        return;
      }
      await callRpc<RpcActionResult>(ctx.supabase, "toggle_travel_item_packed", {
        p_travel_id: travelId,
        p_clothing_id: target.clothing_id,
        p_is_packed: !target.is_packed,
        p_source: "telegram",
        p_user_id: ctx.env.ownerUserId,
      });
      await showTravelChecklist(ctx, travelId, true);
      return;
    }
    if (data.startsWith("tr:arr:")) {
      const travelId = data.slice(7);
      const res = await callRpc<RpcActionResult>(ctx.supabase, "confirm_travel_arrival", {
        p_travel_id: travelId,
        p_source: "telegram",
        p_user_id: ctx.env.ownerUserId,
      });
      const destAr = res.destination === "home" ? "البيت (بوسعادة)" : "الإقامة (بومرداس)";
      await clearBotSession(ctx.supabase, ctx.chatId);
      await editOrSend(
        ctx.env.telegramBotToken,
        ctx.chatId,
        ctx.messageId,
        `✅ تم تأكيد وصولك إلى <b>${destAr}</b> ونقل <b>${res.moved_count ?? 0}</b> قطعة محضرة بنجاح.`,
        buildInlineKeyboard([[cbButton("🏠 القائمة الرئيسية", "menu:home")]]),
      );
      return;
    }
    if (data.startsWith("tr:cnc:")) {
      const travelId = data.slice(7);
      await editOrSend(
        ctx.env.telegramBotToken,
        ctx.chatId,
        ctx.messageId,
        "⚠️ هل تريد إلغاء الرحلة وإرجاع جميع القطع من حقيبة السفر إلى مواقعها الأصلية؟",
        buildInlineKeyboard([
          [cbButton("❌ نعم، ألغِ الرحلة", `tr:cny:${travelId}`)],
          [cbButton("🔙 تراجع", `tr:v:${travelId}`)],
        ]),
      );
      return;
    }
    if (data.startsWith("tr:cny:")) {
      const travelId = data.slice(7);
      const res = await callRpc<RpcActionResult>(ctx.supabase, "cancel_travel_session", {
        p_travel_id: travelId,
        p_source: "telegram",
        p_user_id: ctx.env.ownerUserId,
      });
      await clearBotSession(ctx.supabase, ctx.chatId);
      await editOrSend(
        ctx.env.telegramBotToken,
        ctx.chatId,
        ctx.messageId,
        `✅ تم إلغاء الرحلة واسترجاع <b>${res.restored_count ?? 0}</b> قطعة لمواقعها السابقة.`,
        buildInlineKeyboard([[cbButton("🏠 القائمة الرئيسية", "menu:home")]]),
      );
      return;
    }
  }

  // Shopping callbacks
  if (data.startsWith("sh:")) {
    if (data === "sh:add") {
      await upsertBotSession(ctx.supabase, ctx.chatId, ctx.env.ownerUserId, "shopping_add_name", {});
      await editOrSend(
        ctx.env.telegramBotToken,
        ctx.chatId,
        ctx.messageId,
        "🛒 أرسل اسم الغرض الذي تريد إضافته لقائمة المشتريات (أو /cancel للإلغاء):",
      );
      return;
    }
    if (data.startsWith("sh:buy:")) {
      const id = data.slice(7);
      await ctx.supabase
        .from("shopping_list")
        .update({ is_purchased: true, purchased_at: new Date().toISOString() })
        .eq("id", id)
        .eq("user_id", ctx.env.ownerUserId);
      await showShoppingList(ctx, true);
      return;
    }
    if (data === "sh:sug") {
      const summary = await callRpc<WardrobeSummary>(ctx.supabase, "get_wardrobe_summary", {
        p_user_id: ctx.env.ownerUserId,
      });
      const suggestions = (summary.low_stock_types ?? []).map(
        (l) => `• يُنصح بإضافة ${ITEM_TYPE_META[l.item_type]?.label ?? l.item_type} (نظيف: ${l.clean_count})`,
      );
      await editOrSend(
        ctx.env.telegramBotToken,
        ctx.chatId,
        ctx.messageId,
        `💡 <b>اقتراحات النواقص من خزانتك:</b>\n\n` +
          (suggestions.length > 0 ? suggestions.join("\n") : "✅ مخزونك متوازن حالياً!"),
        buildInlineKeyboard([[cbButton("🔙 قائمة المشتريات", "menu:shopping"), cbButton("🏠 الرئيسية", "menu:home")]]),
      );
      return;
    }
  }

  // Settings callbacks
  if (data.startsWith("st:")) {
    if (data === "st:loc:dorm" || data === "st:loc:home") {
      const loc: TravelLocation = data.endsWith(":dorm") ? "dorm" : "home";
      const { data: updated } = await ctx.supabase
        .from("user_settings")
        .update({ current_location: loc })
        .eq("user_id", ctx.env.ownerUserId)
        .select("*")
        .single();
      if (updated) ctx.settings = updated as UserSettingsRow;
      await logActivity(ctx, "settings_change", `تم تغيير الموقع الحالي إلى ${loc === "dorm" ? "الإقامة" : "البيت"}`);
      await showSettings(ctx, true);
      return;
    }
    if (data.startsWith("st:tog:")) {
      const key = data.slice(7);
      const colMap: Record<string, keyof UserSettingsRow> = {
        daily: "daily_reminder_enabled",
        low: "low_stock_reminder_enabled",
        laundry: "laundry_reminder_enabled",
        travel: "travel_reminder_enabled",
      };
      const col = colMap[key];
      if (col) {
        const nextVal = !Boolean(ctx.settings[col]);
        const { data: updated } = await ctx.supabase
          .from("user_settings")
          .update({ [col]: nextVal })
          .eq("user_id", ctx.env.ownerUserId)
          .select("*")
          .single();
        if (updated) ctx.settings = updated as UserSettingsRow;
        await showSettings(ctx, true);
      }
      return;
    }
  }
}

// ============================================================================
// DENO EDGE FUNCTION ENTRYPOINT
// ============================================================================

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === "GET") {
    return new Response(JSON.stringify({ ok: true, service: "wardrobe-os-telegram-bot" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json" },
    });
  }

  let env: BotEnv;
  try {
    env = loadBotEnv();
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : "Configuration error" }),
      { status: 500, headers: { "Content-Type": "application/json" } },
    );
  }

  // 1. Constant-time verify X-Telegram-Bot-Api-Secret-Token
  const secretHeader = req.headers.get("x-telegram-bot-api-secret-token")?.trim() ?? "";
  if (!secretHeader || !constantTimeEqual(secretHeader, env.telegramWebhookSecret)) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  let update: TelegramUpdate;
  try {
    update = (await req.json()) as TelegramUpdate;
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const msg = update.message;
  const cb = update.callback_query;
  const chat = msg?.chat ?? cb?.message?.chat;
  const from = msg?.from ?? cb?.from;

  // 2. Allow ONLY private chats
  if (!chat || chat.type !== "private") {
    if (cb) {
      await answerCallbackQuery(env.telegramBotToken, cb.id);
    }
    return new Response(JSON.stringify({ ok: true, ignored: "non_private_chat" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }

  // 3. Enforce single authorized owner Telegram ID
  if (!from || from.id !== env.allowedTelegramId) {
    if (cb) {
      await answerCallbackQuery(env.telegramBotToken, cb.id, "عذراً، هذا البوت خاص.", true);
    } else if (msg) {
      await sendMessage(env.telegramBotToken, chat.id, "⛔ عذراً، هذا البوت خاص بمالك الخزانة فقط.");
    }
    return new Response(JSON.stringify({ ok: true, ignored: "unauthorized_user" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }

  const supabase = createSupabaseAdmin(env.supabaseUrl, env.supabaseServiceRoleKey);

  try {
    // 4. Deduplicate update_id BEFORE executing any mutating operation
    const actionKey = cb?.data ?? msg?.text?.slice(0, 64) ?? (msg?.photo ? "photo" : "update");
    const claimed = await claimTelegramUpdate(supabase, update.update_id, chat.id, actionKey);
    if (!claimed) {
      if (cb) {
        await answerCallbackQuery(env.telegramBotToken, cb.id);
      }
      return new Response(JSON.stringify({ ok: true, deduplicated: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    const settings = await getOrCreateOwnerSettings(supabase, env.ownerUserId, from.id);
    const ctx: BotContext = {
      env,
      supabase,
      chatId: chat.id,
      updateId: update.update_id,
      messageId: cb?.message?.message_id,
      settings,
    };

    if (cb) {
      await answerCallbackQuery(env.telegramBotToken, cb.id);
      if (cb.data) {
        await handleCallback(ctx, cb.data);
      }
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    if (msg) {
      if (msg.photo && msg.photo.length > 0) {
        await handlePhotoMessage(ctx, msg);
      } else if (msg.text) {
        const trimmed = msg.text.trim();
        if (trimmed.startsWith("/")) {
          if (trimmed.toLowerCase().startsWith("/cancel")) {
            await cancelCurrentFlow(ctx, false);
          } else {
            await handleTextCommand(ctx, trimmed);
          }
        } else {
          const session = await getBotSession(supabase, chat.id);
          const handled = session ? await handleSessionTextInput(ctx, session, trimmed) : false;
          if (!handled) {
            await showMainMenu(ctx, false);
          }
        }
      }
    }

    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : "Unexpected error";
    try {
      await sendMessage(
        env.telegramBotToken,
        chat.id,
        `⚠️ حدث خطأ مؤقت أثناء تنفيذ الطلب:\n<code>${escapeHtml(errMsg.slice(0, 180))}</code>`,
        buildInlineKeyboard([[cbButton("🏠 القائمة الرئيسية", "menu:home")]]),
      );
    } catch {
      // Ignore secondary send errors
    }
    return new Response(JSON.stringify({ ok: false, error: errMsg }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }
});
