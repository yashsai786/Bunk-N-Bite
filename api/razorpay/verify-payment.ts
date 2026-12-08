import crypto from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";

function readJsonBody(req: IncomingMessage): Promise<any> {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (chunk) => {
      data += chunk;
    });
    req.on("end", () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on("error", reject);
  });
}

export default async function handler(req: IncomingMessage & { body?: any }, res: ServerResponse) {
  if (req.method !== "POST") {
    res.statusCode = 405;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ error: "Method not allowed" }));
    return;
  }

  const keyId = process.env.RAZORPAY_KEY_ID || "rzp_test_SaESeZ2yq0rqPc";
  const keySecret = process.env.RAZORPAY_KEY_SECRET;

  if (!keySecret) {
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ error: "Razorpay server configuration (RAZORPAY_KEY_SECRET) is missing." }));
    return;
  }

  try {
    const body = req.body ?? (await readJsonBody(req));
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = body;

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      res.statusCode = 400;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ error: "Missing Razorpay payment verification parameters." }));
      return;
    }

    const expectedSig = crypto
      .createHmac("sha256", keySecret)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest("hex");

    const sigValid =
      expectedSig.length === razorpay_signature.length &&
      crypto.timingSafeEqual(Buffer.from(expectedSig), Buffer.from(razorpay_signature));

    if (!sigValid) {
      res.statusCode = 400;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ verified: false, error: "Invalid payment signature." }));
      return;
    }

    const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
    const payRes = await fetch(`https://api.razorpay.com/v1/payments/${razorpay_payment_id}`, {
      headers: { Authorization: `Basic ${authHeader}` },
    });
    const payment = await payRes.json();

    if (!payRes.ok || payment.order_id !== razorpay_order_id || payment.currency !== "INR") {
      res.statusCode = 400;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ verified: false, error: "Payment details mismatch." }));
      return;
    }

    if (payment.status !== "captured") {
      res.statusCode = 202;
      res.setHeader("Content-Type", "application/json");
      res.end(
        JSON.stringify({
          verified: false,
          status: payment.status,
          error: `Payment is currently ${payment.status}.`,
        })
      );
      return;
    }

    res.statusCode = 200;
    res.setHeader("Content-Type", "application/json");
    res.end(
      JSON.stringify({
        verified: true,
        status: payment.status,
        amount: payment.amount,
        currency: payment.currency,
        razorpay_order_id,
        razorpay_payment_id,
      })
    );
  } catch (err: any) {
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ error: err?.message || "Verification failed." }));
  }
}
