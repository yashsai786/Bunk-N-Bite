import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";

vi.mock("firebase/auth", () => ({
  onAuthStateChanged: vi.fn((_auth, cb) => {
    cb({ uid: "vis-1", isAnonymous: true });
    return () => {};
  }),
  signInAnonymously: vi.fn().mockResolvedValue({ user: { uid: "vis-1", isAnonymous: true } }),
}));
vi.mock("@/lib/firebase", () => ({ auth: { currentUser: { uid: "vis-1", isAnonymous: true } }, db: {} }));
vi.mock("@/features/universities/services/universityService", () => ({
  subscribeToUniversities: vi.fn((cb) => {
    cb([{ id: "univ-1", name: "DAU", status: "Active" }]);
    return () => {};
  }),
  subscribeToUniversityRequests: vi.fn(() => () => {}),
  approveUniversityRequestInDb: vi.fn(),
  rejectUniversityRequestInDb: vi.fn(),
  isUniversityActive: vi.fn((u) => u?.status === "Active"),
}));
vi.mock("@/features/canteens/services/canteenService", () => ({
  subscribeToCanteens: vi.fn((cb) => {
    cb([{ id: "canteen-1", name: "Shinestar", universityId: "univ-1", status: "Open", operationalStatus: "Active" }]);
    return () => {};
  }),
  subscribeToCanteenRequests: vi.fn(() => () => {}),
  approveCanteenRequestInDb: vi.fn(),
  rejectCanteenRequestInDb: vi.fn(),
  toggleCanteenOperationalStatusInDb: vi.fn(),
  getCanteenOrderingStatus: vi.fn(() => ({ visibleToStudents: true, canOrder: true })),
}));
vi.mock("@/features/menu/services/menuService", () => ({
  subscribeToFoods: vi.fn((cb) => {
    cb([{ id: 101, canteenId: "canteen-1", name: "Masala Dosa", price: 70, available: true, category: "Breakfast", isVeg: true }]);
    return () => {};
  }),
  createFoodItemInDb: vi.fn(),
  updateFoodItemInDb: vi.fn(),
  toggleFoodAvailabilityInDb: vi.fn(),
  deleteFoodItemInDb: vi.fn(),
}));
vi.mock("@/features/menu/services/categoryService", () => ({
  subscribeToCanteenCategories: vi.fn(() => () => {}),
}));
vi.mock("@/features/orders/services/orderService", () => ({
  subscribeToOrders: vi.fn(() => () => {}),
  createOrderInDb: vi.fn(),
  advanceOrderStatusInDb: vi.fn(),
  markCashPaymentCollectedInDb: vi.fn(),
  cancelOrderInDb: vi.fn(),
  generateAtomicPickupToken: vi.fn(),
  generatePublicOrderId: vi.fn(),
  formatOrderDateTime: vi.fn(),
  validateCartAndCalculateTotals: vi.fn(),
  canUseCashPayment: vi.fn(() => false),
}));
vi.mock("@/features/students/services/studentService", () => ({
  subscribeToUniversityMembers: vi.fn(() => () => {}),
  migrateLegacyUserData: vi.fn().mockResolvedValue(undefined),
  resolvePendingInvitationsForEmail: vi.fn().mockResolvedValue([]),
}));
vi.mock("@/features/auth/services/authService", () => ({
  fetchUserProfile: vi.fn().mockResolvedValue(null),
  ensureUserProfile: vi.fn().mockResolvedValue(null),
  logoutUser: vi.fn(),
  isPasswordlessEmailLink: vi.fn(() => false),
  completePasswordlessSignIn: vi.fn(),
}));

import { BunkProvider, useBunk } from "@/features/bunk/state";

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <BunkProvider>{children}</BunkProvider>
);

describe("BunkProvider Shared State & Cart Persistence (Module J)", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("adds items, updates quantities, and persists cart to localStorage", () => {
    // Arrange
    const { result } = renderHook(() => useBunk(), { wrapper });

    // Act
    act(() => {
      result.current.addToCart(101);
    });
    act(() => {
      result.current.updateCartQuantity(101, 3);
    });

    // Assert
    expect(result.current.cart[101]).toBe(3);
    expect(result.current.cartCount).toBe(3);
    const saved = JSON.parse(localStorage.getItem("bunk_n_bite_cart_visitor") || "{}");
    expect(saved.items["101"]).toBe(3);
  });

  it("handles malformed localStorage cart data gracefully without crashing", () => {
    // Arrange
    localStorage.setItem("bunk_n_bite_cart_visitor", "{invalid-json");

    // Act
    const { result } = renderHook(() => useBunk(), { wrapper });

    // Assert
    expect(result.current.cart).toEqual({});
    expect(result.current.cartCount).toBe(0);
  });

  it("clears both in-memory cart and localStorage when clearCart is called", () => {
    // Arrange
    const { result } = renderHook(() => useBunk(), { wrapper });
    act(() => {
      result.current.addToCart(101);
    });

    // Act
    act(() => {
      result.current.clearCart();
    });

    // Assert
    expect(result.current.cart).toEqual({});
    expect(localStorage.getItem("bunk_n_bite_cart_visitor")).toBeNull();
  });

  it("restores valid saved cart data and quantities from localStorage on mount", () => {
    // Arrange
    localStorage.setItem(
      "bunk_n_bite_cart_visitor",
      JSON.stringify({ items: { "101": 2 }, canteenId: "canteen-1", universityId: "univ-1" })
    );

    // Act
    const { result } = renderHook(() => useBunk(), { wrapper });

    // Assert
    expect(result.current.cart[101]).toBe(2);
    expect(result.current.cartCount).toBe(2);
  });

  it("removes an item when quantity is updated to 0", () => {
    // Arrange
    const { result } = renderHook(() => useBunk(), { wrapper });
    act(() => {
      result.current.addToCart(101);
    });

    // Act
    act(() => {
      result.current.updateCartQuantity(101, 0);
    });

    // Assert
    expect(result.current.cart[101]).toBeUndefined();
    expect(result.current.cartCount).toBe(0);
    expect(localStorage.getItem("bunk_n_bite_cart_visitor")).toBeNull();
  });
});
