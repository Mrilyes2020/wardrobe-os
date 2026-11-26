import type {
  ActionSource,
  ActivityActionType,
  Category,
  ClothingLocation,
  ClothingStatus,
  ItemDisplayBadgeState,
  ItemType,
  LaundryBatchItemState,
  LaundryBatchStatus,
  Season,
  ShoppingPriority,
  ThemePreference,
  TravelItemRole,
  TravelLocation,
  TravelSessionStatus,
} from "@/types/wardrobe";

export const APP_NAME = import.meta.env.VITE_APP_NAME || "Wardrobe OS";
export const APP_ARABIC_NAME = "خزانتي الذكية";

export const DEFAULT_TIMEZONE = "Africa/Algiers";
export const DEFAULT_UNIVERSITY_CITY = "Boumerdes";
export const DEFAULT_UNIVERSITY_CITY_AR = "بومرداس";
export const DEFAULT_HOME_CITY = "Bou Saada";
export const DEFAULT_HOME_CITY_AR = "بوسعادة";
export const DEFAULT_LOW_STOCK_THRESHOLD = 3;
export const DEFAULT_DAILY_REMINDER_TIME = "22:00";

export const CLOTHES_STORAGE_BUCKET = "clothes-photos";
export const ACCEPTED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;
export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export interface ItemTypeMeta {
  value: ItemType;
  label: string;
  shortLabel: string;
  emoji: string;
  defaultMaxWears: number;
}

export const ITEM_TYPES: ItemTypeMeta[] = [
  {
    value: "top",
    label: "قطعة علوية",
    shortLabel: "علوي",
    emoji: "👕",
    defaultMaxWears: 2,
  },
  {
    value: "bottom",
    label: "سروال / بنطلون",
    shortLabel: "سفلي",
    emoji: "👖",
    defaultMaxWears: 4,
  },
  {
    value: "outerwear",
    label: "جاكيت / معطف",
    shortLabel: "خارجي",
    emoji: "🧥",
    defaultMaxWears: 6,
  },
  {
    value: "shoes",
    label: "حذاء",
    shortLabel: "حذاء",
    emoji: "👟",
    defaultMaxWears: 10,
  },
  {
    value: "underwear",
    label: "ملابس داخلية",
    shortLabel: "داخلي",
    emoji: "🩲",
    defaultMaxWears: 1,
  },
  {
    value: "socks",
    label: "جوارب",
    shortLabel: "جوارب",
    emoji: "🧦",
    defaultMaxWears: 1,
  },
  {
    value: "accessories",
    label: "إكسسوارات",
    shortLabel: "إكسسوار",
    emoji: "🧢",
    defaultMaxWears: 8,
  },
  {
    value: "other",
    label: "أخرى",
    shortLabel: "أخرى",
    emoji: "👔",
    defaultMaxWears: 2,
  },
];

export const ITEM_TYPE_MAP: Record<ItemType, ItemTypeMeta> = ITEM_TYPES.reduce(
  (acc, item) => {
    acc[item.value] = item;
    return acc;
  },
  {} as Record<ItemType, ItemTypeMeta>
);

export const RECOMMENDED_MAX_WEARS: Record<ItemType, number> = {
  top: 2,
  bottom: 4,
  outerwear: 6,
  shoes: 10,
  underwear: 1,
  socks: 1,
  accessories: 8,
  other: 2,
};

export interface CategoryMeta {
  value: Category;
  label: string;
  emoji: string;
}

export const CATEGORIES: CategoryMeta[] = [
  { value: "university", label: "الجامعة", emoji: "🎓" },
  { value: "casual", label: "كاجوال / خروج", emoji: "😎" },
  { value: "dorm", label: "الإقامة", emoji: "🏠" },
  { value: "sport", label: "الرياضة", emoji: "⚽" },
  { value: "sleep", label: "النوم", emoji: "🌙" },
  { value: "formal", label: "رسمي", emoji: "🤵" },
];

export const CATEGORY_MAP: Record<Category, CategoryMeta> = CATEGORIES.reduce(
  (acc, item) => {
    acc[item.value] = item;
    return acc;
  },
  {} as Record<Category, CategoryMeta>
);

export interface LocationMeta {
  value: ClothingLocation;
  label: string;
  shortLabel: string;
  emoji: string;
  badgeClass: string;
}

