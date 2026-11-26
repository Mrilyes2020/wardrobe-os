import { CATEGORY_MAP, COLOR_MAP } from "@/lib/constants";
import type { WeatherForecast } from "@/lib/weather";
import type {
  ClothingItem,
  ItemType,
  Occasion,
  OutfitWithItems,
  Season,
  TravelLocation,
} from "@/types/wardrobe";

export type OutfitSlotKey =
  | "top"
  | "bottom"
  | "shoes"
  | "outerwear"
  | "accessories";

export interface OutfitRecommendInput {
  items: ClothingItem[];
  occasion: Occasion;
  currentLocation: TravelLocation;
  weather?: WeatherForecast | null;
  favoriteOutfits?: OutfitWithItems[];
  excludeItemIds?: string[];
  lockedItems?: Partial<Record<ItemType, ClothingItem>>;
  includeOverLimit?: boolean;
  now?: Date;
}

export interface OutfitRecommendationResult {
  items: Partial<Record<OutfitSlotKey, ClothingItem>>;
  orderedItems: ClothingItem[];
  score: number;
  missingParts: ItemType[];
  explanationAr: string;
  overLimitWarnings: ClothingItem[];
  weatherNoteAr?: string;
  matchedFavoriteOutfitId?: string | null;
}

export interface OutfitRecommendationProvider {
  id: string;
  nameAr: string;
  recommend(
    input: OutfitRecommendInput
  ): Promise<OutfitRecommendationResult> | OutfitRecommendationResult;
}

const NEUTRAL_COLORS = new Set([
  "black",
  "white",
  "gray",
  "charcoal",
  "navy",
  "beige",
  "denim",
  "khaki",
]);

function inferTargetSeason(
  weather: WeatherForecast | null | undefined,
  now: Date
): Season {
  if (weather) {
    if (weather.temperatureC >= 24) return "summer";
    if (weather.temperatureC <= 15) return "winter";
    return now.getMonth() >= 2 && now.getMonth() <= 5 ? "spring" : "autumn";
  }

  const month = now.getMonth();
  if (month === 11 || month === 0 || month === 1) return "winter";
  if (month >= 2 && month <= 4) return "spring";
  if (month >= 5 && month <= 7) return "summer";
  return "autumn";
}

function getDaysSinceWorn(item: ClothingItem, now: Date): number {
  if (!item.last_worn_at) return 30;
  const wornTime = new Date(item.last_worn_at).getTime();
  if (Number.isNaN(wornTime)) return 30;
  return Math.max(0, (now.getTime() - wornTime) / (1000 * 60 * 60 * 24));
}

function matchesOccasion(item: ClothingItem, occasion: Occasion): boolean {
  return (
    item.category === occasion ||
    (Array.isArray(item.categories) && item.categories.includes(occasion))
  );
}

function scoreColorHarmony(
  candidateColor: string,
  referenceColors: string[]
): number {
  if (referenceColors.length === 0) return 0;

  let total = 0;
  const candidateMeta = COLOR_MAP[candidateColor.toLowerCase()];

  for (const ref of referenceColors) {
    const refLower = ref.toLowerCase();
    const candLower = candidateColor.toLowerCase();

    if (candidateMeta?.compatibles.includes(refLower)) {
      total += 18;
    } else if (
      NEUTRAL_COLORS.has(candLower) ||
      NEUTRAL_COLORS.has(refLower)
    ) {
      total += 10;
    } else if (candLower === refLower) {
      total -= 4;
    } else {
      total += 2;
    }
  }

  return Math.round(total / referenceColors.length);
}

