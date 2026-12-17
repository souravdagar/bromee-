-- Applied after 001_setup.sql (already live on the bromee project)
revoke execute on function public.handle_new_user(), public.protect_role(), public.bookings_fill_from_plan(),
  public.bookings_guard_update(), public.log_booking_status(), public.payment_confirms_booking(),
  public.reviews_fill() from public, anon, authenticated;
revoke execute on function public.admin_stats(), public.assign_worker(uuid, uuid) from public, anon;
grant execute on function public.admin_stats(), public.assign_worker(uuid, uuid) to authenticated;
alter view public.service_ratings set (security_invoker = true);
drop view if exists public.public_workers;
create or replace function public.list_public_workers(p_city uuid default null, p_service uuid default null)
returns table (id uuid, full_name text, gender text, city_id uuid, area text, languages text[],
               skills uuid[], experience_years int, photo_url text, bio text, is_available boolean,
               aadhaar_verified boolean, police_verified boolean, avg_rating numeric, review_count bigint)
language sql stable security definer set search_path = public as $$
  select w.id, w.full_name, w.gender, w.city_id, w.area, w.languages, w.skills,
         w.experience_years, w.photo_url, w.bio, w.is_available,
         w.aadhaar_verified, w.police_verified,
         coalesce(round(avg(r.rating)::numeric, 1), 0), count(r.id)
  from workers w
  left join reviews r on r.worker_id = w.id and r.is_public
  where w.status = 'verified'
    and (p_city is null or w.city_id = p_city)
    and (p_service is null or p_service = any(w.skills))
  group by w.id
  order by 14 desc, w.experience_years desc;
$$;
grant execute on function public.list_public_workers(uuid, uuid) to anon, authenticated;
-- Storage buckets got 5 MB limits and allowed file types (see 001_setup.sql bucket insert)
update storage.buckets set file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg','image/png','image/webp','image/svg+xml'] where id = 'public-images';
update storage.buckets set file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg','image/png','image/webp','application/pdf'] where id = 'worker-docs';
