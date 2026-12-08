/**
 * Client-side Razorpay Standard Checkout integration (Test Mode).
 * Loads the Razorpay Checkout SDK dynamically and returns the payment ID
 * from the checkout callback. Note: client-side callbacks are unverified
 * without a backend signature-verification endpoint.
 */
export interface RazorpayCheckoutResult {
  razorpay_payment_id: string;
}

/**
 * Dynamically injects the official Razorpay Checkout script if not already loaded.
 * @returns Promise resolving to true when the SDK is ready, or false on load error.
 */
function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === "undefined") {
      resolve(false);
      return;
    }
    if ((window as any).Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

/**
 * Opens Razorpay Standard Checkout for an INR amount using VITE_RAZORPAY_KEY_ID.
 * Converts INR to integer paise (amountInr * 100) as required by Razorpay.
 * @throws Error if VITE_RAZORPAY_KEY_ID is missing, SDK fails to load, or payment fails/cancels.
 */
export async function initiateRazorpayCheckout(params: {
  amountInr: number;
  prefill?: {
    name?: string | undefined;
    email?: string | undefined;
    contact?: string | undefined;
  };
}): Promise<RazorpayCheckoutResult> {
  // Public Razorpay Test Mode Key ID read from Vite env (never hardcode secrets)
  const key = import.meta.env["VITE_RAZORPAY_KEY_ID"];
  if (!key) {
    throw new Error("Razorpay Test Key ID (VITE_RAZORPAY_KEY_ID) is not configured.");
  }

  // Ensure checkout.js is loaded before constructing window.Razorpay
  const loaded = await loadRazorpayScript();
  if (!loaded) {
    throw new Error("Could not load Razorpay Checkout. Please check your internet connection.");
  }

  return new Promise((resolve, reject) => {
    const options = {
      key,
      amount: Math.round(params.amountInr * 100),
      currency: "INR",
      name: "Bunk N Bite",
      description: "Order Payment",
      handler: function (response: any) {
        console.log("Payment ID:", response.razorpay_payment_id);
        resolve({
          razorpay_payment_id: response.razorpay_payment_id,
        });
      },
      prefill: {
        name: params.prefill?.name || "",
        email: params.prefill?.email || "",
        contact: params.prefill?.contact || "",
      },
      theme: {
        color: "#6366f1",
      },
      modal: {
        ondismiss: () => {
          reject(new Error("Payment cancelled."));
        },
      },
    };

    const rzp = new (window as any).Razorpay(options);
    rzp.on("payment.failed", (resp: any) => {
      reject(new Error(resp?.error?.description || "Payment failed."));
    });
    rzp.open();
  });
}
