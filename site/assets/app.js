// Bromee front-end: renders live prices/plans and sends forms to Supabase.
{
const { CFG, sb, $, $$, esc, inr, shiftLabel, shiftOrder } = window.B;
let DATA = window.BROMEE_DATA || { cities: [], services: [], plans: [], faqs: [], ratings: [] };

const svcBySlug = s => DATA.services.find(x => x.slug === s);
const cityBySlug = s => DATA.cities.find(x => x.slug === s);
const plansFor = (serviceId, cityId) =>
  DATA.plans.filter(p => p.service_id === serviceId && p.city_id === cityId)
    .sort((a, b) => shiftOrder[a.shift] - shiftOrder[b.shift]);
const minFee = serviceId => Math.min(...DATA.plans.filter(p => p.service_id === serviceId).map(p => p.booking_fee));

// ---------- service cards: "from ₹49" + rating ----------
function renderCards() {
  $$("[data-svc-card]").forEach(el => {
    const s = svcBySlug(el.dataset.svcCard); if (!s) return;
    const f = $(".from", el); if (f && isFinite(minFee(s.id))) f.textContent = "Book from " + inr(minFee(s.id));
    const r = (DATA.ratings || []).find(x => x.service_id === s.id);
    const rt = $(".rating", el);
    if (rt) rt.textContent = r && r.review_count > 0 ? `★ ${r.avg_rating} · ${r.review_count} reviews` : "New on Bromee";
  });
}

// ---------- plan cards on service / city pages ----------
function renderPlans() {
  const box = $("#plans"); if (!box) return;
  const s = svcBySlug(box.dataset.service); if (!s) return;
  let city = cityBySlug(box.dataset.city) || cityBySlug(new URLSearchParams(location.search).get("city"));
  try { city = city || cityBySlug(localStorage.getItem("bromee_city")); } catch (e) {}
  city = city || DATA.cities[0];
  const bar = $("#citybar");
  if (bar && !box.dataset.city) {
    bar.innerHTML = DATA.cities.map(c =>
      `<button type="button" data-c="${esc(c.slug)}" aria-pressed="${c.id === city.id}">${esc(c.name)}</button>`).join("");
    bar.onclick = e => {
      const b = e.target.closest("button"); if (!b) return;
      try { localStorage.setItem("bromee_city", b.dataset.c); } catch (er) {}
      box.dataset.pick = b.dataset.c; renderPlans();
    };
    if (box.dataset.pick) city = cityBySlug(box.dataset.pick) || city;
    $$("button", bar).forEach(b => b.setAttribute("aria-pressed", b.dataset.c === city.slug));
  }
  const list = plansFor(s.id, city.id);
  $$("[data-cityname]").forEach(e => e.textContent = city.name);
  box.innerHTML = list.length ? list.map((p, i) => `
    <article class="card plan${p.shift === "part_time" ? " hl" : ""}">
      ${p.shift === "part_time" ? '<span class="tag">Most booked</span>' : ""}
      <h3 style="margin-top:8px">${esc(shiftLabel[p.shift] || p.name)}</h3>
      <div class="price">${inr(p.booking_fee)}</div>
      <div class="muted small">one-time booking fee${p.monthly_fee ? ` · then ${inr(p.monthly_fee)}/month service fee` : ""}</div>
      ${p.salary_min ? `<p class="small" style="margin-top:10px">Helper's salary: <b>${inr(p.salary_min)}–${inr(p.salary_max)}/month</b>, paid by you directly.</p>`
        : `<p class="small" style="margin-top:10px">Pay the helper per visit. ${p.hours_per_day ? `About ${p.hours_per_day} hrs a visit.` : ""}</p>`}
      <ul>${(p.features || []).map(f => `<li>${esc(f)}</li>`).join("")}</ul>
      <a class="btn" href="book.html?service=${encodeURIComponent(s.slug)}&city=${encodeURIComponent(city.slug)}&shift=${encodeURIComponent(p.shift)}">Book now</a>
      <a href="#callback" class="small" style="text-align:center;margin-top:10px" data-plan="${esc(shiftLabel[p.shift] || p.name)}">or get a call back first</a>
    </article>`).join("") : `<p>Plans for ${esc(city.name)} are coming soon.</p>`;
  $$("[data-plan]", box).forEach(a => a.addEventListener("click", () => {
    const m = $("#cb-message"); if (m) m.value = `Interested in ${s.name} – ${a.dataset.plan} plan in ${city.name}`;
    const c = $("#cb-city"); if (c) c.value = city.name;
  }));
}

// ---------- FAQs (general + per-service) ----------
function renderFaqs() {
  const box = $("#faqs"); if (!box) return;
  const s = svcBySlug(box.dataset.service || "");
  const list = (DATA.faqs || []).filter(f => !f.service_id || (s && f.service_id === s.id));
  box.innerHTML = list.map(f => `<details><summary>${esc(f.question)}</summary><p>${esc(f.answer)}</p></details>`).join("");
}

// ---------- hero picker ----------
function initPicker() {
  const f = $("#picker"); if (!f) return;
  f.addEventListener("submit", e => {
    e.preventDefault();
    const s = $("#pk-service").value, c = $("#pk-city").value;
    location.href = c ? `${s}-${c}.html` : `${s}.html`;
  });
}

// ---------- forms -> leads table ----------
function initForms() {
  $$("form[data-lead]").forEach(form => {
    form.addEventListener("submit", async e => {
      e.preventDefault();
      const msg = $(".formmsg", form), btn = $("button[type=submit]", form);
      const fd = Object.fromEntries(new FormData(form));
      const digits = String(fd.phone || "").replace(/\D/g, "");
      msg.className = "formmsg";
      if (!fd.name || digits.length < 10) { msg.classList.add("err"); msg.textContent = "Please enter your name and a 10-digit phone number."; return; }
      if (!sb) { msg.classList.add("err"); msg.textContent = "Can't send from this preview. It works on the live site."; return; }
      btn.disabled = true; msg.textContent = "Sending…";
      const row = { type: form.dataset.lead, name: fd.name.trim(), phone: digits,
                    email: fd.email || null, city: fd.city || null, service: fd.service || null, message: fd.message || null };
      const { error } = await sb.from("leads").insert(row);
      btn.disabled = false;
      if (error) { msg.classList.add("err"); msg.textContent = "Sorry, that didn't go through. Please try again."; return; }
      msg.classList.add("ok"); msg.textContent = "Thank you! Our team will call you within a few hours.";
      form.reset();
    });
  });
}

// ---------- WhatsApp + contact details from config ----------
function initContact() {
  if (CFG.whatsapp) {
    const a = document.createElement("a");
    a.className = "wa"; a.href = `https://wa.me/${CFG.whatsapp}?text=${encodeURIComponent("Hi Bromee, I need help at home")}`;
    a.setAttribute("aria-label", "Chat on WhatsApp");
    a.innerHTML = '<svg viewBox="0 0 24 24" fill="#fff"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2s.2-1.1.2-1.2-.2-.2-.5-.3z"/></svg>';
    document.body.appendChild(a);
  }
  $$("[data-cfg]").forEach(el => {
    const v = CFG[el.dataset.cfg];
    if (v) { el.textContent = v; el.closest("[data-cfg-row]")?.removeAttribute("hidden"); }
  });
}

function renderAll() { renderCards(); renderPlans(); renderFaqs(); }

// ---------- load live data from Supabase (prices, plans, ratings) ----------
async function loadLive() {
  if (!sb) return;
  try {
    const [c, s, p, f, r] = await Promise.all([
      sb.from("cities").select("id,name,slug,state").order("name"),
      sb.from("services").select("id,name,slug,short_desc,sort_order").order("sort_order"),
      sb.from("plans").select("id,service_id,city_id,name,shift,hours_per_day,salary_min,salary_max,booking_fee,monthly_fee,features"),
      sb.from("faqs").select("question,answer,service_id,sort_order").order("sort_order"),
      sb.from("service_ratings").select("service_id,avg_rating,review_count")
    ]);
    if (c.error || s.error || p.error) return;
    DATA = { cities: c.data, services: s.data, plans: p.data, faqs: f.data || DATA.faqs, ratings: r.data || [] };
    renderAll();
  } catch (e) { /* keep built-in data */ }
}

renderAll(); initPicker(); initForms(); initContact(); loadLive();
}
