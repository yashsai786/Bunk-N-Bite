import { describe, it, expect } from "vitest";
import { getDefaultTabForRole, getPathForTab, parsePathToTab } from "@/features/bunk/routing";

describe("Role-Based Routing (Module B)", () => {
  describe("getDefaultTabForRole", () => {
    it("returns Overview for owner, university, and canteen roles", () => {
      // Arrange & Act & Assert
      expect(getDefaultTabForRole("owner")).toBe("Overview");
      expect(getDefaultTabForRole("university")).toBe("Overview");
      expect(getDefaultTabForRole("canteen")).toBe("Overview");
    });

    it("returns Home for student and Menu for visitor roles", () => {
      // Arrange & Act & Assert
      expect(getDefaultTabForRole("student")).toBe("Home");
      expect(getDefaultTabForRole("visitor")).toBe("Menu");
    });
  });

  describe("getPathForTab and parsePathToTab", () => {
    it("maps student Home tab to /student/menu and parses it back", () => {
      // Arrange
      const role = "student";
      const tab = "Home";

      // Act
      const path = getPathForTab(role, tab);
      const parsed = parsePathToTab(path, role);

      // Assert
      expect(path).toBe("/student/menu");
      expect(parsed.tab).toBe("Home");
    });

    it("maps visitor Cart tab to /visitor/cart and parses it back", () => {
      // Arrange
      const role = "visitor";
      const tab = "Cart";

      // Act
      const path = getPathForTab(role, tab);
      const parsed = parsePathToTab(path, role);

      // Assert
      expect(path).toBe("/visitor/cart");
      expect(parsed.tab).toBe("Cart");
    });

    it("falls back to default visitor Menu tab for unknown paths", () => {
      // Arrange
      const unknownPath = "/non-existent/route";

      // Act
      const parsed = parsePathToTab(unknownPath, "visitor");

      // Assert
      expect(parsed.tab).toBe("Menu");
    });
  });
});
