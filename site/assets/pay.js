// Razorpay payment (used by booking page and My bookings)
{
const { sb, $, msg } = window.B;
async function pay(booking, contact, opts = {}) {
  const m = opts.msgEl || $("#bk-msg");
  msg(m, "Opening payment…");
  const { data, error } = await sb.functions.invoke("razorpay", { body: { action: "create_order", booking_id: booking.id } });
  if (error) {
    let reason = "";
    try { reason = (await error.context.json()).error || ""; } catch (e) {}
    if (/not set up/i.test(reason)) {
      msg(m, `Booking ${booking.booking_no} is saved. Online payment isn't switched on yet, so our team will call you to confirm.`, "ok");
    } else {
      msg(m, `Booking ${booking.booking_no} is saved, but payment couldn't start. You can pay from My bookings.`, "err");
    }
    if (!opts.stay) setTimeout(() => location.href = "bookings.html", 3500);
    return;
  }
  await loadRazorpay();
  const rz = new window.Razorpay({
    key: data.key_id, order_id: data.order_id, amount: data.amount, currency: "INR",
    name: "Bromee", description: "Booking " + data.booking_no,
    prefill: { name: contact.name, contact: contact.phone, email: contact.email || "" },
    theme: { color: "#7a1f4b" },
    handler: async resp => {
      msg(m, "Confirming payment…");
      const v = await sb.functions.invoke("razorpay", { body: { action: "verify", ...resp } });
      if (v.error) { msg(m, "We couldn't confirm the payment. If money was taken, contact us with booking " + data.booking_no, "err"); return; }
      location.href = "bookings.html?paid=" + encodeURIComponent(data.booking_no);
    },
    modal: { ondismiss: () => msg(m, `Payment not finished. Booking ${data.booking_no} is saved; you can pay any time from My bookings.`, "err") }
  });
  rz.open();
}

function loadRazorpay() {
  return window.Razorpay ? Promise.resolve() : new Promise((ok, bad) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js"; s.onload = ok; s.onerror = bad;
    document.head.appendChild(s);
  });
}

window.B.pay = pay;
}
