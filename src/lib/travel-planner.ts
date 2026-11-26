import type { WeatherForecast } from "@/lib/weather";
import type { ClothingItem, ItemType } from "@/types/wardrobe";

export interface TripToHomePlan {
  dirtyForLaundry: ClothingItem[];
  cleanToCarry: ClothingItem[];
  stayInDorm: ClothingItem[];
  summaryAr: string;
}

export interface ReturnToDormPlanInput {
  durationDays: number;
  weather?: WeatherForecast | null;
}

export interface ReturnToDormPlan {
  recommendedItems: ClothingItem[];
  alreadyInDormItems: ClothingItem[];
  optionalItems: ClothingItem[];
  shortagesAr: string[];
  summaryAr: string;
}

export function planTripToHome(items: ClothingItem[]): TripToHomePlan {
  const dormOrBagItems = items.filter(
    (item) => item.location === "dorm" || item.location === "laundry_bag"
  );

  const dirtyForLaundry: ClothingItem[] = [];
  const cleanToCarry: ClothingItem[] = [];
  const stayInDorm: ClothingItem[] = [];

  for (const item of dormOrBagItems) {
    const needsWash =
      item.location === "laundry_bag" ||
      item.status === "dirty" ||
      item.wear_count >= item.max_wears;

    if (needsWash) {
      dirtyForLaundry.push(item);
    } else if (
      item.status === "clean" &&
      (item.is_favorite ||
        item.category === "formal" ||
        item.categories.includes("formal"))
    ) {
      cleanToCarry.push(item);
    } else if (item.status === "clean") {
      stayInDorm.push(item);
    }
  }

  const summaryAr = `تم فرز ملابس الإقامة: ${dirtyForLaundry.length} قطعة للغسيل في البيت، ${cleanToCarry.length} قطعة نظيفة مقترحة للحمل معك، و${stayInDorm.length} قطعة تبقى في الإقامة.`;

  return {
    dirtyForLaundry,
    cleanToCarry,
    stayInDorm,
    summaryAr,
  };
}

function getEffectiveRemainingWears(item: ClothingItem): number {
  return Math.max(1, item.max_wears - item.wear_count);
}

function rankHomeItemForDorm(
  item: ClothingItem,
  weather: WeatherForecast | null | undefined
): number {
  let score = 0;

  if (item.is_favorite) score += 20;
  if (item.category === "university" || item.categories.includes("university")) {
    score += 18;
  }
  if (item.category === "dorm" || item.categories.includes("dorm")) {
    score += 10;
  }
  if (item.category === "sleep" || item.categories.includes("sleep")) {
    score += 10;
  }

  // Lower current wear count = longer clean lifespan in dorm
  score += Math.max(0, item.max_wears - item.wear_count) * 4;

  if (weather) {
    if (weather.recommendLayer === "warm" && item.season === "winter") {
      score += 20;
    } else if (weather.recommendLayer === "light" && item.season === "summer") {
      score += 20;
    } else if (item.season === "all_seasons") {
      score += 12;
    }
  } else if (item.season === "all_seasons") {
    score += 10;
  }

  return score;
}

export function planReturnToDorm(
  items: ClothingItem[],
  input: ReturnToDormPlanInput
): ReturnToDormPlan {
  const durationDays = Math.max(1, Math.round(input.durationDays));
  const weather = input.weather;

  const alreadyInDormItems = items.filter(
    (item) => item.location === "dorm" && item.status === "clean"
  );

  const homeCleanPool = items
    .filter((item) => item.location === "home" && item.status === "clean")
    .sort(
      (a, b) =>
        rankHomeItemForDorm(b, weather) - rankHomeItemForDorm(a, weather)
    );

  const recommendedIds = new Set<string>();
  const shortagesAr: string[] = [];

  // Target wear-days / counts by type based on trip duration
  const targets: Array<{
    type: ItemType;
    neededUnits: number;
    measureByWearCapacity: boolean;
    labelAr: string;
  }> = [
    {
      type: "underwear",
      neededUnits: Math.min(durationDays + 1, 14),
      measureByWearCapacity: false,
      labelAr: "ملابس داخلية",
    },
    {
      type: "socks",
      neededUnits: Math.min(durationDays + 1, 14),
      measureByWearCapacity: false,
      labelAr: "جوارب",
    },
    {
      type: "top",
      neededUnits: durationDays,
      measureByWearCapacity: true,
      labelAr: "قطع علوية (قمصان/تيشيرتات)",
    },
    {
      type: "bottom",
      neededUnits: durationDays,
      measureByWearCapacity: true,
      labelAr: "سراويل",
    },
    {
      type: "outerwear",
      neededUnits:
        weather?.recommendOuterwear || weather?.recommendLayer === "warm"
          ? 2
          : 1,
      measureByWearCapacity: false,
      labelAr: "جاكيت / معطف",
    },
    {
      type: "shoes",
      neededUnits: durationDays >= 10 ? 2 : 1,
      measureByWearCapacity: false,
      labelAr: "أحذية",
    },
  ];

  for (const target of targets) {
    const dormOfType = alreadyInDormItems.filter(
      (i) => i.item_type === target.type
    );
    const homeOfType = homeCleanPool.filter((i) => i.item_type === target.type);

    let covered = target.measureByWearCapacity
      ? dormOfType.reduce((sum, i) => sum + getEffectiveRemainingWears(i), 0)
      : dormOfType.length;

    for (const candidate of homeOfType) {
      if (covered >= target.neededUnits) break;
      recommendedIds.add(candidate.id);
      covered += target.measureByWearCapacity
        ? getEffectiveRemainingWears(candidate)
        : 1;
    }

    if (covered < target.neededUnits) {
      shortagesAr.push(
        `نقص محتمل في ${target.labelAr} لمدة ${durationDays} يوم (المغطى ${covered} من أصل ${target.neededUnits}).`
      );
    }
  }

  // Ensure at least one sleep/dorm top & bottom if available and not yet picked
  const ensureOccasionCoverage = (occasion: "sleep" | "sport", labelAr: string) => {
    const hasDorm = alreadyInDormItems.some(
      (i) => i.category === occasion || i.categories.includes(occasion)
    );
    const alreadyPicked = homeCleanPool.some(
      (i) =>
        recommendedIds.has(i.id) &&
        (i.category === occasion || i.categories.includes(occasion))
    );

    if (!hasDorm && !alreadyPicked) {
      const topOrBottom = homeCleanPool.filter(
        (i) => i.category === occasion || i.categories.includes(occasion)
      );
      if (topOrBottom.length > 0) {
        topOrBottom.slice(0, 2).forEach((i) => recommendedIds.add(i.id));
      } else {
        shortagesAr.push(`لا تتوفر ملابس مخصصة لـ ${labelAr} جاهزة للعودة.`);
      }
    }
  };

  ensureOccasionCoverage("sleep", "النوم");
  ensureOccasionCoverage("sport", "الرياضة");

  const recommendedItems = homeCleanPool.filter((i) =>
    recommendedIds.has(i.id)
  );
  const optionalItems = homeCleanPool.filter(
    (i) => !recommendedIds.has(i.id)
  );

  const summaryAr = `خطة العودة للإقامة لمدة ${durationDays} يوم: يُنصح بأخذ ${recommendedItems.length} قطعة من البيت (مع وجود ${alreadyInDormItems.length} قطعة نظيفة في الإقامة مسبقاً).`;

  return {
    recommendedItems,
    alreadyInDormItems,
    optionalItems,
    shortagesAr,
    summaryAr,
  };
}
