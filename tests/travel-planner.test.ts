import { describe, expect, it } from "vitest";
import { planReturnToDorm, planTripToHome } from "@/lib/travel-planner";
import type { ClothingItem } from "@/types/wardrobe";

function makeItem(overrides: Partial<ClothingItem>): ClothingItem {
  return {
    id: overrides.id ?? "1",
    user_id: "u1",
    name: overrides.name ?? "قطعة",
    image_url: null,
    image_path: null,
    item_type: overrides.item_type ?? "top",
    category: overrides.category ?? "university",
    categories: overrides.categories ?? ["university"],
    color: "black",
    season: "all_seasons",
    location: overrides.location ?? "dorm",
    status: overrides.status ?? "clean",
    wear_count: overrides.wear_count ?? 0,
    max_wears: overrides.max_wears ?? 2,
    total_wears: 0,
    total_washes: 0,
    last_worn_at: null,
    last_washed_at: null,
    is_favorite: overrides.is_favorite ?? false,
    notes: null,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
  };
}

describe("travel-planner", () => {
  it("separates dirty laundry from clean dorm items when traveling home", () => {
    const items: ClothingItem[] = [
      makeItem({ id: "d1", status: "dirty", location: "dorm" }),
      makeItem({ id: "c1", status: "clean", location: "dorm", is_favorite: false }),
      makeItem({ id: "h1", status: "clean", location: "home" }),
    ];

    const plan = planTripToHome(items);
    expect(plan.dirtyForLaundry.map((i) => i.id)).toEqual(["d1"]);
    expect(plan.stayInDorm.map((i) => i.id)).toEqual(["c1"]);
  });

  it("plans return to dorm based on duration", () => {
    const items: ClothingItem[] = [
      makeItem({ id: "h1", item_type: "top", status: "clean", location: "home" }),
      makeItem({ id: "h2", item_type: "bottom", status: "clean", location: "home" }),
      makeItem({ id: "h3", item_type: "shoes", status: "clean", location: "home" }),
    ];

    const plan = planReturnToDorm(items, { durationDays: 14 });
    expect(plan.recommendedItems.length).toBeGreaterThanOrEqual(3);
  });
});
