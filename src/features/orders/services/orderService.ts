import {
  ref,
  get,
  set,
  update,
  onValue,
  query,
  orderByChild,
  equalTo,
  serverTimestamp,
  runTransaction,
  type Unsubscribe,
} from "firebase/database";
import { auth, db } from "@/lib/firebase";
import { isUniversityActive } from "@/features/universities/services/universityService";
import { getCanteenOrderingStatus } from "@/features/canteens/services/canteenService";
import type { Canteen, FoodItem, Order, OrderStatus, University } from "@/features/bunk/types";
import type { UserProfile } from "@/features/auth/types";
import { cleanForFirebase } from "@/features/auth/services/authService";

/**
 * Generates a readable, unambiguous public order ID (e.g. BNB-8K2M7P).
 */
export function generatePublicOrderId(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  const bytes = new Uint8Array(6);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(bytes);
    for (let i = 0; i < 6; i++) {
      code += chars[bytes[i]! % chars.length];
    }
  } else {
    for (let i = 0; i < 6; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
  }
  return `BNB-${code}`;
}

/**
 * Atomically increments and formats a daily per-canteen pickup token (#001, #002, ...).
 * Uses Asia/Kolkata (IST) date key.
 */
export async function generateAtomicPickupToken(canteenId: string): Promise<string> {
  const istDateKey = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  const counterRef = ref(db, `canteenTokenCounters/${canteenId}/${istDateKey}`);
  try {
    const result = await runTransaction(counterRef, (current) => {
      return (typeof current === "number" ? current : 0) + 1;
    });
    const seq = typeof result.snapshot.val() === "number" ? (result.snapshot.val() as number) : 1;
    const padded = seq < 1000 ? String(seq).padStart(3, "0") : String(seq);
    return `#${padded}`;
  } catch {
    const fallbackSeq = (Date.now() % 900) + 100;
    return `#${fallbackSeq}`;
  }
}

/**
 * Formats an order's creation timestamp in Asia/Kolkata (IST) timezone.
 * Returns "Date unavailable" when no valid timestamp exists.
 */
export function formatOrderDateTime(createdAt?: number | string | null): string {
  if (createdAt === undefined || createdAt === null || createdAt === "") {
    return "Date unavailable";
  }
  const numeric = typeof createdAt === "number" ? createdAt : Number(createdAt);
  if (!Number.isFinite(numeric) || numeric <= 0) {
    return "Date unavailable";
  }
  try {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(new Date(numeric));
  } catch {
    return "Date unavailable";
  }
}

/**
 * Determines whether a user is strictly eligible for Cash at Counter payment
 * at the given university campus.
 */
export function canUseCashPayment(user: UserProfile | null, universityId: string): boolean {
  if (!user || !universityId) return false;
  if (user.role !== "student" || user.status !== "active") return false;
  const membership = user.instituteMemberships?.[universityId];
  if (membership) {
    return membership.status === "active";
  }
  return user.universityId === universityId;
}

export const VISITOR_ORDER_TTL_MS = 3 * 60 * 60 * 1000;

export interface OrderSubscriptionScope {
  uid?: string | undefined;
  role?: string | undefined;
  canteenId?: string | undefined;
  universityId?: string | undefined;
}

/**
 * Realtime listener for Orders scoped by authenticated role and ownership
 */
export function subscribeToOrders(
  onData: (orders: Order[]) => void,
  onError?: (error: Error) => void,
  scope?: OrderSubscriptionScope
): Unsubscribe {
  const role = scope?.role;
  const uid = scope?.uid;

  let ordersQuery;
  if (role === "owner") {
    ordersQuery = ref(db, "orders");
  } else if (role === "canteen" && scope?.canteenId) {
    ordersQuery = query(ref(db, "orders"), orderByChild("canteenId"), equalTo(scope.canteenId));
  } else if (role === "university" && scope?.universityId) {
    ordersQuery = query(ref(db, "orders"), orderByChild("universityId"), equalTo(scope.universityId));
  } else if (uid) {
    ordersQuery = query(ref(db, "orders"), orderByChild("customerUid"), equalTo(uid));
  } else {
    onData([]);
    return () => {};
  }

  return onValue(
    ordersQuery,
    (snapshot) => {
      if (snapshot.exists()) {
        const val = snapshot.val();
        const now = Date.now();
        let list: Order[] = Object.keys(val).map((key) => ({
          ...val[key],
          id: val[key].id || key,
        }));
        if (role === "visitor") {
          list = list.filter(
            (o) => typeof o.createdAt === "number" && now - o.createdAt <= VISITOR_ORDER_TTL_MS
          );
        }
        // Sort descending by creation timestamp (valid timestamps first, deterministic ID tie-breaker)
        list.sort((a, b) => {
          const aTime = typeof a.createdAt === "number" && a.createdAt > 0 ? a.createdAt : -1;
          const bTime = typeof b.createdAt === "number" && b.createdAt > 0 ? b.createdAt : -1;
          if (bTime !== aTime) return bTime - aTime;
          return (b.id || "").localeCompare(a.id || "");
        });
        onData(list);
      } else {
        onData([]);
      }
    },
    onError
  );
}

