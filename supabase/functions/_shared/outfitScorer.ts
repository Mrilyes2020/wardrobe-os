import type { Category, ClothingRow, ItemType, OutfitWithItemsRow, TravelLocation } from "./supabaseAdmin.ts";
import type { WeatherForecast } from "./weatherClient.ts";

const COLOR_COMPATIBILITY: Record<string, string[]> = {
  black: ["white", "gray", "beige", "denim", "blue", "olive", "burgundy", "khaki", "sky"],
  white: ["black", "navy", "denim", "beige", "gray", "olive", "blue", "brown", "burgundy"],
  navy: ["white", "beige", "gray", "khaki", "brown", "sky", "burgundy"],
  denim: ["white", "black", "gray", "beige", "olive", "brown", "burgundy", "sky"],
  blue: ["white", "beige", "gray", "black", "navy", "khaki"],
  sky: ["navy", "white", "beige", "gray", "black", "denim"],
  gray: ["black", "white", "navy", "denim", "blue", "burgundy", "olive"],
  charcoal: ["white", "black", "sky", "beige", "burgundy", "olive"],
  beige: ["black", "white", "navy", "brown", "olive", "denim", "burgundy"],
  khaki: ["black", "white", "navy", "brown", "olive", "denim"],
  brown: ["beige", "white", "denim", "navy", "olive", "khaki"],
  olive: ["black", "white", "beige", "gray", "denim", "brown", "khaki"],
  green: ["white", "black", "beige", "denim", "gray"],
  burgundy: ["black", "white", "gray", "beige", "navy", "denim"],
  red: ["black", "white", "navy", "denim", "gray"],
  orange: ["black", "white", "navy", "denim", "beige"],
  yellow: ["navy", "black", "denim", "gray", "white"],
  purple: ["black", "white", "gray", "denim", "beige"],
  multicolor: ["black", "white", "denim", "navy", "beige"],
};

export type OutfitSlot = "top" | "bottom" | "shoes" | "outerwear" | "accessories";

export interface OutfitRecommendationResult {
  items: Partial<Record<OutfitSlot, ClothingRow>>;
  orderedItems: ClothingRow[];
  score: number;
  missingParts: ItemType[];
  overLimitWarnings: ClothingRow[];
  explanationAr: string;
  weatherNoteAr?: string;
  matchedFavoriteOutfitId?: string | null;
}

function getCurrentAlgiersSeason(now: Date): "summer" | "winter" | "spring" | "autumn" {
  const month = now.getUTCMonth() + 1;
  if (month === 12 || month <= 2) return "winter";
  if (month >= 3 && month <= 5) return "spring";
  if (month >= 6 && month <= 8) return "summer";
  return "autumn";
}

function areColorsHarmonious(a: string, b: string): number {
  const ca = a.toLowerCase();
  const cb = b.toLowerCase();
  if (ca === cb) return 4;
  if (COLOR_COMPATIBILITY[ca]?.includes(cb) || COLOR_COMPATIBILITY[cb]?.includes(ca)) {
    return 14;
  }
  return 0;
}

