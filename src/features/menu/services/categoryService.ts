/**
 * Canteen-specific dynamic food category service backed by Firebase RTDB.
 * Stores categories under `canteenCategories/{canteenId}/{categoryId}` so each
 * canteen manages its own independent category list.
 */
import { ref, set, update, remove, onValue, type Unsubscribe } from "firebase/database";
import { db } from "@/lib/firebase";
import type { CanteenCategory, FoodItem } from "@/features/bunk/types";

export const DEFAULT_CATEGORIES = ["Breakfast", "Snacks", "Meals", "Drinks", "Desserts"] as const;

/**
 * Subscribes to real-time category updates for a single canteen.
 * @param canteenId Canonical canteen ID (skips subscription for empty or "ALL").
 * @returns Unsubscribe function for cleanup on unmount or canteen switch.
 */
export function subscribeToCanteenCategories(
  canteenId: string,
  onData: (categories: CanteenCategory[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  if (!canteenId || canteenId === "ALL") {
    onData([]);
    return () => {};
  }
  const catRef = ref(db, `canteenCategories/${canteenId}`);
  return onValue(
    catRef,
    (snapshot) => {
      if (snapshot.exists()) {
        const val = snapshot.val();
        const list: CanteenCategory[] = Object.keys(val).map((key) => ({
          ...val[key],
          id: val[key].id || key,
        }));
        list.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
        onData(list);
      } else {
        onData([]);
      }
    },
    onError
  );
}

/**
 * Creates a new category for a canteen after validating non-empty and
 * case-insensitive uniqueness within that canteen.
 * @throws Error if name is empty/whitespace or already exists in the canteen.
 */
export async function addCanteenCategoryInDb(
  canteenId: string,
  rawName: string,
  existingCategories: CanteenCategory[]
): Promise<string> {
  // Trim leading/trailing spaces so " Snacks " and "Snacks" are treated identically
  const name = rawName.trim();
  if (!name) {
    throw new Error("Category name cannot be empty.");
  }

  // Case-insensitive duplicate check scoped to this canteen only
  const duplicate = existingCategories.some(
    (c) => c.name.trim().toLowerCase() === name.toLowerCase()
  );
  if (duplicate) {
    throw new Error(`Category "${name}" already exists for this canteen.`);
  }

  // Stable unique ID used as the Firebase key under canteenCategories/{canteenId}/{id}
  const id = `cat-${Date.now()}`;
  const newCategory: CanteenCategory = {
    id,
    canteenId,
    name,
    createdAt: Date.now(),
  };

  await set(ref(db, `canteenCategories/${canteenId}/${id}`), newCategory);
  return id;
}

/**
 * Deletes an unused category from `canteenCategories/{canteenId}/{categoryId}`.
 * Prevents deletion if any menu item in that canteen still references the category.
 */
export async function deleteCanteenCategoryInDb(
  canteenId: string,
  categoryId: string,
  categoryName: string,
  canteenFoods: FoodItem[]
): Promise<void> {
  const inUse = canteenFoods.some(
    (f) => f.canteenId === canteenId && f.category.trim().toLowerCase() === categoryName.trim().toLowerCase()
  );
  if (inUse) {
    throw new Error(
      `Cannot delete "${categoryName}" because it is currently used by existing menu items. Reassign or remove those items first.`
    );
  }

  await remove(ref(db, `canteenCategories/${canteenId}/${categoryId}`));
}

/**
 * Renames a category in place (preserving its ID) and updates all matching
 * menu items in that canteen so existing associations are preserved.
 */
export async function renameCanteenCategoryInDb(
  canteenId: string,
  categoryId: string,
  oldName: string,
  rawNewName: string,
  existingCategories: CanteenCategory[],
  canteenFoods: FoodItem[]
): Promise<void> {
  const newName = rawNewName.trim();
  if (!newName) {
    throw new Error("Category name cannot be empty.");
  }

  const duplicate = existingCategories.some(
    (c) => c.id !== categoryId && c.name.trim().toLowerCase() === newName.toLowerCase()
  );
  if (duplicate) {
    throw new Error(`Category "${newName}" already exists for this canteen.`);
  }

  await update(ref(db, `canteenCategories/${canteenId}/${categoryId}`), {
    name: newName,
  });

  const affectedFoods = canteenFoods.filter(
    (f) => f.canteenId === canteenId && f.category.trim().toLowerCase() === oldName.trim().toLowerCase()
  );
  await Promise.all(
    affectedFoods.map((f) => update(ref(db, `foods/${f.id}`), { category: newName }))
  );
}
