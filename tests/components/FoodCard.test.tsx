import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";

const addToCartMock = vi.fn();

vi.mock("@/features/bunk/state", () => ({
  useBunk: () => ({
    cart: {},
    addToCart: addToCartMock,
    updateCartQuantity: vi.fn(),
    setSelectedFoodDetail: vi.fn(),
    canteens: [{ id: "canteen-1", name: "Shinestar", status: "Open", operationalStatus: "Active" }],
  }),
}));

import { FoodCard } from "@/features/bunk/components/FoodCard";
import type { FoodItem } from "@/features/bunk/types";

const jainVegItem: FoodItem = {
  id: 1,
  canteenId: "canteen-1",
  name: "Simple Dosa",
  price: 50,
  category: "Breakfast",
  image: "",
  available: true,
  prepTime: "10 min",
  description: "Dosa",
  isVeg: true,
  foodType: "veg",
  jainAvailable: true,
};

const legacyUnclassifiedItem: FoodItem = {
  id: 2,
  canteenId: "canteen-1",
  name: "Legacy Samosa",
  price: 30,
  category: "Snacks",
  image: "",
  available: true,
  prepTime: "5 min",
  description: "Samosa",
  isVeg: true,
};

describe("FoodCard Dietary & Jain Selection (Modules I & P)", () => {
  it("displays Veg indicator and Jain Available badge for classified Jain-capable items", () => {
    // Arrange & Act
    render(<FoodCard food={jainVegItem} />);

    // Assert
    expect(screen.getByTitle("Vegetarian")).toBeInTheDocument();
    expect(screen.getByText("Jain Available")).toBeInTheDocument();
  });

  it("does not label unclassified legacy items as Vegetarian or Jain Available", () => {
    // Arrange & Act
    render(<FoodCard food={legacyUnclassifiedItem} />);

    // Assert
    expect(screen.queryByTitle("Vegetarian")).not.toBeInTheDocument();
    expect(screen.queryByText("Jain Available")).not.toBeInTheDocument();
  });

  it("opens Jain / Regular preparation selection dialog when adding a Jain-capable item", () => {
    // Arrange
    addToCartMock.mockClear();
    render(<FoodCard food={jainVegItem} />);

    // Act
    fireEvent.click(screen.getByRole("button", { name: /Add Simple Dosa to cart/i }));

    // Assert
    expect(screen.getByText(/Preparation Preference — Simple Dosa/i)).toBeInTheDocument();
    expect(screen.getByText("Regular / Non-Jain")).toBeInTheDocument();
    expect(screen.getByText("Jain")).toBeInTheDocument();
    expect(addToCartMock).not.toHaveBeenCalled();

    // Act: cancel does not add to cart
    fireEvent.click(screen.getByRole("button", { name: /Cancel/i }));
    expect(addToCartMock).not.toHaveBeenCalled();
  });

  it("adds item to cart when selecting Jain and confirming", () => {
    // Arrange
    addToCartMock.mockClear();
    render(<FoodCard food={jainVegItem} />);

    // Act
    fireEvent.click(screen.getByRole("button", { name: /Add Simple Dosa to cart/i }));
    fireEvent.click(screen.getByLabelText("Jain"));
    fireEvent.click(screen.getByRole("button", { name: /Add to Cart/i }));

    // Assert
    expect(addToCartMock).toHaveBeenCalledTimes(1);
    expect(addToCartMock).toHaveBeenCalledWith(1);
  });

  it("adds item to cart when selecting Regular and confirming", () => {
    // Arrange
    addToCartMock.mockClear();
    render(<FoodCard food={jainVegItem} />);

    // Act
    fireEvent.click(screen.getByRole("button", { name: /Add Simple Dosa to cart/i }));
    fireEvent.click(screen.getByLabelText("Regular / Non-Jain"));
    fireEvent.click(screen.getByRole("button", { name: /Add to Cart/i }));

    // Assert
    expect(addToCartMock).toHaveBeenCalledTimes(1);
    expect(addToCartMock).toHaveBeenCalledWith(1);
  });

  it("renders Sold out and disables ordering for unavailable items", () => {
    // Arrange & Act
    render(<FoodCard food={{ ...jainVegItem, available: false }} />);

    // Assert
    expect(screen.getByText("Sold out")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Add Simple Dosa to cart/i })).not.toBeInTheDocument();
  });

  it("displays Non-Veg indicator and never shows Jain Available for Non-Veg items", () => {
    // Arrange & Act
    render(
      <FoodCard
        food={{
          ...jainVegItem,
          id: 3,
          name: "Chicken Wrap",
          foodType: "nonVeg",
          isVeg: false,
          jainAvailable: false,
        }}
      />
    );

    // Assert
    expect(screen.getByTitle("Non-Vegetarian")).toBeInTheDocument();
    expect(screen.queryByText("Jain Available")).not.toBeInTheDocument();
  });
});
