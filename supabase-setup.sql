-- Salem Daily Admin: one-time Supabase setup.
-- 1) Change the email on the line marked  <-- YOUR EMAIL  to the email you will sign in with.
-- 2) Paste everything into Supabase -> SQL Editor -> New query, then press Run.
-- Running it again is safe.

-- Who is allowed to publish
create table if not exists public.admins (email text primary key);
alter table public.admins enable row level security;
drop policy if exists "admins can see themselves" on public.admins;
create policy "admins can see themselves" on public.admins
  for select to authenticated using (lower(email) = lower(auth.jwt() ->> 'email'));

insert into public.admins (email) values ('YOUR-EMAIL@gmail.com')   -- <-- YOUR EMAIL
on conflict do nothing;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where lower(email) = lower(auth.jwt() ->> 'email'))
$$;

-- Public storage for books, Bibles, pictures and app content (everyone can read, max 50 MB per file)
insert into storage.buckets (id, name, public, file_size_limit)
values ('media', 'media', true, 52428800)
on conflict (id) do update set public = true;

-- Only admins can add, change or delete content
drop policy if exists "admins read media" on storage.objects;
drop policy if exists "admins add media" on storage.objects;
drop policy if exists "admins change media" on storage.objects;
drop policy if exists "admins delete media" on storage.objects;
create policy "admins read media" on storage.objects for select to authenticated
  using (bucket_id = 'media' and public.is_admin());
create policy "admins add media" on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and public.is_admin());
create policy "admins change media" on storage.objects for update to authenticated
  using (bucket_id = 'media' and public.is_admin()) with check (bucket_id = 'media' and public.is_admin());
create policy "admins delete media" on storage.objects for delete to authenticated
  using (bucket_id = 'media' and public.is_admin());

-- To add another admin later, run:
-- insert into public.admins (email) values ('their-email@gmail.com');
