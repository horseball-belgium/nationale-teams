-- Verzonnen gegevens om te testen. Alleen uitvoeren op een databank zonder echte gegevens.
do $$
declare
  v date := (now() at time zone 'Europe/Brussels')::date; t record; k int; j int; r int; n text; p uuid; e uuid; d date;
  dagen int[] := array[-44, -30, -16, -3, 11, 25]; op int[] := array[5, 2, 4, 3, 10, 1, 6]; ids uuid[];
begin
  if exists (select 1 from public.players) then raise exception 'Er staan al spelers in de databank.'; end if;
  update public.teams set loc = 'Manege Ter Linde', coach = x.c, assistant = x.h
  from (values ('Mix', 'Bart Claes', 'Ilse Maes'), ('Ladies', 'Katrien Smets', ''), ('U21', 'Dries Verbeke', 'Joke Segers'), ('U16', 'Griet Baert', '')) x (m, c, h) where name = x.m;
  for t in select tm.*, x.namen from public.teams tm join (values
    ('Mix', 'Tom Peeters,Sarah Willems,Jonas Wouters,Lien Jacobs,Pieter Mertens,Nele Goossens,Wout Hermans'),
    ('Ladies', 'An Lemmens,Julie Aerts,Lotte Pauwels,Hanne Dubois,Femke Michiels,Eline Bogaerts'),
    ('U21', 'Arne Coppens,Noor Thijs,Seppe Lauwers,Fien Desmet,Robbe Martens,Jana Declercq'),
    ('U16', 'Lars Simons,Marie Van Damme,Finn Leclercq,Amber Gerard,Stan De Wit,Louise Renard,Milan Carlier')) x (m, namen) on x.m = tm.name order by tm.sort
  loop
    ids := '{}'; j := 0;
    foreach n in array string_to_array(t.namen, ',') loop
      insert into public.players (team_id, first, last, periods) values (t.id, split_part(n, ' ', 1), substr(n, strpos(n, ' ') + 1),
        case when n = 'Julie Aerts' then jsonb_build_array(jsonb_build_object('from', v - 480, 'to', v - 230), jsonb_build_object('from', v - 110, 'to', null))
        else jsonb_build_array(jsonb_build_object('from', v - 110, 'to', null)) end) returning id into p;
      ids := ids || p; j := j + 1;
      insert into public.tx (player_id, on_date, cents) values (p, v - 48, t.fee * op[j]);
    end loop;
    for k in 0..5 loop
      d := case when k = 3 and t.name = 'Mix' then v else v + dagen[k + 1] + t.sort end;
      insert into public.events (team_id, type, start_on, end_on, start_at, dur, loc, note, fee)
      values (t.id, 'training', d, d, case when t.sort % 2 = 1 then '14:00' else '19:00' end::time, 120, case when k = 2 then 'Rijhal De Berk' else 'Manege Ter Linde' end,
        case when k = 4 then 'Eigen wedstrijdballen meebrengen.' else '' end, t.fee) returning id into e;
      for j in 0..array_length(ids, 1) - 1 loop
        r := (t.sort * 3 + j * 5 + k * 7) % 11;
        if d < v then insert into public.att (event_id, player_id, status) values (e, ids[j + 1], case r when 3 then 'V' when 6 then 'N' else 'A' end);
        elsif k < 5 and r < 7 then insert into public.rsvp (event_id, player_id, ans) values (e, ids[j + 1], case when r = 2 then 'nee' else 'ja' end); end if;
      end loop;
    end loop;
  end loop;
  insert into public.players (team_id, first, last, archived, periods) select id, 'Griet', 'Moens', true, jsonb_build_array(jsonb_build_object('from', v - 300, 'to', v - 60)) from public.teams where name = 'Mix' returning id into p;
  insert into public.tx (player_id, on_date, cents) values (p, v - 165, 6000);
  insert into public.players (team_id, first, last, archived, periods) select id, 'Kobe', 'Aerts', true, jsonb_build_array(jsonb_build_object('from', v - 400, 'to', v - 210), jsonb_build_object('from', v - 110, 'to', v - 9)) from public.teams where name = 'U21' returning id into p;
  insert into public.tx (player_id, on_date, cents) values (p, v - 105, 6000);
  insert into public.att (event_id, player_id, status) select ev.id, p, 'A' from public.events ev join public.teams tm on tm.id = ev.team_id where tm.name = 'U21' and ev.start_on < v - 9;
  insert into public.events (team_id, type, start_on, end_on, loc, note) select tm.id, x.s, v + x.a, v + x.b, x.l, x.o from public.teams tm join (values
    ('U16', 'tornooi', 18, 19, 'Hippodroom Noord', 'Vertrek om 7 uur aan de manege.'), ('Mix', 'kampioenschap', 60, 64, 'Frankrijk', ''), ('Ladies', 'oefenwedstrijd', 5, 5, 'Rijhal De Berk', '')) x (m, s, a, b, l, o) on x.m = tm.name;
end $$;
