import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";

const loginMock = vi.fn();
const registerMock = vi.fn();

vi.mock("@/features/bunk/state", () => ({
  useBunk: () => ({
    currentUser: null,
    role: "visitor",
    logout: vi.fn(),
  }),
}));

vi.mock("@/features/auth/services/authService", () => ({
  loginWithEmail: (...args: any[]) => loginMock(...args),
  registerStudentWithEmail: (...args: any[]) => registerMock(...args),
  loginWithGoogle: vi.fn(),
  sendPasswordlessSignInLink: vi.fn(),
  requestPasswordReset: vi.fn(),
}));

import { AuthModal } from "@/features/auth/components/AuthModal";

describe("AuthModal Component (Modules A & P)", () => {
  it("toggles password visibility, preserves entered password, and does not submit login or registration", () => {
    // Arrange
    render(<AuthModal isOpen={true} onClose={vi.fn()} />);
    const passwordInput = screen.getByLabelText(/password/i, { selector: "input" }) as HTMLInputElement;
    fireEvent.change(passwordInput, { target: { value: "Secret@123" } });

    // Assert initial hidden state
    expect(passwordInput.type).toBe("password");
    expect(passwordInput.value).toBe("Secret@123");

    // Act: Show password
    fireEvent.click(screen.getByRole("button", { name: /show password/i }));
    expect(passwordInput.type).toBe("text");
    expect(passwordInput.value).toBe("Secret@123");

    // Act: Hide password
    fireEvent.click(screen.getByRole("button", { name: /hide password/i }));
    expect(passwordInput.type).toBe("password");
    expect(passwordInput.value).toBe("Secret@123");

    // Assert: no form submission occurred
    expect(loginMock).not.toHaveBeenCalled();
    expect(registerMock).not.toHaveBeenCalled();
  });
});