export const CLOTHING_LOCATIONS: LocationMeta[] = [
  {
    value: "dorm",
    label: "الإقامة الجامعية (بومرداس)",
    shortLabel: "الإقامة",
    emoji: "🏢",
    badgeClass:
      "bg-secondary text-secondary-foreground border-border",
  },
  {
    value: "home",
    label: "البيت (بوسعادة)",
    shortLabel: "البيت",
    emoji: "🏡",
    badgeClass:
      "bg-status-home-bg text-status-home-foreground border-status-home/25",
  },
  {
    value: "laundry_bag",
    label: "حقيبة الغسيل",
    shortLabel: "حقيبة الغسيل",
    emoji: "🧺",
    badgeClass:
      "bg-status-warning-bg text-status-warning-foreground border-status-warning/25",
  },
  {
    value: "travel_bag",
    label: "حقيبة السفر",
    shortLabel: "حقيبة السفر",
    emoji: "🎒",
    badgeClass:
      "bg-status-wearing-bg text-status-wearing-foreground border-status-wearing/25",
  },
];

export const LOCATION_MAP: Record<ClothingLocation, LocationMeta> =
  CLOTHING_LOCATIONS.reduce((acc, item) => {
    acc[item.value] = item;
    return acc;
  }, {} as Record<ClothingLocation, LocationMeta>);

export const TRAVEL_LOCATION_LABELS: Record<TravelLocation, string> = {
  dorm: "الإقامة الجامعية (بومرداس)",
  home: "البيت العائلي (بوسعادة)",
};

export interface StatusMeta {
  value: ClothingStatus;
  label: string;
  emoji: string;
  badgeClass: string;
  dotClass: string;
}

export const CLOTHING_STATUSES: StatusMeta[] = [
  {
    value: "clean",
    label: "نظيفة",
    emoji: "✅",
    badgeClass:
      "bg-status-clean-bg text-status-clean-foreground border-status-clean/25",
    dotClass: "bg-status-clean",
  },
  {
    value: "wearing",
    label: "أرتديها الآن",
    emoji: "👤",
    badgeClass:
      "bg-status-wearing-bg text-status-wearing-foreground border-status-wearing/25",
    dotClass: "bg-status-wearing",
  },
  {
    value: "dirty",
    label: "متسخة",
    emoji: "🧺",
    badgeClass:
      "bg-status-dirty-bg text-status-dirty-foreground border-status-dirty/25",
    dotClass: "bg-status-dirty",
  },
  {
    value: "washing",
    label: "قيد الغسيل",
    emoji: "🫧",
    badgeClass:
      "bg-status-home-bg text-status-home-foreground border-status-home/25",
    dotClass: "bg-status-home",
  },
  {
    value: "drying",
    label: "قيد التجفيف",
    emoji: "☀️",
    badgeClass:
      "bg-status-warning-bg text-status-warning-foreground border-status-warning/25",
    dotClass: "bg-status-warning",
  },
];

export const STATUS_MAP: Record<ClothingStatus, StatusMeta> =
  CLOTHING_STATUSES.reduce((acc, item) => {
    acc[item.value] = item;
    return acc;
  }, {} as Record<ClothingStatus, StatusMeta>);

export const DISPLAY_BADGE_STYLES: Record<
  ItemDisplayBadgeState,
  { label: string; badgeClass: string; dotClass: string }
> = {
  clean: {
    label: "نظيفة",
    badgeClass:
      "bg-status-clean-bg text-status-clean-foreground border-status-clean/25",
    dotClass: "bg-status-clean",
  },
  needs_wash_soon: {
    label: "تحتاج غسيل قريباً",
    badgeClass:
      "bg-status-warning-bg text-status-warning-foreground border-status-warning/25",
    dotClass: "bg-status-warning",
  },
  dirty: {
    label: "متسخة",
    badgeClass:
      "bg-status-dirty-bg text-status-dirty-foreground border-status-dirty/25",
    dotClass: "bg-status-dirty",
  },
  at_home: {
    label: "في البيت",
    badgeClass:
      "bg-status-home-bg text-status-home-foreground border-status-home/25",
    dotClass: "bg-status-home",
  },
  wearing: {
    label: "أرتديها الآن",
    badgeClass:
      "bg-status-wearing-bg text-status-wearing-foreground border-status-wearing/25",
    dotClass: "bg-status-wearing",
  },
  washing: {
    label: "قيد الغسيل",
    badgeClass:
      "bg-status-home-bg text-status-home-foreground border-status-home/25",
    dotClass: "bg-status-home",
  },
  drying: {
    label: "قيد التجفيف",
    badgeClass:
      "bg-status-warning-bg text-status-warning-foreground border-status-warning/25",
    dotClass: "bg-status-warning",
  },
};

