"""Builds the Bromee static site into ../site from data.json.
Run:  python3 build.py   (re-run after adding cities/services in Supabase and refreshing data.json)
"""
import json, html, pathlib, datetime

ROOT = pathlib.Path(__file__).parent
OUT = ROOT.parent / "site"
SITE_URL = "https://bromee.pages.dev"   # change to your domain later, e.g. https://bromee.in
D = json.loads((ROOT / "data.json").read_text())
D.setdefault("ratings", [])
e = html.escape

SERVICES_TEXT = {
  "maid-service": dict(
    h="House maids who keep your home spotless",
    intro="Daily sweeping, mopping, dusting, dishes and laundry, done by a verified helper at a fixed time every day.",
    tasks=["Sweeping and mopping", "Dusting and tidying", "Washing dishes", "Laundry and folding", "Bathroom cleaning"]),
  "cook": dict(
    h="Home cooks for fresh, everyday meals",
    intro="Breakfast, lunch and dinner the way your family likes it, veg or non-veg, North or South Indian.",
    tasks=["Daily meals for the family", "Veg, non-veg or Jain food", "Tiffin and lunchbox prep", "Kitchen kept clean after cooking", "Grocery list help"]),
  "all-rounder": dict(
    h="All-rounders for cooking, cleaning and more",
    intro="One trusted helper for the whole house: cooking, cleaning, dishes and small errands.",
    tasks=["Cooking simple meals", "Cleaning and mopping", "Dishes and laundry", "Odd jobs around the house", "Help with guests"]),
  "babysitter": dict(
    h="Caring babysitters for your little ones",
    intro="Experienced, gentle babysitters to feed, play with and look after your children while you work.",
    tasks=["Feeding and bathing", "Play and nap routines", "School pick-up help", "Keeping the child's room tidy", "Updates to parents"]),
  "japa-maid": dict(
    h="Japa maids for newborn and new-mother care",
    intro="Trained japa maids to care for your newborn and help the new mother recover, day and night.",
    tasks=["Newborn bathing and massage", "Feeding and burping help", "Mother's massage and care", "Night-time baby care", "Baby laundry and hygiene"]),
  "elderly-care": dict(
    h="Caregivers for elders at home",
    intro="Patient caregivers who help elders with daily routines, medicines and company, at home.",
    tasks=["Help with bathing and dressing", "Medicine reminders", "Meals and feeding help", "Walking and mobility support", "Company and conversation"]),
}

ICONS = {
  "maid-service": '<path d="M14 3 9 13"/><path d="M5 13h8l1 8H4z"/><path d="M7 16v5M10 16v5"/>',
  "cook": '<path d="M4 11h16v6a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3z"/><path d="M2 11h2M20 11h2"/><path d="M9 4c0 1.5 1 1.5 1 3M13 4c0 1.5 1 1.5 1 3"/>',
  "all-rounder": '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-5h4v5"/>',
  "babysitter": '<circle cx="8" cy="19" r="2"/><circle cx="17" cy="19" r="2"/><path d="M4 9h16a8 8 0 0 1-16 0z"/><path d="M12 9V3a6 6 0 0 1 6 6"/>',
  "japa-maid": '<path d="M10 2h4M11 2v3M13 2v3"/><rect x="8" y="5" width="8" height="3" rx="1"/><path d="M8.5 8h7l.5 2v9a3 3 0 0 1-3 3h-2a3 3 0 0 1-3-3v-9z"/><path d="M9 14h6"/>',
  "elderly-care": '<circle cx="11" cy="4" r="2"/><path d="M11 7v6l-3 8M11 13l3 8M8 10l3-2 3 3"/><path d="M17 11v10"/><path d="M17 11a2 2 0 0 1 2-2"/>',
}
def icon(slug):
    return f'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{ICONS.get(slug, ICONS["all-rounder"])}</svg>'

def inr(n): return "₹" + f"{n:,}"
def plans_for(sid, cid): return [p for p in D["plans"] if p["service_id"] == sid and p["city_id"] == cid]
def min_fee(sid): return min(p["booking_fee"] for p in D["plans"] if p["service_id"] == sid)

