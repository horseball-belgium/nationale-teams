-- Nationale Teams: tabellen, toegang en de openbare link voor spelers.
-- Bedragen in eurocent. Alleen wie in "beheerders" staat, kan bij de gegevens.

create schema if not exists prive;
revoke all on schema prive from public;
grant usage on schema prive to authenticated;

create table public.beheerders (
  user_id uuid primary key references auth.users (id) on delete cascade,
  naam text not null check (naam <> '')
);

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null check (name <> ''),
  color text not null check (color ~ '^#[0-9a-f]{6}$'),
  sort int not null default 0,
  archived boolean not null default false,
  coach text not null default '',
  assistant text not null default '',
  fee int not null check (fee >= 0),
  dur int not null default 120 check (dur between 1 and 1439),
  loc text not null default '',
  pay_exc boolean not null default false,
  pay_abs boolean not null default false
);

create table public.players (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete restrict,
  first text not null check (first <> ''),
  last text not null default '',
  archived boolean not null default false
);
create index on public.players (team_id);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete restrict,
  type text not null check (type in ('training', 'wedstrijd', 'oefenwedstrijd', 'tornooi', 'kampioenschap')),
  start_on date not null,
  end_on date not null check (end_on >= start_on),
  start_at time,
  dur int check (dur between 1 and 1439),
  loc text not null default '',
  note text not null default '',
  fee int check (fee >= 0),
  pay_exc boolean not null default false,
  pay_abs boolean not null default false,
  token uuid not null unique default gen_random_uuid(),
  check (type <> 'training' or (start_at is not null and dur is not null and fee is not null and end_on = start_on))
);
create index on public.events (team_id);

-- Aanwezigheid. Een speler met aanwezigheden kan niet verwijderd worden.
create table public.att (
  event_id uuid not null references public.events (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete restrict,
  status text not null check (status in ('A', 'V', 'N')),
  fee int check (fee >= 0),
  primary key (event_id, player_id)
);
create index on public.att (player_id);

-- Antwoord van de speler vooraf (komt of komt niet).
create table public.rsvp (
  event_id uuid not null references public.events (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete cascade,
  ans text not null check (ans in ('ja', 'nee')),
  primary key (event_id, player_id)
);
create index on public.rsvp (player_id);

-- Portefeuille: opladen is positief, afhouden negatief. Houdt spelers eveneens vast.
create table public.tx (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players (id) on delete restrict,
  on_date date not null,
  cents int not null check (cents <> 0),
  note text not null default ''
);
create index on public.tx (player_id);

-- Wie heeft wat het laatst gewijzigd?
create function prive.stempel() returns trigger language plpgsql set search_path = '' as $$
begin
  new.changed_at := now();
  new.changed_by := auth.uid();
  return new;
end $$;

create function prive.is_beheerder() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.beheerders b where b.user_id = (select auth.uid()));
$$;
revoke all on function prive.is_beheerder() from public;
grant execute on function prive.is_beheerder() to authenticated;

do $$
declare t text;
begin
  foreach t in array array['teams', 'players', 'events', 'att', 'rsvp', 'tx'] loop
    execute format('alter table public.%I add column changed_at timestamptz not null default now(), add column changed_by uuid', t);
    execute format('create trigger stempel before insert or update on public.%I for each row execute function prive.stempel()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update on public.%I to authenticated', t);
    execute format('create policy lezen on public.%I for select to authenticated using ((select prive.is_beheerder()))', t);
    execute format('create policy toevoegen on public.%I for insert to authenticated with check ((select prive.is_beheerder()))', t);
    execute format('create policy wijzigen on public.%I for update to authenticated using ((select prive.is_beheerder())) with check ((select prive.is_beheerder()))', t);
    if t <> 'teams' then
      execute format('grant delete on public.%I to authenticated', t);
      execute format('create policy verwijderen on public.%I for delete to authenticated using ((select prive.is_beheerder()))', t);
    end if;
  end loop;
end $$;

-- Beheerders worden alleen in het Supabase-dashboard toegevoegd, niet via de app.
alter table public.beheerders enable row level security;
revoke all on public.beheerders from anon, authenticated;
grant select on public.beheerders to authenticated;
create policy lezen on public.beheerders for select to authenticated using ((select prive.is_beheerder()));

-- Openbare link in WhatsApp. De code in de link is niet te raden en werkt tot en met de dag van de training.
create function public.training_info(code uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'team', t.name, 'start', e.start_on, 'time', to_char(e.start_at, 'HH24:MI'), 'dur', e.dur, 'loc', e.loc,
    'players', (
      select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', trim(p.first || ' ' ||
        case when p.last = '' then '' else left(p.last, case when exists (
          select 1 from public.players q where q.team_id = p.team_id and not q.archived and q.id <> p.id
            and lower(q.first) = lower(p.first) and lower(left(q.last, 1)) = lower(left(p.last, 1))) then 3 else 1 end) || '.' end)) order by p.first, p.last), '[]'::jsonb)
      from public.players p where p.team_id = e.team_id and not p.archived))
  from public.events e join public.teams t on t.id = e.team_id
  where e.token = code and e.type = 'training' and not t.archived and e.start_on >= (now() at time zone 'Europe/Brussels')::date;
$$;

create function public.training_antwoord(code uuid, speler uuid, antwoord text) returns boolean language plpgsql security definer set search_path = '' as $$
declare ev uuid;
begin
  if antwoord is null or antwoord not in ('ja', 'nee') then return false; end if;
  select e.id into ev
  from public.events e join public.teams t on t.id = e.team_id join public.players p on p.team_id = e.team_id
  where e.token = code and e.type = 'training' and not t.archived and p.id = speler and not p.archived
    and e.start_on >= (now() at time zone 'Europe/Brussels')::date;
  if ev is null then return false; end if;
  insert into public.rsvp (event_id, player_id, ans) values (ev, speler, antwoord)
  on conflict (event_id, player_id) do update set ans = excluded.ans;
  return true;
end $$;
revoke all on function public.training_info(uuid), public.training_antwoord(uuid, uuid, text) from public;
grant execute on function public.training_info(uuid), public.training_antwoord(uuid, uuid, text) to anon, authenticated;

insert into public.teams (name, color, sort, fee) values
  ('Mix', '#d3222c', 0, 4000), ('Ladies', '#9b4dca', 1, 4000), ('U21', '#1f77c9', 2, 1500), ('U16', '#d98a00', 3, 1500);
