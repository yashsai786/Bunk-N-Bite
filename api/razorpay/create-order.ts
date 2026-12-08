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
    const amountInr = Number(body.amountInr);
    if (!Number.isFinite(amountInr) || amountInr <= 0) {
      res.statusCode = 400;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ error: "Invalid payable amount." }));
      return;
    }

    const amountPaise = Math.round(amountInr * 100);
    const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString("base64");

    const rzpRes = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: `Basic ${authHeader}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: "INR",
        receipt: `bnb_${Date.now()}`,
        notes: {
          customerUid: String(body.customerUid || ""),
          universityId: String(body.universityId || ""),
          canteenId: String(body.canteenId || ""),
        },
      }),
    });

    const rzpData = await rzpRes.json();
    if (!rzpRes.ok) {
      res.statusCode = rzpRes.status;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ error: rzpData?.error?.description || "Failed to create Razorpay order." }));
      return;
    }

    res.statusCode = 200;
    res.setHeader("Content-Type", "application/json");
    res.end(
      JSON.stringify({
        orderId: rzpData.id,
        amount: rzpData.amount,
        currency: rzpData.currency,
        keyId,
      })
    );
  } catch (err: any) {
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ error: err?.message || "Internal server error" }));
  }
}
