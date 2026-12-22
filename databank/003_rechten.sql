-- Rechten per gebruiker: 'alles', 'team' (alleen de teams in de lijst) of 'geen'.
alter table public.teams add column manager text not null default '';
alter table public.beheerders
  add column email text not null default '',
  add column rol text not null default 'geen' check (rol in ('alles', 'team', 'geen')),
  add column teams uuid[] not null default '{}';

-- Elke nieuwe login verschijnt in de app onder Gebruikers, zonder rechten.
create function prive.nieuwe_login() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.beheerders (user_id, naam, email) values (new.id, coalesce(nullif(new.email, ''), 'Nieuwe gebruiker'), coalesce(new.email, ''))
  on conflict (user_id) do nothing;
  return new;
end $$;
revoke all on function prive.nieuwe_login() from public;
create trigger nieuwe_login after insert on auth.users for each row execute function prive.nieuwe_login();
insert into public.beheerders (user_id, naam, email) select id, coalesce(nullif(email, ''), 'Nieuwe gebruiker'), coalesce(email, '') from auth.users on conflict (user_id) do nothing;

create function prive.mag_alles() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.beheerders where user_id = (select auth.uid()) and rol = 'alles');
$$;
create function prive.mijn_teams() returns setof uuid language sql stable security definer set search_path = '' as $$
  select t.id from public.teams t join public.beheerders b on b.user_id = (select auth.uid())
  where b.rol = 'alles' or (b.rol = 'team' and t.id = any (b.teams));
$$;
create function prive.mijn_spelers() returns setof uuid language sql stable security definer set search_path = '' as $$
  select id from public.players where team_id in (select prive.mijn_teams());
$$;
create function prive.mijn_events() returns setof uuid language sql stable security definer set search_path = '' as $$
  select id from public.events where team_id in (select prive.mijn_teams());
$$;
revoke all on function prive.mag_alles(), prive.mijn_teams(), prive.mijn_spelers(), prive.mijn_events() from public;
grant execute on function prive.mag_alles(), prive.mijn_teams(), prive.mijn_spelers(), prive.mijn_events() to authenticated;

do $$
declare t text; regel text;
begin
  foreach t in array array['teams', 'players', 'events', 'att', 'rsvp', 'tx'] loop
    regel := case t
      when 'teams' then '((select prive.mag_alles()) or id in (select prive.mijn_teams()))'
      when 'players' then '(team_id in (select prive.mijn_teams()))'
      when 'events' then '(team_id in (select prive.mijn_teams()))'
      when 'tx' then '(player_id in (select prive.mijn_spelers()))'
      else '(event_id in (select prive.mijn_events()) and player_id in (select prive.mijn_spelers()))' end;
    execute format('drop policy lezen on public.%I', t);
    execute format('drop policy toevoegen on public.%I', t);
    execute format('drop policy wijzigen on public.%I', t);
    execute format('create policy lezen on public.%I for select to authenticated using %s', t, regel);
    execute format('create policy toevoegen on public.%I for insert to authenticated with check %s', t, regel);
    execute format('create policy wijzigen on public.%I for update to authenticated using %s with check %s', t, regel, regel);
    if t <> 'teams' then
      execute format('drop policy verwijderen on public.%I', t);
      execute format('create policy verwijderen on public.%I for delete to authenticated using %s', t, regel);
    end if;
  end loop;
end $$;

-- Een team archiveren kan alleen wie alle rechten heeft.
create function prive.bewaak_archief() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.archived <> old.archived and auth.uid() is not null and not prive.mag_alles() then
    raise exception 'Alleen wie alle rechten heeft, kan een team archiveren.' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger bewaak_archief before update on public.teams for each row execute function prive.bewaak_archief();

drop policy lezen on public.beheerders;
create policy lezen on public.beheerders for select to authenticated using (user_id = (select auth.uid()) or (select prive.mag_alles()));
create policy wijzigen on public.beheerders for update to authenticated using ((select prive.mag_alles())) with check ((select prive.mag_alles()));
grant update (naam, rol, teams) on public.beheerders to authenticated;

-- Eigen rechten blijven staan: zo is er altijd iemand met alle rechten.
create function prive.bewaak_rechten() returns trigger language plpgsql set search_path = '' as $$
begin
  if auth.uid() = old.user_id and (new.rol <> old.rol or new.teams <> old.teams) then
    raise exception 'Je kan je eigen rechten niet wijzigen.' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger bewaak_rechten before update on public.beheerders for each row execute function prive.bewaak_rechten();
drop function prive.is_beheerder();