HERO_ART = '''<svg viewBox="0 0 480 400" role="img" aria-label="Illustration of a home with a kitchen, living room, nursery and an elder's room">
 <ellipse cx="240" cy="378" rx="220" ry="16" fill="#00000033"/>
 <path d="M40 170 240 40l200 130z" fill="#ffb020"/><path d="M40 170 240 40l200 130" fill="none" stroke="#24121b" stroke-width="6" stroke-linejoin="round"/>
 <rect x="342" y="70" width="34" height="62" fill="#fde9f0" stroke="#24121b" stroke-width="5"/>
 <rect x="62" y="166" width="356" height="208" fill="#fde9f0" stroke="#24121b" stroke-width="6"/>
 <path d="M240 166v208M62 270h356" stroke="#24121b" stroke-width="5"/>
 <!-- nursery: crib + mobile -->
 <g stroke="#7a1f4b" stroke-width="4" fill="none" stroke-linecap="round"><rect x="92" y="218" width="110" height="38" rx="4"/><path d="M107 218v38M122 218v38M137 218v38M152 218v38M167 218v38M182 218v38M92 256v10M202 256v10"/><path d="M147 178v14M130 192h34"/></g>
 <circle cx="130" cy="200" r="6" fill="#ffb020"/><circle cx="164" cy="200" r="6" fill="#e0679a"/>
 <!-- elder room: armchair + lamp -->
 <g stroke="#7a1f4b" stroke-width="4" fill="#f4c6d8" stroke-linejoin="round"><path d="M290 214h60v40h-60z"/><path d="M280 230h12v34h-12zM348 230h12v34h-12z"/><path d="M286 254h68v10h-68z"/></g>
 <g stroke="#7a1f4b" stroke-width="4" fill="none" stroke-linecap="round"><path d="M390 264v-60"/><path d="M376 204h28l-6-18h-16z" fill="#ffb020"/><path d="M380 264h20"/></g>
 <!-- kitchen: counter, stove, pot, steam -->
 <rect x="80" y="320" width="140" height="44" fill="#f4c6d8" stroke="#7a1f4b" stroke-width="4"/>
 <path d="M110 300h50v16a6 6 0 0 1-6 6h-38a6 6 0 0 1-6-6z" fill="#7a1f4b"/><path d="M102 304h8M160 304h8" stroke="#7a1f4b" stroke-width="5" stroke-linecap="round"/>
 <g stroke="#7a1f4b" stroke-width="3.5" fill="none" stroke-linecap="round"><path d="M122 292c-6-8 6-12 0-20M136 292c-6-8 6-12 0-20M150 292c-6-8 6-12 0-20"/></g>
 <g stroke="#7a1f4b" stroke-width="4" fill="none"><path d="M92 286h24M188 284v28"/><circle cx="188" cy="284" r="10" fill="#ffb020"/></g>
 <!-- living: sofa + broom -->
 <g stroke="#7a1f4b" stroke-width="4" fill="#e0679a" stroke-linejoin="round"><path d="M262 318h104v30H262z"/><path d="M256 330h16v34h-16zM356 330h16v34h-16z"/><path d="M266 336h96v22h-96z" fill="#f4c6d8"/></g>
 <g stroke="#7a1f4b" stroke-width="4" stroke-linecap="round"><path d="M400 282l-12 62"/><path d="M378 344h22l6 22h-34z" fill="#ffb020"/></g>
 <circle cx="312" cy="296" r="10" fill="#ffb020" stroke="#7a1f4b" stroke-width="4"/>
</svg>'''

FONTS = '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Baloo+2:wght@600;700;800&family=Mukta:wght@400;600;700&display=swap" rel="stylesheet">'

def head(title, desc, path, cta="#callback", noindex=False):
    return f'''<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(title)}</title>
<meta name="claude:search" content="Bromee home-help booking website page: {e(desc[:300])}">
<meta name="description" content="{e(desc)}">
<link rel="canonical" href="{SITE_URL}/{path}">
<meta property="og:title" content="{e(title)}"><meta property="og:description" content="{e(desc)}"><meta property="og:type" content="website">
<meta name="theme-color" content="#7a1f4b">{'<meta name="robots" content="noindex">' if noindex else ""}
<link rel="icon" href="assets/favicon.svg" type="image/svg+xml">
{FONTS}
<link rel="stylesheet" href="assets/style.css">
</head><body>
<header><div class="wrap">
 <a class="logo" href="index.html"><svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true"><path d="M4 16 17 5l13 11v14H4z" fill="#ffb020"/><path d="M13 30v-8h8v8" fill="#7a1f4b"/></svg>bromee</a>
 <nav aria-label="Main"><a href="index.html#services">Services</a><a href="index.html#how">How it works</a><a href="about.html">About</a><a href="contact.html">Contact</a><span id="nav-account"><a href="login.html">Log in</a></span></nav>
 <a class="btn" href="{cta}">Get a call back</a>
</div></header>
<main>'''

