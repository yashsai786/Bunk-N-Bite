import { describe, it, expect, vi } from "vitest";

vi.mock("@/lib/firebase", () => ({
  auth: { currentUser: null },
  db: {},
  googleProvider: {},
}));

import {
  cleanForFirebase,
  encodeEmailKey,
  getFriendlyAuthErrorMessage,
} from "@/features/auth/services/authService";

describe("Authentication & Utilities (Module A)", () => {
  describe("encodeEmailKey", () => {
    it("normalizes uppercase and whitespace and replaces Firebase-disallowed characters", () => {
      // Arrange
      const rawEmail = "  Student.Name+test@DAU.ac.in  ";

      // Act
      const encoded = encodeEmailKey(rawEmail);

      // Assert
      expect(encoded).toBe("student_name+test@dau_ac_in");
    });

    it("replaces slashes and brackets with underscores", () => {
      // Arrange
      const raw = "a/b[c]$d#e.f@test.com";

      // Act & Assert
      expect(encodeEmailKey(raw)).toBe("a_b_c__d_e_f@test_com");
    });
  });

  describe("cleanForFirebase", () => {
    it("removes undefined properties recursively while preserving defined values", () => {
      // Arrange
      const input = {
        name: "Yash",
        optionalField: undefined,
        nested: {
          keep: 42,
          drop: undefined,
        },
      };

      // Act
      const cleaned = cleanForFirebase(input) as Record<string, any>;

      // Assert
      expect(cleaned).toEqual({ name: "Yash", nested: { keep: 42 } });
      expect("optionalField" in cleaned).toBe(false);
    });
  });

  describe("getFriendlyAuthErrorMessage", () => {
    it("returns a user-friendly fallback message for unknown string error codes", () => {
      // Arrange & Act
      const message = getFriendlyAuthErrorMessage("auth/unknown-error");

      // Assert
      expect(message).toBe("Authentication failed. Please try again.");
    });

    it("maps auth/invalid-credential string code to a clear credential error", () => {
      // Arrange & Act
      const message = getFriendlyAuthErrorMessage("auth/invalid-credential");

      // Assert
      expect(message).toBe("Invalid email or password. Please verify your credentials.");
    });
  });
});
