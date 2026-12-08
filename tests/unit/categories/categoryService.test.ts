import { describe, it, expect, vi, beforeEach } from "vitest";

const setMock = vi.fn().mockResolvedValue(undefined);
const updateMock = vi.fn().mockResolvedValue(undefined);
const removeMock = vi.fn().mockResolvedValue(undefined);

vi.mock("firebase/database", () => ({
  ref: vi.fn((_db, path) => ({ path })),
  set: (...args: any[]) => setMock(...args),
  update: (...args: any[]) => updateMock(...args),
  remove: (...args: any[]) => removeMock(...args),
  onValue: vi.fn(),
}));
vi.mock("@/lib/firebase", () => ({ db: {} }));

import {
  addCanteenCategoryInDb,
  deleteCanteenCategoryInDb,
  renameCanteenCategoryInDb,
} from "@/features/menu/services/categoryService";
import type { CanteenCategory, FoodItem } from "@/features/bunk/types";

const existingCats: CanteenCategory[] = [
  { id: "cat-1", canteenId: "canteen-1", name: "Breakfast", createdAt: 1000 },
  { id: "cat-2", canteenId: "canteen-1", name: "Drinks", createdAt: 2000 },
];

const canteenFoods: FoodItem[] = [
  {
    id: 1,
    canteenId: "canteen-1",
    name: "Masala Dosa",
    price: 70,
    category: "Breakfast",
    image: "",
    available: true,
    prepTime: "10 min",
    description: "Crispy dosa",
    isVeg: true,
  },
];

describe("Dynamic Category Management (Module G)", () => {
  beforeEach(() => {
    setMock.mockClear();
    updateMock.mockClear();
    removeMock.mockClear();
  });

  it("rejects a category name containing only whitespace", async () => {
    await expect(addCanteenCategoryInDb("canteen-1", "   ", existingCats)).rejects.toThrow(
      "Category name cannot be empty."
    );
    expect(setMock).not.toHaveBeenCalled();
  });

  it("rejects case-insensitive duplicate category names within the same canteen", async () => {
    await expect(addCanteenCategoryInDb("canteen-1", "  breakfast ", existingCats)).rejects.toThrow(
      /already exists/i
    );
    expect(setMock).not.toHaveBeenCalled();
  });

  it("prevents deletion when a category is in use by existing menu items", async () => {
    await expect(
      deleteCanteenCategoryInDb("canteen-1", "cat-1", "Breakfast", canteenFoods)
    ).rejects.toThrow(/currently used by existing menu items/i);
    expect(removeMock).not.toHaveBeenCalled();
  });

  it("deletes an unused category from canteenCategories/{canteenId}/{categoryId}", async () => {
    await deleteCanteenCategoryInDb("canteen-1", "cat-2", "Drinks", canteenFoods);
    expect(removeMock).toHaveBeenCalledWith({ path: "canteenCategories/canteen-1/cat-2" });
  });

  it("renames a category in place and updates affected menu items", async () => {
    await renameCanteenCategoryInDb(
      "canteen-1",
      "cat-1",
      "Breakfast",
      "Morning Specials",
      existingCats,
      canteenFoods
    );

    expect(updateMock).toHaveBeenCalledWith(
      { path: "canteenCategories/canteen-1/cat-1" },
      { name: "Morning Specials" }
    );
    expect(updateMock).toHaveBeenCalledWith(
      { path: "foods/1" },
      { category: "Morning Specials" }
    );
  });
});
