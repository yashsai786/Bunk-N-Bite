import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

const loginMock = vi.fn();
const registerMock = vi.fn();
const onCloseMock = vi.fn();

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
  getFriendlyAuthErrorMessage: vi.fn((c: string) => c || "Auth error"),
}));

import { AuthModal } from "@/features/auth/components/AuthModal";

describe("AuthModal Component (Modules A & P)", () => {
  beforeEach(() => {
    loginMock.mockReset();
    registerMock.mockReset();
    onCloseMock.mockReset();
  });

  it("toggles password visibility, preserves entered password, and does not submit login or registration", () => {
    // Arrange
    render(<AuthModal isOpen={true} onClose={onCloseMock} />);
    const passwordInput = screen.getByLabelText(/password/i, { selector: "input" }) as HTMLInputElement;
    fireEvent.change(passwordInput, { target: { value: "Secret@123" } });

    expect(passwordInput.type).toBe("password");
    expect(passwordInput.value).toBe("Secret@123");

    // Act
    fireEvent.click(screen.getByRole("button", { name: /show password/i }));
    expect(passwordInput.type).toBe("text");
    expect(passwordInput.value).toBe("Secret@123");

    fireEvent.click(screen.getByRole("button", { name: /hide password/i }));
    expect(passwordInput.type).toBe("password");
    expect(passwordInput.value).toBe("Secret@123");

    // Assert
    expect(loginMock).not.toHaveBeenCalled();
    expect(registerMock).not.toHaveBeenCalled();
  });

  it("submits email and password to loginWithEmail", async () => {
    // Arrange
    loginMock.mockResolvedValue({ uid: "u-1", role: "student" });
    render(<AuthModal isOpen={true} onClose={onCloseMock} />);

    // Act
    fireEvent.change(screen.getByPlaceholderText("name@univ.edu.in"), {
      target: { value: "stu@dau.ac.in" },
    });
    fireEvent.change(screen.getByLabelText(/password/i, { selector: "input" }), {
      target: { value: "Secret@123" },
    });
    fireEvent.submit(screen.getByPlaceholderText("name@univ.edu.in").closest("form")!);

    // Assert
    await waitFor(() => {
      expect(loginMock).toHaveBeenCalledWith("stu@dau.ac.in", "Secret@123");
    });
  });

  it("switches to Campus Access Request mode when Request Campus Access is clicked", () => {
    // Arrange
    render(<AuthModal isOpen={true} onClose={onCloseMock} />);

    // Act
    fireEvent.click(screen.getByRole("button", { name: /Request Campus Access/i }));

    // Assert
    expect(screen.getByRole("heading", { name: /Request Campus Access/i })).toBeInTheDocument();
  });
});
