-- Wanneer was een speler bij het nationale team? Lijst van {from, to}; "to" is null zolang de speler erbij is.
create function prive.periodes_ok(p jsonb, archived boolean) returns boolean language plpgsql immutable set search_path = '' as $$
declare x jsonb; vorige date; van date; tot date; n int := 0;
begin
  if p is null or jsonb_typeof(p) <> 'array' or jsonb_array_length(p) = 0 then return false; end if;
  for x in select * from jsonb_array_elements(p) loop
    n := n + 1; van := (x ->> 'from')::date; tot := (x ->> 'to')::date;
    if van is null or (tot is not null and tot < van) or (vorige is not null and van <= vorige) then return false; end if;
    if tot is null and n < jsonb_array_length(p) then return false; end if;
    vorige := tot;
  end loop;
  return archived = (tot is not null);
end $$;
revoke all on function prive.periodes_ok(jsonb, boolean) from public;
grant execute on function prive.periodes_ok(jsonb, boolean) to authenticated;

create function prive.was_lid(p jsonb, dag date) returns boolean language sql immutable set search_path = '' as $$
  select exists (select 1 from jsonb_array_elements(p) x where (x ->> 'from')::date <= dag and ((x ->> 'to') is null or dag <= (x ->> 'to')::date));
$$;
revoke all on function prive.was_lid(jsonb, date) from public;

alter table public.players add column periods jsonb not null, add constraint periodes check (prive.periodes_ok(periods, archived));

create or replace function public.training_info(code uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'team', t.name, 'start', e.start_on, 'time', to_char(e.start_at, 'HH24:MI'), 'dur', e.dur, 'loc', e.loc,
    'players', (
      with l as (select p.id, p.first, p.last from public.players p where p.team_id = e.team_id and prive.was_lid(p.periods, e.start_on))
      select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'name', trim(l.first || ' ' ||
        case when l.last = '' then '' else left(l.last, case when exists (
          select 1 from l q where q.id <> l.id and lower(q.first) = lower(l.first) and lower(left(q.last, 1)) = lower(left(l.last, 1))) then 3 else 1 end) || '.' end)) order by l.first, l.last), '[]'::jsonb)
      from l))
  from public.events e join public.teams t on t.id = e.team_id
  where e.token = code and e.type = 'training' and not t.archived and e.start_on >= (now() at time zone 'Europe/Brussels')::date;
$$;

create or replace function public.training_antwoord(code uuid, speler uuid, antwoord text) returns boolean language plpgsql security definer set search_path = '' as $$
declare ev uuid;
begin
  if antwoord is null or antwoord not in ('ja', 'nee') then return false; end if;
  select e.id into ev
  from public.events e join public.teams t on t.id = e.team_id join public.players p on p.team_id = e.team_id
  where e.token = code and e.type = 'training' and not t.archived and p.id = speler and prive.was_lid(p.periods, e.start_on)
    and e.start_on >= (now() at time zone 'Europe/Brussels')::date;
  if ev is null then return false; end if;
  insert into public.rsvp (event_id, player_id, ans) values (ev, speler, antwoord)
  on conflict (event_id, player_id) do update set ans = excluded.ans;
  return true;
end $$;
