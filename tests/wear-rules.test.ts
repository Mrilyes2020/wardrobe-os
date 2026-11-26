import { describe, expect, it } from "vitest";
import { canWearItem, getWearStatusInfo } from "@/lib/wear-rules";
import type { ClothingItem } from "@/types/wardrobe";

function makeItem(overrides: Partial<ClothingItem>): ClothingItem {
  return {
    id: "1",
    user_id: "u1",
    name: "سروال جينز",
    image_url: null,
    image_path: null,
    item_type: "bottom",
    category: "university",
    categories: ["university"],
    color: "denim",
    season: "all_seasons",
    location: "dorm",
    status: "clean",
    wear_count: 0,
    max_wears: 4,
    total_wears: 0,
    total_washes: 0,
    last_worn_at: null,
    last_washed_at: null,
    is_favorite: false,
    notes: null,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

describe("wear-rules", () => {
  it("prevents wearing an already-wearing item", () => {
    const res = canWearItem(makeItem({ status: "wearing" }));
    expect(res.allowed).toBe(false);
    expect(res.code).toBe("already_wearing");
  });

  it("warns when wear_count reaches max_wears", () => {
    const info = getWearStatusInfo(makeItem({ wear_count: 4, max_wears: 4 }));
    expect(info.isAtLimit).toBe(true);
    expect(info.remainingWears).toBe(0);
    expect(info.warningMessageAr).toContain("للحد الأقصى");
  });

  it("allows clean item below limit", () => {
    const res = canWearItem(makeItem({ wear_count: 1, max_wears: 4, status: "clean" }));
    expect(res.allowed).toBe(true);
    expect(res.requiresConfirmation).toBe(false);
  });
});
