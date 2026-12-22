/* Opslag en rekenregels. Zonder instellingen in config.js blijft alles in deze browser (testversie).
   Met instellingen stuurt online.js elke wijziging naar de databank.
   Bedragen zijn altijd in eurocent. */
'use strict';
const SOORTEN = ['users', 'teams', 'players', 'events', 'att', 'rsvp', 'tx'];
const S = Object.fromEntries(SOORTEN.map(k => [k, {}]));
const nieuwId = () => crypto.randomUUID();
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const vandaag = () => iso(new Date());
const alsDatum = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const plusDagen = (s, n) => { const d = alsDatum(s); d.setDate(d.getDate() + n); return iso(d); };

const Opslag = {
  sleutel: 'rm-beheer-test-1', blijft: true,
  laad() {
    let o = null;
    try { o = JSON.parse(localStorage.getItem(this.sleutel)); } catch { this.blijft = false; }
    if (!o) { this.voorbeeld(); return; }
    for (const k of SOORTEN) S[k] = o[k] || {};
    if (!o.users) this.gebruikers();
    for (const p of Object.values(S.players)) if (!p.periods) {
      const d = Object.values(S.events).filter(e => S.att[`${e.id}_${p.id}`]).map(e => e.start).sort()[0] || vandaag();
      p.periods = [{ from: d, to: p.archived ? vandaag() : null }];
    }
  },
  bewaar() { try { localStorage.setItem(this.sleutel, JSON.stringify(this.na ? { ...S, wie: Online.user?.id } : S)); } catch { this.blijft = false; } },
  zet(soort, o) { S[soort][o.id] = o; this.na?.(soort, o.id, o); this.bewaar(); return o; },
  wis(soort, id) { const o = S[soort][id]; delete S[soort][id]; if (o) this.na?.(soort, id, null); this.bewaar(); },
  gebruikers() {
    for (const [id, naam, rol, teams] of [['u1', 'Jijzelf', 'alles', []], ['u2', 'Medebeheerder', 'alles', []], ['u3', 'Hilde Cools', 'team', ['u16']], ['u4', 'nieuwe.login@voorbeeld.be', 'geen', []]]) S.users[id] = { id, naam, email: id === 'u4' ? naam : `${id}@voorbeeld.be`, rol, teams };
    if (S.teams.u16) S.teams.u16.manager ||= 'Hilde Cools';
  },
  voorbeeld() {
    for (const k of SOORTEN) S[k] = {};
    const V = vandaag(), ploegen = [
      ['mix', 'Mix', '#d3222c', 4000, 'Bart Claes', 'Ilse Maes', ['Tom Peeters', 'Sarah Willems', 'Jonas Wouters', 'Lien Jacobs', 'Pieter Mertens', 'Nele Goossens', 'Wout Hermans']],
      ['ladies', 'Ladies', '#9b4dca', 4000, 'Katrien Smets', '', ['An Lemmens', 'Julie Aerts', 'Lotte Pauwels', 'Hanne Dubois', 'Femke Michiels', 'Eline Bogaerts']],
      ['u21', 'U21', '#1f77c9', 1500, 'Dries Verbeke', 'Joke Segers', ['Arne Coppens', 'Noor Thijs', 'Seppe Lauwers', 'Fien Desmet', 'Robbe Martens', 'Jana Declercq']],
      ['u16', 'U16', '#d98a00', 1500, 'Griet Baert', '', ['Lars Simons', 'Marie Van Damme', 'Finn Leclercq', 'Amber Gerard', 'Stan De Wit', 'Louise Renard', 'Milan Carlier']]];
    ploegen.forEach(([id, name, color, fee, coach, assistant, namen], i) => {
      S.teams[id] = { id, name, color, order: i, archived: false, coach, assistant, manager: '', fee, dur: 120, loc: 'Manege Ter Linde', payExc: false, payAbs: false };
      const sp = namen.map((n, j) => {
        const [first, ...r] = n.split(' '), p = { id: id + '-' + j, teamId: id, first, last: r.join(' '), archived: false, periods: [{ from: plusDagen(V, -110), to: null }] };
        return S.players[p.id] = p;
      });
      [-44, -30, -16, -3, 11, 25].forEach((n, k) => {
        const start = plusDagen(V, k === 3 && id === 'mix' ? 0 : n + i);
        const e = { id: `${id}-t${k}`, teamId: id, type: 'training', start, end: start, time: i % 2 ? '14:00' : '19:00', dur: 120, loc: k === 2 ? 'Rijhal De Berk' : 'Manege Ter Linde', note: k === 4 ? 'Eigen wedstrijdballen meebrengen.' : '', fee, payExc: false, payAbs: false };
        S.events[e.id] = e;
        sp.forEach((p, j) => {
          const r = (i * 3 + j * 5 + k * 7) % 11;
          if (start < V) S.att[`${e.id}_${p.id}`] = { id: `${e.id}_${p.id}`, eventId: e.id, playerId: p.id, status: r === 3 ? 'V' : r === 6 ? 'N' : 'A', fee: null };
          else if (k < 5 && r < 7) S.rsvp[`${e.id}_${p.id}`] = { id: `${e.id}_${p.id}`, eventId: e.id, playerId: p.id, ans: r === 2 ? 'nee' : 'ja' };
        });
      });
      sp.forEach((p, j) => { const t = { id: 'tx-' + p.id, playerId: p.id, date: plusDagen(V, -48), cents: fee * [5, 2, 4, 3, 10, 1, 6][j], note: '' }; S.tx[t.id] = t; });
    });
    [['u21-oud', 'u21', 'Kobe', 'Aerts', [[-400, -210], [-110, -9]]], ['mix-oud', 'mix', 'Griet', 'Moens', [[-300, -60]]]].forEach(([id, teamId, first, last, per]) => {
      S.players[id] = { id, teamId, first, last, archived: true, periods: per.map(([a, b]) => ({ from: plusDagen(V, a), to: plusDagen(V, b) })) };
      S.tx['tx-' + id] = { id: 'tx-' + id, playerId: id, date: plusDagen(V, -105 - (id === 'mix-oud' ? 60 : 0)), cents: 6000, note: '' };
    });
    S.players['ladies-1'].periods = [{ from: plusDagen(V, -480), to: plusDagen(V, -230) }, { from: plusDagen(V, -110), to: null }];
    for (const n of [0, 1, 2]) S.att[`u21-t${n}_u21-oud`] = { id: `u21-t${n}_u21-oud`, eventId: `u21-t${n}`, playerId: 'u21-oud', status: 'A', fee: null };
    this.gebruikers();
    S.events.k1 = { id: 'k1', teamId: 'u16', type: 'tornooi', start: plusDagen(V, 18), end: plusDagen(V, 19), loc: 'Hippodroom Noord', note: 'Vertrek om 7 uur aan de manege.' };
    S.events.k2 = { id: 'k2', teamId: 'mix', type: 'kampioenschap', start: plusDagen(V, 60), end: plusDagen(V, 64), loc: 'Frankrijk', note: '' };
    S.events.k3 = { id: 'k3', teamId: 'ladies', type: 'oefenwedstrijd', start: plusDagen(V, 5), end: plusDagen(V, 5), loc: 'Rijhal De Berk', note: '' };
    this.bewaar();
  }
};