function scoreCandidate(
  item: ClothingRow,
  occasion: Category,
  weather: WeatherForecast | null,
  now: Date,
  anchorColors: string[],
  favoriteItemIds: Set<string>,
): number {
  let score = 0;

  // 1. Occasion match
  const cats = item.categories?.length ? item.categories : [item.category];
  if (cats.includes(occasion)) {
    score += 40;
  } else if (occasion === "university" && cats.includes("casual")) {
    score += 22;
  } else if (occasion === "casual" && cats.includes("university")) {
    score += 20;
  } else if (occasion === "dorm" && (cats.includes("casual") || cats.includes("sleep"))) {
    score += 18;
  } else if (occasion === "formal" && !cats.includes("formal") && (cats.includes("sport") || cats.includes("sleep"))) {
    score -= 30;
  }

  // 2. Season & weather fit
  const expectedSeason = getCurrentAlgiersSeason(now);
  if (item.season === "all_seasons") {
    score += 8;
  } else if (weather) {
    if (weather.recommendLayer === "light") {
      if (item.season === "summer") score += 18;
      else if (item.season === "spring") score += 10;
      else if (item.season === "winter") score -= 24;
    } else if (weather.recommendLayer === "warm") {
      if (item.season === "winter") score += 20;
      else if (item.season === "autumn") score += 14;
      else if (item.season === "summer") score -= 20;
    } else {
      if (item.season === "spring" || item.season === "autumn") score += 14;
    }
  } else if (item.season === expectedSeason) {
    score += 12;
  }

  // 3. Wear freshness & rotation
  const ratio = item.wear_count / Math.max(item.max_wears, 1);
  score += Math.round((1 - Math.min(ratio, 1.5)) * 18);

  if (!item.last_worn_at) {
    score += 14;
  } else {
    const daysSince = Math.max(0, (now.getTime() - new Date(item.last_worn_at).getTime()) / (1000 * 60 * 60 * 24));
    score += Math.min(18, Math.round(daysSince * 2));
  }

  // 4. Favorites boost
  if (item.is_favorite) score += 8;
  if (favoriteItemIds.has(item.id)) score += 6;

  // 5. Color harmony with already picked items
  for (const c of anchorColors) {
    score += areColorsHarmonious(item.color, c);
  }

  return score;
}