def city_options(selected=""):
    return "".join(f'<option{" selected" if c["name"]==selected else ""}>{e(c["name"])}</option>' for c in D["cities"])
def service_options(selected=""):
    return "".join(f'<option{" selected" if s["name"]==selected else ""}>{e(s["name"])}</option>' for s in D["services"])

def callback(service="", city="", title="Tell us what you need", sub="Leave your number and we'll call you back with matching helper profiles. No payment needed for a call back."):
    return f'''<section class="cta" id="callback"><div class="wrap">
 <div><h2>{e(title)}</h2><p style="color:#fbe3ee;font-size:19px">{e(sub)}</p>
 <p style="color:#fbe3ee">Or browse <a style="color:#fff" href="index.html#services">all services</a>.</p></div>
 <form data-lead="callback" novalidate>
  <label><span>Your name</span><input id="cb-name" name="name" autocomplete="name" required></label>
  <label><span>Phone number</span><input id="cb-phone" name="phone" type="tel" inputmode="numeric" autocomplete="tel" placeholder="10-digit mobile number" required></label>
  <label><span>City</span><select id="cb-city" name="city">{city_options(city)}</select></label>
  <label><span>Service</span><select id="cb-service" name="service">{service_options(service)}</select></label>
  <label><span>Anything we should know? (optional)</span><textarea id="cb-message" name="message" placeholder="Timings, family size, veg/non-veg…"></textarea></label>
  <button class="btn" type="submit" style="width:100%">Request a call back</button>
  <p class="formmsg" role="status"></p>
 </form></div></section>'''

def footer(scripts=("app.js",)):
    svc_links = "".join(f'<li><a href="{s["slug"]}.html">{e(s["name"])}</a></li>' for s in D["services"])
    city_cols = "".join(
        f'<div><h4>{e(c["name"])}</h4><ul>' +
        "".join(f'<li><a href="{s["slug"]}-{c["slug"]}.html">{e(s["name"])} in {e(c["name"])}</a></li>' for s in D["services"]) +
        '</ul></div>' for c in D["cities"])
    year = datetime.date.today().year
    return f'''</main>
<footer><div class="wrap">
 <div class="fcols">
  <div><h4>Services</h4><ul>{svc_links}</ul></div>
  {city_cols}
  <div><h4>Bromee</h4><ul><li><a href="about.html">About us</a></li><li><a href="contact.html">Contact</a></li><li><a href="join.html">Join as a helper</a></li><li><a href="terms.html">Terms</a></li><li><a href="privacy.html">Privacy</a></li></ul>
   <p data-cfg-row hidden style="margin-top:12px">Call: <span data-cfg="supportPhone"></span></p>
   <p data-cfg-row hidden>Email: <span data-cfg="supportEmail"></span></p></div>
 </div>
 <p class="copy">© {year} Bromee. All rights reserved.</p>
</div></footer>
<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js"></script>
<script src="assets/config.js"></script>
<script src="assets/data.js"></script>
<script src="assets/core.js"></script>
{"".join(f'<script src="assets/{x}"></script>' for x in scripts)}
</body></html>'''

def svc_cards():
    out = []
    for s in D["services"]:
        out.append(f'''<a class="card svc" href="{s["slug"]}.html" data-svc-card="{s["slug"]}">
  <span class="ico">{icon(s["slug"])}</span><h3>{e(s["name"])}</h3>
  <span class="muted">{e(s["short_desc"] or "")}</span><span class="rating">New on Bromee</span>
  <span class="from">Book from {inr(min_fee(s["id"]))}</span></a>''')
    return f'<div class="grid">{"".join(out)}</div>'

HOW = '''<section id="how" class="band"><div class="wrap">
 <h2>Book a helper in 3 steps</h2><p class="muted" style="margin-bottom:28px">Most families get matching profiles within 24 hours.</p>
 <div class="steps">
  <div class="step"><h3>Pick a service and plan</h3><p>Choose part-time, 24-hour live-in or on-demand help in your city.</p></div>
  <div class="step"><h3>Meet verified profiles</h3><p>We share helpers who match your timings, language and needs. You choose who to hire.</p></div>
  <div class="step"><h3>Start, with a safety net</h3><p>Not happy? Ask for a free replacement any time during your plan.</p></div>
 </div></div></section>'''

