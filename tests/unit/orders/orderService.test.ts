import { describe, it, expect, vi } from "vitest";

vi.mock("firebase/database", () => ({
  ref: vi.fn(),
  get: vi.fn(),
  set: vi.fn(),
  update: vi.fn(),
  onValue: vi.fn(),
  query: vi.fn(),
  orderByChild: vi.fn(),
  equalTo: vi.fn(),
  serverTimestamp: vi.fn(() => ({ ".sv": "timestamp" })),
  runTransaction: vi.fn(),
}));
vi.mock("@/lib/firebase", () => ({ auth: { currentUser: null }, db: {} }));

import {
  generatePublicOrderId,
  canUseCashPayment,
  validateCartAndCalculateTotals,
  VISITOR_ORDER_TTL_MS,
} from "@/features/orders/services/orderService";
import type { Canteen, FoodItem } from "@/features/bunk/types";
import type { UserProfile } from "@/features/auth/types";

const activeStudent: UserProfile = {
  uid: "stu-1",
  email: "stu@dau.ac.in",
  displayName: "Student",
  role: "student",
  status: "active",
  instituteMemberships: {
    "univ-1": { universityId: "univ-1", universityName: "DAU", status: "active", addedAt: 1000 },
  },
};

const openCanteen: Canteen = {
  id: "canteen-1",
  name: "Shinestar",
  universityId: "univ-1",
  universityName: "DAU",
  owner: "Owner",
  ownerEmail: "owner@dau.ac.in",
  phone: "9999999999",
  status: "Open",
  operationalStatus: "Active",
  items: 2,
  orders: 0,
  openingHours: "08:30 – 20:00",
  counterLocation: "Main",
};

const sampleFoods: FoodItem[] = [
  {
    id: 101,
    canteenId: "canteen-1",
    name: "Masala Dosa",
    price: 70,
    category: "Breakfast",
    image: "",
    available: true,
    prepTime: "10 min",
    description: "Dosa",
    isVeg: true,
  },
];

describe("Order Validation, Totals & Privacy (Modules K & M)", () => {
  it("generates public order IDs in BNB-XXXXXX format", () => {
    const id = generatePublicOrderId();
    expect(id).toMatch(/^BNB-[A-Z0-9]{6}$/);
  });

  it("allows cash payment for an active student with an active campus membership", () => {
    expect(canUseCashPayment(activeStudent, "univ-1")).toBe(true);
  });

  it("rejects cash payment for a visitor (null user) or unauthorized campus", () => {
    expect(canUseCashPayment(null, "univ-1")).toBe(false);
    expect(canUseCashPayment(activeStudent, "univ-other")).toBe(false);
  });

  it("calculates subtotal, 5% rounded platform tax, and total accurately", () => {
    // Arrange: 2 x ₹70 = ₹140 subtotal; 5% tax = ₹7; total = ₹147
    const cart = { 101: 2 };

    // Act
    const result = validateCartAndCalculateTotals(cart, sampleFoods, openCanteen);

    // Assert
    expect(result.isValid).toBe(true);
    expect(result.subtotal).toBe(140);
    expect(result.platformTax).toBe(7);
    expect(result.total).toBe(147);
  });

  it("rejects ordering when the canteen is manually closed", () => {
    const closedCanteen: Canteen = { ...openCanteen, status: "Closed" };
    const result = validateCartAndCalculateTotals({ 101: 1 }, sampleFoods, closedCanteen);
    expect(result.isValid).toBe(false);
  });

  it("defines Visitor order history TTL as exactly 3 hours (10,800,000 ms)", () => {
    expect(VISITOR_ORDER_TTL_MS).toBe(3 * 60 * 60 * 1000);
  });
});

import { onValue, query, orderByChild, equalTo } from "firebase/database";
import { subscribeToOrders } from "@/features/orders/services/orderService";

describe("subscribeToOrders Privacy & Visitor Expiration (Module M)", () => {
  it("scopes student subscription to customerUid", () => {
    // Arrange
    const onData = vi.fn();

    // Act
    subscribeToOrders(onData, undefined, { uid: "stu-1", role: "student" });

    // Assert
    expect(orderByChild).toHaveBeenCalledWith("customerUid");
    expect(equalTo).toHaveBeenCalledWith("stu-1");
    expect(query).toHaveBeenCalled();
  });

  it("filters visitor orders at the 3-hour boundary (just before, at, and just after)", () => {
    // Arrange
    vi.useFakeTimers();
    const now = new Date("2026-12-08T12:00:00.000Z").getTime();
    vi.setSystemTime(now);

    const onValueMock = vi.mocked(onValue);
    onValueMock.mockImplementation((_q: any, cb: any) => {
      cb({
        exists: () => true,
        val: () => ({
          ord_before: { id: "ord_before", createdAt: now - (VISITOR_ORDER_TTL_MS - 1) },
          ord_exact: { id: "ord_exact", createdAt: now - VISITOR_ORDER_TTL_MS },
          ord_expired: { id: "ord_expired", createdAt: now - (VISITOR_ORDER_TTL_MS + 1) },
        }),
      });
      return () => {};
    });

    const onData = vi.fn();

    // Act
    subscribeToOrders(onData, undefined, { uid: "vis-1", role: "visitor" });

    // Assert
    const receivedIds = onData.mock.calls[0]?.[0].map((o: any) => o.id);
    expect(receivedIds).toContain("ord_before");
    expect(receivedIds).toContain("ord_exact");
    expect(receivedIds).not.toContain("ord_expired");

    vi.useRealTimers();
  });

  it("scopes canteen owner subscription to canteenId and university admin to universityId", () => {
    // Arrange
    const onData = vi.fn();

    // Act
    subscribeToOrders(onData, undefined, { uid: "can-1", role: "canteen", canteenId: "canteen-1" });
    expect(orderByChild).toHaveBeenCalledWith("canteenId");
    expect(equalTo).toHaveBeenCalledWith("canteen-1");

    subscribeToOrders(onData, undefined, { uid: "uni-1", role: "university", universityId: "univ-1" });
    expect(orderByChild).toHaveBeenCalledWith("universityId");
    expect(equalTo).toHaveBeenCalledWith("univ-1");
  });
});
