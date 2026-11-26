import { describe, expect, it } from "vitest";
import { recommendOutfit } from "@/lib/outfit-engine";
import type { ClothingItem } from "@/types/wardrobe";

function makeItem(overrides: Partial<ClothingItem>): ClothingItem {
  return {
    id: overrides.id ?? "item-1",
    user_id: "user-1",
    name: overrides.name ?? "قطعة",
    image_url: null,
    image_path: null,
    item_type: overrides.item_type ?? "top",
    category: overrides.category ?? "university",
    categories: overrides.categories ?? ["university"],
    color: overrides.color ?? "black",
    season: overrides.season ?? "all_seasons",
    location: overrides.location ?? "dorm",
    status: overrides.status ?? "clean",
    wear_count: overrides.wear_count ?? 0,
    max_wears: overrides.max_wears ?? 2,
    total_wears: overrides.total_wears ?? 0,
    total_washes: overrides.total_washes ?? 0,
    last_worn_at: overrides.last_worn_at ?? null,
    last_washed_at: null,
    is_favorite: overrides.is_favorite ?? false,
    notes: null,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
  };
}

describe("outfit-engine", () => {
  it("recommends a clean outfit in the current location and excludes dirty/other-location items", () => {
    const items: ClothingItem[] = [
      makeItem({ id: "t1", name: "تيشيرت نظيف", item_type: "top", status: "clean", location: "dorm" }),
      makeItem({ id: "t2", name: "تيشيرت متسخ", item_type: "top", status: "dirty", location: "dorm" }),
      makeItem({ id: "b1", name: "جينز بالمنزل", item_type: "bottom", status: "clean", location: "home" }),
      makeItem({ id: "b2", name: "جينز بالإقامة", item_type: "bottom", status: "clean", location: "dorm" }),
      makeItem({ id: "s1", name: "حذاء رياضي", item_type: "shoes", status: "clean", location: "dorm" }),
    ];

    const res = recommendOutfit({
      items,
      occasion: "university",
      currentLocation: "dorm",
    });

    expect(res.items.top?.id).toBe("t1");
    expect(res.items.bottom?.id).toBe("b2");
    expect(res.items.shoes?.id).toBe("s1");
    expect(res.orderedItems.some((i) => i.id === "t2")).toBe(false);
    expect(res.orderedItems.some((i) => i.id === "b1")).toBe(false);
  });

  it("reports missing parts when wardrobe is incomplete", () => {
    const items: ClothingItem[] = [
      makeItem({ id: "t1", name: "قميص", item_type: "top", status: "clean", location: "dorm" }),
    ];

    const res = recommendOutfit({
      items,
      occasion: "university",
      currentLocation: "dorm",
    });

    expect(res.items.top?.id).toBe("t1");
    expect(res.missingParts).toContain("bottom");
    expect(res.missingParts).toContain("shoes");
  });
});
