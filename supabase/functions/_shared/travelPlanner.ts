import type { ClothingRow } from "./supabaseAdmin.ts";
import type { WeatherForecast } from "./weatherClient.ts";

export interface TripToHomePlan {
  dirtyForLaundry: ClothingRow[];
  cleanToCarry: ClothingRow[];
  stayInDorm: ClothingRow[];
  summaryAr: string;
}

export interface ReturnToDormPlan {
  recommendedItems: ClothingRow[];
  alreadyInDormItems: ClothingRow[];
  shortagesAr: string[];
  summaryAr: string;
}

export function planTripToHome(items: ClothingRow[]): TripToHomePlan {
  const dormOrBag = items.filter(
    (i) => i.location === "dorm" || i.location === "laundry_bag",
  );

  const dirtyForLaundry: ClothingRow[] = [];
  const cleanToCarry: ClothingRow[] = [];
  const stayInDorm: ClothingRow[] = [];

  for (const item of dormOrBag) {
    if (
      item.status === "dirty" ||
      item.location === "laundry_bag" ||
      (item.status === "clean" && item.wear_count >= item.max_wears)
    ) {
      dirtyForLaundry.push(item);
    } else if (item.status === "clean" && item.is_favorite) {
      cleanToCarry.push(item);
    } else {
      stayInDorm.push(item);
    }
  }

  const summaryAr =
    `📦 متسخة للغسيل في بوسعادة: ${dirtyForLaundry.length} قطعة\n` +
    `✨ نظيفة مفضلة يمكن أخذها معك: ${cleanToCarry.length} قطعة\n` +
    `🏢 تبقى في الإقامة ببومرداس: ${stayInDorm.length} قطعة`;

  return {
    dirtyForLaundry,
    cleanToCarry,
    stayInDorm,
    summaryAr,
  };
}

export function planReturnToDorm(
  items: ClothingRow[],
  durationDays: number,
  weather: WeatherForecast | null,
): ReturnToDormPlan {
  const safeDays = Math.max(1, Math.min(90, Math.round(durationDays)));
  const alreadyInDormItems = items.filter(
    (i) => i.location === "dorm" && i.status === "clean" && i.wear_count < i.max_wears,
  );
  const homeClean = items.filter(
    (i) => i.location === "home" && i.status === "clean" && i.wear_count < i.max_wears,
  );

  // Estimate needs for durationDays based on average daily use minus what is already clean in dorm
  const neededByType: Record<string, number> = {
    underwear: Math.min(14, safeDays + 1),
    socks: Math.min(14, safeDays + 1),
    top: Math.max(3, Math.ceil(safeDays / 2)),
    bottom: Math.max(2, Math.ceil(safeDays / 4)),
    outerwear: weather?.recommendOuterwear ? 2 : 1,
    shoes: 2,
    accessories: 1,
  };

  const recommendedItems: ClothingRow[] = [];
  const shortagesAr: string[] = [];

  const typeLabels: Record<string, string> = {
    top: "قطع علوية",
    bottom: "سراويل",
    outerwear: "جاكيت/معطف",
    shoes: "أحذية",
    underwear: "ملابس داخلية",
    socks: "جوارب",
    accessories: "إكسسوارات",
  };

  for (const [itemType, targetCount] of Object.entries(neededByType)) {
    const dormCleanOfType = alreadyInDormItems.filter((i) => i.item_type === itemType);
    const dormCapacity = dormCleanOfType.reduce(
      (sum, it) => sum + Math.max(1, it.max_wears - it.wear_count),
      0,
    );
    const remainingNeeded =
      itemType === "underwear" || itemType === "socks"
        ? Math.max(0, targetCount - dormCleanOfType.length)
        : Math.max(0, targetCount - Math.ceil(dormCapacity / 2));

    if (remainingNeeded <= 0) continue;

    const candidates = homeClean
      .filter((i) => i.item_type === itemType)
      .sort((a, b) => {
        const aUni = a.categories?.includes("university") ? 1 : 0;
        const bUni = b.categories?.includes("university") ? 1 : 0;
        if (bUni !== aUni) return bUni - aUni;
        if (b.is_favorite !== a.is_favorite) return Number(b.is_favorite) - Number(a.is_favorite);
        return b.max_wears - a.max_wears;
      });

    const picked = candidates.slice(0, remainingNeeded);
    recommendedItems.push(...picked);

    if (picked.length < remainingNeeded && (itemType === "underwear" || itemType === "socks" || itemType === "top" || itemType === "bottom")) {
      shortagesAr.push(
        `${typeLabels[itemType] ?? itemType}: متاح ${dormCleanOfType.length + picked.length} فقط (تحتاج تقريباً ${targetCount})`,
      );
    }
  }

  const summaryAr =
    `📅 خطة العودة للإقامة لمدة <b>${safeDays}</b> يوم:\n` +
    `• متوفر نظيف مسبقاً في بومرداس: ${alreadyInDormItems.length} قطعة\n` +
    `• مقترح أخذه من بوسعادة: ${recommendedItems.length} قطعة\n` +
    (shortagesAr.length > 0
      ? `⚠️ تنبيه نواقص:\n${shortagesAr.map((s) => `  - ${s}`).join("\n")}`
      : "✅ تغطية ممتازة للمدة المحددة.");

  return {
    recommendedItems,
    alreadyInDormItems,
    shortagesAr,
    summaryAr,
  };
}
