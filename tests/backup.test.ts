import { describe, expect, it } from "vitest";
import { exportWardrobeToJson, parseAndDeduplicateBackupJson } from "@/lib/backup";
import type { ClothingItem } from "@/types/wardrobe";

const sampleItem: ClothingItem = {
  id: "11111111-1111-1111-1111-111111111111",
  user_id: "u1",
  name: "هودي رمادي",
  image_url: null,
  image_path: null,
  item_type: "outerwear",
  category: "university",
  categories: ["university", "casual"],
  color: "gray",
  season: "winter",
  location: "dorm",
  status: "clean",
  wear_count: 1,
  max_wears: 5,
  total_wears: 4,
  total_washes: 1,
  last_worn_at: null,
  last_washed_at: null,
  is_favorite: true,
  notes: null,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
};

describe("backup", () => {
  it("exports and deduplicates existing items on restore", () => {
    const json = exportWardrobeToJson({ clothes: [sampleItem] });
    const parsed = parseAndDeduplicateBackupJson(json, [sampleItem]);

    expect(parsed.valid).toBe(true);
    expect(parsed.toCreate).toHaveLength(0);
    expect(parsed.toUpdate.length + parsed.skippedDuplicatesCount).toBe(1);
  });
});
