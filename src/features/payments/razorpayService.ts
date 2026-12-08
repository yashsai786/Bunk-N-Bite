export interface RazorpayCheckoutResult {
  razorpay_order_id: string;
  razorpay_payment_id: string;
}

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

export async function initiateRazorpayCheckout(params: {
  amountInr: number;
  customerUid?: string | undefined;
  universityId: string;
  canteenId: string;
  prefill?: {
    name?: string | undefined;
    email?: string | undefined;
    contact?: string | undefined;
  };
}): Promise<RazorpayCheckoutResult> {
  const loaded = await loadRazorpayScript();
  if (!loaded) {
    throw new Error("Could not load Razorpay Checkout. Please check your internet connection.");
  }

  const createRes = await fetch("/api/razorpay/create-order", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      amountInr: params.amountInr,
      customerUid: params.customerUid || "",
      universityId: params.universityId,
      canteenId: params.canteenId,
    }),
  });

  const orderData = await createRes.json();
  if (!createRes.ok || !orderData?.orderId) {
    throw new Error(orderData?.error || "Failed to initiate Razorpay payment.");
  }

  return new Promise((resolve, reject) => {
    const options = {
      key: orderData.keyId || "rzp_test_SaESeZ2yq0rqPc",
      amount: orderData.amount,
      currency: orderData.currency || "INR",
      name: "Bunk N Bite",
      description: "Order Payment",
      order_id: orderData.orderId,
      prefill: {
        name: params.prefill?.name || "",
        email: params.prefill?.email || "",
        contact: params.prefill?.contact || "",
      },
      theme: {
        color: "#6366f1",
      },
      handler: async (response: any) => {
        try {
          const verifyRes = await fetch("/api/razorpay/verify-payment", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            }),
          });
          const verifyData = await verifyRes.json();
          if (!verifyRes.ok || !verifyData?.verified) {
            reject(new Error(verifyData?.error || "Payment verification failed."));
            return;
          }
          resolve({
            razorpay_order_id: response.razorpay_order_id,
            razorpay_payment_id: response.razorpay_payment_id,
          });
        } catch (err: any) {
          reject(new Error(err?.message || "Payment verification failed."));
        }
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
