// Booking flow: choose plan -> details -> pay with Razorpay
{
const { sb, $, $$, esc, inr, shiftLabel, shiftOrder, msg, today, requireLogin, profile } = window.B;
let DATA = window.BROMEE_DATA;
const q = new URLSearchParams(location.search);
const box = $("#book");

async function loadCatalog() {
  const [c, s, p] = await Promise.all([
    sb.from("cities").select("id,name,slug").order("name"),
    sb.from("services").select("id,name,slug").order("sort_order"),
    sb.from("plans").select("id,service_id,city_id,name,shift,hours_per_day,salary_min,salary_max,booking_fee,monthly_fee,features")
  ]);
  if (!c.error && !s.error && !p.error) DATA = { ...DATA, cities: c.data, services: s.data, plans: p.data };
}

function planList() {
  const sid = $("#bk-service").value, cid = $("#bk-city").value;
  return DATA.plans.filter(p => p.service_id === sid && p.city_id === cid).sort((a, b) => shiftOrder[a.shift] - shiftOrder[b.shift]);
}

function renderPlans(selectShift) {
  const list = planList();
  const cur = selectShift || $("input[name=plan]:checked")?.dataset.shift || "part_time";
  $("#bk-plans").innerHTML = list.map(p => `
    <label class="card planpick">
      <input type="radio" name="plan" value="${esc(p.id)}" data-shift="${esc(p.shift)}" ${p.shift === cur ? "checked" : ""}>
      <span><b>${esc(shiftLabel[p.shift] || p.name)}</b><br>
      <span class="small muted">${p.salary_min ? `Helper salary ${inr(p.salary_min)}–${inr(p.salary_max)}/month` : "Pay the helper per visit"}${p.monthly_fee ? ` · service fee ${inr(p.monthly_fee)}/month` : ""}</span></span>
      <span class="pp">${inr(p.booking_fee)}</span>
    </label>`).join("") || "<p>No plans in this city yet.</p>";
  if (!$("input[name=plan]:checked") && $("input[name=plan]")) $("input[name=plan]").checked = true;
  summary();
}

function summary() {
  const p = DATA.plans.find(x => x.id === $("input[name=plan]:checked")?.value);
  const s = DATA.services.find(x => x.id === $("#bk-service").value);
  const c = DATA.cities.find(x => x.id === $("#bk-city").value);
  $("#bk-summary").innerHTML = p ? `<h3>${esc(s.name)} · ${esc(shiftLabel[p.shift])}</h3>
    <p class="muted">${esc(c.name)}</p>
    <p style="display:flex;justify-content:space-between;border-top:2px solid var(--line);padding-top:12px;margin:0"><span>Booking fee (pay now)</span><b>${inr(p.booking_fee)}</b></p>
    ${p.monthly_fee ? `<p class="small muted" style="margin-top:6px">Then ${inr(p.monthly_fee)}/month service fee once your helper starts.</p>` : ""}` : "";
  $("#bk-pay").textContent = p ? `Continue to pay ${inr(p.booking_fee)}` : "Continue";
}

async function init() {
  if (!sb) return window.B.offline(box);
  const sess = await requireLogin(); if (!sess) return;
  await loadCatalog();
  const prof = await profile();

  const sel = (arr, want) => arr.map(x => `<option value="${esc(x.id)}" ${x.slug === want ? "selected" : ""}>${esc(x.name)}</option>`).join("");
  $("#bk-service").innerHTML = sel(DATA.services, q.get("service"));
  $("#bk-city").innerHTML = sel(DATA.cities, q.get("city"));
  $("#bk-start").min = today(); $("#bk-start").value ||= today();
  if (prof) { $("#bk-name").value ||= prof.full_name || ""; $("#bk-phone").value ||= prof.phone || ""; }
  renderPlans(q.get("shift"));
  $("#bk-service").onchange = () => renderPlans();
  $("#bk-city").onchange = () => renderPlans();
  $("#bk-plans").onchange = summary;
  box.hidden = false; $("#bk-loading").hidden = true;

  $("#book-form").onsubmit = async e => {
    e.preventDefault();
    const m = $("#bk-msg"), btn = $("#bk-pay");
    const plan = DATA.plans.find(x => x.id === $("input[name=plan]:checked")?.value);
    const name = $("#bk-name").value.trim(), phone = $("#bk-phone").value.replace(/\D/g, "");
    const line1 = $("#bk-line1").value.trim(), start = $("#bk-start").value;
    if (!plan) return msg(m, "Please choose a plan.", "err");
    if (!name || phone.length < 10) return msg(m, "Please enter your name and a 10-digit phone number.", "err");
    if (!line1) return msg(m, "Please enter your address.", "err");
    if (!start || start < today()) return msg(m, "Please choose a start date from today onwards.", "err");
    btn.disabled = true; msg(m, "Saving your booking…");
    try {
      const addr = await sb.from("addresses").insert({
        user_id: sess.user.id, line1, area: $("#bk-area").value.trim() || null,
        city_id: plan.city_id, pincode: $("#bk-pin").value.trim() || null
      }).select("id").single();
      if (addr.error) throw addr.error;
      const bk = await sb.from("bookings").insert({
        user_id: sess.user.id, plan_id: plan.id, service_id: plan.service_id, city_id: plan.city_id,
        booking_fee: plan.booking_fee, address_id: addr.data.id, start_date: start,
        preferred_time: $("#bk-time").value || null, family_size: Number($("#bk-family").value) || null,
        requirements: $("#bk-req").value.trim() || null, contact_name: name, contact_phone: phone
      }).select("id,booking_no,status,booking_fee").single();
      if (bk.error) throw bk.error;
      if (prof && (!prof.full_name || !prof.phone)) {
        await sb.from("profiles").update({ full_name: prof.full_name || name, phone: prof.phone || phone, city_id: plan.city_id }).eq("id", sess.user.id);
      }
      if (bk.data.status === "confirmed") { location.href = "bookings.html?paid=" + encodeURIComponent(bk.data.booking_no); return; }
      await window.B.pay(bk.data, { name, phone, email: sess.user.email });
    } catch (err) {
      msg(m, "Sorry, we couldn't save the booking: " + (err.message || "please try again."), "err");
    } finally { btn.disabled = false; }
  };
}
init();
}
