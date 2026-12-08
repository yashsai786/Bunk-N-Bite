import { describe, it, expect, vi } from "vitest";

const updateMock = vi.fn().mockResolvedValue(undefined);
vi.mock("firebase/database", () => ({
  ref: vi.fn((_db, path) => ({ path })),
  update: (...args: any[]) => updateMock(...args),
  get: vi.fn(),
  set: vi.fn(),
  push: vi.fn(),
  onValue: vi.fn(),
}));
vi.mock("@/lib/firebase", () => ({ db: {} }));

import {
  isUniversityActive,
  generateCampusCodeCandidate,
  updateUniversityStatusInDb,
} from "@/features/universities/services/universityService";
import type { University } from "@/features/bunk/types";

const baseUniv: University = {
  id: "univ-1",
  name: "DAU",
  location: "Gandhinagar",
  status: "Active",
  canteens: 2,
  students: "1000",
  contactPerson: "Admin",
  contactEmail: "admin@dau.ac.in",
  joinedDate: "2026-01-01",
};

describe("University & Campus Management (Module C)", () => {
  describe("isUniversityActive", () => {
    it("returns true only when status is Active", () => {
      expect(isUniversityActive({ ...baseUniv, status: "Active" })).toBe(true);
      expect(isUniversityActive({ ...baseUniv, status: "On Hold" })).toBe(false);
      expect(isUniversityActive({ ...baseUniv, status: "Rejected" })).toBe(false);
      expect(isUniversityActive({ ...baseUniv, status: "Pending" })).toBe(false);
      expect(isUniversityActive(null)).toBe(false);
    });
  });

  describe("generateCampusCodeCandidate", () => {
    it("generates a 6-character uppercase alphanumeric code", () => {
      // Arrange & Act
      const code = generateCampusCodeCandidate();

      // Assert
      expect(code).toMatch(/^[A-Z0-9]{6}$/);
    });
  });

  describe("updateUniversityStatusInDb", () => {
    it("persists status update on the canonical universities/{id} path", async () => {
      // Arrange
      updateMock.mockClear();

      // Act
      await updateUniversityStatusInDb("univ-1", "On Hold");

      // Assert
      expect(updateMock).toHaveBeenCalledWith({ path: "universities/univ-1" }, { status: "On Hold" });
    });
  });
});
