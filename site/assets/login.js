// Login / sign-up / forgot password
{
const { sb, $, $$, msg, safeNext, session } = window.B;
const next = safeNext(new URLSearchParams(location.search).get("next"));
const box = $("#auth");

function show(mode) {
  $$("[data-mode]").forEach(el => el.hidden = el.dataset.mode !== mode);
  $$("#auth-tabs button").forEach(b => b.setAttribute("aria-pressed", b.dataset.tab === mode));
}

async function init() {
  if (!sb) { window.B.offline(box); return; }
  // Coming back from a password-reset email
  sb.auth.onAuthStateChange((ev) => { if (ev === "PASSWORD_RECOVERY") show("newpass"); });
  if (location.hash.includes("type=recovery")) { show("newpass"); return; }
  if (await session()) { location.href = next; return; }
  show("login");

  $("#auth-tabs").onclick = e => { const b = e.target.closest("button"); if (b) show(b.dataset.tab); };
  $("#forgot-link").onclick = e => { e.preventDefault(); show("forgot"); };

  $("#login-form").onsubmit = async e => {
    e.preventDefault();
    const m = $("#login-msg"); msg(m, "Logging in…");
    const { error } = await sb.auth.signInWithPassword({ email: $("#li-email").value.trim(), password: $("#li-pass").value });
    if (error) return msg(m, error.message.includes("confirm") ? "Please confirm your email first (check your inbox)." : "Wrong email or password.", "err");
    location.href = next;
  };

  $("#signup-form").onsubmit = async e => {
    e.preventDefault();
    const m = $("#signup-msg");
    const name = $("#su-name").value.trim(), email = $("#su-email").value.trim(), pass = $("#su-pass").value;
    if (!name) return msg(m, "Please enter your name.", "err");
    if (pass.length < 8) return msg(m, "Password must be at least 8 characters.", "err");
    msg(m, "Creating your account…");
    const redirect = location.origin + location.pathname.replace(/[^/]*$/, "") + next;
    const { data, error } = await sb.auth.signUp({ email, password: pass, options: { data: { full_name: name }, emailRedirectTo: redirect } });
    if (error) return msg(m, error.message, "err");
    if (data.session) { location.href = next; return; }
    msg(m, "Almost done! We've sent a confirmation link to " + email + ". Open it to finish signing up.", "ok");
    e.target.reset();
  };

  $("#google-btn").onclick = async () => {
    const redirect = location.origin + location.pathname.replace(/[^/]*$/, "") + next;
    const { error } = await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: redirect } });
    if (error) msg($("#login-msg"), "Google login isn't switched on yet. Please use email.", "err");
  };

  $("#forgot-form").onsubmit = async e => {
    e.preventDefault();
    const m = $("#forgot-msg"); msg(m, "Sending…");
    const { error } = await sb.auth.resetPasswordForEmail($("#fp-email").value.trim(), { redirectTo: location.origin + location.pathname });
    msg(m, error ? error.message : "If that email has an account, a reset link is on its way.", error ? "err" : "ok");
  };

  $("#newpass-form").onsubmit = async e => {
    e.preventDefault();
    const m = $("#newpass-msg"), p = $("#np-pass").value;
    if (p.length < 8) return msg(m, "Password must be at least 8 characters.", "err");
    const { error } = await sb.auth.updateUser({ password: p });
    if (error) return msg(m, error.message, "err");
    msg(m, "Password changed. Taking you to your bookings…", "ok");
    setTimeout(() => location.href = "bookings.html", 1200);
  };
}
init();
}
