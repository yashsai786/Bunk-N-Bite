import { describe, it, expect, vi, beforeEach } from "vitest";

const getMock = vi.fn();
vi.mock("firebase/database", () => ({
  ref: vi.fn((_db, path) => ({ path })),
  get: (...args: any[]) => getMock(...args),
  set: vi.fn().mockResolvedValue(undefined),
  update: vi.fn().mockResolvedValue(undefined),
  remove: vi.fn().mockResolvedValue(undefined),
  push: vi.fn(() => ({ key: "new-key" })),
  onValue: vi.fn(),
}));
vi.mock("@/lib/firebase", () => ({ db: {}, auth: { currentUser: null } }));
vi.mock("@/features/universities/services/universityService", () => ({
  resolveCampusCode: vi.fn().mockResolvedValue(null),
}));

import { validateInvitation, redeemStudentCampusCode } from "@/features/students/services/studentService";

describe("Student Management & Invitations (Module E)", () => {
  beforeEach(() => {
    getMock.mockReset();
  });

  it("returns invalid when invitation does not exist", async () => {
    // Arrange
    getMock.mockResolvedValue({ exists: () => false });

    // Act
    const result = await validateInvitation("inv-missing");

    // Assert
    expect(result.valid).toBe(false);
  });

  it("rejects campus code redemption when campus code is invalid", async () => {
    // Act & Assert
    await expect(
      redeemStudentCampusCode("stu-1", "stu@dau.ac.in", "Student", "BAD999")
    ).rejects.toThrow(/Invalid/i);
  });
});