export function recommendOutfit(input: {
  items: ClothingRow[];
  occasion: Category;
  currentLocation: TravelLocation;
  weather?: WeatherForecast | null;
  favoriteOutfits?: OutfitWithItemsRow[];
  excludeComboSignatures?: string[];
  excludeItemIds?: string[];
  lockedItems?: Partial<Record<OutfitSlot, ClothingRow>>;
  includeOverLimit?: boolean;
  now?: Date;
}): OutfitRecommendationResult {
  const now = input.now ?? new Date();
  const weather = input.weather ?? null;
  const excludeIds = new Set(input.excludeItemIds ?? []);
  const excludeCombos = new Set(input.excludeComboSignatures ?? []);

  // Only clean items physically at currentLocation
  const locationClean = input.items.filter(
    (item) => item.status === "clean" && item.location === input.currentLocation,
  );

  const overLimitWarnings = locationClean.filter((i) => i.wear_count >= i.max_wears);

  const eligible = locationClean.filter((item) => {
    if (excludeIds.has(item.id)) return false;
    if (!input.includeOverLimit && item.wear_count >= item.max_wears) return false;
    return true;
  });

  const favoriteItemIds = new Set<string>();
  const relevantFavOutfits = (input.favoriteOutfits ?? []).filter(
    (o) => o.is_favorite && o.occasion === input.occasion,
  );
  for (const fav of relevantFavOutfits) {
    for (const it of fav.items ?? []) {
      favoriteItemIds.add(it.id);
    }
  }

  const slots: Partial<Record<OutfitSlot, ClothingRow>> = { ...(input.lockedItems ?? {}) };
  const anchorColors: string[] = Object.values(slots)
    .filter((x): x is ClothingRow => Boolean(x))
    .map((x) => x.color);

  const pickBestForSlot = (
    slot: OutfitSlot,
    extraExcludeIds: Set<string>,
  ): { item: ClothingRow | null; score: number } => {
    const candidates = eligible.filter(
      (i) => i.item_type === slot && !extraExcludeIds.has(i.id),
    );
    if (candidates.length === 0) return { item: null, score: 0 };

    const ranked = candidates
      .map((item) => ({
        item,
        score: scoreCandidate(item, input.occasion, weather, now, anchorColors, favoriteItemIds),
      }))
      .sort((a, b) => b.score - a.score || a.item.id.localeCompare(b.item.id));

    return ranked[0];
  };

  let totalScore = 0;
  const usedIds = new Set<string>(
    Object.values(slots)
      .filter((x): x is ClothingRow => Boolean(x))
      .map((x) => x.id),
  );

  // Pick bottom -> top -> shoes -> optional outerwear -> optional accessories
  const requiredSlots: OutfitSlot[] = ["bottom", "top"];
  if (input.occasion !== "sleep" && input.occasion !== "dorm") {
    requiredSlots.push("shoes");
  }

  for (const slot of requiredSlots) {
    if (!slots[slot]) {
      const { item, score } = pickBestForSlot(slot, usedIds);
      if (item) {
        slots[slot] = item;
        usedIds.add(item.id);
        anchorColors.push(item.color);
        totalScore += score;
      }
    }
  }

  const needOuterwear =
    Boolean(weather?.recommendOuterwear) ||
    (input.occasion === "formal" && eligible.some((i) => i.item_type === "outerwear"));

  if (!slots.outerwear && needOuterwear && input.occasion !== "sleep") {
    const { item, score } = pickBestForSlot("outerwear", usedIds);
    if (item) {
      slots.outerwear = item;
      usedIds.add(item.id);
      anchorColors.push(item.color);
      totalScore += score;
    }
  }

  // If combo already seen and no specific locks, try swapping top or bottom to next best
  const signature = buildComboSignature(slots);
  if (signature && excludeCombos.has(signature) && !input.lockedItems?.top) {
    const altTop = eligible
      .filter((i) => i.item_type === "top" && i.id !== slots.top?.id)
      .map((item) => ({
        item,
        score: scoreCandidate(item, input.occasion, weather, now, anchorColors, favoriteItemIds),
      }))
      .sort((a, b) => b.score - a.score);

    for (const candidate of altTop) {
      const testSlots = { ...slots, top: candidate.item };
      if (!excludeCombos.has(buildComboSignature(testSlots))) {
        slots.top = candidate.item;
        break;
      }
    }
  }

  // Check if matches any saved favorite outfit
  let matchedFavoriteOutfitId: string | null = null;
  const currentIds = new Set(
    Object.values(slots)
      .filter((x): x is ClothingRow => Boolean(x))
      .map((x) => x.id),
  );
  for (const fav of relevantFavOutfits) {
    const favIds = (fav.items ?? []).map((i) => i.id);
    if (favIds.length > 0 && favIds.every((id) => currentIds.has(id))) {
      matchedFavoriteOutfitId = fav.id;
      break;
    }
  }

  const missingParts: ItemType[] = [];
  if (!slots.top) missingParts.push("top");
  if (!slots.bottom) missingParts.push("bottom");
  if (input.occasion !== "sleep" && input.occasion !== "dorm" && !slots.shoes) {
    missingParts.push("shoes");
  }

  const orderedItems = (["top", "bottom", "outerwear", "shoes", "accessories"] as OutfitSlot[])
    .map((s) => slots[s])
    .filter((x): x is ClothingRow => Boolean(x));

  const reasons: string[] = [];
  if (weather) {
    reasons.push(`مناسب لطقس ${weather.cityAr} (${weather.temperatureC}°م ${weather.emoji})`);
  }
  if (matchedFavoriteOutfitId) {
    reasons.push("يتطابق مع طقم محفوظ في مفضلتك");
  } else if (orderedItems.length > 0) {
    reasons.push("اختيرت القطع الأقل استهلاكاً والأكثر تناسقاً في الألوان للمناسبة");
  }
  if (overLimitWarnings.length > 0 && !input.includeOverLimit) {
    reasons.push(`تم استبعاد ${overLimitWarnings.length} قطعة وصلت للحد الأقصى للبس`);
  }

  return {
    items: slots,
    orderedItems,
    score: totalScore,
    missingParts,
    overLimitWarnings,
    explanationAr: reasons.join(" • "),
    weatherNoteAr: weather?.clothingAdviceAr,
    matchedFavoriteOutfitId,
  };
}

export function buildComboSignature(slots: Partial<Record<OutfitSlot, ClothingRow>>): string {
  return (["top", "bottom", "outerwear", "shoes", "accessories"] as OutfitSlot[])
    .map((s) => slots[s]?.id ?? "")
    .filter(Boolean)
    .sort()
    .join("|");
}