export interface SeasonMeta {
  value: Season;
  label: string;
  emoji: string;
}

export const SEASONS: SeasonMeta[] = [
  { value: "all_seasons", label: "كل الفصول", emoji: "🌤️" },
  { value: "summer", label: "صيفي", emoji: "☀️" },
  { value: "winter", label: "شتوي", emoji: "❄️" },
  { value: "spring", label: "ربيعي", emoji: "🌱" },
  { value: "autumn", label: "خريفي", emoji: "🍂" },
];

export const SEASON_MAP: Record<Season, SeasonMeta> = SEASONS.reduce(
  (acc, item) => {
    acc[item.value] = item;
    return acc;
  },
  {} as Record<Season, SeasonMeta>
);

export interface ColorOption {
  value: string;
  label: string;
  hex: string;
  borderHex?: string;
  isLight?: boolean;
  compatibles: string[];
}

export const COLOR_PALETTE: ColorOption[] = [
  {
    value: "black",
    label: "أسود",
    hex: "#18181b",
    compatibles: ["white", "gray", "beige", "denim", "blue", "olive", "burgundy", "khaki"],
  },
  {
    value: "white",
    label: "أبيض",
    hex: "#ffffff",
    borderHex: "#d4d4d8",
    isLight: true,
    compatibles: ["black", "navy", "denim", "beige", "gray", "olive", "blue", "brown"],
  },
  {
    value: "navy",
    label: "كحلي",
    hex: "#1e3a5f",
    compatibles: ["white", "beige", "gray", "khaki", "brown", "sky", "burgundy"],
  },
  {
    value: "denim",
    label: "جينز أزرق",
    hex: "#3b5998",
    compatibles: ["white", "black", "gray", "beige", "olive", "brown", "burgundy"],
  },
  {
    value: "blue",
    label: "أزرق",
    hex: "#2563eb",
    compatibles: ["white", "beige", "gray", "black", "navy", "khaki"],
  },
  {
    value: "sky",
    label: "أزرق سماوي",
    hex: "#38bdf8",
    isLight: true,
    compatibles: ["navy", "white", "beige", "gray", "black", "denim"],
  },
  {
    value: "gray",
    label: "رمادي",
    hex: "#71717a",
    compatibles: ["black", "white", "navy", "denim", "blue", "burgundy", "olive"],
  },
  {
    value: "charcoal",
    label: "رمادي داكن",
    hex: "#3f3f46",
    compatibles: ["white", "black", "sky", "beige", "burgundy", "olive"],
  },
  {
    value: "beige",
    label: "بيج",
    hex: "#d6c5a9",
    borderHex: "#bfb094",
    isLight: true,
    compatibles: ["black", "white", "navy", "brown", "olive", "denim", "burgundy"],
  },
  {
    value: "khaki",
    label: "كاكي",
    hex: "#a89f68",
    compatibles: ["black", "white", "navy", "brown", "olive", "denim"],
  },
  {
    value: "brown",
    label: "بني",
    hex: "#784b2a",
    compatibles: ["beige", "white", "cream", "denim", "navy", "olive", "khaki"],
  },
  {
    value: "olive",
    label: "زيتوني",
    hex: "#556b2f",
    compatibles: ["black", "white", "beige", "gray", "denim", "brown", "khaki"],
  },
  {
    value: "green",
    label: "أخضر",
    hex: "#16a34a",
    compatibles: ["white", "black", "beige", "denim", "gray"],
  },
  {
    value: "burgundy",
    label: "عنابي",
    hex: "#7f1d1d",
    compatibles: ["black", "white", "gray", "beige", "navy", "denim"],
  },
  {
    value: "red",
    label: "أحمر",
    hex: "#dc2626",
    compatibles: ["black", "white", "navy", "denim", "gray"],
  },
  {
    value: "orange",
    label: "برتقالي",
    hex: "#ea580c",
    compatibles: ["black", "white", "navy", "denim", "beige"],
  },
  {
    value: "yellow",
    label: "أصفر",
    hex: "#eab308",
    isLight: true,
    compatibles: ["navy", "black", "denim", "gray", "white"],
  },
  {
    value: "purple",
    label: "بنفسجي",
    hex: "#7c3aed",
    compatibles: ["black", "white", "gray", "denim", "beige"],
  },
  {
    value: "multicolor",
    label: "متعدد الألوان",
    hex: "#ec4899",
    compatibles: ["black", "white", "denim", "navy", "beige"],
  },
];

