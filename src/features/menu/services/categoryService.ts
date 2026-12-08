import { ref, set, remove, onValue, type Unsubscribe } from "firebase/database";
import { db } from "@/lib/firebase";
import type { CanteenCategory, FoodItem } from "@/features/bunk/types";

export const DEFAULT_CATEGORIES = ["Breakfast", "Snacks", "Meals", "Drinks", "Desserts"] as const;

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

export async function addCanteenCategoryInDb(
  canteenId: string,
  rawName: string,
  existingCategories: CanteenCategory[]
): Promise<string> {
  const name = rawName.trim();
  if (!name) {
    throw new Error("Category name cannot be empty.");
  }

  const duplicate = existingCategories.some(
    (c) => c.name.trim().toLowerCase() === name.toLowerCase()
  );
  if (duplicate) {
    throw new Error(`Category "${name}" already exists for this canteen.`);
  }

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
