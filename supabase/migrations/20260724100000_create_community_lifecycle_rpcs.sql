-- Zolop: Phase 9, Task 9.3 — canonical community lifecycle RPCs
--
-- Three public RPCs (create/join/leave) plus one private helper that is
-- the single authoritative INSERT into community_members. Both
-- create_community (owner row) and join_community (member row) call the
-- helper — neither duplicates the insert, and create_community never
-- calls join_community. No client hook, no feed_items change, no
-- visibility integration, no mute state, no notifications, no UI,
-- communities_v1 unregistered — RPC/database layer only.
--
-- All four functions are SECURITY DEFINER: both communities and
-- community_members have zero direct write grants for authenticated
-- (Tasks 9.1/9.2, deliberately), so a SECURITY INVOKER function would
-- need new table-level grants/RLS write policies to work at all — and
-- that would itself be a second, uncontrolled write path, defeating
-- "membership creation must have exactly one authoritative
-- implementation." SECURITY DEFINER is the only way to give these RPCs
-- write capability while keeping the tables' own grants at zero. This is
-- a genuine privilege elevation for all four, held to the same standard
-- as is_blocked_pair/get_profile_by_username: the function bodies, not
-- the security mode, are what must stay correct. Concretely, every
-- operation acts only on auth.uid() — none of these functions accept a
-- caller-supplied "which user" parameter, so there is no path for one
-- user to create, join, or leave a membership on another user's behalf.

-- _create_membership: the one authoritative community_members insert.
-- Never granted to authenticated/anon/public — only callable from
-- within create_community/join_community's own SECURITY DEFINER
-- context, never directly by a client.
create function public._create_membership(p_community_id uuid, p_user_id uuid, p_role text)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.community_members (community_id, user_id, role)
  values (p_community_id, p_user_id, p_role);
$$;

revoke execute on function public._create_membership(uuid, uuid, text) from public, anon, authenticated;

-- create_community: inserts the community with owner_id = auth.uid(),
-- then creates the owner membership via _create_membership — both
-- inside this one function call, which is one implicit transaction, so
-- a failure at either step leaves neither row behind. Duplicate-slug
-- constraint violations are not caught here; they propagate naturally
-- as a normal PostgREST 23505 error, the same pattern
-- createProfile()'s own client code already interprets for username
-- conflicts. name/slug/description format and length are validated by
-- the CHECK constraints Task 9.1 already added — not re-implemented
-- here, since there is nothing to keep in sync (unlike the post-purpose
-- taxonomy, where SQL genuinely cannot reference the TypeScript source).
create function public.create_community(p_name text, p_slug text, p_description text default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_community_id uuid;
begin
  insert into public.communities (name, slug, description, owner_id)
  values (p_name, p_slug, p_description, auth.uid())
  returning id into v_community_id;

  perform public._create_membership(v_community_id, auth.uid(), 'owner');

  return v_community_id;
end;
$$;

revoke execute on function public.create_community(text, text, text) from public, anon;
grant execute on function public.create_community(text, text, text) to authenticated;

-- join_community: idempotent (already a member -> no-op success),
-- rejects a nonexistent community with a clear error rather than a raw
-- foreign_key_violation, and treats losing a concurrent duplicate-join
-- race as success rather than surfacing the loser's unique_violation —
-- the end state (caller is a member) is correct regardless of which of
-- two concurrent calls actually inserted the row. Always creates the
-- 'member' role only; ownership is never granted through this path.
create function public.join_community(p_community_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.communities where id = p_community_id) then
    raise exception 'Community not found.';
  end if;

  if public.is_community_member(p_community_id, auth.uid()) then
    return;
  end if;

  begin
    perform public._create_membership(p_community_id, auth.uid(), 'member');
  exception when unique_violation then
    -- Lost a concurrent join race against another call for the same
    -- (community_id, auth.uid()) — already a member either way.
    null;
  end;
end;
$$;

revoke execute on function public.join_community(uuid) from public, anon;
grant execute on function public.join_community(uuid) to authenticated;

-- leave_community: idempotent (not a member -> no-op success), rejects
-- an owner's leave attempt with a clear error and leaves their
-- membership row (and communities.owner_id, which this function never
-- touches at all) completely untouched. Only ever deletes the caller's
-- own row for the given community.
create function public.leave_community(p_community_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
begin
  select role into v_role
  from public.community_members
  where community_id = p_community_id and user_id = auth.uid();

  if v_role is null then
    return;
  end if;

  if v_role = 'owner' then
    raise exception 'Community owners cannot leave their own community.';
  end if;

  delete from public.community_members
  where community_id = p_community_id and user_id = auth.uid();
end;
$$;

revoke execute on function public.leave_community(uuid) from public, anon;
grant execute on function public.leave_community(uuid) to authenticated;
