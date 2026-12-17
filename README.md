# Bromee

A website for booking verified domestic help (maids, cooks, all-rounders, babysitters, japa maids, elderly care) in Delhi, Noida, Gurgaon, Bangalore and Pune.

- **Frontend:** plain HTML, CSS and JavaScript in `site/`. No build step needed to host it.
- **Backend:** Supabase (database, login, file storage) and a Razorpay Edge Function.

## What's in the site

| Page | What it does |
|---|---|
| `index.html` | Homepage: service picker, services, how it works, FAQs, call-back form |
| `<service>.html`, `<service>-<city>.html` | 6 service pages + 30 city pages for Google, with live prices |
| `login.html` | Email/password sign-up and login, Google login, password reset |
| `book.html` | Booking: plan → details/address → pay the booking fee with Razorpay |
| `bookings.html` | My bookings: status timeline, pay, cancel, request replacement, rate helper, edit profile |
| `join.html` | Helper registration with Aadhaar / photo / police certificate upload (private) |
| `admin.html` | Admin: dashboard, bookings (assign helpers, change status), helper verification, enquiries, prices |
| `about`, `contact`, `terms`, `privacy` | Info pages (terms and privacy are drafts; get legal review) |

## Settings

Edit `site/assets/config.js`: WhatsApp number, support phone, support email. The Supabase URL and publishable key are already filled in; the publishable key is safe to be public.

## Hosting (free)

Cloudflare Pages: Workers & Pages → Create → Pages → connect this GitHub repo.
Set **Build command** to empty and **Build output directory** to `site`. Every push redeploys.

## Supabase setup checklist

1. **Auth → URL Configuration:** set Site URL to your live address and add it to Redirect URLs (needed for email confirmation, Google login and password reset).
2. **Auth → Providers → Google** (optional): add Google OAuth client ID and secret.
3. **Edge Functions → Secrets:** `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` (start with test keys).
4. **Make yourself admin** (SQL Editor), after signing up once:
   `update profiles set role = 'admin' where email = 'you@example.com';`

## Database

`supabase/migrations/` holds the SQL already applied to the live project:
tables, row-level security, triggers (booking numbers, price taken from plan, status history, payment confirms booking), storage buckets and starter data.

## Adding cities or services

1. Add them in Supabase (`cities`, `services`, `plans` tables). Prices change on the site immediately.
2. For new SEO pages, refresh `build/data.json` from Supabase and run `python3 build/build.py`, then push.

## Tests

`test/flows.py` clicks through booking, my bookings, login, helper registration and admin with a stand-in Supabase (`test/mock-supabase.js`):
`pip install playwright && playwright install chromium && python3 test/flows.py`