function scoreItem(
  item: ClothingItem,
  occasion: Occasion,
  targetSeason: Season,
  weather: WeatherForecast | null | undefined,
  referenceColors: string[],
  now: Date,
  favoriteItemIds: Set<string>
): number {
  let score = 40;

  // Occasion relevance
  if (matchesOccasion(item, occasion)) {
    score += 32;
  } else if (occasion !== "sleep" && occasion !== "dorm") {
    if (item.category === "sleep" && item.categories.every((c) => c === "sleep")) {
      score -= 45;
    } else if (item.category === "casual" || item.categories.includes("casual")) {
      score += 8;
    }
  }

  // Rotation: prioritize least recently worn
  const daysSince = getDaysSinceWorn(item, now);
  score += Math.min(22, Math.round(daysSince * 1.4));

  // Wear ratio: prefer fresher pieces
  const wearRatio = item.max_wears > 0 ? item.wear_count / item.max_wears : 0;
  if (item.wear_count === 0) {
    score += 18;
  } else if (wearRatio < 1) {
    score += Math.round((1 - wearRatio) * 14);
  } else {
    score -= 15;
  }

  // Season & temperature fit
  if (item.season === "all_seasons") {
    score += 10;
  } else if (item.season === targetSeason) {
    score += 18;
  } else if (
    (targetSeason === "summer" && item.season === "winter") ||
    (targetSeason === "winter" && item.season === "summer")
  ) {
    score -= 22;
  }

  if (weather) {
    if (
      item.item_type === "outerwear" &&
      (weather.recommendOuterwear || weather.recommendLayer === "warm")
    ) {
      score += 18;
    }
    if (
      item.item_type === "outerwear" &&
      weather.temperatureC >= 25 &&
      !weather.isRainy
    ) {
      score -= 30;
    }
  }

  // Color harmony
  score += scoreColorHarmony(item.color, referenceColors);

  // Favorites & saved outfit boost
  if (item.is_favorite) {
    score += 6;
  }
  if (favoriteItemIds.has(item.id)) {
    score += 12;
  }

  return score;
}

function isEligibleBase(
  item: ClothingItem,
  currentLocation: TravelLocation
): boolean {
  return item.location === currentLocation && item.status === "clean";
}

function shouldRecommendOuterwear(
  weather: WeatherForecast | null | undefined,
  targetSeason: Season,
  lockedOuterwear?: ClothingItem
): boolean {
  if (lockedOuterwear) return true;
  if (weather) {
    return weather.recommendOuterwear || weather.recommendLayer === "warm";
  }
  return targetSeason === "winter";
}

