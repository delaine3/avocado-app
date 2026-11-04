-- Single-level replies. Existing comments remain top-level.
alter table public.care_log_comments
  add column if not exists parent_comment_id bigint references public.care_log_comments(id) on delete cascade;
alter table public.care_log_comments
  add column if not exists edited_at timestamptz;
create index if not exists care_log_comments_parent_idx
  on public.care_log_comments(parent_comment_id);

-- Prevent threaded comments being attached to unrelated posts, or nesting deeper than one level.
create or replace function public.validate_comment_thread()
returns trigger language plpgsql set search_path=public as $$
declare parent_row record;
begin
  if new.parent_comment_id is null then return new; end if;
  select care_log_id, parent_comment_id into parent_row
    from public.care_log_comments where id = new.parent_comment_id;
  if not found or parent_row.care_log_id <> new.care_log_id or parent_row.parent_comment_id is not null then
    raise exception 'Invalid reply parent';
  end if;
  if new.id is not null and new.parent_comment_id = new.id then
    raise exception 'A comment cannot reply to itself';
  end if;
  return new;
end;
$$;
drop trigger if exists validate_comment_thread on public.care_log_comments;
create trigger validate_comment_thread before insert or update of care_log_id,parent_comment_id
  on public.care_log_comments for each row execute function public.validate_comment_thread();

alter table public.care_log_comments enable row level security;
drop policy if exists care_log_comments_author_update on public.care_log_comments;
create policy care_log_comments_author_update on public.care_log_comments
  for update to authenticated using (auth.uid()=user_id) with check (auth.uid()=user_id);
drop policy if exists care_log_comments_author_delete on public.care_log_comments;
create policy care_log_comments_author_delete on public.care_log_comments
  for delete to authenticated using (auth.uid()=user_id);
