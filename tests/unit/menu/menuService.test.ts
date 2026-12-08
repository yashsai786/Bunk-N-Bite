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
  createFoodItemInDb,
  updateFoodItemInDb,
  toggleFoodAvailabilityInDb,
  deleteFoodItemInDb,
} from "@/features/menu/services/menuService";

describe("Menu Management (Module H)", () => {
  beforeEach(() => {
    setMock.mockClear();
    updateMock.mockClear();
    removeMock.mockClear();
  });

  it("creates a menu item under foods/{id} with a numeric ID", async () => {
    // Arrange
    const item = {
      canteenId: "canteen-1",
      name: "Paneer Wrap",
      price: 90,
      category: "Snacks",
      image: "",
      available: true,
      prepTime: "10 min",
      description: "Grilled paneer wrap",
      isVeg: true,
      foodType: "veg" as const,
      jainAvailable: true,
    };

    // Act
    const id = await createFoodItemInDb(item);

    // Assert
    expect(typeof id).toBe("number");
    expect(setMock).toHaveBeenCalledWith(
      { path: `foods/${id}` },
      expect.objectContaining({ ...item, id })
    );
  });

  it("updates an existing menu item without creating a duplicate", async () => {
    await updateFoodItemInDb(101, { price: 95, jainAvailable: false });
    expect(updateMock).toHaveBeenCalledWith(
      { path: "foods/101" },
      { price: 95, jainAvailable: false }
    );
  });

  it("toggles food item availability in place", async () => {
    await toggleFoodAvailabilityInDb(101, false);
    expect(updateMock).toHaveBeenCalledWith({ path: "foods/101" }, { available: false });
  });

  it("deletes a menu item from foods/{id}", async () => {
    await deleteFoodItemInDb(101);
    expect(removeMock).toHaveBeenCalledWith({ path: "foods/101" });
  });
});