WHY = '''<section><div class="wrap">
 <h2>Why families choose Bromee</h2>
 <div class="why" style="margin-top:28px">
  <div><h3>Verified helpers</h3><p>Every helper goes through Aadhaar and police verification and a phone interview before joining.</p></div>
  <div><h3>Free replacement</h3><p>If a helper isn't the right fit, we find you another one at no extra cost.</p></div>
  <div><h3>Clear pricing</h3><p>A small booking fee and service fee. You pay the helper's salary directly, and we never take a cut of it.</p></div>
  <div><h3>Real support</h3><p>Talk to a real person on call or WhatsApp whenever something needs fixing.</p></div>
 </div></div></section>'''

def faq_section(service_slug="", band=True):
    return f'''<section{' class="band"' if band else ''}><div class="wrap prose"><h2>Questions families ask</h2>
 <div id="faqs" data-service="{service_slug}"></div></div></section>'''

def write(name, body):
    (OUT / name).write_text(body)

# ---------------- index ----------------
def build_index():
    svc_opts = "".join(f'<option value="{s["slug"]}">{e(s["name"])}</option>' for s in D["services"])
    city_opts = '<option value="">Any city</option>' + "".join(f'<option value="{c["slug"]}">{e(c["name"])}</option>' for c in D["cities"])
    cities = ", ".join(c["name"] for c in D["cities"])
    desc = f"Hire verified maids, cooks, babysitters, japa maids and elderly caregivers in {cities}. Part-time, 24-hour and on-demand help with free replacement."
    body = head("Bromee | Verified maids, cooks, babysitters & caregivers", desc, "") + f'''
<section class="hero"><div class="wrap">
 <div>
  <h1>Trusted help for every home</h1>
  <p class="lead">Verified maids, cooks, babysitters, japa maids and elder caregivers, part-time or 24 hours, in {e(cities)}.</p>
  <form class="picker" id="picker">
   <label><span>I need a</span><select id="pk-service">{svc_opts}</select></label>
   <label><span>in</span><select id="pk-city">{city_opts}</select></label>
   <button class="btn" type="submit">See plans</button>
  </form>
 </div>
 <div class="art">{HERO_ART}</div>
</div></section>
<section id="services"><div class="wrap">
 <h2>What help do you need?</h2><p class="muted" style="margin-bottom:28px">Tap a service to see plans and prices in your city.</p>
 {svc_cards()}
</div></section>
{HOW}
<section><div class="wrap">
 <h2>Three ways to hire</h2>
 <div class="plans" style="margin-top:28px">
  <div class="card"><h3>Part-time</h3><p>A helper comes at fixed hours every day, usually 2 to 8 hours. Best for cleaning, cooking and babysitting.</p></div>
  <div class="card"><h3>24 hrs live-in</h3><p>A helper stays at your home and is there round the clock. Best for japa, elder care and busy homes.</p></div>
  <div class="card"><h3>On-demand</h3><p>Book help for a single visit with no monthly commitment, for a party, a deep clean or a sick day.</p></div>
 </div></div></section>
{WHY}
{faq_section()}
<section><div class="wrap" style="display:flex;gap:24px;flex-wrap:wrap;align-items:center;justify-content:space-between">
 <div style="max-width:640px"><h2>Looking for work as a helper?</h2><p class="muted">Join Bromee to find steady, well-paid work with good families near you. Registration is free.</p></div>
 <a class="btn" href="join.html">Join as a helper</a></div></section>
{callback()}
''' + footer()
    write("index.html", body)

