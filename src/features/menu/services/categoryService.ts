import { ref, set, remove, onValue, type Unsubscribe } from "firebase/database";
import { db } from "@/lib/firebase";
import type { CampusCategory, FoodItem } from "@/features/bunk/types";

export const DEFAULT_CATEGORIES = ["Breakfast", "Snacks", "Meals", "Drinks", "Desserts"] as const;

export function subscribeToCampusCategories(
  universityId: string,
  onData: (categories: CampusCategory[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  if (!universityId) {
    onData([]);
    return () => {};
  }
  const catRef = ref(db, `campusCategories/${universityId}`);
  return onValue(
    catRef,
    (snapshot) => {
      if (snapshot.exists()) {
        const val = snapshot.val();
        const list: CampusCategory[] = Object.keys(val).map((key) => ({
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

export async function addCampusCategoryInDb(
  universityId: string,
  rawName: string,
  existingCategories: CampusCategory[]
): Promise<string> {
  const name = rawName.trim();
  if (!name) {
    throw new Error("Category name cannot be empty.");
  }

  const duplicate = existingCategories.some(
    (c) => c.name.trim().toLowerCase() === name.toLowerCase()
  );
  if (duplicate) {
    throw new Error(`Category "${name}" already exists for this campus.`);
  }

  const id = `cat-${Date.now()}`;
  const newCategory: CampusCategory = {
    id,
    universityId,
    name,
    createdAt: Date.now(),
  };

  await set(ref(db, `campusCategories/${universityId}/${id}`), newCategory);
  return id;
}

export async function deleteCampusCategoryInDb(
  universityId: string,
  categoryId: string,
  categoryName: string,
  campusFoods: FoodItem[]
): Promise<void> {
  const inUse = campusFoods.some(
    (f) => f.category.trim().toLowerCase() === categoryName.trim().toLowerCase()
  );
  if (inUse) {
    throw new Error(
      `Cannot delete "${categoryName}" because it is currently used by existing menu items. Reassign or remove those items first.`
    );
  }

  await remove(ref(db, `campusCategories/${universityId}/${categoryId}`));
}
