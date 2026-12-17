// My bookings: status timeline, pay, cancel, replacement, review, profile
{
const { sb, $, $$, esc, inr, shiftLabel, statusLabel, fmtDate, msg, requireLogin, profile } = window.B;
const box = $("#my-bookings");
let sess, rows = [];

const STEPS = [
  ["pending_payment", "Booked"], ["confirmed", "Paid"], ["worker_assigned", "Helper assigned"],
  ["active", "Service started"], ["completed", "Completed"]
];

function timeline(b) {
  if (b.status === "cancelled") return `<p class="pill bad">Cancelled${b.cancel_reason ? ": " + esc(b.cancel_reason) : ""}</p>`;
  const reached = new Set((b.booking_events || []).map(e => e.status)); reached.add(b.status);
  const order = STEPS.map(s => s[0]);
  const curIdx = Math.max(order.indexOf(b.status === "replacement_requested" ? "worker_assigned" : b.status), 0);
  return `<ol class="tl">${STEPS.map(([k, label], i) => {
    const ev = (b.booking_events || []).filter(e => e.status === k).pop();
    return `<li class="${i <= curIdx ? "done" : ""}${i === curIdx ? " cur" : ""}"><b>${esc(label)}</b>${ev ? `<span class="small muted">${fmtDate(ev.created_at)}</span>` : ""}</li>`;
  }).join("")}</ol>${b.status === "replacement_requested" ? '<p class="pill warn">Replacement requested: we\'ll share new profiles soon.</p>' : ""}`;
}

function card(b) {
  const canCancel = !["cancelled", "completed"].includes(b.status);
  const canReplace = ["worker_assigned", "active"].includes(b.status);
  const hasReview = Array.isArray(b.reviews) ? b.reviews.length > 0 : !!b.reviews;
  const canReview = ["active", "completed"].includes(b.status) && !hasReview;
  return `<article class="card bk" data-id="${esc(b.id)}">
    <div class="bk-top"><div><h3>${esc(b.services?.name)} · ${esc(shiftLabel[b.plans?.shift] || "")}</h3>
      <p class="muted small">${esc(b.booking_no)} · ${esc(b.cities?.name)} · starts ${fmtDate(b.start_date)}${b.preferred_time ? " · " + esc(b.preferred_time) : ""}</p></div>
      <span class="pill">${esc(statusLabel[b.status] || b.status)}</span></div>
    ${timeline(b)}
    ${b.workers ? `<div class="helper"><b>Your helper:</b> ${esc(b.workers.full_name)} · <a href="tel:${esc(b.workers.phone)}">${esc(b.workers.phone)}</a></div>` : ""}
    <p class="small muted">Booking fee ${inr(b.booking_fee)}${b.plans?.monthly_fee ? ` · service fee ${inr(b.plans.monthly_fee)}/month` : ""}</p>
    <div class="acts">
      ${b.status === "pending_payment" ? `<button class="btn" data-act="pay">Pay ${inr(b.booking_fee)}</button>` : ""}
      ${canReplace ? `<button class="btn alt" data-act="replace">Request replacement</button>` : ""}
      ${canReview ? `<button class="btn alt" data-act="review">Rate your helper</button>` : ""}
      ${canCancel ? `<button class="btn alt" data-act="cancel">Cancel booking</button>` : ""}
    </div>
    <div class="inline" hidden></div>
    <p class="formmsg" role="status"></p>
  </article>`;
}

async function load() {
  const { data, error } = await sb.from("bookings")
    .select("id,booking_no,status,start_date,preferred_time,booking_fee,cancel_reason,created_at,services(name),cities(name),plans(shift,monthly_fee),workers(full_name,phone),booking_events(status,created_at),reviews(id)")
    .order("created_at", { ascending: false });
  if (error) { box.innerHTML = `<p class="formmsg err">Couldn't load bookings: ${esc(error.message)}</p>`; return; }
  rows = data;
  box.innerHTML = rows.length ? rows.map(card).join("") :
    `<div class="card"><h3>No bookings yet</h3><p>Find the right helper for your home in a few taps.</p><a class="btn" href="index.html#services">Browse services</a></div>`;
}

function inlineForm(el, html, onSubmit) {
  const slot = $(".inline", el); slot.hidden = false; slot.innerHTML = html;
  $("[data-close]", slot).onclick = () => { slot.hidden = true; slot.innerHTML = ""; };
  $("form", slot).onsubmit = async e => { e.preventDefault(); await onSubmit(slot, $(".formmsg", el)); };
}

async function act(el, what) {
  const b = rows.find(r => r.id === el.dataset.id); const m = $(".formmsg", el);
  if (what === "pay") {
    const prof = await profile();
    return window.B.pay(b, { name: prof?.full_name || "", phone: prof?.phone || "", email: sess.user.email }, { msgEl: m, stay: true });
  }
  if (what === "cancel") return inlineForm(el, `<form><label><span>Why are you cancelling? (optional)</span><input name="r" id="cr-${b.id}"></label>
      <button class="btn" type="submit">Yes, cancel booking</button> <button class="btn alt" type="button" data-close>Keep booking</button></form>`,
    async (slot) => {
      const { error } = await sb.from("bookings").update({ status: "cancelled", cancel_reason: $("input", slot).value.trim() || null }).eq("id", b.id);
      if (error) return msg(m, error.message, "err"); load();
    });
  if (what === "replace") return inlineForm(el, `<form><label><span>What went wrong? This helps us find a better match.</span><textarea name="r" id="rr-${b.id}"></textarea></label>
      <button class="btn" type="submit">Request replacement</button> <button class="btn alt" type="button" data-close>Close</button></form>`,
    async (slot) => {
      const { error } = await sb.from("bookings").update({ status: "replacement_requested", cancel_reason: $("textarea", slot).value.trim() || null }).eq("id", b.id);
      if (error) return msg(m, error.message, "err"); load();
    });
  if (what === "review") return inlineForm(el, `<form><fieldset class="stars"><legend>Your rating</legend>
      ${[5, 4, 3, 2, 1].map(n => `<input type="radio" name="rating" value="${n}" id="st-${b.id}-${n}"><label for="st-${b.id}-${n}" title="${n} stars">★</label>`).join("")}</fieldset>
      <label><span>Comment (optional)</span><textarea name="c" id="rc-${b.id}"></textarea></label>
      <button class="btn" type="submit">Submit review</button> <button class="btn alt" type="button" data-close>Close</button></form>`,
    async (slot) => {
      const r = Number($("input[name=rating]:checked", slot)?.value);
      if (!r) return msg(m, "Please pick a star rating.", "err");
      const { error } = await sb.from("reviews").insert({ booking_id: b.id, user_id: sess.user.id, rating: r, comment: $("textarea", slot).value.trim() || null });
      if (error) return msg(m, error.message, "err");
      msg(m, "Thanks for your review!", "ok"); setTimeout(load, 1200);
    });
}

async function initProfile() {
  const p = await profile();
  $("#pf-name").value = p?.full_name || ""; $("#pf-phone").value = p?.phone || ""; $("#pf-email").textContent = sess.user.email || "";
  $("#profile-form").onsubmit = async e => {
    e.preventDefault();
    const m = $("#pf-msg"), phone = $("#pf-phone").value.replace(/\D/g, "");
    const { error } = await sb.from("profiles").update({ full_name: $("#pf-name").value.trim(), phone: phone || null }).eq("id", sess.user.id);
    msg(m, error ? error.message : "Saved.", error ? "err" : "ok");
  };
}

async function init() {
  if (!sb) return window.B.offline(box);
  sess = await requireLogin(); if (!sess) return;
  const paid = new URLSearchParams(location.search).get("paid");
  if (paid) { const n = $("#paid-note"); n.hidden = false; n.textContent = `Booking ${paid} is confirmed! We'll share matching helper profiles within 24 hours.`; }
  box.onclick = e => { const btn = e.target.closest("[data-act]"); if (btn) act(btn.closest(".bk"), btn.dataset.act); };
  await load(); initProfile();
}
init();
}