export function recommendOutfit(
  input: OutfitRecommendInput
): OutfitRecommendationResult {
  const now = input.now ?? new Date();
  const excludeSet = new Set(input.excludeItemIds ?? []);
  const includeOverLimit = Boolean(input.includeOverLimit);
  const targetSeason = inferTargetSeason(input.weather, now);

  // Strictly only clean items at currentLocation
  const cleanAtLocation = input.items.filter((item) =>
    isEligibleBase(item, input.currentLocation)
  );

  const overLimitWarnings = cleanAtLocation.filter(
    (item) => item.wear_count >= item.max_wears
  );

  const eligiblePool = cleanAtLocation.filter((item) => {
    if (excludeSet.has(item.id)) return false;
    if (!includeOverLimit && item.wear_count >= item.max_wears) return false;
    return true;
  });

  const eligibleById = new Map(eligiblePool.map((item) => [item.id, item]));

  // Check if a saved favorite outfit matches the occasion and has all items available
  let matchedFavoriteOutfitId: string | null = null;
  const favoriteItemIds = new Set<string>();
  const hasLockedOverrides = Boolean(
    input.lockedItems && Object.keys(input.lockedItems).length > 0
  );

  if (input.favoriteOutfits && input.favoriteOutfits.length > 0) {
    const matchingOutfits = input.favoriteOutfits.filter(
      (outfit) => outfit.occasion === input.occasion
    );

    for (const outfit of matchingOutfits) {
      const outfitCleanItems = outfit.items.filter((it) => {
        const current = eligibleById.get(it.id);
        return Boolean(current);
      });

      const allItemsAvailable =
        outfit.items.length > 0 &&
        outfitCleanItems.length === outfit.items.length;

      if (allItemsAvailable) {
        outfitCleanItems.forEach((it) => favoriteItemIds.add(it.id));
        if (!hasLockedOverrides && !matchedFavoriteOutfitId && outfit.is_favorite) {
          matchedFavoriteOutfitId = outfit.id;
        }
      }
    }
  }

  const chosen: Partial<Record<OutfitSlotKey, ClothingItem>> = {};
  const lockedSlots: OutfitSlotKey[] = [
    "top",
    "bottom",
    "shoes",
    "outerwear",
    "accessories",
  ];

  // Respect valid locked items first
  for (const slot of lockedSlots) {
    const locked = input.lockedItems?.[slot];
    if (locked && isEligibleBase(locked, input.currentLocation)) {
      chosen[slot] = locked;
    }
  }

  const pickBestForSlot = (
    slot: OutfitSlotKey,
    referenceColors: string[]
  ): { item: ClothingItem | undefined; score: number } => {
    if (chosen[slot]) {
      const s = scoreItem(
        chosen[slot]!,
        input.occasion,
        targetSeason,
        input.weather,
        referenceColors,
        now,
        favoriteItemIds
      );
      return { item: chosen[slot], score: s };
    }

    const candidates = eligiblePool.filter((it) => it.item_type === slot);
    if (candidates.length === 0) {
      return { item: undefined, score: 0 };
    }

    let bestItem = candidates[0];
    let bestScore = -Infinity;

    for (const candidate of candidates) {
      const candidateScore = scoreItem(
        candidate,
        input.occasion,
        targetSeason,
        input.weather,
        referenceColors,
        now,
        favoriteItemIds
      );
      if (candidateScore > bestScore) {
        bestScore = candidateScore;
        bestItem = candidate;
      }
    }

    return { item: bestItem, score: bestScore };
  };

  let totalScore = 0;
  let scoredCount = 0;

  // 1. Pick top
  const topPick = pickBestForSlot("top", []);
  if (topPick.item) {
    chosen.top = topPick.item;
    totalScore += topPick.score;
    scoredCount += 1;
  }

  // 2. Pick bottom harmonized with top
  const bottomRefs = chosen.top ? [chosen.top.color] : [];
  const bottomPick = pickBestForSlot("bottom", bottomRefs);
  if (bottomPick.item) {
    chosen.bottom = bottomPick.item;
    totalScore += bottomPick.score;
    scoredCount += 1;
  }

  // 3. Pick shoes harmonized with top + bottom
  const shoeRefs = [chosen.top?.color, chosen.bottom?.color].filter(
    (c): c is string => Boolean(c)
  );
  const shoesPick = pickBestForSlot("shoes", shoeRefs);
  if (shoesPick.item) {
    chosen.shoes = shoesPick.item;
    totalScore += shoesPick.score;
    scoredCount += 1;
  }

  // 4. Outerwear when weather/season warrants it or locked
  const needOuterwear = shouldRecommendOuterwear(
    input.weather,
    targetSeason,
    chosen.outerwear
  );
  if (needOuterwear) {
    const outerRefs = [chosen.top?.color, chosen.bottom?.color].filter(
      (c): c is string => Boolean(c)
    );
    const outerPick = pickBestForSlot("outerwear", outerRefs);
    if (outerPick.item) {
      chosen.outerwear = outerPick.item;
      totalScore += outerPick.score;
      scoredCount += 1;
    }
  }

  // 5. Optional accessories (only if matching occasion or locked)
  const accessoryCandidates = eligiblePool.filter(
    (it) => it.item_type === "accessories" && matchesOccasion(it, input.occasion)
  );
  if (chosen.accessories || accessoryCandidates.length > 0) {
    const accRefs = [chosen.top?.color, chosen.bottom?.color].filter(
      (c): c is string => Boolean(c)
    );
    const accPick = pickBestForSlot("accessories", accRefs);
    if (accPick.item && (chosen.accessories || accPick.score >= 70)) {
      chosen.accessories = accPick.item;
      totalScore += accPick.score;
      scoredCount += 1;
    }
  }

  // Check if all selected items came from the same saved favorite outfit
  if (matchedFavoriteOutfitId && input.favoriteOutfits) {
    const fav = input.favoriteOutfits.find(
      (o) => o.id === matchedFavoriteOutfitId
    );
    const chosenIds = new Set(
      Object.values(chosen)
        .filter((v): v is ClothingItem => Boolean(v))
        .map((v) => v.id)
    );
    const favMatchesAll =
      fav?.items.every((it) => chosenIds.has(it.id)) ?? false;
    if (!favMatchesAll) {
      matchedFavoriteOutfitId = null;
    }
  }

  const orderedSlots: OutfitSlotKey[] = [
    "top",
    "bottom",
    "outerwear",
    "shoes",
    "accessories",
  ];
  const orderedItems = orderedSlots
    .map((slot) => chosen[slot])
    .filter((item): item is ClothingItem => Boolean(item));

  const missingParts: ItemType[] = [];
  if (!chosen.top) missingParts.push("top");
  if (!chosen.bottom) missingParts.push("bottom");
  if (!chosen.shoes) missingParts.push("shoes");
  if (needOuterwear && !chosen.outerwear) missingParts.push("outerwear");

  const occasionLabel = CATEGORY_MAP[input.occasion]?.label ?? input.occasion;
  const locationLabel =
    input.currentLocation === "dorm" ? "الإقامة الجامعية" : "البيت";

  const explanationParts: string[] = [];
  if (orderedItems.length === 0) {
    explanationParts.push(
      `لا توجد حالياً قطع نظيفة وجاهزة في ${locationLabel} لمناسبة ${occasionLabel}.`
    );
  } else {
    explanationParts.push(
      `تم ترشيح ${orderedItems.length} قطع نظيفة من ${locationLabel} لمناسبة ${occasionLabel} مع مراعاة الأقل ارتداءً وتناسق الألوان.`
    );
    if (chosen.top && chosen.bottom) {
      const topColor = COLOR_MAP[chosen.top.color]?.label ?? chosen.top.color;
      const bottomColor =
        COLOR_MAP[chosen.bottom.color]?.label ?? chosen.bottom.color;
      explanationParts.push(
        `تنسيق الألوان بين ${topColor} و${bottomColor}.`
      );
    }
    if (matchedFavoriteOutfitId) {
      explanationParts.push("يتطابق مع أحد أطقمك المفضلة المحفوظة.");
    }
  }

  if (missingParts.length > 0) {
    explanationParts.push(
      `تنقص بعض القطع النظيفة في الموقع الحالي لإكمال الطقم.`
    );
  }

  const weatherNoteAr = input.weather
    ? `${input.weather.emoji} ${input.weather.cityAr}: ${input.weather.temperatureC}°م (${input.weather.conditionAr}) — ${input.weather.clothingAdviceAr}`
    : undefined;

  const averageScore =
    scoredCount > 0 ? Math.min(100, Math.max(0, Math.round(totalScore / scoredCount))) : 0;

  return {
    items: chosen,
    orderedItems,
    score: averageScore,
    missingParts,
    explanationAr: explanationParts.join(" "),
    overLimitWarnings,
    weatherNoteAr,
    matchedFavoriteOutfitId,
  };
}

