import { describe, it, expect, vi } from "vitest";

vi.mock("firebase/database", () => ({
  ref: vi.fn(),
  get: vi.fn(),
  set: vi.fn(),
  push: vi.fn(),
  update: vi.fn(),
  onValue: vi.fn(),
}));
vi.mock("firebase/auth", () => ({
  createUserWithEmailAndPassword: vi.fn(),
  signInWithEmailAndPassword: vi.fn(),
}));
vi.mock("@/lib/firebase", () => ({ db: {}, auth: { currentUser: null } }));

import {
  isCanteenAdminApproved,
  isWithinOperatingHours,
  getCanteenOrderingStatus,
} from "@/features/canteens/services/canteenService";
import type { Canteen } from "@/features/bunk/types";

const baseCanteen: Canteen = {
  id: "canteen-1",
  name: "Shinestar",
  universityId: "univ-1",
  universityName: "DAU",
  owner: "Owner",
  ownerEmail: "owner@dau.ac.in",
  phone: "9999999999",
  status: "Open",
  operationalStatus: "Active",
  items: 5,
  orders: 10,
  openingHours: "08:30 – 20:00",
  counterLocation: "Main Block",
  operatingSchedule: {
    defaultOpen: "08:30",
    defaultClose: "20:00",
    weeklyHolidays: ["Sun"],
    timezone: "Asia/Kolkata",
  },
};

describe("Canteen Management (Module D)", () => {
  describe("isCanteenAdminApproved", () => {
    it("returns false for On Hold, Rejected, and Suspended canteens", () => {
      expect(isCanteenAdminApproved({ ...baseCanteen, operationalStatus: "Active" })).toBe(true);
      expect(isCanteenAdminApproved({ ...baseCanteen, operationalStatus: "On Hold" })).toBe(false);
      expect(isCanteenAdminApproved({ ...baseCanteen, operationalStatus: "Rejected" })).toBe(false);
      expect(isCanteenAdminApproved({ ...baseCanteen, operationalStatus: "Suspended" })).toBe(false);
    });
  });

  describe("isWithinOperatingHours (Boundary & Holiday Analysis)", () => {
    it("returns true at opening boundary 08:30 IST and false just before at 08:29 IST", () => {
      // Arrange: Monday 2026-12-07 08:30 IST = 03:00 UTC; 08:29 IST = 02:59 UTC
      const atOpen = new Date("2026-12-07T03:00:00.000Z");
      const beforeOpen = new Date("2026-12-07T02:59:00.000Z");

      // Act & Assert
      expect(isWithinOperatingHours(baseCanteen, atOpen)).toBe(true);
      expect(isWithinOperatingHours(baseCanteen, beforeOpen)).toBe(false);
    });

    it("returns true at closing boundary 20:00 IST and false just after at 20:01 IST", () => {
      // Arrange: Monday 2026-12-07 20:00 IST = 14:30 UTC; 20:01 IST = 14:31 UTC
      const atClose = new Date("2026-12-07T14:30:00.000Z");
      const afterClose = new Date("2026-12-07T14:31:00.000Z");

      // Act & Assert
      expect(isWithinOperatingHours(baseCanteen, atClose)).toBe(true);
      expect(isWithinOperatingHours(baseCanteen, afterClose)).toBe(false);
    });

    it("returns false on configured weekly holiday (Sunday)", () => {
      // Arrange: Sunday 2026-12-06 12:00 IST = 06:30 UTC
      const sundayNoon = new Date("2026-12-06T06:30:00.000Z");

      // Act & Assert
      expect(isWithinOperatingHours(baseCanteen, sundayNoon)).toBe(false);
    });
  });

  describe("getCanteenOrderingStatus", () => {
    it("ensures manual temporary closure overrides open operating hours", () => {
      // Arrange
      const closedCanteen: Canteen = {
        ...baseCanteen,
        isTemporarilyClosed: true,
        closureReason: "Kitchen maintenance",
      };
      const duringHours = new Date("2026-12-07T06:30:00.000Z"); // 12:00 IST

      // Act
      const status = getCanteenOrderingStatus(closedCanteen, duringHours);

      // Assert
      expect(status.visibleToStudents).toBe(true);
      expect(status.canOrder).toBe(false);
      expect(status.reason).toContain("Kitchen maintenance");
    });

    it("hides canteen from students when Campus Admin puts it On Hold", () => {
      // Arrange
      const heldCanteen: Canteen = { ...baseCanteen, operationalStatus: "On Hold" };

      // Act
      const status = getCanteenOrderingStatus(heldCanteen);

      // Assert
      expect(status.visibleToStudents).toBe(false);
      expect(status.canOrder).toBe(false);
    });
  });
});
