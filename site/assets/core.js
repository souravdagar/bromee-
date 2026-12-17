// Bromee shared helpers: Supabase client, login state, small utilities.
// Every page loads this before its own script.
window.B = (() => {
  const CFG = window.BROMEE_CONFIG || {};
  let sb = null;
  try {
    if (window.supabase && CFG.supabaseUrl) sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey);
  } catch (e) { sb = null; }

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const inr = n => "₹" + Number(n || 0).toLocaleString("en-IN");
  const shiftLabel = { part_time: "Part-time", full_time_24h: "24 hrs live-in", on_demand: "On-demand" };
  const shiftOrder = { part_time: 1, full_time_24h: 2, on_demand: 3 };
  const statusLabel = {
    pending_payment: "Awaiting payment", confirmed: "Confirmed", worker_assigned: "Helper assigned",
    active: "Service active", completed: "Completed", cancelled: "Cancelled", replacement_requested: "Replacement requested"
  };
  const fmtDate = d => d ? new Date(d.length === 10 ? d + "T00:00:00" : d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "";
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

  // Only allow redirects to pages on this site
  const safeNext = (n, fallback = "bookings.html") => (n && /^[a-z0-9-]+\.html([?#][^\s]*)?$/i.test(n)) ? n : fallback;

  let profileCache = null;
  async function session() {
    if (!sb) return null;
    const { data } = await sb.auth.getSession();
    return data.session;
  }
  async function profile() {
    const s = await session(); if (!s) return null;
    if (profileCache && profileCache.id === s.user.id) return profileCache;
    const { data } = await sb.from("profiles").select("*").eq("id", s.user.id).maybeSingle();
    profileCache = data; return data;
  }
  // Send to login if not signed in; returns the session
  async function requireLogin() {
    const s = await session();
    if (!s) { location.href = "login.html?next=" + encodeURIComponent(location.pathname.split("/").pop() + location.search); return null; }
    return s;
  }
  function offline(box) {
    if (box) box.innerHTML = '<div class="card"><h3>Can\'t connect right now</h3><p>This page needs the live site to work. Please check your internet connection and reload.</p></div>';
  }

  // Header: Login ↔ My bookings / Admin / Log out
  async function header() {
    const nav = $("#nav-account"); if (!nav) return;
    const s = await session();
    if (!s) { nav.innerHTML = '<a href="login.html">Log in</a>'; return; }
    const p = await profile();
    nav.innerHTML = '<a href="bookings.html">My bookings</a>' + (p?.role === "admin" ? '<a href="admin.html">Admin</a>' : "") + '<a href="#" id="logout">Log out</a>';
    $("#logout").onclick = async ev => { ev.preventDefault(); await sb.auth.signOut(); location.href = "index.html"; };
  }

  function msg(el, text, kind) {
    if (!el) return;
    el.className = "formmsg" + (kind ? " " + kind : "");
    el.textContent = text;
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", header);
  else header();

  return { CFG, sb, $, $$, esc, inr, shiftLabel, shiftOrder, statusLabel, fmtDate, today, safeNext, session, profile, requireLogin, offline, msg };
})();
