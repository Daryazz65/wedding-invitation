begin;

create schema wedding_private;
revoke all on schema wedding_private from public, anon, authenticated;

create table wedding_private.organizers (
  user_id uuid primary key references auth.users(id) on delete cascade
);

create table wedding_private.invitations (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  label text not null check (char_length(label) between 1 and 100),
  code_hash bytea not null unique,
  created_at timestamptz not null default now(),
  answered_at timestamptz,
  guest_name text check (char_length(guest_name) between 1 and 100),
  attending boolean,
  drink text,
  drink_detail text check (char_length(drink_detail) between 1 and 120),
  check ((answered_at is null and attending is null and guest_name is null)
     or (answered_at is not null and attending is not null and guest_name is not null))
);

create unique index wedding_invitation_unique_label on wedding_private.invitations (lower(label));
alter table wedding_private.organizers enable row level security;
alter table wedding_private.invitations enable row level security;
revoke all on all tables in schema wedding_private from public, anon, authenticated;

create function wedding_private.require_organizer()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from wedding_private.organizers where user_id = auth.uid()
  ) then
    raise exception 'Organizer access required' using errcode = '42501';
  end if;
end;
$$;
revoke all on function wedding_private.require_organizer() from public, anon, authenticated;

create function wedding_private.new_code()
returns text
language sql
volatile
set search_path = ''
as $$
  select replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
$$;
revoke all on function wedding_private.new_code() from public, anon, authenticated;

create function public.wedding_invitation_status(p_code text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare answered timestamptz;
begin
  if p_code is null or char_length(p_code) <> 64 or p_code !~ '^[0-9a-f]{64}$' then
    return 'invalid_link';
  end if;
  select answered_at into answered
    from wedding_private.invitations
    where code_hash = sha256(convert_to(p_code, 'UTF8'));
  if not found then return 'invalid_link'; end if;
  if answered is not null then return 'already_answered'; end if;
  if clock_timestamp() >= timestamptz '2027-07-22 14:30:00+03' then return 'closed'; end if;
  return 'ready';
end;
$$;

create function public.wedding_submit_response(
  p_code text, p_guest_name text, p_attending boolean, p_drink text, p_drink_detail text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  guest text := btrim(p_guest_name);
  detail text := nullif(btrim(p_drink_detail), '');
  beverage text := p_drink;
begin
  if p_code is null or char_length(p_code) <> 64 or p_code !~ '^[0-9a-f]{64}$' then
    return 'invalid_link';
  end if;
  if clock_timestamp() >= timestamptz '2027-07-22 14:30:00+03' then
    return public.wedding_invitation_status(p_code);
  end if;
  if guest is null or char_length(guest) not between 1 and 100 or guest !~ '[^[:space:]]'
     or guest ~ '[[:cntrl:]]' or p_attending is null then
    return 'invalid_answer';
  end if;

  case
    when not p_attending then
      beverage := null;
      detail := null;
    when beverage in ('white','red','rose') then
      if detail is null or detail not in ('dry','semi-dry','semi-sweet','sweet','no-preference') then
        return 'invalid_answer';
      end if;
    when beverage = 'sparkling' then
      if detail is null or detail not in ('extra-brut','brut','dry','semi-dry','semi-sweet','sweet','no-preference') then
        return 'invalid_answer';
      end if;
    when beverage = 'soft' then
      if detail is null or char_length(detail) > 120 or detail !~ '[^[:space:]]' or detail ~ '[[:cntrl:]]' then
        return 'invalid_answer';
      end if;
    when beverage = 'no-preference' then
      detail := null;
    else return 'invalid_answer';
  end case;

  update wedding_private.invitations
     set answered_at = clock_timestamp(), guest_name = guest, attending = p_attending,
         drink = beverage, drink_detail = detail
   where code_hash = sha256(convert_to(p_code, 'UTF8'))
     and answered_at is null
     and clock_timestamp() < timestamptz '2027-07-22 14:30:00+03';
  if found then return 'accepted'; end if;
  return public.wedding_invitation_status(p_code);
end;
$$;

create function public.wedding_list_invitations()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform wedding_private.require_organizer();
  return (
    select coalesce(jsonb_agg(to_jsonb(rows) order by rows.label), '[]'::jsonb)
    from (
      select id, label, answered_at, guest_name, attending, drink, drink_detail
      from wedding_private.invitations
    ) as rows
  );
end;
$$;

create function public.wedding_create_invitations(p_labels text[])
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  item text;
  guest_label text;
  invitation_id uuid;
  invitation_code text;
  result jsonb := '[]'::jsonb;
begin
  perform wedding_private.require_organizer();
  if p_labels is null or cardinality(p_labels) not between 1 and 100 then
    raise exception 'Invalid invitation batch' using errcode = '22023';
  end if;
  foreach item in array p_labels loop
    guest_label := btrim(item);
    if guest_label is null or char_length(guest_label) not between 1 and 100
       or guest_label !~ '[^[:space:]]' or guest_label ~ '[[:cntrl:]]' then
      raise exception 'Invalid guest name' using errcode = '22023';
    end if;
    invitation_code := wedding_private.new_code();
    insert into wedding_private.invitations(label, code_hash)
    values (guest_label, sha256(convert_to(invitation_code, 'UTF8')))
    returning id into invitation_id;
    result := result || jsonb_build_array(jsonb_build_object(
      'id', invitation_id, 'label', guest_label, 'code', invitation_code
    ));
  end loop;
  return result;
end;
$$;

create function public.wedding_renew_invitation(p_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare invitation_code text;
begin
  perform wedding_private.require_organizer();
  invitation_code := wedding_private.new_code();
  update wedding_private.invitations
     set code_hash = sha256(convert_to(invitation_code, 'UTF8'))
   where id = p_id and answered_at is null;
  if found then return invitation_code; end if;
  return null;
end;
$$;

revoke all on function public.wedding_invitation_status(text) from public, anon, authenticated;
revoke all on function public.wedding_submit_response(text,text,boolean,text,text) from public, anon, authenticated;
revoke all on function public.wedding_list_invitations() from public, anon, authenticated;
revoke all on function public.wedding_create_invitations(text[]) from public, anon, authenticated;
revoke all on function public.wedding_renew_invitation(uuid) from public, anon, authenticated;
grant execute on function public.wedding_invitation_status(text) to anon, authenticated;
grant execute on function public.wedding_submit_response(text,text,boolean,text,text) to anon, authenticated;
grant execute on function public.wedding_list_invitations() to authenticated;
grant execute on function public.wedding_create_invitations(text[]) to authenticated;
grant execute on function public.wedding_renew_invitation(uuid) to authenticated;

commit;