# ---------------- service + city pages ----------------
def service_page(s, c=None):
    t = SERVICES_TEXT.get(s["slug"], dict(h=s["name"], intro=s["short_desc"] or "", tasks=[]))
    if c:
        ps = plans_for(s["id"], c["id"])
        lo = min(p["booking_fee"] for p in ps); sal = [p for p in ps if p["salary_min"]]
        sal_txt = f" Helpers' salaries in {c['name']} usually range from {inr(min(p['salary_min'] for p in sal))} to {inr(max(p['salary_max'] for p in sal))} a month, paid by you directly." if sal else ""
        title = f"{s['name']} in {c['name']} | Verified & background-checked | Bromee"
        h1 = f"{s['name']} in {c['name']}"
        intro = f"{t['intro']} Now available across {c['name']}, {c['state']}, with booking from {inr(lo)}."
        desc = f"Hire a verified {s['name'].lower()} in {c['name']}. Part-time, 24-hour live-in and on-demand plans from {inr(lo)}, with free replacement.{sal_txt}"
        path = f"{s['slug']}-{c['slug']}.html"
        crumbs = f'<a href="index.html">Home</a> › <a href="{s["slug"]}.html">{e(s["name"])}</a> › {e(c["name"])}'
        extra = f'<p class="muted">{e(sal_txt.strip())}</p>' if sal_txt else ""
    else:
        title = f"{s['name']} services | Verified helpers at home | Bromee"
        h1 = t["h"]; intro = t["intro"]
        desc = f"{t['intro']} Book a verified {s['name'].lower()} from {inr(min_fee(s['id']))}, with free replacement."
        path = f"{s['slug']}.html"; crumbs = f'<a href="index.html">Home</a> › {e(s["name"])}'; extra = ""
    tasks = "".join(f"<li>{e(x)}</li>" for x in t["tasks"])
    other_cities = " · ".join(f'<a href="{s["slug"]}-{x["slug"]}.html">{e(x["name"])}</a>' for x in D["cities"] if not c or x["id"] != c["id"])
    body = head(title, desc, path) + f'''
<section class="hero" style="padding-bottom:48px"><div class="wrap">
 <div><p class="crumbs">{crumbs}</p><h1>{e(h1)}</h1><p class="lead">{e(intro)}</p>
  <a class="btn" href="#plans-sec">See plans</a> <a class="btn alt" href="#callback" style="margin-left:8px">Get a call back</a></div>
 <div class="art svcart" style="color:#ffb020;max-width:260px;justify-self:center">{icon(s["slug"]).replace('stroke-width="1.8"','stroke-width="1.4"')}</div>
</div></section>
<section id="plans-sec"><div class="wrap">
 <h2>Plans in <span data-cityname>{e(c["name"]) if c else ""}</span></h2>
 {"" if c else '<div class="citybar" id="citybar" role="group" aria-label="Choose your city"></div>'}
 <div class="plans" id="plans" data-service="{s["slug"]}" data-city="{c["slug"] if c else ""}"></div>
 {extra}
</div></section>
<section class="band"><div class="wrap" style="display:grid;gap:32px;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr))">
 <div><h2>What your {e(s["name"].lower())} can do</h2><div class="plan"><ul>{tasks}</ul></div></div>
 <div><h2>How we pick helpers</h2><p>Each helper is checked with Aadhaar and police verification, interviewed on the phone, and matched to your timings and language.</p>
 <p>You meet and choose the helper. If it doesn't work out, ask for a free replacement from your account.</p></div>
</div></section>
{faq_section(s["slug"], band=False)}
<section><div class="wrap"><h3>{e(s["name"])} in other cities</h3><p>{other_cities}</p></div></section>
{callback(service=s["name"], city=c["name"] if c else "", title=f"Need a {s['name'].lower()}{' in ' + c['name'] if c else ''}?")}
''' + footer()
    write(path, body)
    return path

# ---------------- simple pages ----------------
def simple(path, title, desc, h1, inner, cta=True):
    write(path, head(title, desc, path) + f'''
<section class="hero" style="padding-bottom:40px"><div class="wrap" style="display:block"><h1>{e(h1)}</h1></div></section>
<section><div class="wrap prose">{inner}</div></section>
{callback() if cta else ""}''' + footer())

