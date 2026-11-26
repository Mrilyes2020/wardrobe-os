import {
  APP_NAME,
  CATEGORY_MAP,
  COLOR_MAP,
  ITEM_TYPE_MAP,
  LAUNDRY_BATCH_STATUS_LABELS,
  LOCATION_MAP,
  SEASON_MAP,
  STATUS_MAP,
} from "@/lib/constants";
import { formatArabicDateTime } from "@/lib/utils";
import type {
  Category,
  ClothingItem,
  ClothingLocation,
  ClothingStatus,
  ItemType,
  LaundryBatch,
  LaundryBatchItem,
  Outfit,
  OutfitItem,
  Season,
  ShoppingItem,
  TravelItem,
  TravelSession,
  UserSettings,
  WearHistoryEntry,
} from "@/types/wardrobe";

export interface WardrobeBackupPayload {
  version: number;
  exportedAt: string;
  appName: string;
  noteAr: string;
  clothes: ClothingItem[];
  outfits?: Outfit[];
  outfitItems?: OutfitItem[];
  wearHistory?: WearHistoryEntry[];
  laundryBatches?: LaundryBatch[];
  laundryBatchItems?: LaundryBatchItem[];
  travelSessions?: TravelSession[];
  travelItems?: TravelItem[];
  shoppingList?: ShoppingItem[];
  settings?: UserSettings | null;
}

export type BackupImportCreateItem = Omit<
  ClothingItem,
  "id" | "user_id" | "created_at" | "updated_at"
> & {
  source_id?: string;
};

export interface BackupImportUpdateItem {
  id: string;
  updates: Partial<
    Pick<
      ClothingItem,
      | "name"
      | "item_type"
      | "category"
      | "categories"
      | "color"
      | "season"
      | "location"
      | "status"
      | "wear_count"
      | "max_wears"
      | "total_wears"
      | "total_washes"
      | "is_favorite"
      | "notes"
    >
  >;
}

export interface BackupDeduplicateResult {
  valid: boolean;
  error?: string;
  toCreate: BackupImportCreateItem[];
  toUpdate: BackupImportUpdateItem[];
  skippedDuplicatesCount: number;
  summaryAr: string;
}

export const BACKUP_EXPORT_NOTE_AR =
  "ملاحظة هامة: هذا التصدير النصي (JSON) يحفظ جميع بيانات القطع والأطقم وسجلات الارتداء والغسيل والسفر وقائمة المشتريات والإعدادات، ولا يشمل ملفات الصور الثنائية المخزنة في السحابة.";

export function exportWardrobeToJson(
  payload: Omit<
    WardrobeBackupPayload,
    "version" | "exportedAt" | "appName" | "noteAr"
  > &
    Partial<
      Pick<
        WardrobeBackupPayload,
        "version" | "exportedAt" | "appName" | "noteAr"
      >
    >
): string {
  const fullPayload: WardrobeBackupPayload = {
    version: payload.version ?? 1,
    exportedAt: payload.exportedAt ?? new Date().toISOString(),
    appName: payload.appName ?? APP_NAME,
    noteAr: payload.noteAr ?? BACKUP_EXPORT_NOTE_AR,
    clothes: payload.clothes ?? [],
    outfits: payload.outfits ?? [],
    outfitItems: payload.outfitItems ?? [],
    wearHistory: payload.wearHistory ?? [],
    laundryBatches: payload.laundryBatches ?? [],
    laundryBatchItems: payload.laundryBatchItems ?? [],
    travelSessions: payload.travelSessions ?? [],
    travelItems: payload.travelItems ?? [],
    shoppingList: payload.shoppingList ?? [],
    settings: payload.settings ?? null,
  };

  return JSON.stringify(fullPayload, null, 2);
}

function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  const str = String(value);
  const safeStr = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safeStr)) {
    return `"${safeStr.replace(/"/g, '""')}"`;
  }
  return safeStr;
}

function buildCsv(headers: string[], rows: unknown[][]): string {
  const headerLine = headers.map(escapeCsvCell).join(",");
  const dataLines = rows.map((row) => row.map(escapeCsvCell).join(","));
  return `\uFEFF${[headerLine, ...dataLines].join("\r\n")}`;
}

export function exportClothesToCsv(items: ClothingItem[]): string {
  const headers = [
    "المعرف",
    "الاسم",
    "النوع",
    "التصنيف الرئيسي",
    "جميع التصنيفات",
    "اللون",
    "الموسم",
    "الموقع",
    "الحالة",
    "عدّاد اللبس",
    "الحد الأقصى للبس",
    "إجمالي الارتداء",
    "إجمالي الغسيل",
    "مفضلة",
    "آخر ارتداء",
    "آخر غسيل",
    "ملاحظات",
  ];

  const rows = items.map((item) => [
    item.id,
    item.name,
    ITEM_TYPE_MAP[item.item_type]?.label ?? item.item_type,
    CATEGORY_MAP[item.category]?.label ?? item.category,
    item.categories.map((c) => CATEGORY_MAP[c]?.label ?? c).join(" / "),
    COLOR_MAP[item.color]?.label ?? item.color,
    SEASON_MAP[item.season]?.label ?? item.season,
    LOCATION_MAP[item.location]?.label ?? item.location,
    STATUS_MAP[item.status]?.label ?? item.status,
    item.wear_count,
    item.max_wears,
    item.total_wears,
    item.total_washes,
    item.is_favorite ? "نعم" : "لا",
    formatArabicDateTime(item.last_worn_at),
    formatArabicDateTime(item.last_washed_at),
    item.notes ?? "",
  ]);

  return buildCsv(headers, rows);
}

