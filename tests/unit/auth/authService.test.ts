import { describe, it, expect, vi, beforeEach } from "vitest";

const signInWithEmailMock = vi.fn();
const createUserWithEmailMock = vi.fn();
const signInWithPopupMock = vi.fn();
const sendPasswordResetMock = vi.fn();
const signOutMock = vi.fn();
const getMock = vi.fn();
const setMock = vi.fn();

vi.mock("firebase/auth", () => ({
  signInWithEmailAndPassword: (...args: any[]) => signInWithEmailMock(...args),
  createUserWithEmailAndPassword: (...args: any[]) => createUserWithEmailMock(...args),
  signInWithPopup: (...args: any[]) => signInWithPopupMock(...args),
  sendPasswordResetEmail: (...args: any[]) => sendPasswordResetMock(...args),
  signOut: (...args: any[]) => signOutMock(...args),
  sendSignInLinkToEmail: vi.fn(),
  isSignInWithEmailLink: vi.fn(() => false),
  signInWithEmailLink: vi.fn(),
  updateProfile: vi.fn(),
  updatePassword: vi.fn(),
}));

vi.mock("firebase/database", () => ({
  ref: vi.fn((_db, path) => ({ path })),
  get: (...args: any[]) => getMock(...args),
  set: (...args: any[]) => setMock(...args),
  update: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/firebase", () => ({
  auth: { currentUser: null },
  db: {},
  googleProvider: {},
}));

import {
  cleanForFirebase,
  encodeEmailKey,
  getFriendlyAuthErrorMessage,
  loginWithEmail,
  registerStudentWithEmail,
  loginWithGoogle,
  requestPasswordReset,
  logoutUser,
} from "@/features/auth/services/authService";

