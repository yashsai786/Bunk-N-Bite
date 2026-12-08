import { ref, set, update, remove, onValue, type Unsubscribe } from "firebase/database";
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