export function exportWearHistoryToCsv(
  entries: WearHistoryEntry[],
  clothesMap?: Record<string, ClothingItem> | Map<string, ClothingItem>
): string {
  const headers = [
    "المعرف",
    "القطعة",
    "معرف القطعة",
    "المناسبة",
    "تاريخ اللبس",
    "تاريخ الخلع",
    "الحالة بعد الخلع",
    "ملاحظات",
  ];

  const getClothName = (id: string): string => {
    if (!clothesMap) return "قطعة غير متوفرة";
    if (clothesMap instanceof Map) {
      return clothesMap.get(id)?.name ?? "قطعة محذوفة";
    }
    return clothesMap[id]?.name ?? "قطعة محذوفة";
  };

  const rows = entries.map((entry) => [
    entry.id,
    getClothName(entry.clothing_id),
    entry.clothing_id,
    entry.occasion
      ? CATEGORY_MAP[entry.occasion as Category]?.label ?? entry.occasion
      : "—",
    formatArabicDateTime(entry.worn_at),
    formatArabicDateTime(entry.removed_at),
    entry.final_status === "clean"
      ? "نظيفة"
      : entry.final_status === "dirty"
        ? "متسخة"
        : "لا تزال قيد الارتداء",
    entry.notes ?? "",
  ]);

  return buildCsv(headers, rows);
}

export function exportLaundryHistoryToCsv(batches: LaundryBatch[]): string {
  const headers = [
    "معرف الدفعة",
    "الحالة",
    "الموقع الحالي",
    "تاريخ الإنشاء",
    "تاريخ الغسيل",
    "تاريخ الإرجاع للإقامة",
    "ملاحظات",
  ];

  const rows = batches.map((batch) => [
    batch.id,
    LAUNDRY_BATCH_STATUS_LABELS[batch.status] ?? batch.status,
    batch.current_location === "dorm"
      ? "الإقامة"
      : batch.current_location === "home"
        ? "البيت"
        : "في الطريق",
    formatArabicDateTime(batch.created_at),
    formatArabicDateTime(batch.washed_at),
    formatArabicDateTime(batch.returned_at),
    batch.notes ?? "",
  ]);

  return buildCsv(headers, rows);
}

const VALID_ITEM_TYPES = new Set<ItemType>([
  "top",
  "bottom",
  "outerwear",
  "shoes",
  "underwear",
  "socks",
  "accessories",
  "other",
]);

const VALID_CATEGORIES = new Set<Category>([
  "university",
  "sport",
  "dorm",
  "casual",
  "sleep",
  "formal",
]);

const VALID_SEASONS = new Set<Season>([
  "summer",
  "winter",
  "spring",
  "autumn",
  "all_seasons",
]);

const VALID_LOCATIONS = new Set<ClothingLocation>([
  "dorm",
  "home",
  "laundry_bag",
  "travel_bag",
]);

const VALID_STATUSES = new Set<ClothingStatus>([
  "clean",
  "wearing",
  "dirty",
  "washing",
  "drying",
]);

function normalizeKey(name: string, itemType: ItemType, color: string): string {
  return `${name.trim().toLowerCase()}|${itemType}|${color.trim().toLowerCase()}`;
}

function sanitizeCategory(value: unknown): Category {
  if (typeof value === "string" && VALID_CATEGORIES.has(value as Category)) {
    return value as Category;
  }
  return "casual";
}

function sanitizeCategories(value: unknown, fallback: Category): Category[] {
  if (!Array.isArray(value)) return [fallback];
  const filtered = Array.from(
    new Set(
      value.filter(
        (c): c is Category =>
          typeof c === "string" && VALID_CATEGORIES.has(c as Category)
      )
    )
  );
  return filtered.length > 0 ? filtered : [fallback];
}

