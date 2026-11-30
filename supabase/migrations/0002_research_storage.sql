-- Market research file storage.
-- A private bucket for research reports (PDF, Word, Excel, text). The Market Research tab
-- uploads to it from the browser and fetches with short-lived signed URLs. Only logged-in
-- members (public.is_member()) can read or write; anonymous visitors get nothing.
-- Safe to run once; re-running replaces the policies and leaves existing files in place.

insert into storage.buckets (id, name, public, file_size_limit)
  values ('research', 'research', false, 52428800)
  on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit;

drop policy if exists "research_select" on storage.objects;
drop policy if exists "research_insert" on storage.objects;
drop policy if exists "research_update" on storage.objects;
drop policy if exists "research_delete" on storage.objects;

create policy "research_select" on storage.objects for select to authenticated
  using (bucket_id = 'research' and public.is_member());
create policy "research_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'research' and public.is_member());
create policy "research_update" on storage.objects for update to authenticated
  using (bucket_id = 'research' and public.is_member());
create policy "research_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'research' and public.is_member());