export function swapOutfitSlot(
  input: OutfitRecommendInput,
  currentOutfit: Partial<Record<OutfitSlotKey, ClothingItem>>,
  slotToSwap: OutfitSlotKey
): OutfitRecommendationResult {
  const lockedItems: Partial<Record<ItemType, ClothingItem>> = {
    ...(input.lockedItems ?? {}),
  };

  for (const [key, item] of Object.entries(currentOutfit)) {
    const slotKey = key as OutfitSlotKey;
    if (slotKey !== slotToSwap && item) {
      lockedItems[slotKey] = item;
    }
  }
  delete lockedItems[slotToSwap];

  const currentSlotItemId = currentOutfit[slotToSwap]?.id;
  const excludeItemIds = Array.from(
    new Set([
      ...(input.excludeItemIds ?? []),
      ...(currentSlotItemId ? [currentSlotItemId] : []),
    ])
  );

  const result = recommendOutfit({
    ...input,
    lockedItems,
    excludeItemIds,
  });

  // Fallback if excluding the only item in that slot left it empty
  if (!result.items[slotToSwap] && currentOutfit[slotToSwap]) {
    return recommendOutfit({
      ...input,
      lockedItems,
    });
  }

  return result;
}

export function generateAlternativeOutfit(
  input: OutfitRecommendInput,
  previousItemIds: string[]
): OutfitRecommendationResult {
  const combinedExcludes = Array.from(
    new Set([...(input.excludeItemIds ?? []), ...previousItemIds])
  );

  const freshResult = recommendOutfit({
    ...input,
    lockedItems: undefined,
    excludeItemIds: combinedExcludes,
  });

  if (freshResult.orderedItems.length >= 2) {
    return freshResult;
  }

  // If excluding all items leaves fewer than 2 pieces (small wardrobe), exclude only top & outerwear
  const currentTop = input.items.filter(
    (it) => previousItemIds.includes(it.id) && (it.item_type === "top" || it.item_type === "outerwear")
  );
  const partialExcludes = Array.from(
    new Set([...(input.excludeItemIds ?? []), ...currentTop.map((i) => i.id)])
  );

  const partialResult = recommendOutfit({
    ...input,
    lockedItems: undefined,
    excludeItemIds: partialExcludes,
  });

  if (partialResult.orderedItems.length > 0) {
    return partialResult;
  }

  return recommendOutfit({
    ...input,
    lockedItems: undefined,
  });
}

export const localOutfitRecommendationProvider: OutfitRecommendationProvider = {
  id: "local-scoring-v1",
  nameAr: "محرك التنسيق الذكي المحلي",
  recommend(input) {
    return recommendOutfit(input);
  },
};
