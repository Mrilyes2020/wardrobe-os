import { ITEM_TYPE_MAP } from "@/lib/constants";
import { getWearProgressPercent } from "@/lib/utils";
import type {
  ClothingItem,
  ItemType,
  Occasion,
  TravelLocation,
} from "@/types/wardrobe";

export interface WearStatusInfo {
  isAtLimit: boolean;
  isNearLimit: boolean;
  remainingWears: number;
  progressPercent: number;
  warningMessageAr: string | null;
}

export type CanWearBlockCode =
  | "dirty"
  | "washing"
  | "drying"
  | "already_wearing"
  | "max_wears_reached";

export interface CanWearResult {
  allowed: boolean;
  requiresConfirmation: boolean;
  reason?: string;
  code?: CanWearBlockCode;
}

export interface ShoppingSuggestion {
  key: string;
  itemType: ItemType;
  occasion?: Occasion;
  suggestedNameAr: string;
  reasonAr: string;
  priority: "high" | "medium" | "low";
  currentCleanCount: number;
  recommendedMinCount: number;
}

export function getWearStatusInfo(
  item: Pick<ClothingItem, "wear_count" | "max_wears" | "status" | "location">
): WearStatusInfo {
  const safeMax = Math.max(1, item.max_wears);
  const safeWearCount = Math.max(0, item.wear_count);
  const remainingWears = Math.max(0, safeMax - safeWearCount);
  const progressPercent = getWearProgressPercent(safeWearCount, safeMax);
  const isAtLimit = safeWearCount >= safeMax;
  const isNearLimit =
    !isAtLimit &&
    safeWearCount > 0 &&
    (remainingWears <= 1 || progressPercent >= 80);

  let warningMessageAr: string | null = null;
  if (item.status === "dirty") {
    warningMessageAr = "القطعة متسخة وتحتاج إلى غسيل.";
  } else if (item.status === "washing") {
    warningMessageAr = "القطعة قيد الغسيل حالياً.";
  } else if (item.status === "drying") {
    warningMessageAr = "القطعة قيد التجفيف حالياً.";
  } else if (item.location === "laundry_bag") {
    warningMessageAr = "القطعة موضوعة في حقيبة الغسيل.";
  } else if (isAtLimit) {
    warningMessageAr = `وصلت القطعة للحد الأقصى للبس (${safeWearCount}/${safeMax}) — يُنصح بغسلها قريباً.`;
  } else if (isNearLimit) {
    warningMessageAr =
      remainingWears === 1
        ? `تبقّت لبسة واحدة (${safeWearCount}/${safeMax}) قبل الحاجة للغسيل.`
        : `اقتربت القطعة من حد الغسيل (${safeWearCount}/${safeMax}).`;
  }

  return {
    isAtLimit,
    isNearLimit,
    remainingWears,
    progressPercent,
    warningMessageAr,
  };
}

export function canWearItem(
  item: ClothingItem,
  options?: { force?: boolean }
): CanWearResult {
  const force = Boolean(options?.force);

  if (item.status === "wearing") {
    return {
      allowed: false,
      requiresConfirmation: false,
      code: "already_wearing",
      reason: "أنت ترتدي هذه القطعة حالياً بالفعل.",
    };
  }

  if (item.status === "washing") {
    if (force) return { allowed: true, requiresConfirmation: false };
    return {
      allowed: false,
      requiresConfirmation: true,
      code: "washing",
      reason: "هذه القطعة قيد الغسيل حالياً. هل تريد تسجيل ارتدائها رغم ذلك؟",
    };
  }

  if (item.status === "drying") {
    if (force) return { allowed: true, requiresConfirmation: false };
    return {
      allowed: false,
      requiresConfirmation: true,
      code: "drying",
      reason: "هذه القطعة قيد التجفيف حالياً. هل جفّت وتريد ارتداءها؟",
    };
  }

  if (item.status === "dirty") {
    if (force) return { allowed: true, requiresConfirmation: false };
    return {
      allowed: false,
      requiresConfirmation: true,
      code: "dirty",
      reason: "هذه القطعة مسجلة كمتسخة. هل تريد ارتداءها رغم ذلك؟",
    };
  }

  if (item.wear_count >= item.max_wears) {
    if (force) return { allowed: true, requiresConfirmation: false };
    return {
      allowed: false,
      requiresConfirmation: true,
      code: "max_wears_reached",
      reason: `وصلت القطعة إلى الحد الأقصى للارتداء (${item.wear_count}/${item.max_wears}). يُفضّل غسلها أو تأكيد ارتدائها مرة إضافية.`,
    };
  }

  return {
    allowed: true,
    requiresConfirmation: false,
  };
}

interface TypeStockRule {
  itemType: ItemType;
  recommendedMin: number;
  suggestedNameAr: string;
  priorityIfZero: "high" | "medium";
}