def build_pages():
    simple("about.html", "About Bromee", "Bromee connects families with verified domestic helpers.", "About Bromee", '''
<p>Bromee helps families find trusted domestic help: maids, cooks, all-rounders, babysitters, japa maids and caregivers for elders.</p>
<h2>What we believe</h2>
<p>Good help at home should be safe, fair and simple to find. That's why every helper is verified, families can ask for a free replacement, and helpers keep their full salary.</p>
<h2>For helpers</h2>
<p>We help domestic workers find steady work with respectful families, with no fee taken from their salary. <a href="join.html">Join as a helper</a>.</p>''')

    simple("contact.html", "Contact Bromee", "Talk to the Bromee team about hiring a helper or joining as one.", "Contact us", f'''
<p>Fill in the form below and our team will call you back. You can also reach us here:</p>
<p data-cfg-row hidden>Phone: <b data-cfg="supportPhone"></b></p>
<p data-cfg-row hidden>Email: <b data-cfg="supportEmail"></b></p>
<h2 id="helper">Want to work as a helper?</h2>
<p>Use the <a href="join.html">full helper registration form</a> to upload your documents, or just leave your name and number here and we'll call you. Registration is free.</p>
<form data-lead="refer_worker" class="card" novalidate style="max-width:560px">
 <label><span>Your name</span><input id="hw-name" name="name" autocomplete="name"></label>
 <label><span>Phone number</span><input id="hw-phone" name="phone" type="tel" inputmode="numeric" autocomplete="tel" placeholder="10-digit mobile number"></label>
 <label><span>City</span><select id="hw-city" name="city">{city_options()}</select></label>
 <label><span>Work you do</span><select id="hw-service" name="service">{service_options()}</select></label>
 <button class="btn" type="submit">Register my interest</button>
 <p class="formmsg" role="status"></p>
</form>''')

    simple("terms.html", "Terms of service | Bromee", "Bromee terms of service.", "Terms of service", '''
<p class="note">Draft: have a lawyer review this page before launch.</p>
<h2>Our role</h2><p>Bromee introduces families to independent domestic helpers. The family and the helper agree on duties, timings and salary between themselves.</p>
<h2>Fees</h2><p>The booking fee shown on each plan is paid to Bromee when you book. Any monthly service fee is shown before you pay. Helpers' salaries are paid by the family directly to the helper.</p>
<h2>Replacements and cancellations</h2><p>You can request a replacement or cancel from your account. Refund rules for booking fees will be shown at checkout.</p>
<h2>Contact</h2><p>Questions about these terms? <a href="contact.html">Contact us</a>.</p>''', cta=False)

    simple("privacy.html", "Privacy policy | Bromee", "How Bromee handles your personal information.", "Privacy policy", '''
<p class="note">Draft: have a lawyer review this page before launch, including India's DPDP Act requirements.</p>
<h2>What we collect</h2><p>Your name, phone number, email, city and address when you book or ask for a call back. For helpers, identity and verification documents, which are stored privately and seen only by our verification team.</p>
<h2>How we use it</h2><p>To match you with helpers, process bookings and payments, and contact you about your service. We do not sell your data.</p>
<h2>Your choices</h2><p>You can ask us to correct or delete your information at any time through the <a href="contact.html">contact page</a>.</p>''', cta=False)

    write("404.html", head("Page not found | Bromee", "This page doesn't exist.", "404.html") + '''
<section class="hero"><div class="wrap" style="display:block"><h1>We couldn't find that page</h1><p class="lead">It may have moved. Start from the home page.</p><a class="btn" href="index.html">Go home</a></div></section>''' + footer())

def build_assets(paths):
    (OUT / "assets").mkdir(exist_ok=True)
    (OUT / "assets/data.js").write_text("window.BROMEE_DATA=" + json.dumps(D, ensure_ascii=False) + ";\n")
    (OUT / "assets/favicon.svg").write_text('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 34 34"><rect width="34" height="34" rx="8" fill="#7a1f4b"/><path d="M5 17 17 7l12 10v12H5z" fill="#ffb020"/><path d="M13.5 29v-7h7v7" fill="#7a1f4b"/></svg>')
    today = datetime.date.today().isoformat()
    urls = "".join(f"<url><loc>{SITE_URL}/{p}</loc><lastmod>{today}</lastmod></url>" for p in [""] + paths)
    (OUT / "sitemap.xml").write_text(f'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{urls}</urlset>')
    (OUT / "robots.txt").write_text(f"User-agent: *\nAllow: /\nSitemap: {SITE_URL}/sitemap.xml\n")

# ---------------- app pages (login, booking, my bookings, join, admin) ----------------
def app_page(path, title, h1, sub, inner, scripts):
    write(path, head(title, sub, path, cta="index.html#callback", noindex=True) + f'''
<section class="apphero"><div class="wrap"><h1 style="font-size:clamp(30px,5vw,44px)">{e(h1)}</h1><p>{e(sub)}</p></div></section>
<section style="padding-top:40px"><div class="wrap">{inner}</div></section>''' + footer(scripts))

