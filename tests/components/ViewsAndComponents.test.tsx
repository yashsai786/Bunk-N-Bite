import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const mockOrder = {
  id: "BNB-SECRET1",
  tokenNumber: "#007",
  customer: "Aarav",
  customerRole: "Student" as const,
  universityId: "univ-1",
  universityName: "DAU",
  canteenId: "canteen-1",
  canteenName: "Shinestar",
  pickupCounter: "Main",
  items: [{ foodId: 101, name: "Masala Dosa", quantity: 1, price: 70 }],
  subtotal: 70,
  platformTax: 4,
  total: 74,
  paymentMethod: "UPI" as const,
  paymentStatus: "Paid" as const,
  status: "Preparing" as const,
  timestamp: "10:00 AM",
  createdAt: Date.now(),
};

vi.mock("@/features/bunk/state", () => ({
  useBunk: () => ({
    role: "student",
    activeTab: "Orders",
    setActiveTab: vi.fn(),
    currentUser: { uid: "stu-1", displayName: "Aarav", email: "aarav@dau.ac.in", role: "student", status: "active" },
    universities: [{ id: "univ-1", name: "DAU", location: "Gandhinagar", status: "On Hold", canteens: 1, students: "100", contactPerson: "Admin", contactEmail: "a@dau.ac.in", joinedDate: "2026-01-01" }],
    studentUniversities: [{ id: "univ-1", name: "DAU", location: "Gandhinagar", status: "On Hold", canteens: 1, students: "100", contactPerson: "Admin", contactEmail: "a@dau.ac.in", joinedDate: "2026-01-01" }],
    enrolledUniversityIds: ["univ-1"],
    selectedUniversityId: "univ-1",
    setSelectedUniversityId: vi.fn(),
    canteens: [{ id: "canteen-1", name: "Shinestar", universityId: "univ-1", universityName: "DAU", owner: "Owner", ownerEmail: "o@dau.ac.in", phone: "999", status: "Open", operationalStatus: "Active", items: 1, orders: 1, openingHours: "08:30 - 20:00", counterLocation: "Main" }],
    selectedCanteenId: "canteen-1",
    setSelectedCanteenId: vi.fn(),
    foods: [],
    canteenCategories: [],
    orders: [mockOrder],
    cart: {},
    cartCount: 0,
    isCartOpen: false,
    setIsCartOpen: vi.fn(),
    isCashEligible: true,
    latestOrder: mockOrder,
    paymentState: "idle",
  }),
}));

import { OrderTimeline } from "@/features/bunk/components/OrderTimeline";
import { StatusBadge } from "@/features/bunk/components/StatusBadge";
import { StudentView } from "@/features/bunk/views/StudentView";

describe("Shared Components & Role Views (Modules P & 11-12)", () => {
  it("OrderTimeline displays Token Number and hides internal Order ID", () => {
    // Arrange & Act
    render(<OrderTimeline order={mockOrder} />);

    // Assert
    expect(screen.getAllByText(/#007/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/BNB-SECRET1/)).not.toBeInTheDocument();
  });

  it("StatusBadge renders campus and order statuses", () => {
    // Arrange & Act
    render(<StatusBadge status="On Hold" />);

    // Assert
    expect(screen.getByText("On Hold")).toBeInTheDocument();
  });

  it("StudentView displays student order history with token number and status", () => {
    // Arrange & Act
    render(<StudentView />);

    // Assert
    expect(screen.getByText("Preparing")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Track/i })).toBeInTheDocument();
  });
});