const TYPE_STOCK_RULES: TypeStockRule[] = [
  {
    itemType: "underwear",
    recommendedMin: 5,
    suggestedNameAr: "طقم ملابس داخلية إضافية",
    priorityIfZero: "high",
  },
  {
    itemType: "socks",
    recommendedMin: 5,
    suggestedNameAr: "جوارب يومية جديدة",
    priorityIfZero: "high",
  },
  {
    itemType: "top",
    recommendedMin: 4,
    suggestedNameAr: "تيشيرت أو قميص للجامعة",
    priorityIfZero: "high",
  },
  {
    itemType: "bottom",
    recommendedMin: 2,
    suggestedNameAr: "سروال جينز أو كاجوال",
    priorityIfZero: "high",
  },
  {
    itemType: "outerwear",
    recommendedMin: 1,
    suggestedNameAr: "جاكيت خفيف أو سويتر",
    priorityIfZero: "medium",
  },
  {
    itemType: "shoes",
    recommendedMin: 1,
    suggestedNameAr: "حذاء مريح للمشي اليومي",
    priorityIfZero: "medium",
  },
];

interface OccasionStockRule {
  occasion: Occasion;
  recommendedMin: number;
  suggestedNameAr: string;
  itemType: ItemType;
}

const OCCASION_STOCK_RULES: OccasionStockRule[] = [
  {
    occasion: "university",
    recommendedMin: 3,
    suggestedNameAr: "قطعة علوية مناسبة للجامعة",
    itemType: "top",
  },
  {
    occasion: "sport",
    recommendedMin: 2,
    suggestedNameAr: "طقم رياضي مريح",
    itemType: "top",
  },
  {
    occasion: "sleep",
    recommendedMin: 2,
    suggestedNameAr: "بيجاما أو ملابس نوم",
    itemType: "top",
  },
  {
    occasion: "formal",
    recommendedMin: 1,
    suggestedNameAr: "قميص رسمي للمناسبات والعروض",
    itemType: "top",
  },
];

function isItemCleanAndReady(item: ClothingItem, location: TravelLocation): boolean {
  return (
    item.location === location &&
    item.status === "clean" &&
    item.wear_count < item.max_wears
  );
}

export function suggestShoppingNeeds(
  items: ClothingItem[],
  currentLocation: TravelLocation = "dorm"
): ShoppingSuggestion[] {
  const suggestions: ShoppingSuggestion[] = [];
  const locationLabel = currentLocation === "dorm" ? "الإقامة" : "البيت";

  for (const rule of TYPE_STOCK_RULES) {
    const totalOwned = items.filter((item) => item.item_type === rule.itemType).length;
    const readyAtLocation = items.filter(
      (item) => item.item_type === rule.itemType && isItemCleanAndReady(item, currentLocation)
    ).length;

    if (totalOwned < rule.recommendedMin || readyAtLocation <= 1) {
      const typeLabel = ITEM_TYPE_MAP[rule.itemType].label;
      const isOverallShortage = totalOwned < rule.recommendedMin;
      const reasonAr = isOverallShortage
        ? `العدد الإجمالي من (${typeLabel}) قليل في خزانتك (${totalOwned} من أصل ${rule.recommendedMin} موصى به).`
        : `تبقّى لديك ${readyAtLocation} فقط من (${typeLabel}) النظيفة والجاهزة في ${locationLabel} (أغلبها متسخ أو في الموقع الآخر).`;

      suggestions.push({
        key: `type:${rule.itemType}`,
        itemType: rule.itemType,
        suggestedNameAr: rule.suggestedNameAr,
        reasonAr,
        priority:
          totalOwned === 0 || readyAtLocation === 0
            ? rule.priorityIfZero
            : totalOwned < rule.recommendedMin
              ? "medium"
              : "low",
        currentCleanCount: readyAtLocation,
        recommendedMinCount: rule.recommendedMin,
      });
    }
  }

  for (const rule of OCCASION_STOCK_RULES) {
    const matchingAll = items.filter(
      (item) =>
        item.category === rule.occasion || item.categories.includes(rule.occasion)
    );
    const readyAtLocation = matchingAll.filter((item) =>
      isItemCleanAndReady(item, currentLocation)
    ).length;

    if (matchingAll.length < rule.recommendedMin || readyAtLocation === 0) {
      const occasionNames: Record<Occasion, string> = {
        university: "الجامعة",
        sport: "الرياضة",
        dorm: "الإقامة",
        casual: "الكاجوال",
        sleep: "النوم",
        formal: "المناسبات الرسمية",
      };

      suggestions.push({
        key: `occasion:${rule.occasion}`,
        itemType: rule.itemType,
        occasion: rule.occasion,
        suggestedNameAr: rule.suggestedNameAr,
        reasonAr:
          matchingAll.length < rule.recommendedMin
            ? `ملابس مناسبة لـ (${occasionNames[rule.occasion]}) قليلة في الخزانة (${matchingAll.length} قطعة).`
            : `لا توجد قطع نظيفة جاهزة لـ (${occasionNames[rule.occasion]}) في ${locationLabel} حالياً.`,
        priority: matchingAll.length === 0 ? "medium" : "low",
        currentCleanCount: readyAtLocation,
        recommendedMinCount: rule.recommendedMin,
      });
    }
  }

  const priorityRank: Record<"high" | "medium" | "low", number> = {
    high: 0,
    medium: 1,
    low: 2,
  };

  return suggestions.sort(
    (a, b) => priorityRank[a.priority] - priorityRank[b.priority]
  );
}
