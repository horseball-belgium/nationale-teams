-- Wie alleen rechten op een team heeft, beheert spelers, kalender en portefeuilles, maar niet het team zelf.
-- Een speler verwijderen (alleen mogelijk zonder geschiedenis) kan ook alleen met alle rechten; archiveren mag wel.
drop policy toevoegen on public.teams;
drop policy wijzigen on public.teams;
drop policy verwijderen on public.players;
create policy toevoegen on public.teams for insert to authenticated with check ((select prive.mag_alles()));
create policy wijzigen on public.teams for update to authenticated using ((select prive.mag_alles())) with check ((select prive.mag_alles()));
create policy verwijderen on public.players for delete to authenticated using ((select prive.mag_alles()));
drop trigger bewaak_archief on public.teams;
drop function prive.bewaak_archief();