/**
 * Validates cart items against current database menu and recalculates prices safely.
 * Also revalidates that the canteen is currently operational (not suspended).
 */
export function validateCartAndCalculateTotals(
  cart: Record<number, number>,
  databaseFoods: FoodItem[],
  canteen?: Canteen | null
): {
  isValid: boolean;
  error?: string;
  orderItems: Order["items"];
  subtotal: number;
  platformTax: number;
  total: number;
} {
  if (!canteen || canteen.operationalStatus === "Suspended" || canteen.status === "Closed") {
    return {
      isValid: false,
      error: "This canteen is currently unavailable for ordering. Please select another canteen.",
      orderItems: [],
      subtotal: 0,
      platformTax: 0,
      total: 0,
    };
  }

  const orderItems: Order["items"] = [];
  let subtotal = 0;

  for (const [foodIdStr, quantity] of Object.entries(cart)) {
    if (quantity <= 0) continue;
    const foodId = Number(foodIdStr);
    const item = databaseFoods.find((f) => f.id === foodId);

    if (!item) {
      return {
        isValid: false,
        error: `Item #${foodId} no longer exists in menu catalog.`,
        orderItems: [],
        subtotal: 0,
        platformTax: 0,
        total: 0,
      };
    }

    if (!item.available) {
      return {
        isValid: false,
        error: `"${item.name}" is currently sold out. Please remove it from your tray.`,
        orderItems: [],
        subtotal: 0,
        platformTax: 0,
        total: 0,
      };
    }

    const itemSubtotal = item.price * quantity;
    subtotal += itemSubtotal;
    orderItems.push({
      foodId,
      name: item.name,
      quantity,
      price: item.price,
    });
  }

  if (orderItems.length === 0) {
    return {
      isValid: false,
      error: "Cart is empty.",
      orderItems: [],
      subtotal: 0,
      platformTax: 0,
      total: 0,
    };
  }

  const platformTax = Math.round(subtotal * 0.05); // 5% GST standard campus rate
  const total = subtotal + platformTax;

  return {
    isValid: true,
    orderItems,
    subtotal,
    platformTax,
    total,
  };
}

/**
 * Create Order in Realtime Database with strict payment eligibility enforcement
 */
export async function createOrderInDb(order: Order, user: UserProfile | null = null): Promise<void> {
  if (order.paymentMethod === "CASH") {
    if (!canUseCashPayment(user, order.universityId)) {
      throw new Error("Unauthorized: Cash at Counter is only available to verified campus-authorized students.");
    }
  } else if (order.paymentStatus !== "Paid") {
    throw new Error("Online payment must be verified before confirming your order.");
  }

  const univSnap = await get(ref(db, `universities/${order.universityId}`));
  if (univSnap.exists()) {
    const univ = { id: order.universityId, ...univSnap.val() } as University;
    if (!isUniversityActive(univ)) {
      throw new Error("This campus is currently unavailable for ordering.");
    }
  }

  const canteenSnap = await get(ref(db, `canteens/${order.canteenId}`));
  if (!canteenSnap.exists()) {
    throw new Error("Canteen not found.");
  }
  const canteen = { id: order.canteenId, ...canteenSnap.val() } as Canteen;
  const orderingStatus = getCanteenOrderingStatus(canteen);
  if (!orderingStatus.canOrder) {
    throw new Error(orderingStatus.reason || "This canteen is not accepting orders right now.");
  }

  // Sanitize order ID for Firebase key safety (no ., #, $, [, ])
  const cleanId = order.id.replace(/[.#$[\]]/g, "_");
  // Authoritative authenticated UID (Student or Anonymous Visitor) for order ownership
  const authedUid = auth.currentUser?.uid || order.customerUid;
  // Write order with server-generated timestamp so Visitor 3-hour TTL cannot be spoofed
  await set(
    ref(db, `orders/${cleanId}`),
    cleanForFirebase({
      ...order,
      customerUid: authedUid,
      createdAt: serverTimestamp(),
    })
  );
}

/**
 * Mark a Cash at Counter order as Paid when collected by canteen staff
 */
export async function markCashPaymentCollectedInDb(
  orderId: string,
  collectorUid: string
): Promise<void> {
  const cleanId = orderId.replace(/[.#$[\]]/g, "_");
  await update(ref(db, `orders/${cleanId}`), {
    paymentStatus: "Paid",
    paymentCollectedAt: Date.now(),
    paymentCollectedBy: collectorUid,
  });
}

/**
 * Advance Order status
 */
export async function advanceOrderStatusInDb(
  orderId: string,
  nextStatus: OrderStatus,
  estimatedReadyAt: string
): Promise<void> {
  const cleanId = orderId.replace(/[.#$[\]]/g, "_");
  await update(ref(db, `orders/${cleanId}`), {
    status: nextStatus,
    estimatedReadyAt,
  });
}

/**
 * Cancel Order
 */
export async function cancelOrderInDb(orderId: string): Promise<void> {
  const cleanId = orderId.replace(/[.#$[\]]/g, "_");
  await update(ref(db, `orders/${cleanId}`), {
    status: "Cancelled",
  });
}
