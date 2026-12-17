// Admin panel: dashboard, bookings, workers (verification), enquiries, prices
{
const { sb, $, $$, esc, inr, shiftLabel, statusLabel, fmtDate, msg, requireLogin, profile } = window.B;
const main = $("#admin");
let CAT = { cities: [], services: [] };
const TABS = ["dashboard", "bookings", "workers", "leads", "prices"];
const cityName = id => CAT.cities.find(c => c.id === id)?.name || "";
const svcName = id => CAT.services.find(s => s.id === id)?.name || "";
const opts = (arr, cur, blank) => (blank ? `<option value="">${esc(blank)}</option>` : "") +
  arr.map(([v, l]) => `<option value="${esc(v)}" ${v === cur ? "selected" : ""}>${esc(l)}</option>`).join("");

function tab() {
  const t = TABS.includes(location.hash.slice(1)) ? location.hash.slice(1) : "dashboard";
  $$("#admin-tabs a").forEach(a => a.setAttribute("aria-current", a.getAttribute("href") === "#" + t ? "page" : "false"));
  ({ dashboard, bookings, workers, leads, prices })[t]();
}

// ---------- dashboard ----------
async function dashboard() {
  main.innerHTML = "<p>Loading…</p>";
  const { data, error } = await sb.rpc("admin_stats");
  if (error) return main.innerHTML = `<p class="formmsg err">${esc(error.message)}</p>`;
  const tiles = [["bookings_today", "Bookings today", "#bookings"], ["bookings_open", "Need a helper assigned", "#bookings"],
    ["workers_pending", "Helpers to verify", "#workers"], ["workers_verified", "Verified helpers", "#workers"],
    ["revenue_month", "Collected this month", null, true], ["leads_new", "New enquiries", "#leads"]];
  main.innerHTML = `<div class="tiles">${tiles.map(([k, l, href, money]) =>
    `<a class="card tile" ${href ? `href="${href}"` : ""}><span class="big">${money ? inr(data[k]) : esc(data[k])}</span><span>${esc(l)}</span></a>`).join("")}</div>`;
}

// ---------- bookings ----------
async function bookings() {
  main.innerHTML = `<div class="filters"><label><span>Status</span><select id="f-status">${opts(Object.entries(statusLabel), "confirmed", "All")}</select></label>
    <label><span>Search</span><input id="f-q" placeholder="Booking no., name or phone"></label></div><div id="list">Loading…</div>`;
  const draw = async () => {
    let qy = sb.from("bookings").select("id,booking_no,status,start_date,preferred_time,family_size,requirements,contact_name,contact_phone,booking_fee,cancel_reason,created_at,service_id,city_id,worker_id,plans(shift),addresses(line1,area,pincode),workers(full_name,phone)").order("created_at", { ascending: false }).limit(200);
    const st = $("#f-status").value; if (st) qy = qy.eq("status", st);
    const { data, error } = await qy;
    if (error) return $("#list").innerHTML = `<p class="formmsg err">${esc(error.message)}</p>`;
    const term = $("#f-q").value.trim().toLowerCase();
    const rows = data.filter(b => !term || [b.booking_no, b.contact_name, b.contact_phone].join(" ").toLowerCase().includes(term));
    const ws = await sb.from("workers").select("id,full_name,city_id,skills,is_available").eq("status", "verified");
    $("#list").innerHTML = rows.length ? rows.map(b => {
      const fit = (ws.data || []).filter(w => w.city_id === b.city_id && (w.skills || []).includes(b.service_id));
      return `<article class="card row" data-id="${esc(b.id)}">
        <div class="bk-top"><div><h3>${esc(b.booking_no)} · ${esc(svcName(b.service_id))} · ${esc(shiftLabel[b.plans?.shift] || "")}</h3>
        <p class="small muted">${esc(cityName(b.city_id))} · booked ${fmtDate(b.created_at)} · starts ${fmtDate(b.start_date)} ${esc(b.preferred_time || "")}</p></div>
        <span class="pill">${esc(statusLabel[b.status])}</span></div>
        <p><b>${esc(b.contact_name)}</b> · <a href="tel:${esc(b.contact_phone)}">${esc(b.contact_phone)}</a><br>
        <span class="small">${esc([b.addresses?.line1, b.addresses?.area, b.addresses?.pincode].filter(Boolean).join(", "))}</span></p>
        ${b.requirements ? `<p class="small"><b>Needs:</b> ${esc(b.requirements)}${b.family_size ? ` · family of ${esc(b.family_size)}` : ""}</p>` : ""}
        ${b.cancel_reason ? `<p class="small"><b>Note from customer:</b> ${esc(b.cancel_reason)}</p>` : ""}
        <div class="acts">
          <label><span>Helper</span><select data-f="worker">${opts(fit.map(w => [w.id, w.full_name + (w.is_available ? "" : " (busy)")]), b.worker_id, fit.length ? "Choose a verified helper" : "No verified helper for this city & service")}</select></label>
          <label><span>Status</span><select data-f="status">${opts(Object.entries(statusLabel), b.status)}</select></label>
          <button class="btn" data-save>Save</button>
        </div><p class="formmsg" role="status"></p></article>`;
    }).join("") : "<p>No bookings here.</p>";
  };
  $("#f-status").onchange = draw; $("#f-q").oninput = () => { clearTimeout(draw.t); draw.t = setTimeout(draw, 300); };
  $("#list").onclick = async e => {
    if (!e.target.matches("[data-save]")) return;
    const el = e.target.closest(".row"), m = $(".formmsg", el);
    const worker = $("[data-f=worker]", el).value || null, status = $("[data-f=status]", el).value;
    let upd = { status };
    if (worker) upd.worker_id = worker;
    if (worker && status === "confirmed") upd.status = "worker_assigned";
    const { error } = await sb.from("bookings").update(upd).eq("id", el.dataset.id);
    msg(m, error ? error.message : "Saved.", error ? "err" : "ok");
    if (!error) setTimeout(draw, 800);
  };
  draw();
}

// ---------- workers ----------
async function workers() {
  const ST = [["applied", "Applied"], ["verifying", "Verifying"], ["verified", "Verified"], ["rejected", "Rejected"], ["inactive", "Inactive"]];
  main.innerHTML = `<div class="filters"><label><span>Status</span><select id="w-status">${opts(ST, "applied", "All")}</select></label>
    <label><span>City</span><select id="w-city">${opts(CAT.cities.map(c => [c.id, c.name]), "", "All cities")}</select></label></div><div id="list">Loading…</div>`;
  const draw = async () => {
    let qy = sb.from("workers").select("*,worker_documents(id,doc_type,file_path,verified)").order("created_at", { ascending: false }).limit(200);
    if ($("#w-status").value) qy = qy.eq("status", $("#w-status").value);
    if ($("#w-city").value) qy = qy.eq("city_id", $("#w-city").value);
    const { data, error } = await qy;
    if (error) return $("#list").innerHTML = `<p class="formmsg err">${esc(error.message)}</p>`;
    $("#list").innerHTML = data.length ? data.map(w => `<article class="card row" data-id="${esc(w.id)}">
      <div class="bk-top"><div><h3>${esc(w.full_name)}${w.age ? `, ${esc(w.age)}` : ""}${w.gender ? ` · ${esc(w.gender)}` : ""}</h3>
      <p class="small muted">${esc(cityName(w.city_id))}${w.area ? " · " + esc(w.area) : ""} · applied ${fmtDate(w.created_at)}</p></div>
      <span class="pill">${esc(w.status)}</span></div>
      <p><a href="tel:${esc(w.phone)}">${esc(w.phone)}</a> · ${esc(w.experience_years)} yrs experience${w.expected_salary ? ` · expects ${inr(w.expected_salary)}/month` : ""}${w.available_shift ? ` · ${esc(shiftLabel[w.available_shift])}` : ""}</p>
      <p class="small"><b>Work:</b> ${esc((w.skills || []).map(svcName).join(", ") || "-")} · <b>Languages:</b> ${esc((w.languages || []).join(", ") || "-")}</p>
      ${w.bio ? `<p class="small">${esc(w.bio)}</p>` : ""}
      <p class="small"><b>Documents:</b> ${(w.worker_documents || []).map(d => `<button class="linkbtn" data-doc="${esc(d.file_path)}">${esc(d.doc_type.replace("_", " "))}</button>`).join(" · ") || "none uploaded"}</p>
      <div class="acts">
        <label class="chk"><input type="checkbox" data-f="aadhaar" ${w.aadhaar_verified ? "checked" : ""}> Aadhaar checked</label>
        <label class="chk"><input type="checkbox" data-f="police" ${w.police_verified ? "checked" : ""}> Police verified</label>
        <label class="chk"><input type="checkbox" data-f="avail" ${w.is_available ? "checked" : ""}> Available for work</label>
      </div>
      <div class="acts"><label><span>Status</span><select data-f="status">${opts(ST, w.status)}</select></label>
        <label style="flex:2"><span>Notes (only admins see this)</span><input data-f="notes" value="${esc(w.admin_notes || "")}"></label>
        <button class="btn" data-save>Save</button></div>
      <p class="formmsg" role="status"></p></article>`).join("") : "<p>No helpers here.</p>";
  };
  $("#w-status").onchange = draw; $("#w-city").onchange = draw;
  $("#list").onclick = async e => {
    const doc = e.target.closest("[data-doc]");
    if (doc) {
      const { data, error } = await sb.storage.from("worker-docs").createSignedUrl(doc.dataset.doc, 300);
      if (error) return msg($(".formmsg", doc.closest(".row")), error.message, "err");
      const a = document.createElement("a"); a.href = data.signedUrl; a.target = "_blank"; a.rel = "noopener"; a.click();
      return;
    }
    if (!e.target.matches("[data-save]")) return;
    const el = e.target.closest(".row"), m = $(".formmsg", el), g = f => $(`[data-f=${f}]`, el);
    const status = g("status").value;
    if (status === "verified" && !(g("aadhaar").checked && g("police").checked))
      return msg(m, "Tick both Aadhaar and police checks before marking as verified.", "err");
    const { error } = await sb.from("workers").update({ status, aadhaar_verified: g("aadhaar").checked, police_verified: g("police").checked,
      is_available: g("avail").checked, admin_notes: g("notes").value.trim() || null }).eq("id", el.dataset.id);
    msg(m, error ? error.message : "Saved.", error ? "err" : "ok");
  };
  draw();
}

// ---------- enquiries (leads) ----------
async function leads() {
  const TY = { callback: "Call back", contact: "Contact", refer_worker: "Helper interest", worker_insurance: "Insurance" };
  main.innerHTML = `<div class="filters"><label class="chk"><input type="checkbox" id="l-open" checked> Only not handled</label></div><div id="list">Loading…</div>`;
  const draw = async () => {
    let qy = sb.from("leads").select("*").order("created_at", { ascending: false }).limit(300);
    if ($("#l-open").checked) qy = qy.eq("handled", false);
    const { data, error } = await qy;
    if (error) return $("#list").innerHTML = `<p class="formmsg err">${esc(error.message)}</p>`;
    $("#list").innerHTML = data.length ? `<div class="scroll"><table class="tbl stack"><thead><tr><th>When</th><th>Type</th><th>Name</th><th>Phone</th><th>City</th><th>Service</th><th>Message</th><th>Done</th></tr></thead><tbody>
      ${data.map(l => `<tr><td>${fmtDate(l.created_at)}</td><td>${esc(TY[l.type] || l.type)}</td><td>${esc(l.name)}</td><td><a href="tel:${esc(l.phone)}">${esc(l.phone)}</a></td>
      <td>${esc(l.city || "")}</td><td>${esc(l.service || "")}</td><td>${esc(l.message || "")}</td>
      <td><input type="checkbox" aria-label="Handled" data-lead="${esc(l.id)}" ${l.handled ? "checked" : ""}></td></tr>`).join("")}</tbody></table></div>` : "<p>No enquiries here.</p>";
  };
  $("#l-open").onchange = draw;
  $("#list").onchange = async e => {
    const id = e.target.dataset.lead; if (!id) return;
    await sb.from("leads").update({ handled: e.target.checked }).eq("id", id);
  };
  draw();
}

// ---------- prices (plans) ----------
async function prices() {
  main.innerHTML = `<div class="filters"><label><span>City</span><select id="p-city">${opts(CAT.cities.map(c => [c.id, c.name]), CAT.cities[0]?.id)}</select></label>
    <p class="small muted">Changes show on the website straight away.</p></div><div id="list">Loading…</div>`;
  const draw = async () => {
    const { data, error } = await sb.from("plans").select("*").eq("city_id", $("#p-city").value);
    if (error) return $("#list").innerHTML = `<p class="formmsg err">${esc(error.message)}</p>`;
    data.sort((a, b) => svcName(a.service_id).localeCompare(svcName(b.service_id)) || a.shift.localeCompare(b.shift));
    $("#list").innerHTML = `<div class="scroll"><table class="tbl"><thead><tr><th>Service</th><th>Plan</th><th>Booking fee ₹</th><th>Monthly fee ₹</th><th>Salary from ₹</th><th>Salary to ₹</th><th>On</th><th></th></tr></thead><tbody>
      ${data.map(p => `<tr data-id="${esc(p.id)}"><td>${esc(svcName(p.service_id))}</td><td>${esc(shiftLabel[p.shift])}</td>
      <td><input type="number" min="0" data-f="booking_fee" value="${esc(p.booking_fee)}" aria-label="Booking fee"></td>
      <td><input type="number" min="0" data-f="monthly_fee" value="${esc(p.monthly_fee)}" aria-label="Monthly fee"></td>
      <td><input type="number" min="0" data-f="salary_min" value="${esc(p.salary_min ?? "")}" aria-label="Salary from"></td>
      <td><input type="number" min="0" data-f="salary_max" value="${esc(p.salary_max ?? "")}" aria-label="Salary to"></td>
      <td><input type="checkbox" data-f="is_active" ${p.is_active ? "checked" : ""} aria-label="Plan on"></td>
      <td><button class="btn" data-save style="min-height:40px">Save</button><span class="formmsg small"></span></td></tr>`).join("")}</tbody></table></div>`;
  };
  $("#p-city").onchange = draw;
  $("#list").onclick = async e => {
    if (!e.target.matches("[data-save]")) return;
    const tr = e.target.closest("tr"), g = f => $(`[data-f=${f}]`, tr), num = f => g(f).value === "" ? null : Number(g(f).value);
    const { error } = await sb.from("plans").update({ booking_fee: num("booking_fee") ?? 0, monthly_fee: num("monthly_fee") ?? 0,
      salary_min: num("salary_min"), salary_max: num("salary_max"), is_active: g("is_active").checked }).eq("id", tr.dataset.id);
    const m = $(".formmsg", tr); m.className = "formmsg small " + (error ? "err" : "ok"); m.textContent = error ? " " + error.message : " Saved";
  };
  draw();
}

async function init() {
  if (!sb) return window.B.offline(main);
  if (!(await requireLogin())) return;
  const p = await profile();
  if (p?.role !== "admin") { main.innerHTML = `<div class="card"><h3>Admins only</h3><p>Your account doesn't have admin access.</p><a class="btn" href="bookings.html">Go to my bookings</a></div>`; $("#admin-tabs").hidden = true; return; }
  const [c, s] = await Promise.all([sb.from("cities").select("id,name").order("name"), sb.from("services").select("id,name").order("sort_order")]);
  CAT = { cities: c.data || [], services: s.data || [] };
  addEventListener("hashchange", tab); tab();
}
init();
}
