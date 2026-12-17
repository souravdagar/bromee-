-- =====================================================================
--  BROMEE — complete Supabase backend
--  Paste this whole file into Supabase → SQL Editor → New query → Run.
--  Safe to run on a fresh project. Creates:
--    tables, security rules (RLS), signup trigger, booking numbers,
--    rating averages, storage buckets, admin helpers and starter data.
-- =====================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------
-- 1. TYPES
-- ---------------------------------------------------------------------
create type user_role       as enum ('customer', 'worker', 'admin');
create type shift_type      as enum ('part_time', 'full_time_24h', 'on_demand');
create type booking_status  as enum ('pending_payment', 'confirmed', 'worker_assigned',
                                     'active', 'completed', 'cancelled', 'replacement_requested');
create type payment_status  as enum ('created', 'paid', 'failed', 'refunded');
create type worker_status   as enum ('applied', 'verifying', 'verified', 'rejected', 'inactive');
create type lead_type       as enum ('contact', 'refer_worker', 'worker_insurance', 'callback');

-- ---------------------------------------------------------------------
-- 2. HELPER: updated_at stamp
-- ---------------------------------------------------------------------
create or replace function set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ---------------------------------------------------------------------
-- 3. PROFILES (one row per signed-up user, created automatically)
-- ---------------------------------------------------------------------
create table profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text,
  phone       text,
  email       text,
  role        user_role not null default 'customer',
  city_id     uuid,
  avatar_url  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger profiles_updated before update on profiles
  for each row execute function set_updated_at();

-- Is the current user an admin?  (security definer avoids RLS recursion)
create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin');
$$;

-- Create a profile whenever someone signs up (email, Google or phone)
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, full_name, email, phone, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'),
    new.email,
    new.phone,
    new.raw_user_meta_data->>'avatar_url'
  );
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();

-- Stop normal users from making themselves admin
create or replace function protect_role() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- auth.uid() is null in the SQL Editor / server key, so the owner can still set roles there
  if new.role is distinct from old.role and auth.uid() is not null and not is_admin() then
    raise exception 'Only an admin can change roles';
  end if;
  return new;
end $$;
create trigger profiles_protect_role before update on profiles
  for each row execute function protect_role();

-- ---------------------------------------------------------------------
-- 4. CATALOG: cities, services, plans
-- ---------------------------------------------------------------------
create table cities (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique,
  slug       text not null unique,          -- used in SEO urls: /maid-service-bangalore
  state      text,
  is_active  boolean not null default true,
  created_at timestamptz not null default now()
);

alter table profiles
  add constraint profiles_city_fk foreign key (city_id) references cities(id) on delete set null;

create table services (
  id           uuid primary key default gen_random_uuid(),
  name         text not null unique,        -- "Cook", "House Maid" ...
  slug         text not null unique,        -- "cook", "maid-service"
  short_desc   text,
  description  text,
  icon         text,                        -- emoji or image url
  sort_order   int not null default 0,
  is_active    boolean not null default true,
  created_at   timestamptz not null default now()
);

-- A plan = service + city + shift + price
create table plans (
  id               uuid primary key default gen_random_uuid(),
  service_id       uuid not null references services(id) on delete cascade,
  city_id          uuid not null references cities(id) on delete cascade,
  name             text not null,           -- "Part-time 4 hrs/day"
  shift            shift_type not null,
  hours_per_day    int,
  salary_min       int,                     -- what the helper earns per month (₹)
  salary_max       int,
  booking_fee      int not null default 49, -- what the customer pays you now (₹)
  monthly_fee      int not null default 0,  -- your platform fee per month (₹)
  features         text[] not null default '{}',
  is_active        boolean not null default true,
  created_at       timestamptz not null default now()
);
create index plans_service_city_idx on plans(service_id, city_id) where is_active;

