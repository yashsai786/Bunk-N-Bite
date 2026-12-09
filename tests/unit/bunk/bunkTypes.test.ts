import { describe, expect, it } from "vitest";
import type {
  Role,
  UniversityStatus,
  CanteenStatus,
  OrderStatus,
  FoodType,
  DietaryPreference,
  FoodItem,
  CartItem,
  Order,
  Canteen,
  University,
} from "@/features/bunk/types";

describe("Bunk Domain Types (src/features/bunk/types.ts)", () => {
  it("supports canonical Role, status, and dietary union contracts", () => {
    // Arrange
    const roles: Role[] = ["owner", "university", "canteen", "student", "visitor"];
    const univStatuses: UniversityStatus[] = ["pending", "approved", "on_hold", "rejected"];
    const canteenStatuses: CanteenStatus[] = ["pending", "approved", "on_hold", "rejected"];
    const orderStatuses: OrderStatus[] = ["Placed", "Preparing", "Ready", "Completed", "Cancelled"];
    const foodTypes: FoodType[] = ["veg", "nonVeg"];
    const dietaryPrefs: DietaryPreference[] = ["regular", "jain"];

    // Act & Assert
    expect(roles).toHaveLength(5);
    expect(univStatuses).toHaveLength(4);
    expect(canteenStatuses).toHaveLength(4);
    expect(orderStatuses).toHaveLength(5);
    expect(foodTypes).toEqual(["veg", "nonVeg"]);
    expect(dietaryPrefs).toEqual(["regular", "jain"]);
  });

  it("supports FoodItem, CartItem, Order, Canteen, and University object contracts", () => {
    // Arrange
    const food: FoodItem = {
      id: "item-1",
      name: "Masala Dosa",
      price: 70,
      category: "Breakfast",
      available: true,
      canteenId: "canteen-1",
      foodType: "veg",
      jainAvailable: true,
    };
    const cartItem: CartItem = {
      food,
      quantity: 2,
      dietaryPreference: "jain",
    };
    const order: Order = {
      id: "ord-1",
      tokenNumber: 12,
      token: "#012",
      universityId: "dau",
      canteenId: "canteen-1",
      canteenName: "Shinestar",
      customerId: "uid-1",
      customerName: "Yash",
      customerType: "student",
      items: [cartItem],
      totalAmount: 140,
      status: "Placed",
      paymentMethod: "online",
      paymentStatus: "Paid",
      createdAt: "2026-12-09T10:00:00Z",
    };
    const canteen: Canteen = {
      id: "canteen-1",
      name: "Shinestar",
      universityId: "dau",
      status: "approved",
    };
    const university: University = {
      id: "dau",
      name: "DAU",
      code: "DAU01",
      status: "approved",
    };

    // Assert
    expect(cartItem.food.id).toBe("item-1");
    expect(order.token).toBe("#012");
    expect(canteen.status).toBe("approved");
    expect(university.code).toBe("DAU01");
  });
});
