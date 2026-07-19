-- Zolop: structured user memory (Phase 0)
--
-- A single, structured store for everything a user explicitly tells the
-- system beyond identity and goals — skills, interests, experience,
-- offerings, audience status, budget, availability, location preference,
-- collaboration preference. One generic table, not one table per field, so
-- new memory categories are additive rather than schema-breaking.
--
-- There is deliberately no visibility column: every row is private by
-- default and there is no public projection of this table. Public or
-- matching visibility for individual fields is an explicit later-phase
-- product decision, not implemented here.

create table public.user_memory (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  category text not null check (category in (
    'skill', 'interest', 'experience', 'offering', 'audience',
    'budget_range', 'availability', 'location_preference', 'collaboration_preference', 'other'
  )),
  key text not null,
  value text not null,
  source text not null default 'explicit' check (source in ('explicit', 'system_suggested')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint user_memory_unique_entry unique (user_id, category, key)
);

comment on table public.user_memory is
  'Structured facts a user has explicitly provided. For scalar categories
   (budget_range, availability, location_preference,
   collaboration_preference) key always equals category, giving at most one
   row per user for that category. For multi-value categories (skill,
   interest, experience, offering) key is the specific item. Per-category
   value shape (e.g. the budget_range bucket enum) is enforced by Zod in
   packages/shared, not by a per-category DB check — a single generic table
   can''t express that cleanly.';

create trigger user_memory_set_updated_at
before update on public.user_memory
for each row
execute function public.set_updated_at();

alter table public.user_memory enable row level security;

create policy "Users can read their own memory"
on public.user_memory
for select
to authenticated
using (auth.uid() = user_id);

create policy "Users can insert their own memory"
on public.user_memory
for insert
to authenticated
with check (auth.uid() = user_id);

create policy "Users can update their own memory"
on public.user_memory
for update
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

-- Unlike the goal/obstacle/intent/consent tables, memory rows are fully
-- user-deletable: they carry no audit requirement, and a user must be able
-- to remove a stale fact outright (e.g. a skill they no longer have), not
-- just leave it in place.
create policy "Users can delete their own memory"
on public.user_memory
for delete
to authenticated
using (auth.uid() = user_id);

grant select, insert, update, delete on public.user_memory to authenticated;
