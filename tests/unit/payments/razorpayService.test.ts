import { describe, it, expect, vi, afterEach } from "vitest";
import { initiateRazorpayCheckout } from "@/features/payments/razorpayService";

describe("Razorpay Checkout Integration (Module L)", () => {
  afterEach(() => {
    delete (window as any).Razorpay;
    vi.unstubAllEnvs();
  });

  it("throws a configuration error when VITE_RAZORPAY_KEY_ID is missing", async () => {
    // Arrange
    vi.stubEnv("VITE_RAZORPAY_KEY_ID", "");

    // Act & Assert
    await expect(initiateRazorpayCheckout({ amountInr: 100 })).rejects.toThrow(
      /VITE_RAZORPAY_KEY_ID/i
    );
  });

  it("converts INR to integer paise and resolves with razorpay_payment_id on success", async () => {
    // Arrange
    vi.stubEnv("VITE_RAZORPAY_KEY_ID", "rzp_test_synthetic_123");
    let capturedOptions: any = null;
    (window as any).Razorpay = class MockRazorpay {
      constructor(opts: any) {
        capturedOptions = opts;
      }
      on() {}
      open() {
        capturedOptions.handler({ razorpay_payment_id: "pay_test_12345" });
      }
    };

    // Act
    const result = await initiateRazorpayCheckout({
      amountInr: 147,
      prefill: { name: "Test User", email: "test@example.com" },
    });

    // Assert
    expect(capturedOptions.amount).toBe(14700);
    expect(capturedOptions.currency).toBe("INR");
    expect(result.razorpay_payment_id).toBe("pay_test_12345");
  });

  it("rejects with cancellation error when the user dismisses Razorpay Checkout", async () => {
    // Arrange
    vi.stubEnv("VITE_RAZORPAY_KEY_ID", "rzp_test_synthetic_123");
    let capturedOptions: any = null;
    (window as any).Razorpay = class MockRazorpay {
      constructor(opts: any) {
        capturedOptions = opts;
      }
      on() {}
      open() {
        capturedOptions.modal.ondismiss();
      }
    };

    // Act & Assert
    await expect(initiateRazorpayCheckout({ amountInr: 50 })).rejects.toThrow("Payment cancelled.");
  });
});