def build_app():
    app_page("login.html", "Log in | Bromee", "Welcome to Bromee", "Log in or create an account to book and track your helper.", '''
<div class="authbox" id="auth">
 <div id="auth-tabs"><button type="button" data-tab="login" aria-pressed="true">Log in</button><button type="button" data-tab="signup" aria-pressed="false">Create account</button></div>
 <div data-mode="login" class="card">
  <button type="button" class="btn gbtn" id="google-btn"><svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>Continue with Google</button>
  <p class="or">or with email</p>
  <form id="login-form" novalidate>
   <label><span>Email</span><input id="li-email" type="email" autocomplete="email" required></label>
   <label><span>Password</span><input id="li-pass" type="password" autocomplete="current-password" required></label>
   <button class="btn" type="submit" style="width:100%">Log in</button>
   <p class="formmsg" id="login-msg" role="status"></p>
   <p class="small"><a href="#" id="forgot-link">Forgot password?</a></p>
  </form>
 </div>
 <div data-mode="signup" class="card" hidden>
  <form id="signup-form" novalidate>
   <label><span>Your name</span><input id="su-name" autocomplete="name" required></label>
   <label><span>Email</span><input id="su-email" type="email" autocomplete="email" required></label>
   <label><span>Password (8+ characters)</span><input id="su-pass" type="password" autocomplete="new-password" required></label>
   <button class="btn" type="submit" style="width:100%">Create account</button>
   <p class="formmsg" id="signup-msg" role="status"></p>
   <p class="small muted">By signing up you agree to our <a href="terms.html">terms</a> and <a href="privacy.html">privacy policy</a>.</p>
  </form>
 </div>
 <div data-mode="forgot" class="card" hidden>
  <form id="forgot-form" novalidate><h3>Reset your password</h3>
   <label><span>Email</span><input id="fp-email" type="email" autocomplete="email" required></label>
   <button class="btn" type="submit" style="width:100%">Send reset link</button>
   <p class="formmsg" id="forgot-msg" role="status"></p></form>
 </div>
 <div data-mode="newpass" class="card" hidden>
  <form id="newpass-form" novalidate><h3>Choose a new password</h3>
   <label><span>New password (8+ characters)</span><input id="np-pass" type="password" autocomplete="new-password" required></label>
   <button class="btn" type="submit" style="width:100%">Save password</button>
   <p class="formmsg" id="newpass-msg" role="status"></p></form>
 </div>
</div>''', ("login.js",))

    app_page("book.html", "Book a helper | Bromee", "Book a helper", "Choose your plan, tell us about your home, and pay the booking fee.", '''
<p id="bk-loading">Loading…</p>
<form id="book-form" novalidate><div class="booklayout" id="book" hidden>
 <div>
  <h2>1. Your plan</h2>
  <div class="two"><label><span>Service</span><select id="bk-service"></select></label><label><span>City</span><select id="bk-city"></select></label></div>
  <div id="bk-plans" role="radiogroup" aria-label="Plan"></div>
  <h2 style="margin-top:32px">2. Your details</h2>
  <div class="two"><label><span>Your name</span><input id="bk-name" autocomplete="name"></label>
   <label><span>Phone number</span><input id="bk-phone" type="tel" inputmode="numeric" autocomplete="tel" placeholder="10-digit mobile number"></label></div>
  <label><span>House / flat, street</span><input id="bk-line1" autocomplete="street-address"></label>
  <div class="two"><label><span>Area / locality</span><input id="bk-area"></label><label><span>Pincode</span><input id="bk-pin" inputmode="numeric" autocomplete="postal-code"></label></div>
  <div class="two"><label><span>Start date</span><input id="bk-start" type="date"></label>
   <label><span>Preferred time</span><select id="bk-time"><option value="">Any time</option><option>Early morning (6–9 am)</option><option>Morning (9 am–12 pm)</option><option>Afternoon (12–4 pm)</option><option>Evening (4–8 pm)</option><option>Full day / live-in</option></select></label></div>
  <div class="two"><label><span>People in the house</span><input id="bk-family" type="number" min="1" max="20" inputmode="numeric"></label><span></span></div>
  <label><span>Anything else? (diet, kids, pets, language)</span><textarea id="bk-req"></textarea></label>
 </div>
 <aside class="card"><h2 style="font-size:26px">3. Summary</h2><div id="bk-summary"></div>
  <button class="btn" id="bk-pay" type="submit" style="width:100%;margin-top:16px">Continue</button>
  <p class="formmsg" id="bk-msg" role="status"></p>
  <p class="small muted">Secure payment by Razorpay: UPI, cards, net banking. You pay the helper's salary directly to them.</p></aside>
</div></form>''', ("pay.js", "book.js"))

    app_page("bookings.html", "My bookings | Bromee", "My bookings", "Track your helper, pay, ask for a replacement or leave a review.", '''
<p class="formmsg ok card" id="paid-note" hidden></p>
<div class="booklayout"><div id="my-bookings"><p>Loading…</p></div>
<aside class="card"><h3>My details</h3><form id="profile-form" novalidate>
 <p class="small muted">Signed in as <span id="pf-email"></span></p>
 <label><span>Name</span><input id="pf-name" autocomplete="name"></label>
 <label><span>Phone</span><input id="pf-phone" type="tel" inputmode="numeric" autocomplete="tel"></label>
 <button class="btn" type="submit">Save</button><p class="formmsg" id="pf-msg" role="status"></p></form>
 <p style="margin-top:16px"><a class="btn alt" href="index.html#services">Book another helper</a></p></aside></div>''', ("pay.js", "bookings.js"))

    app_page("join.html", "Join as a helper | Bromee", "Work with Bromee", "Register as a helper to find steady, well-paid work with good families. It's free.", '''
<form id="join-form" class="narrow" novalidate>
 <h2>About you</h2>
 <div class="two"><label><span>Full name</span><input id="jw-name" autocomplete="name"></label>
  <label><span>Phone number</span><input id="jw-phone" type="tel" inputmode="numeric" autocomplete="tel" placeholder="10-digit mobile number"></label></div>
 <div class="two"><label><span>Gender</span><select id="jw-gender"><option value="">Prefer not to say</option><option>Female</option><option>Male</option><option>Other</option></select></label>
  <label><span>Age</span><input id="jw-age" type="number" min="18" max="75" inputmode="numeric"></label></div>
 <div class="two"><label><span>City</span><select id="jw-city"></select></label><label><span>Area you live in</span><input id="jw-area"></label></div>
 <h2 style="margin-top:24px">Your work</h2>
 <fieldset><legend>Work you can do</legend><div class="chips" id="jw-skills"></div></fieldset>
 <fieldset><legend>Languages you speak</legend><div class="chips" id="jw-langs"></div></fieldset>
 <div class="two"><label><span>Years of experience</span><input id="jw-exp" type="number" min="0" max="50" inputmode="numeric"></label>
  <label><span>Expected salary (₹/month)</span><input id="jw-salary" type="number" min="0" inputmode="numeric"></label></div>
 <label><span>Work timing</span><select id="jw-shift"><option value="part_time">Part-time (few hours a day)</option><option value="full_time_24h">24 hrs live-in</option><option value="on_demand">On-demand visits</option></select></label>
 <label><span>Tell families about yourself (optional)</span><textarea id="jw-bio"></textarea></label>
 <h2 style="margin-top:24px">Documents</h2>
 <p class="small muted">Photos or PDF, up to 5 MB each. Only our verification team can see them.</p>
 <label><span>Aadhaar card (required)</span><input id="jw-aadhaar" type="file" accept="image/jpeg,image/png,image/webp,application/pdf"></label>
 <label><span>Your photo (optional)</span><input id="jw-photo" type="file" accept="image/jpeg,image/png,image/webp"></label>
 <label><span>Police verification certificate (optional)</span><input id="jw-police" type="file" accept="image/jpeg,image/png,image/webp,application/pdf"></label>
 <label class="chk"><input type="checkbox" id="jw-consent"> I agree that Bromee can check my documents and do a police verification.</label>
 <button class="btn" id="jw-submit" type="submit" style="margin-top:16px">Register as a helper</button>
 <p class="formmsg" id="jw-msg" role="status"></p>
</form>''', ("join.js",))

    app_page("admin.html", "Admin | Bromee", "Admin", "Bookings, helpers, enquiries and prices.", '''
<nav id="admin-tabs" aria-label="Admin sections"><a href="#dashboard">Dashboard</a><a href="#bookings">Bookings</a><a href="#workers">Helpers</a><a href="#leads">Enquiries</a><a href="#prices">Prices</a></nav>
<div id="admin"><p>Loading…</p></div>''', ("admin.js",))

if __name__ == "__main__":
    OUT.mkdir(exist_ok=True)
    build_index()
    paths = []
    for s in D["services"]:
        paths.append(service_page(s))
        for c in D["cities"]:
            paths.append(service_page(s, c))
    build_pages()
    build_app()
    paths += ["about.html", "contact.html", "terms.html", "privacy.html"]
    build_assets(paths)
    print(f"Built {len(paths)+2} pages into {OUT}")