-- ---------------------------------------------------------------------
-- 5. WORKERS (helpers)
-- ---------------------------------------------------------------------
create table workers (
  id                 uuid primary key default gen_random_uuid(),
  profile_id         uuid unique references profiles(id) on delete set null, -- if they have a login
  full_name          text not null,
  phone              text not null,
  gender             text,
  age                int check (age between 18 and 75),
  city_id            uuid references cities(id) on delete set null,
  area               text,
  languages          text[] not null default '{}',
  skills             uuid[] not null default '{}',     -- service ids they can do
  experience_years   int not null default 0,
  expected_salary    int,
  available_shift    shift_type,
  photo_url          text,
  bio                text,
  status             worker_status not null default 'applied',
  aadhaar_verified   boolean not null default false,
  police_verified    boolean not null default false,
  is_available       boolean not null default true,
  referred_by        uuid references profiles(id) on delete set null,
  admin_notes        text,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create trigger workers_updated before update on workers
  for each row execute function set_updated_at();
create index workers_city_status_idx on workers(city_id, status);

-- ID documents (files live in the private "worker-docs" bucket)
create table worker_documents (
  id          uuid primary key default gen_random_uuid(),
  worker_id   uuid not null references workers(id) on delete cascade,
  doc_type    text not null,               -- 'aadhaar', 'police_verification', 'photo'
  file_path   text not null,               -- path inside storage bucket
  verified    boolean not null default false,
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 6. ADDRESSES & BOOKINGS
-- ---------------------------------------------------------------------
create table addresses (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references profiles(id) on delete cascade,
  label       text default 'Home',
  line1       text not null,
  line2       text,
  area        text,
  city_id     uuid references cities(id) on delete set null,
  pincode     text,
  lat         double precision,
  lng         double precision,
  is_default  boolean not null default false,
  created_at  timestamptz not null default now()
);

create sequence booking_seq start 1001;

create table bookings (
  id               uuid primary key default gen_random_uuid(),
  booking_no       text not null unique
                     default ('BRM' || to_char(now(), 'YYMM') || nextval('booking_seq')),
  user_id          uuid not null references profiles(id) on delete cascade,
  plan_id          uuid not null references plans(id),
  service_id       uuid not null references services(id),
  city_id          uuid not null references cities(id),
  address_id       uuid references addresses(id) on delete set null,
  worker_id        uuid references workers(id) on delete set null,
  status           booking_status not null default 'pending_payment',
  start_date       date not null,
  preferred_time   text,                    -- "7am - 11am"
  family_size      int,
  requirements     text,                    -- "veg only, 2 kids, no pets" ...
  contact_name     text not null,
  contact_phone    text not null,
  booking_fee      int not null,            -- copied from plan at booking time
  cancel_reason    text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create trigger bookings_updated before update on bookings
  for each row execute function set_updated_at();
create index bookings_user_idx on bookings(user_id, created_at desc);
create index bookings_status_idx on bookings(status);

-- Fill service/city/fee from the plan automatically, so the app can't fake a price
create or replace function bookings_fill_from_plan() returns trigger
language plpgsql security definer set search_path = public as $$
declare p plans;
begin
  select * into p from plans where id = new.plan_id and is_active;
  if not found then raise exception 'Plan not available'; end if;
  new.service_id  := p.service_id;
  new.city_id     := p.city_id;
  new.booking_fee := p.booking_fee;
  if new.booking_fee = 0 then new.status := 'confirmed'; end if;
  return new;
end $$;
create trigger bookings_fill before insert on bookings
  for each row execute function bookings_fill_from_plan();

-- Customers may only cancel / ask replacement; everything else is admin-only
create or replace function bookings_guard_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- allow admins, the server key, and our own triggers (payment → confirmed)
  if is_admin() or auth.uid() is null or pg_trigger_depth() > 1 then return new; end if;
  if new.status not in ('cancelled', 'replacement_requested')
     or new.worker_id  is distinct from old.worker_id
     or new.plan_id    is distinct from old.plan_id
     or new.booking_fee is distinct from old.booking_fee
     or new.user_id    is distinct from old.user_id then
    raise exception 'You can only cancel or request a replacement';
  end if;
  return new;
end $$;
create trigger bookings_guard before update on bookings
  for each row execute function bookings_guard_update();

-- Status history, filled automatically
create table booking_events (
  id          bigint generated always as identity primary key,
  booking_id  uuid not null references bookings(id) on delete cascade,
  status      booking_status not null,
  note        text,
  created_by  uuid default auth.uid(),
  created_at  timestamptz not null default now()
);
create or replace function log_booking_status() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into booking_events (booking_id, status, note)
    values (new.id, new.status, new.cancel_reason);
  end if;
  return new;
end $$;
create trigger bookings_log after insert or update on bookings
  for each row execute function log_booking_status();

-- ---------------------------------------------------------------------
-- 7. PAYMENTS (Razorpay) — written only by the server (Edge Function)
-- ---------------------------------------------------------------------
create table payments (
  id                   uuid primary key default gen_random_uuid(),
  booking_id           uuid not null references bookings(id) on delete cascade,
  user_id              uuid not null references profiles(id) on delete cascade,
  amount               int not null,               -- in rupees
  currency             text not null default 'INR',
  status               payment_status not null default 'created',
  razorpay_order_id    text unique,
  razorpay_payment_id  text unique,
  razorpay_signature   text,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create trigger payments_updated before update on payments
  for each row execute function set_updated_at();

-- When a payment becomes 'paid', confirm the booking
create or replace function payment_confirms_booking() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'paid' and (tg_op = 'INSERT' or old.status <> 'paid') then
    update bookings set status = 'confirmed'
    where id = new.booking_id and status = 'pending_payment';
  end if;
  return new;
end $$;
create trigger payments_confirm after insert or update on payments
  for each row execute function payment_confirms_booking();

-- ---------------------------------------------------------------------
-- 8. REVIEWS
-- ---------------------------------------------------------------------
create table reviews (
  id           uuid primary key default gen_random_uuid(),
  booking_id   uuid unique references bookings(id) on delete cascade,
  user_id      uuid not null references profiles(id) on delete cascade,
  worker_id    uuid references workers(id) on delete set null,
  service_id   uuid references services(id) on delete set null,
  rating       int not null check (rating between 1 and 5),
  comment      text,
  is_public    boolean not null default true,
  created_at   timestamptz not null default now()
);

-- Only allow a review on your own completed/active booking; fill worker & service
create or replace function reviews_fill() returns trigger
language plpgsql security definer set search_path = public as $$
declare b bookings;
begin
  if new.booking_id is not null then
    select * into b from bookings where id = new.booking_id;
    if b.user_id <> new.user_id then raise exception 'Not your booking'; end if;
    if b.status not in ('active', 'completed') then
      raise exception 'You can review once the service has started';
    end if;
    new.worker_id  := b.worker_id;
    new.service_id := b.service_id;
  end if;
  return new;
end $$;
create trigger reviews_fill_trg before insert on reviews
  for each row execute function reviews_fill();

-- Average ratings per service (shown on the homepage cards)
create view service_ratings as
select s.id as service_id, s.name,
       coalesce(round(avg(r.rating)::numeric, 1), 0) as avg_rating,
       count(r.id) as review_count
from services s
left join reviews r on r.service_id = s.id and r.is_public
group by s.id, s.name;

-- Public worker list: safe fields only, verified workers only
create view public_workers as
select w.id, w.full_name, w.gender, w.city_id, w.area, w.languages, w.skills,
       w.experience_years, w.photo_url, w.bio, w.is_available,
       w.aadhaar_verified, w.police_verified,
       coalesce(round(avg(r.rating)::numeric, 1), 0) as avg_rating,
       count(r.id) as review_count
from workers w
left join reviews r on r.worker_id = w.id and r.is_public
where w.status = 'verified'
group by w.id;

-- ---------------------------------------------------------------------
-- 9. MARKETING CONTENT & LEADS
-- ---------------------------------------------------------------------
create table testimonials (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  city        text,
  text        text not null,
  rating      int check (rating between 1 and 5),
  photo_url   text,
  is_active   boolean not null default true,
  sort_order  int not null default 0,
  created_at  timestamptz not null default now()
);

create table faqs (
  id          uuid primary key default gen_random_uuid(),
  question    text not null,
  answer      text not null,
  service_id  uuid references services(id) on delete cascade,   -- null = general FAQ
  sort_order  int not null default 0,
  is_active   boolean not null default true
);

-- Contact form, refer-a-worker, insurance, call-me-back (no login needed)
create table leads (
  id          uuid primary key default gen_random_uuid(),
  type        lead_type not null,
  name        text not null,
  phone       text not null check (length(regexp_replace(phone, '\D', '', 'g')) between 10 and 13),
  email       text,
  city        text,
  service     text,
  message     text,
  user_id     uuid default auth.uid() references profiles(id) on delete set null,
  handled     boolean not null default false,
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 10. ROW LEVEL SECURITY (who can read/write what)
-- ---------------------------------------------------------------------
alter table profiles          enable row level security;
alter table cities            enable row level security;
alter table services          enable row level security;
alter table plans             enable row level security;
alter table workers           enable row level security;
alter table worker_documents  enable row level security;
alter table addresses         enable row level security;
alter table bookings          enable row level security;
alter table booking_events    enable row level security;
alter table payments          enable row level security;
alter table reviews           enable row level security;
alter table testimonials      enable row level security;
alter table faqs              enable row level security;
alter table leads             enable row level security;

-- Profiles: see/edit yourself; admins see all
create policy "own profile read"   on profiles for select using (id = auth.uid() or is_admin());
create policy "own profile update" on profiles for update using (id = auth.uid() or is_admin());

-- Public catalog: everyone reads active rows; admins manage
create policy "cities read"    on cities    for select using (is_active or is_admin());
create policy "cities admin"   on cities    for all    using (is_admin()) with check (is_admin());
create policy "services read"  on services  for select using (is_active or is_admin());
create policy "services admin" on services  for all    using (is_admin()) with check (is_admin());
create policy "plans read"     on plans     for select using (is_active or is_admin());
create policy "plans admin"    on plans     for all    using (is_admin()) with check (is_admin());
create policy "testimonials read"  on testimonials for select using (is_active or is_admin());
create policy "testimonials admin" on testimonials for all using (is_admin()) with check (is_admin());
create policy "faqs read"      on faqs      for select using (is_active or is_admin());
create policy "faqs admin"     on faqs      for all    using (is_admin()) with check (is_admin());

-- Workers: anyone can apply (insert as 'applied'); a worker sees own row; admins all
create policy "worker apply" on workers for insert
  with check (status = 'applied' and not aadhaar_verified and not police_verified);
create policy "worker own read" on workers for select
  using (profile_id = auth.uid() or is_admin()
         or exists (select 1 from bookings b where b.worker_id = workers.id and b.user_id = auth.uid()));
create policy "worker admin" on workers for update using (is_admin()) with check (is_admin());
create policy "worker admin delete" on workers for delete using (is_admin());

create policy "docs own" on worker_documents for select
  using (is_admin() or exists (select 1 from workers w where w.id = worker_id and w.profile_id = auth.uid()));
create policy "docs insert" on worker_documents for insert
  with check (not verified);
create policy "docs admin" on worker_documents for all using (is_admin()) with check (is_admin());

-- Addresses: only yours
create policy "addresses own" on addresses for all
  using (user_id = auth.uid() or is_admin()) with check (user_id = auth.uid() or is_admin());

-- Bookings: create & see your own; update guarded by trigger above
create policy "bookings read"   on bookings for select using (user_id = auth.uid() or is_admin());
create policy "bookings create" on bookings for insert
  with check (user_id = auth.uid() and status in ('pending_payment', 'confirmed') and worker_id is null);
create policy "bookings update" on bookings for update using (user_id = auth.uid() or is_admin());
create policy "bookings admin delete" on bookings for delete using (is_admin());

create policy "events read" on booking_events for select
  using (is_admin() or exists (select 1 from bookings b where b.id = booking_id and b.user_id = auth.uid()));

-- Payments: users can only read their own. Writes come from the Edge Function (service key).
create policy "payments read" on payments for select using (user_id = auth.uid() or is_admin());

-- Reviews: public ones readable by all; write your own
create policy "reviews read"   on reviews for select using (is_public or user_id = auth.uid() or is_admin());
create policy "reviews create" on reviews for insert with check (user_id = auth.uid());
create policy "reviews admin"  on reviews for update using (is_admin());
create policy "reviews delete" on reviews for delete using (user_id = auth.uid() or is_admin());

-- Leads: anyone can submit; only admins read
create policy "leads submit" on leads for insert with check (not handled);
create policy "leads admin"  on leads for all using (is_admin()) with check (is_admin());

-- Views run with the owner's rights but only expose safe columns
grant select on public_workers, service_ratings to anon, authenticated;

-- ---------------------------------------------------------------------
-- 11. ADMIN DASHBOARD NUMBERS
-- ---------------------------------------------------------------------
create or replace function admin_stats() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only'; end if;
  return json_build_object(
    'bookings_today',   (select count(*) from bookings where created_at::date = current_date),
    'bookings_open',    (select count(*) from bookings where status in ('confirmed','replacement_requested')),
    'workers_pending',  (select count(*) from workers where status in ('applied','verifying')),
    'workers_verified', (select count(*) from workers where status = 'verified'),
    'revenue_month',    (select coalesce(sum(amount),0) from payments
                          where status = 'paid' and date_trunc('month', created_at) = date_trunc('month', now())),
    'leads_new',        (select count(*) from leads where not handled)
  );
end $$;

-- Assign a worker to a booking (admin)
create or replace function assign_worker(p_booking uuid, p_worker uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only'; end if;
  if not exists (select 1 from workers where id = p_worker and status = 'verified') then
    raise exception 'Worker is not verified';
  end if;
  update bookings set worker_id = p_worker, status = 'worker_assigned' where id = p_booking;
end $$;

-- ---------------------------------------------------------------------
-- 12. STORAGE BUCKETS
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public) values
  ('public-images', 'public-images', true),    -- service images, worker photos, testimonials
  ('worker-docs',   'worker-docs',   false)    -- Aadhaar, police verification (private)
on conflict (id) do nothing;

create policy "public images read" on storage.objects for select
  using (bucket_id = 'public-images');
create policy "public images admin write" on storage.objects for insert
  with check (bucket_id = 'public-images' and is_admin());
create policy "public images admin update" on storage.objects for update
  using (bucket_id = 'public-images' and is_admin());
create policy "public images admin delete" on storage.objects for delete
  using (bucket_id = 'public-images' and is_admin());

-- Anyone applying can upload docs, but only admins can open them
create policy "worker docs upload" on storage.objects for insert
  with check (bucket_id = 'worker-docs');
create policy "worker docs admin read" on storage.objects for select
  using (bucket_id = 'worker-docs' and is_admin());
create policy "worker docs admin delete" on storage.objects for delete
  using (bucket_id = 'worker-docs' and is_admin());

-- ---------------------------------------------------------------------
-- 13. STARTER DATA (edit freely)
-- ---------------------------------------------------------------------
insert into cities (name, slug, state) values
  ('Delhi',     'delhi',     'Delhi'),
  ('Noida',     'noida',     'Uttar Pradesh'),
  ('Gurgaon',   'gurgaon',   'Haryana'),
  ('Bangalore', 'bangalore', 'Karnataka'),
  ('Pune',      'pune',      'Maharashtra');

insert into services (name, slug, short_desc, icon, sort_order) values
  ('House Maid',   'maid-service',  'Cleaning, mopping, dishes and laundry', '🧹', 1),
  ('Cook',         'cook',          'Home-style meals, veg or non-veg',      '🍳', 2),
  ('All-Rounder',  'all-rounder',   'Cooking + cleaning + odd jobs',         '🏠', 3),
  ('Babysitter',   'babysitter',    'Trained help for your little ones',     '🧸', 4),
  ('Japa Maid',    'japa-maid',     'Newborn and new-mother care',           '👶', 5),
  ('Elderly Care', 'elderly-care',  'Caring support for elders at home',     '🧓', 6);

-- Plans: every service in every city, 3 shifts (adjust prices later in the dashboard)
insert into plans (service_id, city_id, name, shift, hours_per_day, salary_min, salary_max,
                   booking_fee, monthly_fee, features)
select s.id, c.id, v.name, v.shift, v.hours, v.smin, v.smax, v.fee, v.mfee, v.features
from services s cross join cities c
cross join (values
  ('Part-time',   'part_time'::shift_type,     4,  6000, 10000, 49,  299,
     array['Verified helper','Free replacement','Fixed daily timing']),
  ('24 hrs live-in','full_time_24h'::shift_type, 24, 12500, 20000, 99, 499,
     array['Stays at your home','Police verified','Free replacement for 3 months']),
  ('On-demand',   'on_demand'::shift_type,     2,  0, 0, 149, 0,
     array['Helper in 60 minutes','Pay per visit','No monthly commitment'])
) as v(name, shift, hours, smin, smax, fee, mfee, features);

insert into faqs (question, answer, sort_order) values
  ('How do I book a helper?', 'Pick a service, choose your city and plan, fill in your details and pay the small booking fee. We share matching profiles within 24 hours.', 1),
  ('What if I am not happy with the helper?', 'Request a free replacement from My Bookings at any time during your plan.', 2),
  ('Are helpers verified?', 'Every helper goes through Aadhaar and police verification and a phone interview before joining.', 3),
  ('Do you take a cut of the helper''s salary?', 'No. You pay the helper directly; we only charge a booking fee and a small monthly platform fee.', 4);

insert into testimonials (name, city, text, rating, sort_order) values
  ('Sample customer', 'Delhi', 'Replace this with a real review once you have customers.', 5, 1);

-- =====================================================================
-- DONE.  Make yourself admin after you sign up once:
--   update profiles set role = 'admin' where email = 'you@example.com';
-- =====================================================================
