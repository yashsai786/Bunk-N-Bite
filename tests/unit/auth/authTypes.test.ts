import { describe, it, expectTypeOf } from "vitest";
import type {
  UserProfile,
  InstituteMembership,
  UniversityStudentMember,
  PendingInvitation,
} from "@/features/auth/types";

describe("Auth Domain Types (src/features/auth/types.ts)", () => {
  it("enforces UserProfile and InstituteMembership contracts", () => {
    expectTypeOf<UserProfile["role"]>().toEqualTypeOf<
      "owner" | "university" | "canteen" | "student" | "visitor"
    >();
    expectTypeOf<InstituteMembership["status"]>().toEqualTypeOf<"active" | "suspended">();
    expectTypeOf<UniversityStudentMember["isInvitation"]>().toEqualTypeOf<boolean>();
    expectTypeOf<PendingInvitation["status"]>().toEqualTypeOf<"pending" | "accepted" | "expired">();
  });
});