describe("Authentication & Utilities (Module A)", () => {
  beforeEach(() => {
    signInWithEmailMock.mockReset();
    createUserWithEmailMock.mockReset();
    signInWithPopupMock.mockReset();
    sendPasswordResetMock.mockReset();
    signOutMock.mockReset();
    getMock.mockReset();
    setMock.mockReset();
  });

  describe("encodeEmailKey", () => {
    it("normalizes uppercase and whitespace and replaces Firebase-disallowed characters", () => {
      const rawEmail = "  Student.Name+test@DAU.ac.in  ";
      expect(encodeEmailKey(rawEmail)).toBe("student_name+test@dau_ac_in");
    });

    it("replaces slashes and brackets with underscores", () => {
      const raw = "a/b[c]$d#e.f@test.com";
      expect(encodeEmailKey(raw)).toBe("a_b_c__d_e_f@test_com");
    });
  });

  describe("cleanForFirebase", () => {
    it("removes undefined properties recursively while preserving defined values", () => {
      const input = {
        name: "Yash",
        optionalField: undefined,
        nested: { keep: 42, drop: undefined },
      };
      const cleaned = cleanForFirebase(input) as Record<string, any>;
      expect(cleaned).toEqual({ name: "Yash", nested: { keep: 42 } });
      expect("optionalField" in cleaned).toBe(false);
    });
  });

  describe("getFriendlyAuthErrorMessage", () => {
    it.each([
      ["auth/invalid-credential", "Invalid email or password. Please verify your credentials."],
      ["auth/user-not-found", "Invalid email or password. Please verify your credentials."],
      ["auth/email-already-in-use", "An account with this email already exists. Try signing in instead."],
      ["auth/weak-password", "Password should be at least 6 characters."],
      ["auth/unknown-error", "Authentication failed. Please try again."],
    ])("maps %s to a user-friendly message", (code, expected) => {
      expect(getFriendlyAuthErrorMessage(code)).toBe(expected);
    });
  });

  describe("loginWithEmail, registerStudentWithEmail, loginWithGoogle, requestPasswordReset & logoutUser", () => {
    it("signs in with email and returns resolved user profile", async () => {
      // Arrange
      const fakeUser = { uid: "u-1", email: "stu@dau.ac.in", displayName: "Stu" };
      signInWithEmailMock.mockResolvedValue({ user: fakeUser });
      getMock.mockResolvedValue({
        exists: () => true,
        val: () => ({ uid: "u-1", email: "stu@dau.ac.in", role: "student", status: "active" }),
      });

      // Act
      const profile = await loginWithEmail("  stu@dau.ac.in ", "secret123");

      // Assert
      expect(signInWithEmailMock).toHaveBeenCalledWith(expect.anything(), "stu@dau.ac.in", "secret123");
      expect(profile.role).toBe("student");
    });

    it("registers a new student account and creates profile", async () => {
      // Arrange
      const fakeUser = { uid: "u-2", email: "new@dau.ac.in", displayName: null };
      createUserWithEmailMock.mockResolvedValue({ user: fakeUser });
      getMock.mockResolvedValue({ exists: () => false });
      setMock.mockResolvedValue(undefined);

      // Act
      const profile = await registerStudentWithEmail("new@dau.ac.in", "secret123", "New Student");

      // Assert
      expect(createUserWithEmailMock).toHaveBeenCalledWith(expect.anything(), "new@dau.ac.in", "secret123");
      expect(profile.role).toBe("student");
    });

    it("signs in with Google popup and resolves profile", async () => {
      // Arrange
      const fakeUser = { uid: "u-3", email: "g@dau.ac.in", displayName: "Google User" };
      signInWithPopupMock.mockResolvedValue({ user: fakeUser });
      getMock.mockResolvedValue({
        exists: () => true,
        val: () => ({ uid: "u-3", email: "g@dau.ac.in", role: "student", status: "active" }),
      });

      // Act
      const profile = await loginWithGoogle();

      // Assert
      expect(signInWithPopupMock).toHaveBeenCalledTimes(1);
      expect(profile.uid).toBe("u-3");
    });

    it("sends password reset email and logs out user", async () => {
      // Arrange
      sendPasswordResetMock.mockResolvedValue(undefined);
      signOutMock.mockResolvedValue(undefined);

      // Act
      await requestPasswordReset("  stu@dau.ac.in ");
      await logoutUser();

      // Assert
      expect(sendPasswordResetMock).toHaveBeenCalledWith(expect.anything(), "stu@dau.ac.in");
      expect(signOutMock).toHaveBeenCalledTimes(1);
    });
  });

  describe("passwordless sign-in and profile management", () => {
    it("sendPasswordlessSignInLink sends link with universityId and stores email in localStorage", async () => {
      // Arrange
      const authService = await import("@/features/auth/services/authService");
      const { sendSignInLinkToEmail } = await import("firebase/auth");
      vi.mocked(sendSignInLinkToEmail).mockResolvedValueOnce(undefined);
      window.localStorage.clear();

      // Act
      await authService.sendPasswordlessSignInLink("  STU@DAU.AC.IN ", "univ-1");

      // Assert
      expect(sendSignInLinkToEmail).toHaveBeenCalledWith(
        expect.anything(),
        "stu@dau.ac.in",
        expect.objectContaining({
          handleCodeInApp: true,
          url: expect.stringContaining("univId=univ-1"),
        })
      );
      expect(window.localStorage.getItem("emailForSignIn")).toBe("stu@dau.ac.in");
      expect(window.localStorage.getItem("emailLinkUniversityId")).toBe("univ-1");
    });

    it("isPasswordlessEmailLink delegates to Firebase isSignInWithEmailLink", async () => {
      // Arrange
      const authService = await import("@/features/auth/services/authService");
      const { isSignInWithEmailLink } = await import("firebase/auth");
      vi.mocked(isSignInWithEmailLink).mockReturnValueOnce(true);

      // Act
      const result = authService.isPasswordlessEmailLink("https://bunknbite.web.app/?emailLink=true");

      // Assert
      expect(result).toBe(true);
      expect(isSignInWithEmailLink).toHaveBeenCalledWith(
        expect.anything(),
        "https://bunknbite.web.app/?emailLink=true"
      );
    });

    it("completePasswordlessSignIn signs in, clears localStorage, and returns profile", async () => {
      // Arrange
      const authService = await import("@/features/auth/services/authService");
      const { signInWithEmailLink } = await import("firebase/auth");
      vi.mocked(signInWithEmailLink).mockResolvedValueOnce({
        user: { uid: "u-pwless", email: "stu@dau.ac.in" },
      } as never);
      window.localStorage.setItem("emailForSignIn", "stu@dau.ac.in");
      getMock.mockResolvedValue({ exists: () => false, val: () => null });
      setMock.mockResolvedValue(undefined);

      // Act
      const profile = await authService.completePasswordlessSignIn(
        "STU@DAU.AC.IN",
        "https://bunknbite.web.app/?emailLink=true"
      );

      // Assert
      expect(signInWithEmailLink).toHaveBeenCalledWith(
        expect.anything(),
        "stu@dau.ac.in",
        "https://bunknbite.web.app/?emailLink=true"
      );
      expect(window.localStorage.getItem("emailForSignIn")).toBeNull();
      expect(profile.uid).toBe("u-pwless");
      expect(profile.role).toBe("student");
    });

    it("updateUserProfileDetails writes partial updates with updatedAt to users/{uid}", async () => {
      // Arrange
      const authService = await import("@/features/auth/services/authService");
      const { update } = await import("firebase/database");
      vi.mocked(update).mockResolvedValueOnce(undefined);

      // Act
      await authService.updateUserProfileDetails("u-123", { displayName: "Yash" });

      // Assert
      expect(update).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          displayName: "Yash",
          updatedAt: expect.any(Number),
        })
      );
    });

    it("setOptionalAccountPassword throws when no user is authenticated", async () => {
      // Arrange
      const authService = await import("@/features/auth/services/authService");
      const { auth } = await import("@/lib/firebase");
      (auth as { currentUser: unknown }).currentUser = null;

      // Act & Assert
      await expect(authService.setOptionalAccountPassword("newpass123")).rejects.toThrow(
        "No authenticated user."
      );
    });

    it("setOptionalAccountPassword updates password when user is authenticated", async () => {
      // Arrange
      const authService = await import("@/features/auth/services/authService");
      const { auth } = await import("@/lib/firebase");
      const { updatePassword } = await import("firebase/auth");
      const mockUser = { uid: "u-auth" };
      (auth as { currentUser: unknown }).currentUser = mockUser;
      vi.mocked(updatePassword).mockResolvedValueOnce(undefined);

      // Act
      await authService.setOptionalAccountPassword("newpass123");

      // Assert
      expect(updatePassword).toHaveBeenCalledWith(mockUser, "newpass123");
      (auth as { currentUser: unknown }).currentUser = null;
    });
  });
});