/* ---- rekenregels ---- */
const kost = a => {
  const e = S.events[a.eventId];
  if (!e || !a.status) return 0;
  if (a.fee != null) return a.fee;
  return a.status === 'A' || (a.status === 'V' && e.payExc) || (a.status === 'N' && e.payAbs) ? e.fee : 0;
};
const saldo = pid => Object.values(S.tx).reduce((s, t) => t.playerId === pid ? s + t.cents : s, 0)
  - Object.values(S.att).reduce((s, a) => a.playerId === pid ? s + kost(a) : s, 0);
const naam = p => `${p.first} ${p.last}`.trim();
const opNaam = (a, b) => naam(a).localeCompare(naam(b), 'nl');
const ploegen = (ook = false) => Object.values(S.teams).filter(t => ook || !t.archived).sort((a, b) => a.order - b.order);
const spelers = (tid, arch = false) => Object.values(S.players).filter(p => p.teamId === tid && p.archived === arch).sort(opNaam);
const aanw = (eid, pid) => S.att[`${eid}_${pid}`];
const lid = (p, d) => p.periods.some(x => x.from <= d && (!x.to || d <= x.to));
/* Spelerslijst van een training: wie die dag bij het team was, plus wie er al genoteerd staat. */
const deelnemers = e => Object.values(S.players).filter(p => p.teamId === e.teamId && (lid(p, e.start) || aanw(e.id, p.id)?.status)).sort(opNaam);
const items = tid => Object.values(S.events).filter(e => S.teams[e.teamId] && (tid ? e.teamId === tid : !S.teams[e.teamId].archived))
  .sort((a, b) => (a.start + (a.time || '')).localeCompare(b.start + (b.time || '')));
const leesBedrag = s => { s = String(s).trim().replace('€', '').trim(); return /^\d{1,6}([.,]\d{1,2})?$/.test(s) ? Math.round(parseFloat(s.replace(',', '.')) * 100) : null; };
const eindUur = e => { const [h, m] = e.time.split(':').map(Number), t = (h * 60 + m + e.dur) % 1440; return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };
