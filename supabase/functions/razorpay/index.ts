// =====================================================================
//  BROMEE — Razorpay payments (Supabase Edge Function)
//  Name the function "razorpay" in Supabase → Edge Functions → Deploy new function,
//  paste this file, then add these secrets (Edge Functions → Secrets):
//    RAZORPAY_KEY_ID       rzp_test_xxx   (from Razorpay Dashboard → API Keys)
//    RAZORPAY_KEY_SECRET   xxxxxxxx
//  SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided automatically.
//
//  The website calls it twice:
//    1) { action: "create_order", booking_id }        → returns order to open Razorpay checkout
//    2) { action: "verify", razorpay_order_id, razorpay_payment_id, razorpay_signature }
//       → checks the signature and marks the payment paid (booking becomes "confirmed")
// =====================================================================
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const KEY_ID = Deno.env.get("RAZORPAY_KEY_ID") ?? "";
const KEY_SECRET = Deno.env.get("RAZORPAY_KEY_SECRET") ?? "";
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

async function hmacHex(secret: string, msg: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(msg));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (!KEY_ID || !KEY_SECRET) return json({ error: "Payments not set up yet (missing Razorpay keys)" }, 503);

  // Who is calling? (must be logged in)
  const token = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
  const { data: { user } } = await admin.auth.getUser(token);
  if (!user) return json({ error: "Please log in" }, 401);

  const body = await req.json().catch(() => ({}));

  if (body.action === "create_order") {
    const { data: booking } = await admin.from("bookings")
      .select("id, user_id, booking_no, booking_fee, status").eq("id", body.booking_id).single();
    if (!booking || booking.user_id !== user.id) return json({ error: "Booking not found" }, 404);
    if (booking.status !== "pending_payment") return json({ error: "Already paid" }, 400);

    const res = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Basic " + btoa(`${KEY_ID}:${KEY_SECRET}`) },
      body: JSON.stringify({ amount: booking.booking_fee * 100, currency: "INR", receipt: booking.booking_no }),
    });
    const order = await res.json();
    if (!res.ok) return json({ error: order?.error?.description ?? "Razorpay error" }, 502);

    await admin.from("payments").insert({
      booking_id: booking.id, user_id: user.id, amount: booking.booking_fee, razorpay_order_id: order.id,
    });
    return json({ key_id: KEY_ID, order_id: order.id, amount: order.amount, currency: "INR",
                  booking_no: booking.booking_no });
  }

  if (body.action === "verify") {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = body;
    const expected = await hmacHex(KEY_SECRET, `${razorpay_order_id}|${razorpay_payment_id}`);
    const ok = expected === razorpay_signature;

    const { data: pay } = await admin.from("payments")
      .update({ status: ok ? "paid" : "failed", razorpay_payment_id, razorpay_signature })
      .eq("razorpay_order_id", razorpay_order_id).eq("user_id", user.id)
      .select("booking_id").single();
    if (!pay) return json({ error: "Payment not found" }, 404);
    return ok ? json({ success: true, booking_id: pay.booking_id }) : json({ error: "Payment check failed" }, 400);
  }

  return json({ error: "Unknown action" }, 400);
});
