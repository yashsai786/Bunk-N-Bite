import React from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { BunkApp } from "@/features/bunk/BunkApp";

const useBunkMock = vi.fn();
const toastSuccessMock = vi.fn();

vi.mock("sonner", () => ({
  toast: {
    success: (...args: unknown[]) => toastSuccessMock(...args),
  },
}));

vi.mock("@/features/bunk/state", () => ({
  BunkProvider: ({ children }: { children: React.ReactNode }) => <div data-testid="bunk-provider">{children}</div>,
  useBunk: () => useBunkMock(),
}));

vi.mock("@/features/bunk/components/Header", () => ({
  Header: () => <header data-testid="mock-header" />,
}));

vi.mock("@/features/bunk/components/CartDrawer", () => ({
  CartDrawer: () => <aside data-testid="mock-cart-drawer" />,
}));

vi.mock("@/features/bunk/views/OwnerView", () => ({
  OwnerView: () => <div data-testid="owner-view" />,
}));

vi.mock("@/features/bunk/views/UniversityView", () => ({
  UniversityView: () => <div data-testid="university-view" />,
}));

vi.mock("@/features/bunk/views/CanteenView", () => ({
  CanteenView: () => <div data-testid="canteen-view" />,
}));

vi.mock("@/features/bunk/views/StudentView", () => ({
  StudentView: () => <div data-testid="student-view" />,
}));

vi.mock("@/features/bunk/views/VisitorView", () => ({
  VisitorView: () => <div data-testid="visitor-view" />,
}));

vi.mock("@/features/bunk/views/StateGalleryView", () => ({
  StateGalleryView: () => <div data-testid="state-gallery-view" />,
}));

vi.mock("@/features/students/views/StudentPendingView", () => ({
  StudentPendingView: () => <div data-testid="student-pending-view" />,
}));

vi.mock("@/features/students/views/InvitationAcceptView", () => ({
  InvitationAcceptView: () => <div data-testid="invitation-accept-view" />,
}));

function makeBunkState(overrides: Record<string, unknown> = {}) {
  return {
    role: "visitor",
    activeTab: "Menu",
    isAuthLoading: false,
    currentUser: null,
    enrolledUniversityIds: [],
    pendingInvitation: null,
    setActiveTab: vi.fn(),
    setIsAuthModalOpen: vi.fn(),
    ...overrides,
  };
}

describe("BunkApp", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    if (typeof globalThis.ResizeObserver === "undefined") {
      globalThis.ResizeObserver = class ResizeObserver {
        observe() {}
        unobserve() {}
        disconnect() {}
      };
    }
  });

  it("renders loading spinner while authentication is initializing", () => {
    // Arrange
    useBunkMock.mockReturnValue(makeBunkState({ isAuthLoading: true }));

    // Act
    render(<BunkApp />);

    // Assert
    expect(screen.getByText(/Connecting to BUNK N BITE campus services/i)).toBeInTheDocument();
  });

  it("renders InvitationAcceptView when pendingInvitation is present", () => {
    // Arrange
    useBunkMock.mockReturnValue(makeBunkState({ pendingInvitation: { token: "inv-1" } }));

    // Act
    render(<BunkApp />);

    // Assert
    expect(screen.getByTestId("invitation-accept-view")).toBeInTheDocument();
  });

  it("renders Authentication Required in SettingsView when unauthenticated and opens auth modal on Sign In", () => {
    // Arrange
    const setIsAuthModalOpen = vi.fn();
    useBunkMock.mockReturnValue(makeBunkState({ activeTab: "Settings", setIsAuthModalOpen }));

    // Act
    render(<BunkApp />);
    fireEvent.click(screen.getByRole("button", { name: "Sign In" }));

    // Assert
    expect(screen.getByText("Authentication Required")).toBeInTheDocument();
    expect(setIsAuthModalOpen).toHaveBeenCalledWith(true);
  });

  it("renders Account Settings for authenticated student and saves preferences", () => {
    // Arrange
    const setActiveTab = vi.fn();
    useBunkMock.mockReturnValue(
      makeBunkState({
        role: "student",
        activeTab: "Settings",
        currentUser: { displayName: "Yash", email: "yash@dau.ac.in" },
        setActiveTab,
      })
    );

    // Act
    render(<BunkApp />);
    fireEvent.change(screen.getByLabelText("Full Name"), { target: { value: "Yash G" } });
    fireEvent.click(screen.getByRole("button", { name: "Save Preferences" }));

    // Assert
    expect(toastSuccessMock).toHaveBeenCalledWith("Profile preferences saved successfully");
    expect(setActiveTab).toHaveBeenCalledWith("Home");
  });

  it("renders StateGalleryView when activeTab is States", () => {
    // Arrange
    useBunkMock.mockReturnValue(makeBunkState({ activeTab: "States" }));

    // Act
    render(<BunkApp />);

    // Assert
    expect(screen.getByTestId("state-gallery-view")).toBeInTheDocument();
  });

  it("routes to the correct dashboard view based on role and student enrollment", () => {
    // Arrange & Act & Assert: owner
    useBunkMock.mockReturnValue(makeBunkState({ role: "owner" }));
    const { rerender } = render(<BunkApp />);
    expect(screen.getByTestId("owner-view")).toBeInTheDocument();

    // university
    useBunkMock.mockReturnValue(makeBunkState({ role: "university" }));
    rerender(<BunkApp />);
    expect(screen.getByTestId("university-view")).toBeInTheDocument();

    // canteen
    useBunkMock.mockReturnValue(makeBunkState({ role: "canteen" }));
    rerender(<BunkApp />);
    expect(screen.getByTestId("canteen-view")).toBeInTheDocument();

    // student pending (no enrolledUniversityIds)
    useBunkMock.mockReturnValue(makeBunkState({ role: "student", enrolledUniversityIds: [] }));
    rerender(<BunkApp />);
    expect(screen.getByTestId("student-pending-view")).toBeInTheDocument();

    // student enrolled
    useBunkMock.mockReturnValue(
      makeBunkState({ role: "student", currentUser: { status: "active" }, enrolledUniversityIds: ["dau"] })
    );
    rerender(<BunkApp />);
    expect(screen.getByTestId("student-view")).toBeInTheDocument();

    // visitor
    useBunkMock.mockReturnValue(makeBunkState({ role: "visitor" }));
    rerender(<BunkApp />);
    expect(screen.getByTestId("visitor-view")).toBeInTheDocument();
  });
});