export function parseAndDeduplicateBackupJson(
  rawJson: string,
  existingClothes: ClothingItem[]
): BackupDeduplicateResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return {
      valid: false,
      error: "ملف النسخة الاحتياطية ليس بصيغة JSON صالحة.",
      toCreate: [],
      toUpdate: [],
      skippedDuplicatesCount: 0,
      summaryAr: "فشل قراءة الملف.",
    };
  }

  let rawClothes: unknown[] | null = null;
  if (Array.isArray(parsed)) {
    rawClothes = parsed;
  } else if (
    parsed &&
    typeof parsed === "object" &&
    "clothes" in parsed &&
    Array.isArray((parsed as { clothes: unknown }).clothes)
  ) {
    rawClothes = (parsed as { clothes: unknown[] }).clothes;
  }

  if (!rawClothes) {
    return {
      valid: false,
      error: "لم يتم العثور على قائمة الملابس داخل ملف النسخة الاحتياطية.",
      toCreate: [],
      toUpdate: [],
      skippedDuplicatesCount: 0,
      summaryAr: "تنسيق النسخة الاحتياطية غير مكتمل.",
    };
  }

  const existingById = new Map(existingClothes.map((c) => [c.id, c]));
  const existingBySignature = new Map(
    existingClothes.map((c) => [normalizeKey(c.name, c.item_type, c.color), c])
  );
  const seenInImport = new Set<string>();

  const toCreate: BackupImportCreateItem[] = [];
  const toUpdate: BackupImportUpdateItem[] = [];
  let skippedDuplicatesCount = 0;

  for (const entry of rawClothes) {
    if (!entry || typeof entry !== "object") continue;
    const obj = entry as Record<string, unknown>;

    const rawName = typeof obj.name === "string" ? obj.name.trim() : "";
    if (!rawName) continue;

    const itemType: ItemType =
      typeof obj.item_type === "string" &&
      VALID_ITEM_TYPES.has(obj.item_type as ItemType)
        ? (obj.item_type as ItemType)
        : "other";

    const category = sanitizeCategory(obj.category);
    const categories = sanitizeCategories(obj.categories, category);
    const color =
      typeof obj.color === "string" && obj.color.trim()
        ? obj.color.trim()
        : "black";
    const season: Season =
      typeof obj.season === "string" && VALID_SEASONS.has(obj.season as Season)
        ? (obj.season as Season)
        : "all_seasons";
    const location: ClothingLocation =
      typeof obj.location === "string" &&
      VALID_LOCATIONS.has(obj.location as ClothingLocation)
        ? (obj.location as ClothingLocation)
        : "dorm";
    const status: ClothingStatus =
      typeof obj.status === "string" &&
      VALID_STATUSES.has(obj.status as ClothingStatus)
        ? (obj.status as ClothingStatus)
        : "clean";

    const maxWears =
      typeof obj.max_wears === "number" && obj.max_wears >= 1
        ? Math.floor(obj.max_wears)
        : 1;
    const wearCount =
      typeof obj.wear_count === "number" && obj.wear_count >= 0
        ? Math.floor(obj.wear_count)
        : 0;
    const totalWears =
      typeof obj.total_wears === "number" && obj.total_wears >= 0
        ? Math.floor(obj.total_wears)
        : wearCount;
    const totalWashes =
      typeof obj.total_washes === "number" && obj.total_washes >= 0
        ? Math.floor(obj.total_washes)
        : 0;
    const isFavorite = Boolean(obj.is_favorite);
    const notes = typeof obj.notes === "string" ? obj.notes : null;
    const sourceId = typeof obj.id === "string" ? obj.id : undefined;

    const signature = normalizeKey(rawName, itemType, color);
    if (seenInImport.has(signature)) {
      skippedDuplicatesCount += 1;
      continue;
    }
    seenInImport.add(signature);

    const matchedById = sourceId ? existingById.get(sourceId) : undefined;
    const matchedBySig = existingBySignature.get(signature);
    const existing = matchedById ?? matchedBySig;

    if (existing) {
      const hasChanges =
        existing.name !== rawName ||
        existing.item_type !== itemType ||
        existing.category !== category ||
        existing.color !== color ||
        existing.season !== season ||
        existing.location !== location ||
        existing.status !== status ||
        existing.wear_count !== wearCount ||
        existing.max_wears !== maxWears ||
        existing.is_favorite !== isFavorite ||
        (existing.notes ?? null) !== notes;

      if (hasChanges) {
        toUpdate.push({
          id: existing.id,
          updates: {
            name: rawName,
            item_type: itemType,
            category,
            categories,
            color,
            season,
            location,
            status,
            wear_count: wearCount,
            max_wears: maxWears,
            total_wears: totalWears,
            total_washes: totalWashes,
            is_favorite: isFavorite,
            notes,
          },
        });
      } else {
        skippedDuplicatesCount += 1;
      }
    } else {
      toCreate.push({
        source_id: sourceId,
        name: rawName,
        image_url: null,
        image_path: null,
        item_type: itemType,
        category,
        categories,
        color,
        season,
        location,
        status,
        wear_count: wearCount,
        max_wears: maxWears,
        total_wears: totalWears,
        total_washes: totalWashes,
        last_worn_at:
          typeof obj.last_worn_at === "string" ? obj.last_worn_at : null,
        last_washed_at:
          typeof obj.last_washed_at === "string" ? obj.last_washed_at : null,
        is_favorite: isFavorite,
        notes,
      });
    }
  }

  const summaryAr = `تم تحليل النسخة الاحتياطية: ${toCreate.length} قطعة جديدة للإضافة، ${toUpdate.length} قطعة للتحديث، و${skippedDuplicatesCount} قطعة متطابقة تم تخطيها منعاً للتكرار.`;

  return {
    valid: true,
    toCreate,
    toUpdate,
    skippedDuplicatesCount,
    summaryAr,
  };
}