export const COLOR_MAP: Record<string, ColorOption> = COLOR_PALETTE.reduce(
  (acc, item) => {
    acc[item.value] = item;
    return acc;
  },
  {} as Record<string, ColorOption>
);

export const LAUNDRY_BATCH_STATUS_LABELS: Record<LaundryBatchStatus, string> = {
  packing: "قيد التجهيز",
  in_bag: "في حقيبة الغسيل",
  at_home: "وصلت للبيت",
  washing: "قيد الغسيل",
  drying: "قيد التجفيف",
  washed: "مغسولة وجاهزة",
  returned: "عادت للإقامة",
  cancelled: "ملغاة",
};

export const LAUNDRY_ITEM_STATE_LABELS: Record<LaundryBatchItemState, string> = {
  pending: "في الانتظار",
  washing: "تُغسل",
  drying: "تجف",
  washed: "مغسولة",
  kept_at_home: "بقيت في البيت",
  returned_to_dorm: "عادت للإقامة",
};

export const TRAVEL_STATUS_LABELS: Record<TravelSessionStatus, string> = {
  planning: "قيد التخطيط",
  packed: "تم التحضير في الحقيبة",
  arrived: "تم الوصول",
  cancelled: "ملغاة",
};

export const TRAVEL_ROLE_LABELS: Record<TravelItemRole, string> = {
  dirty_laundry: "ملابس متسخة للغسيل",
  clean_carry: "ملابس نظيفة للسفر",
  keep_at_origin: "تبقى في المكان الحالي",
};

export const SHOPPING_PRIORITY_LABELS: Record<
  ShoppingPriority,
  { label: string; badgeClass: string }
> = {
  high: {
    label: "أولوية عالية",
    badgeClass:
      "bg-status-dirty-bg text-status-dirty-foreground border-status-dirty/25",
  },
  medium: {
    label: "أولوية متوسطة",
    badgeClass:
      "bg-status-warning-bg text-status-warning-foreground border-status-warning/25",
  },
  low: {
    label: "أولوية منخفضة",
    badgeClass: "bg-secondary text-secondary-foreground border-border",
  },
};

export const ACTIVITY_ACTION_LABELS: Record<ActivityActionType, string> = {
  wear: "ارتداء قطعة",
  remove: "خلع قطعة",
  status_change: "تغيير الحالة",
  location_change: "تغيير الموقع",
  add: "إضافة قطعة",
  update: "تعديل قطعة",
  delete: "حذف قطعة",
  laundry: "حركة غسيل",
  travel: "حركة سفر",
  outfit_wear: "ارتداء طقم",
  settings_change: "تحديث الإعدادات",
};

export const ACTION_SOURCE_LABELS: Record<ActionSource, string> = {
  web: "التطبيق",
  telegram: "تيليغرام",
  system: "النظام",
};

export const THEME_LABELS: Record<ThemePreference, string> = {
  light: "نهاري",
  dark: "ليلي",
  system: "تلقائي حسب النظام",
};

export const ALGERIAN_CONTEXT_DEFAULTS = {
  universityCity: DEFAULT_UNIVERSITY_CITY,
  universityCityAr: DEFAULT_UNIVERSITY_CITY_AR,
  homeCity: DEFAULT_HOME_CITY,
  homeCityAr: DEFAULT_HOME_CITY_AR,
  timezone: DEFAULT_TIMEZONE,
  lowStockThreshold: DEFAULT_LOW_STOCK_THRESHOLD,
  dailyReminderTime: DEFAULT_DAILY_REMINDER_TIME,
} as const;
