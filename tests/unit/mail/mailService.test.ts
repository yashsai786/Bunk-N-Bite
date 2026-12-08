import { describe, it, expect, vi, beforeEach } from "vitest";

const setMock = vi.fn().mockResolvedValue(undefined);
const updateMock = vi.fn().mockResolvedValue(undefined);
const sendPasswordlessMock = vi.fn().mockResolvedValue(undefined);

vi.mock("firebase/database", () => ({
  ref: vi.fn((_db, path) => ({ path })),
  push: vi.fn(() => ({ key: "mail-1" })),
  set: (...args: any[]) => setMock(...args),
  update: (...args: any[]) => updateMock(...args),
}));
vi.mock("@/lib/firebase", () => ({ db: {}, auth: {} }));
vi.mock("@/features/auth/services/authService", () => ({
  sendPasswordlessSignInLink: (...args: any[]) => sendPasswordlessMock(...args),
}));

import {
  queueWelcomeExistingEmail,
  queueInviteNewEmail,
} from "@/features/mail/services/mailService";

describe("Email Services (Module N)", () => {
  beforeEach(() => {
    setMock.mockClear();
    updateMock.mockClear();
    sendPasswordlessMock.mockClear();
  });

  it("queues a welcome email for an existing student in mailQueue and dispatches via API", async () => {
    // Arrange
    const fetchStub = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: true }),
    });
    vi.stubGlobal("fetch", fetchStub);

    // Act
    const task = await queueWelcomeExistingEmail({
      name: "Aarav",
      email: "  AARAV@example.com ",
      universityName: "DAU",
    });

    // Assert
    expect(task.to).toBe("aarav@example.com");
    expect(task.status).toBe("sent");
    expect(setMock).toHaveBeenCalledWith(
      { key: "mail-1" },
      expect.objectContaining({ to: "aarav@example.com" })
    );
    expect(fetchStub).toHaveBeenCalledWith(
      "/api/send-email",
      expect.objectContaining({ method: "POST" })
    );
  });

  it("queues an invitation email, invokes sendPasswordlessSignInLink, and handles failed dispatch", async () => {
    // Arrange
    const fetchStub = vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
      json: async () => ({ error: "SMTP unavailable" }),
    });
    vi.stubGlobal("fetch", fetchStub);

    // Act
    const task = await queueInviteNewEmail({
      name: "Diya",
      email: "diya@example.com",
      universityName: "DAU",
      inviteToken: "inv-123",
    });

    // Assert
    expect(sendPasswordlessMock).toHaveBeenCalledWith("diya@example.com", undefined);
    expect(task.to).toBe("diya@example.com");
    expect(updateMock).toHaveBeenCalledWith(
      { path: "mailQueue/mail-1" },
      expect.objectContaining({ status: "failed" })
    );
  });
});
