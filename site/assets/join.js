// Helper registration: details + photo + ID documents (private storage)
{
const { sb, $, $$, esc, msg } = window.B;
const DATA = window.BROMEE_DATA;
const LANGS = ["Hindi", "English", "Kannada", "Marathi", "Bengali", "Tamil", "Telugu", "Odia", "Punjabi", "Other"];
const MAX = 5 * 1024 * 1024;

function init() {
  $("#jw-city").innerHTML = DATA.cities.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join("");
  $("#jw-skills").innerHTML = DATA.services.map(s => `<label class="chk"><input type="checkbox" name="skills" value="${esc(s.id)}" id="sk-${esc(s.slug)}"> ${esc(s.name)}</label>`).join("");
  $("#jw-langs").innerHTML = LANGS.map(l => `<label class="chk"><input type="checkbox" name="langs" value="${esc(l)}" id="lg-${l.toLowerCase()}"> ${esc(l)}</label>`).join("");

  $("#join-form").onsubmit = async e => {
    e.preventDefault();
    const m = $("#jw-msg"), btn = $("#jw-submit");
    if (!sb) return msg(m, "Can't send from this preview. It works on the live site.", "err");
    const name = $("#jw-name").value.trim(), phone = $("#jw-phone").value.replace(/\D/g, "");
    const skills = $$("input[name=skills]:checked").map(x => x.value);
    const langs = $$("input[name=langs]:checked").map(x => x.value);
    const age = Number($("#jw-age").value) || null;
    const files = { photo: $("#jw-photo").files[0], aadhaar: $("#jw-aadhaar").files[0], police_verification: $("#jw-police").files[0] };
    if (!name || phone.length < 10) return msg(m, "Please enter your name and a 10-digit phone number.", "err");
    if (age && (age < 18 || age > 75)) return msg(m, "Age must be between 18 and 75.", "err");
    if (!skills.length) return msg(m, "Please choose at least one type of work.", "err");
    if (!files.aadhaar) return msg(m, "Please upload a photo of your Aadhaar card.", "err");
    for (const f of Object.values(files)) if (f && f.size > MAX) return msg(m, `"${f.name}" is bigger than 5 MB. Please use a smaller photo.`, "err");
    if (!$("#jw-consent").checked) return msg(m, "Please agree to the verification check.", "err");

    btn.disabled = true; msg(m, "Sending your details…");
    const id = crypto.randomUUID();
    try {
      const w = await sb.from("workers").insert({
        id, full_name: name, phone, gender: $("#jw-gender").value || null, age,
        city_id: $("#jw-city").value, area: $("#jw-area").value.trim() || null,
        languages: langs, skills, experience_years: Number($("#jw-exp").value) || 0,
        expected_salary: Number($("#jw-salary").value) || null, available_shift: $("#jw-shift").value || null,
        bio: $("#jw-bio").value.trim() || null
      });
      if (w.error) throw w.error;
      for (const [type, f] of Object.entries(files)) {
        if (!f) continue;
        msg(m, `Uploading ${type.replace("_", " ")}…`);
        const ext = (f.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
        const path = `${id}/${type}-${Date.now()}.${ext}`;
        const up = await sb.storage.from("worker-docs").upload(path, f, { contentType: f.type, upsert: false });
        if (up.error) throw up.error;
        const d = await sb.from("worker_documents").insert({ worker_id: id, doc_type: type, file_path: path });
        if (d.error) throw d.error;
      }
      e.target.reset();
      msg(m, "Thank you! Your registration is received. Our team will call you within 2 working days for a short interview.", "ok");
    } catch (err) {
      msg(m, "Sorry, something went wrong: " + (err.message || "please try again."), "err");
    } finally { btn.disabled = false; }
  };
}
init();
}
