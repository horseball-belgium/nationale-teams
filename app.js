'use strict';
const online = !!window.NT_CONFIG?.url;
const MAKER = '<p class="maker">Idee en samenstelling: Sven Beirnaert</p>';
const magAlles = () => !online || S.users[Online.user?.id]?.rol === 'alles';
const ikId = () => online ? Online.user?.id : 'u1';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const eur = c => new Intl.NumberFormat('nl-BE', { style: 'currency', currency: 'EUR' }).format((c || 0) / 100);
const invoer = c => (c / 100).toFixed(2).replace('.', ',').replace(',00', '');
const dat = (s, o = { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }) => new Intl.DateTimeFormat('nl-BE', o).format(alsDatum(s));
const kort = s => dat(s, { day: '2-digit', month: '2-digit', year: 'numeric' });
const hoofd = s => s[0].toUpperCase() + s.slice(1);
const TYPES = { training: 'Training', wedstrijd: 'Wedstrijd', oefenwedstrijd: 'Oefenwedstrijd', tornooi: 'Tornooi', kampioenschap: 'Kampioenschap' };
const STATUS = { A: 'Aanwezig', V: 'Verontschuldigd', N: 'Afwezig' };
const KLEUREN = { Rood: '#d3222c', Paars: '#9b4dca', Blauw: '#1f77c9', Oranje: '#d98a00', Groen: '#2c9a5b', Roze: '#e0569b', Bruin: '#8b5e3c', Grijs: '#7a7a7a' };
const ic = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const I = {
  kalender: ic('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>'),
  ploegen: ic('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14a6 6 0 0 1 3.5 6"/>'),
  saldos: ic('<rect x="3" y="6" width="18" height="14" rx="2"/><path d="M3 10h18M16 15h2"/>'),
  druk: ic('<path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M6 14h12v7H6z"/>'), huis: ic('<path d="M3 11l9-7.5 9 7.5"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-5.5h4V20"/>'),
  terug: ic('<path d="M15 18l-6-6 6-6"/>'), verder: ic('<path d="M9 6l6 6-6 6"/>'),
  plus: ic('<path d="M12 5v14M5 12h14"/>'), pen: ic('<path d="M4 20h4L19 9l-4-4L4 16z"/>')
};
const stip = t => `<i class="stip" style="--k:${esc(t.color)}"></i>`;
const T = { maand: vandaag().slice(0, 7), dag: '', ploeg: '', saldo: 'laden', wie: '' };
let diep = 0;
const LOGO = new Image(); LOGO.src = 'icoon-192.png';

/* ================= hulpjes ================= */
let tt;
function toast(s) { const t = $('#toast'); t.textContent = s; t.classList.add('aan'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('aan'), 2600); }
const blad = $('#blad');
let bijBewaren = null;
function open(html, bewaar) { bijBewaren = bewaar; blad.innerHTML = `<form novalidate>${html}<p class="fout" id="fout" role="alert"></p></form>`; if (!blad.open) blad.showModal(); blad.scrollTop = 0; }
const bewaarKnop = (s = 'Bewaren') => `<div class="knoppen"><button class="knop">${s}</button><button type="button" class="knop licht" data-act="sluit">Annuleren</button></div>`;
const fout = s => { $('#fout').textContent = s; $('#fout').scrollIntoView({ block: 'nearest' }); return false; };
const veld = (id, lbl, w = '', extra = '') => `<label class="v"><span>${lbl}</span><input id="${id}" value="${esc(w)}" autocomplete="off" ${extra}></label>`;
const vink = (id, lbl, aan) => `<label class="vink"><input type="checkbox" id="${id}" ${aan ? 'checked' : ''}>${lbl}</label>`;
function vraag(titel, tekst, knop, doe) { open(`<h2>${esc(titel)}</h2><p>${esc(tekst)}</p>${bewaarKnop(knop)}`, () => { doe(); return true; }); }
const chips = (act, lijst, nu) => `<div class="chips">${lijst.map(([w, l, k]) => `<button class="chip" data-act="${act}" data-w="${esc(w)}" aria-pressed="${w === nu}">${k ? stip({ color: k }) : ''}${esc(l)}</button>`).join('')}</div>`;
const ploegChips = (act, nu) => chips(act, [['', 'Alle teams'], ...ploegen().map(t => [t.id, t.name, t.color])], nu);
const bedrag = c => `<span class="bedrag ${c < 0 ? 'min' : ''}">${eur(c)}</span>`;
const saldoTag = (c, t) => c < 0 ? '<span class="tag fout">Onder nul</span>' : c === 0 ? '<span class="tag fout">Leeg</span>' : c < t.fee ? '<span class="tag let">Bijna op</span>' : '';
const periode = e => e.type === 'training' ? `${dat(e.start)}, ${e.time} tot ${eindUur(e)}` : e.start === e.end ? `${dat(e.start)}, hele dag` : `${dat(e.start)} tot ${dat(e.end)}`;
async function kopieer(tekst) {
  try { await navigator.clipboard.writeText(tekst); toast('Gekopieerd'); }
  catch { open(`<h2>Kopieer deze tekst</h2><textarea rows="9" id="kop-tekst" readonly>${esc(tekst)}</textarea>${bewaarKnop('Klaar')}`, () => true); $('#kop-tekst').select(); }
}
const uitlener = window.claude?.use ? window.claude.use('downloads').catch(() => null) : null;
async function download(filename, data) {
  if (uitlener) {
    const d = await Promise.race([uitlener, new Promise(r => setTimeout(r, 8000, null))]);
    if (!d) return toast('Bewaren lukt hier niet. Open de pagina in een browser.');
    try { await d.save({ filename, data }); } catch (e) { if (e?.code !== 'declined') toast('Bewaren lukt hier niet. Probeer het op de computer.'); }
    return;
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data])); a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/* ================= schermen ================= */
const V = {
  kalender() {
    const [y, m] = T.maand.split('-').map(Number), eerste = new Date(y, m - 1, 1), aantal = new Date(y, m, 0).getDate(), lees = (eerste.getDay() + 6) % 7;
    const evs = items(T.ploeg), van = T.maand + '-01', tot = `${T.maand}-${aantal}`;
    const op = d => evs.filter(e => e.start <= d && e.end >= d);
    let g = ['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo'].map(d => `<b>${d}</b>`).join('') + '<i></i>'.repeat(lees);
    for (let i = 1; i <= aantal; i++) {
      const d = `${T.maand}-${String(i).padStart(2, '0')}`, l = op(d), ks = [...new Set(l.map(e => e.teamId))].slice(0, 4);
      g += `<button class="dag ${d === vandaag() ? 'nu' : ''}" data-act="dag" data-w="${d}" aria-pressed="${T.dag === d}" aria-label="${dat(d)}, ${l.length} in de kalender">${i}<span>${ks.map(k => stip(S.teams[k])).join('')}</span></button>`;
    }
    const lijst = T.dag ? op(T.dag) : evs.filter(e => e.start <= tot && e.end >= van);
    return ['Kalender', `${ploegChips('kploeg', T.ploeg)}
      <div class="maand"><button class="rond" data-act="maand" data-w="-1" aria-label="Vorige maand">${I.terug}</button><h2>${hoofd(dat(van, { month: 'long', year: 'numeric' }))}</h2><button class="rond" data-act="maand" data-w="1" aria-label="Volgende maand">${I.verder}</button></div>
      <div class="rooster">${g}</div>
      <div class="knoppen"><button class="knop" data-act="nieuw-item">${I.plus}Toevoegen</button>${T.dag ? '<button class="knop licht" data-act="dag" data-w="">Toon hele maand</button>' : ''}</div>
      ${itemLijst(lijst, T.dag ? 'Niets gepland op deze dag.' : 'Niets gepland in deze maand.')}`];
  },
  teams() {
    const arch = ploegen(true).filter(t => t.archived);
    const rij = t => `<li><a class="rij" href="#t-${t.id}">${stip(t)}<div><strong>${esc(t.name)}</strong><span class="klein">${t.coach ? 'Coach ' + esc(t.coach) : 'Nog geen coach'}${t.assistant ? ', hulpcoach ' + esc(t.assistant) : ''}</span></div><span class="klein">${spelers(t.id).length} spelers</span>${I.verder}</a></li>`;
    return ['Teams', `<ul class="lijst">${ploegen().map(rij).join('')}</ul>
      ${magAlles() ? `<div class="knoppen"><button class="knop" data-act="ploeg">${I.plus}Team toevoegen</button><a class="knop licht" href="#gebruikers">${I.ploegen}Gebruikers en rechten</a></div>` : ''}
      ${arch.length ? `<h2>Gearchiveerde teams</h2><ul class="lijst">${arch.map(rij).join('')}</ul>` : ''}`];
  },
  start() {
    const v = vandaag(), alle = items(''), sp = Object.values(S.players).filter(p => !p.archived && !S.teams[p.teamId].archived), laden = sp.filter(p => saldo(p.id) <= 0).length;
    const vol = alle.filter(e => e.start > v), nu = alle.filter(e => e.start <= v && e.end >= v), open = alle.filter(e => e.type === 'training' && e.start < v && deelnemers(e).some(p => !aanw(e.id, p.id)?.status));
    const tegel = (h, i, t, s) => `<a class="tegel" href="#${h}">${I[i]}<strong>${t}</strong><span>${s}</span></a>`;
    return ['Nationale Teams', `<div class="tegels">
      ${tegel('kalender', 'kalender', 'Kalender', nu.length ? `${nu.length} vandaag` : vol.length ? 'Volgende: ' + dat(vol[0].start, { day: 'numeric', month: 'long' }) : 'Niets gepland')}
      ${tegel('teams', 'ploegen', 'Teams', `${ploegen().length} ${ploegen().length === 1 ? 'team' : 'teams'}, ${sp.length} spelers`)}
      ${tegel('portefeuilles', 'saldos', 'Portefeuilles', laden ? `${laden} op te laden` : 'Iedereen heeft saldo')}
      ${tegel('afdrukken', 'druk', 'Afdrukcentrum', 'Lijsten met filters')}</div>
      ${nu.length ? `<h2>Vandaag</h2>${itemLijst(nu)}` : ''}
      ${open.length ? `<h2>Aanwezigheden nog in te vullen</h2>${itemLijst(open)}` : ''}
      <h2>Binnenkort</h2>${itemLijst(vol.slice(0, 3), 'Niets gepland.')}
      ${online ? Online.voet() : `<h2>Testversie</h2><p class="klein">Alle namen zijn verzonnen. Wat je invult, blijft alleen op dit toestel${Opslag.blijft ? '' : ' en verdwijnt als je de pagina sluit'}.</p><button class="knop licht" data-act="herbegin">Voorbeeld terugzetten</button>`}
      ${MAKER}`];
  },
  gebruikers() {
    if (!magAlles()) return null;
    const l = Object.values(S.users).sort((a, b) => (a.rol === 'geen') - (b.rol === 'geen') || a.naam.localeCompare(b.naam, 'nl'));
    return ['Gebruikers', `<p>Hier bepaal je wat elke gebruiker mag. Tik op een naam om de rechten te wijzigen.</p>
      <ul class="lijst">${l.map(u => `<li><button class="rij" data-act="gebruiker" data-w="${u.id}"><div><strong>${esc(u.naam)}${u.id === ikId() ? ' (jij)' : ''}</strong><span class="klein">${esc(u.email)}</span></div><span class="tag ${{ alles: 'goed', team: 'let', geen: 'fout' }[u.rol]}">${u.rol === 'alles' ? 'Alle rechten' : u.rol === 'team' ? esc(u.teams.map(i => S.teams[i]?.name).filter(Boolean).join(', ') || 'Geen team') : 'Geen toegang'}</span></button></li>`).join('')}</ul>
      <h2>Iemand toevoegen</h2><p>Maak voor die persoon eerst een login aan in Supabase, bij Authentication en Users. Daarna verschijnt die hier met "Geen toegang" en kan je de rechten geven.</p>`, 'teams'];
  },
  portefeuilles() {
    const l = saldoLijst(), tot = l.reduce((s, r) => s + r.c, 0);
    return ['Portefeuilles', `${ploegChips('kploeg', T.ploeg)}<div style="height:10px"></div>
      ${chips('sfilter', [['laden', 'Op te laden'], ['bijna', 'Bijna op'], ['alle', 'Iedereen'], ['arch', 'Gearchiveerd']], T.saldo)}
      <p class="klein" style="margin-top:12px">${{ laden: 'Spelers met een saldo van nul of minder.', bijna: 'Er staat nog iets op, maar niet genoeg voor een volgende training.', alle: 'Alle actieve spelers, laagste saldo eerst.', arch: 'Spelers die niet meer bij een team horen. Hun portefeuille en geschiedenis blijven bewaard.' }[T.saldo]} ${l.length} ${l.length === 1 ? 'speler' : 'spelers'}, samen ${eur(tot)}.</p>
      ${l.length ? `<ul class="lijst">${l.map(({ p, t, c }) => `<li><a class="rij" href="#p-${p.id}">${stip(t)}<div><strong>${esc(naam(p))}</strong><span class="klein">${esc(t.name)}${p.archived ? ', gearchiveerd' : ''}</span></div>${saldoTag(c, t)}${bedrag(c)}</a></li>`).join('')}</ul>
      <div class="knoppen"><button class="knop licht" data-act="kop-saldo">Lijst kopiëren</button></div>` : '<div class="kaart leeg">Niemand in deze lijst.</div>'}`];
  },
  afdrukken() { return ['Afdrukcentrum', afdrukScherm()]; },
  t(id) {
    const t = S.teams[id]; if (!t) return null;
    const a = spelers(id), g = spelers(id, true), kom = items(id).filter(e => e.end >= vandaag()).slice(0, 3);
    const rij = p => { const c = saldo(p.id), n = Object.values(S.att).filter(x => x.playerId === p.id && x.status === 'A').length; return `<li><a class="rij" href="#p-${p.id}"><div><strong>${esc(naam(p))}</strong><span class="klein">${p.archived ? 'Tot ' + dat(p.periods.at(-1).to, { day: 'numeric', month: 'long', year: 'numeric' }) : p.periods.at(-1).from > vandaag() ? 'Vanaf ' + dat(p.periods.at(-1).from, { day: 'numeric', month: 'long', year: 'numeric' }) : `${n} ${n === 1 ? 'training' : 'trainingen'}`}</span></div>${saldoTag(c, t)}${bedrag(c)}</a></li>`; };
    return [t.name + (t.archived ? ' (gearchiveerd)' : ''), `<div class="kaart"><dl><dt>Coach</dt><dd>${esc(t.coach) || 'Nog niet ingevuld'}</dd><dt>Hulpcoach</dt><dd>${esc(t.assistant) || 'Geen'}</dd><dt>Verantwoordelijke</dt><dd>${esc(t.manager) || 'Nog niet ingevuld'}</dd><dt>Bijdrage</dt><dd>${eur(t.fee)} per training</dd><dt>Wie betaalt</dt><dd>${wieBetaalt(t)}</dd></dl>
      ${magAlles() ? `<div class="knoppen" style="margin-bottom:0"><button class="knop licht" data-act="ploeg" data-w="${id}">${I.pen}Team aanpassen</button></div>` : ''}</div>
      <h2>Spelers (${a.length})</h2>${a.length ? `<ul class="lijst">${a.map(rij).join('')}</ul>` : '<div class="kaart leeg">Voeg de eerste spelers toe.</div>'}
      <div class="knoppen"><button class="knop" data-act="spelers" data-w="${id}">${I.plus}Spelers toevoegen</button>${a.length ? `<button class="knop licht" data-act="groepskost" data-w="${id}">Kost aanrekenen</button>` : ''}</div>
      ${g.length ? `<h2>Niet meer bij het team</h2><ul class="lijst">${g.map(rij).join('')}</ul>` : ''}
      <h2>Binnenkort</h2>${itemLijst(kom, 'Niets gepland.')}`, 'teams'];
  },
  p(id) {
    const p = S.players[id]; if (!p) return null;
    const t = S.teams[p.teamId], c = saldo(id), at = Object.values(S.att).filter(a => a.playerId === id && a.status && S.events[a.eventId]), n = s => at.filter(a => a.status === s).length;
    const regels = [...at.map(a => { const e = S.events[a.eventId]; return { d: e.start, o: 0, t: 'Training', s: a.status, c: -kost(a), h: `<a class="rij" href="#e-${e.id}">` }; }),
      ...Object.values(S.tx).filter(x => x.playerId === id).map(x => ({ d: x.date, o: 1, t: x.cents < 0 ? 'Afgehouden' : 'Opgeladen', n: x.note, c: x.cents, h: `<button class="rij" data-act="tx" data-w="${id}" data-x="${x.id}">` }))].sort((a, b) => b.d.localeCompare(a.d) || b.o - a.o);
    return [naam(p), `<div class="kaart"><span class="klein">Saldo</span><div class="groot ${c < 0 ? 'min' : ''}">${eur(c)}</div>${saldoTag(c, t)}
      <div class="knoppen"><button class="knop" data-act="tx" data-w="${id}">Opladen</button><button class="knop licht" data-act="tx" data-w="${id}" data-min="1">Bedrag afhouden</button></div>
      <p class="klein" style="margin:0">${n('A')} keer aanwezig, ${n('V')} keer verontschuldigd, ${n('N')} keer afwezig</p></div>
      <h2>Bij het nationale team</h2><div class="kaart">${periodes(p).map(x => `<p class="periode">${hoofd(x)}</p>`).join('')}</div>
      <h2>Trainingen en betalingen</h2>${regels.length ? `<ul class="lijst">${regels.map(r => `<li>${r.h}<div><strong>${r.t}</strong><span class="klein">${dat(r.d)}${r.n ? ', ' + esc(r.n) : ''}</span></div>${r.s ? `<span class="tag ${{ A: 'goed', V: 'let', N: 'fout' }[r.s]}">${STATUS[r.s]}</span>` : ''}<span class="bedrag ${r.c > 0 ? 'plus' : ''}">${r.c > 0 ? '+' : ''}${eur(r.c)}</span>${r.h[1] === 'a' ? '</a>' : '</button>'}</li>`).join('')}</ul>` : '<div class="kaart leeg">Nog niets genoteerd.</div>'}
      <div class="knoppen"><button class="knop licht" data-act="speler" data-w="${id}">${I.pen}Naam of datums aanpassen</button><button class="knop licht" data-act="archief" data-w="${id}">${p.archived ? 'Terug opnemen in het team' : 'Archiveren'}</button>${magAlles() && !heeftGeschiedenis(id) ? `<button class="knop licht weg" data-act="wis-speler" data-w="${id}">Verwijderen</button>` : ''}</div>`, 't-' + p.teamId, t.name + (p.archived ? ', gearchiveerd' : '')];
  },
  e(id) {
    const e = S.events[id]; if (!e) return null;
    const t = S.teams[e.teamId], tr = e.type === 'training', toek = e.start > vandaag();
    let h = `<div class="kaart"><dl><dt>Wanneer</dt><dd>${periode(e)}</dd><dt>Waar</dt><dd>${esc(e.loc) || 'Nog niet ingevuld'}</dd>${tr ? `<dt>Bijdrage</dt><dd>${eur(e.fee)}${e.fee !== t.fee ? ' (wijkt af van de standaard)' : ''}</dd><dt>Wie betaalt</dt><dd>${wieBetaalt(e)}</dd>` : ''}${e.note ? `<dt>Opmerking</dt><dd>${esc(e.note)}</dd>` : ''}</dl>
      <div class="knoppen" style="margin-bottom:0"><button class="knop licht" data-act="item" data-w="${id}">${I.pen}Aanpassen</button><button class="knop licht weg" data-act="wis-item" data-w="${id}">Verwijderen</button></div></div>`;
    if (tr) {
      const l = deelnemers(e), antw = p => S.rsvp[`${id}_${p.id}`]?.ans, nog = l.filter(p => !aanw(id, p.id)?.status), n = s => l.filter(p => aanw(id, p.id)?.status === s).length;
      const kn = (act, p, k, lbl, cls, aan) => `<button class="${cls}" data-act="${act}" data-w="${id}" data-x="${p.id}" data-s="${k}" aria-pressed="${aan}">${lbl}</button>`;
      if (toek) h += `<h2>Wie komt er?</h2><p class="klein">${l.filter(p => antw(p) === 'ja').length} komen, ${l.filter(p => antw(p) === 'nee').length} komen niet, ${l.filter(p => !antw(p)).length} nog geen antwoord. De aanwezigheid vul je in vanaf de dag van de training.</p>
        <div class="knoppen"><button class="knop" data-act="deel" data-w="${id}">Link voor WhatsApp</button></div>
        <ul class="lijst">${l.map(p => `<li class="aanw"><div><a href="#p-${p.id}">${esc(naam(p))}</a></div><div class="seg">${kn('antw', p, 'ja', 'Komt', 'A', antw(p) === 'ja')}${kn('antw', p, 'nee', 'Komt niet', 'N', antw(p) === 'nee')}</div></li>`).join('')}</ul>`;
      else h += `<h2>Aanwezigheden</h2><p class="klein">${n('A')} aanwezig, ${n('V')} verontschuldigd, ${n('N')} afwezig${nog.length ? `, ${nog.length} nog in te vullen` : ''}. Samen ${eur(l.reduce((s, p) => s + (aanw(id, p.id) ? kost(aanw(id, p.id)) : 0), 0))}.</p>
        ${nog.length ? `<div class="knoppen">${nog.some(antw) ? `<button class="knop" data-act="overnemen" data-w="${id}">Antwoorden overnemen</button>` : ''}<button class="knop licht" data-act="rest" data-w="${id}">Rest op aanwezig zetten</button></div>` : ''}
        <ul class="lijst">${l.map(p => { const a = aanw(id, p.id); return `<li class="aanw"><div><a href="#p-${p.id}">${esc(naam(p))}</a>${!a?.status && antw(p) ? `<span class="tag">${antw(p) === 'ja' ? 'Zou komen' : 'Zou niet komen'}</span>` : ''}${a?.status ? `<button class="eur" data-act="prijs" data-w="${id}" data-x="${p.id}" aria-label="Bedrag aanpassen, nu ${eur(kost(a))}">${eur(kost(a))}</button>` : ''}</div><div class="seg">${Object.keys(STATUS).map(s => kn('status', p, s, STATUS[s], s, a?.status === s)).join('')}</div></li>`; }).join('')}</ul>`;
      if (!l.length) h += '<div class="kaart leeg">Dit team heeft nog geen spelers.</div>';
    }
    if (tr) h += '<p class="klein" style="margin-top:10px">Ontbreekt er een speler? Kijk bij die speler na vanaf welke datum die bij het team is.</p>';
    return [`${TYPES[e.type]} ${t.name}`, h, 'kalender'];
  },
  antwoord(id) {
    const e = S.events[id]; if (!e) return null;
    const t = S.teams[e.teamId], l = deelnemers(e), p = S.players[T.wie], a = p && S.rsvp[`${id}_${p.id}`]?.ans;
    const nm = q => { const k = x => `${x.first} ${x.last.slice(0, 1)}`.toLowerCase(), n = l.filter(x => k(x) === k(q)).length > 1 ? 3 : 1; return q.first + (q.last ? ` ${q.last.slice(0, n)}.` : ''); };
    return ['Kom je trainen?', `<p class="klein">Zo ziet een speler de link uit WhatsApp. Er is geen aanmelding nodig.</p><div class="kaart"><dl><dt>Team</dt><dd>${esc(t.name)}</dd><dt>Wanneer</dt><dd>${periode(e)}</dd><dt>Waar</dt><dd>${esc(e.loc) || 'Volgt nog'}</dd></dl></div>
      ${p ? `<h2>${esc(nm(p))}, ben je er?</h2><div class="keuze">${[['ja', 'Ja, ik kom'], ['nee', 'Nee, ik kom niet']].map(([k, s]) => `<button class="knop ${a === k ? '' : 'licht'}" data-act="speler-antw" data-w="${id}" data-s="${k}" aria-pressed="${a === k}">${s}</button>`).join('')}</div>
      <p style="margin-top:14px">${a ? 'Bedankt, je antwoord is genoteerd. Je kan het nog wijzigen.' : ''}</p><button class="knop licht" data-act="wie" data-w="">Dit ben ik niet</button>`
        : `<h2>Wie ben je?</h2><div class="chips">${l.map(q => `<button class="chip" data-act="wie" data-w="${q.id}">${esc(nm(q))}</button>`).join('')}</div>`}`, 'e-' + id, '', true];
  }
};
const periodes = (p, f = d => dat(d, { day: 'numeric', month: 'long', year: 'numeric' })) => p.periods.map(x => x.to ? `${f(x.from)} tot ${f(x.to)}` : `sinds ${f(x.from)}`);
const wieBetaalt = o => 'Wie ' + ['aanwezig', o.payExc && 'verontschuldigd', o.payAbs && 'afwezig'].filter(Boolean).join(', ').replace(/, ([^,]*)$/, ' of $1') + ' is';
const heeftGeschiedenis = pid => Object.values(S.tx).some(x => x.playerId === pid) || Object.values(S.att).some(x => x.playerId === pid && x.status);
function itemLijst(l, leeg) {
  if (!l.length) return `<div class="kaart leeg">${leeg}</div>`;
  return `<ul class="lijst">${l.map(e => {
    const t = S.teams[e.teamId]; let r = '';
    if (e.type === 'training') {
      const d = deelnemers(e), n = d.filter(p => aanw(e.id, p.id)?.status === 'A').length, nog = d.filter(p => !aanw(e.id, p.id)?.status).length;
      r = e.start > vandaag() ? `<span class="tag">${d.filter(p => S.rsvp[`${e.id}_${p.id}`]?.ans === 'ja').length} komen</span>` : nog ? '<span class="tag let">In te vullen</span>' : `<span class="tag goed">${n} aanwezig</span>`;
    }
    return `<li><a class="rij" href="#e-${e.id}"><div class="datum">${dat(e.start, { weekday: 'short' })}<b>${+e.start.slice(8)}</b>${dat(e.start, { month: 'short' })}</div><div><strong>${stip(t)} ${esc(t.name)} · ${TYPES[e.type]}</strong><span class="klein">${e.type === 'training' ? `${e.time} tot ${eindUur(e)}` : e.start === e.end ? 'Hele dag' : 'Tot ' + dat(e.end, { day: 'numeric', month: 'long' })}${e.loc ? ', ' + esc(e.loc) : ''}</span></div>${r}</a></li>`;
  }).join('')}</ul>`;
}
function saldoLijst() {
  return Object.values(S.players).filter(p => T.ploeg ? p.teamId === T.ploeg : T.saldo === 'arch' || !S.teams[p.teamId].archived).map(p => ({ p, t: S.teams[p.teamId], c: saldo(p.id) }))
    .filter(({ p, t, c }) => T.saldo === 'laden' ? (p.archived ? c < 0 : c <= 0) : T.saldo === 'bijna' ? !p.archived && c > 0 && c < t.fee : T.saldo === 'arch' ? p.archived || t.archived : !p.archived)
    .sort((a, b) => a.c - b.c || opNaam(a.p, b.p));
}

/* ================= formulieren ================= */
function itemForm(id) {
  const e = S.events[id], ts = e ? [S.teams[e.teamId]] : ploegen(), eerste = ts.find(t => t.id === T.ploeg) || null, type = e?.type || 'training';
  if (!ts.length) return toast('Maak eerst een team aan.');
  const basis = S.teams[e?.teamId] || eerste || ts[0], locs = [...new Set([...Object.values(S.events).map(x => x.loc), ...ts.map(t => t.loc)].filter(Boolean))];
  const soorten = Object.entries(TYPES).filter(([k]) => !e || (type === 'training') === (k === 'training'));
  const duren = [...new Set([30, 45, 60, 75, 90, 105, 120, 150, 180, 210, 240, 300, 360, 420, 480, e?.dur || basis.dur])].sort((a, b) => a - b), dl = m => `${Math.floor(m / 60) ? Math.floor(m / 60) + ' u' : ''}${m % 60 ? ' ' + m % 60 + ' min' : ''}`.trim();
  open(`<h2>${e ? 'Aanpassen' : 'Toevoegen aan de kalender'}</h2>
    <fieldset><legend>Wat</legend><div class="chips">${soorten.map(([k, l]) => `<label class="chip"><input type="radio" name="type" value="${k}" ${k === type ? 'checked' : ''}>${l}</label>`).join('')}</div></fieldset>
    ${e ? '' : `<fieldset><legend>Team</legend><div class="chips">${ts.map(t => `<label class="chip"><input type="checkbox" name="team" value="${t.id}" ${t === eerste ? 'checked' : ''}>${stip(t)}${esc(t.name)}</label>`).join('')}</div><p class="klein" style="margin:6px 0 0">Bij meerdere teams komt er voor elk team een aparte in de kalender.</p></fieldset>`}
    <div class="twee">${veld('i-start', '<span id="l-start">Datum</span>', e?.start || T.dag || (T.maand === vandaag().slice(0, 7) ? vandaag() : T.maand + '-01'), 'type="date"')}
    ${`<div data-dag>${veld('i-eind', 'Tot en met', e?.end || '', 'type="date"')}</div>`}<div data-tr>${veld('i-uur', 'Beginuur', e?.time || '19:00', 'type="time"')}</div></div>
    <div data-tr><label class="v"><span>Duur</span><select id="i-duur">${duren.map(d => `<option value="${d}" ${d === (e?.dur || basis.dur) ? 'selected' : ''}>${dl(d)}</option>`).join('')}</select></label>
    ${ts.map(t => `<div data-fee="${t.id}">${veld('fee-' + t.id, `Bijdrage ${esc(t.name)} (€)`, invoer(e ? e.fee ?? t.fee : t.fee), 'inputmode="decimal"')}</div>`).join('')}
    ${e ? `<fieldset><legend>Wie betaalt, naast wie aanwezig is?</legend>${vink('i-exc', 'Wie verontschuldigd is', e.payExc)}${vink('i-abs', 'Wie afwezig is', e.payAbs)}</fieldset>` : ''}</div>
    ${veld('i-loc', 'Locatie', e ? e.loc : basis.loc, 'list="locs"')}<datalist id="locs">${locs.map(l => `<option value="${esc(l)}">`).join('')}</datalist>
    <label class="v"><span>Opmerking</span><textarea id="i-note" rows="3">${esc(e?.note)}</textarea></label>${bewaarKnop()}`, () => {
    const ty = blad.querySelector('[name=type]:checked').value, tr = ty === 'training', tids = e ? [e.teamId] : [...blad.querySelectorAll('[name=team]:checked')].map(x => x.value);
    const start = $('#i-start').value, end = tr ? start : $('#i-eind').value || start, time = $('#i-uur').value;
    if (!tids.length) return fout('Kies minstens één team.');
    if (!start) return fout('Vul een datum in.');
    if (end < start) return fout('De einddatum ligt voor de begindatum.');
    if (tr && !time) return fout('Vul het beginuur in.');
    const fees = tids.map(i => leesBedrag($('#fee-' + i).value));
    if (tr && fees.includes(null)) return fout('Vul een geldig bedrag in, bijvoorbeeld 15 of 12,50.');
    const gemeen = { type: ty, start, end, loc: $('#i-loc').value.trim(), note: $('#i-note').value.trim() };
    tids.forEach((teamId, i) => { const t = S.teams[teamId]; Opslag.zet('events', { id: e?.id || nieuwId(), token: e?.token || nieuwId(), teamId, ...gemeen, ...(tr ? { time, dur: +$('#i-duur').value, fee: fees[i], payExc: e ? $('#i-exc').checked : t.payExc, payAbs: e ? $('#i-abs').checked : t.payAbs } : {}) }); });
    T.maand = start.slice(0, 7); if (T.dag) T.dag = start;
    toast('Bewaard'); return true;
  });
  toonVelden();
}
function toonVelden() {
  const g = $('#g-teams'); if (g) g.hidden = blad.querySelector('[name=rol]:checked').value !== 'team';
  const ty = blad.querySelector('[name=type]:checked')?.value; if (!ty) return;
  const tr = ty === 'training', aan = [...blad.querySelectorAll('[name=team]:checked')].map(x => x.value);
  blad.querySelectorAll('[data-tr]').forEach(x => x.hidden = !tr); blad.querySelectorAll('[data-dag]').forEach(x => x.hidden = tr);
  $('#l-start').textContent = tr ? 'Datum' : 'Van';
  if (blad.querySelector('[name=team]')) blad.querySelectorAll('[data-fee]').forEach(x => x.hidden = !aan.includes(x.dataset.fee));
}
function ploegForm(id) {
  const t = S.teams[id] || { name: '', color: Object.values(KLEUREN)[ploegen(true).length % 8], coach: '', assistant: '', fee: 1500, dur: 120, loc: '', payExc: false, payAbs: false };
  open(`<h2>${id ? 'Team aanpassen' : 'Nieuw team'}</h2>${veld('t-naam', 'Naam van het team', t.name)}
    <fieldset><legend>Kleur in de kalender</legend>${Object.entries(KLEUREN).map(([n, k]) => `<label class="kleur" style="--k:${k}"><input type="radio" name="kleur" value="${k}" ${k === t.color ? 'checked' : ''}>${n}</label>`).join('')}</fieldset>
    ${veld('t-coach', 'Coach', t.coach)}${veld('t-hulp', 'Hulpcoach (niet verplicht)', t.assistant)}${veld('t-ver', 'Ploegverantwoordelijke (niet verplicht)', t.manager || '')}<p class="klein">Wat die in de app mag, stel je in bij Teams, onder "Gebruikers en rechten".</p>
    ${veld('t-fee', 'Standaardbijdrage per training (€)', invoer(t.fee), 'inputmode="decimal"')}${veld('t-loc', 'Vaste locatie (niet verplicht)', t.loc)}
    <fieldset><legend>Wie betaalt, naast wie aanwezig is?</legend>${vink('t-exc', 'Wie verontschuldigd is', t.payExc)}${vink('t-abs', 'Wie afwezig is', t.payAbs)}</fieldset>
    ${id ? vink('t-toe', 'Bijdrage en betaalregel ook toepassen op de geplande trainingen', true) + '<p class="klein">Voorbije trainingen veranderen niet. Een afwijkende bijdrage blijft staan.</p>' : ''}
    ${bewaarKnop()}${id ? `<button type="button" class="knop licht" data-act="ploeg-arch" data-w="${id}">${t.archived ? 'Team terug actief maken' : 'Team archiveren'}</button>` : ''}`, () => {
    const name = $('#t-naam').value.trim(), fee = leesBedrag($('#t-fee').value);
    if (!name) return fout('Geef het team een naam.');
    if (fee === null) return fout('Vul een geldig bedrag in, bijvoorbeeld 15 of 12,50.');
    const n = { archived: false, order: Math.max(-1, ...ploegen(true).map(x => x.order)) + 1, ...t, id: id || nieuwId(), name, fee, color: blad.querySelector('[name=kleur]:checked').value, coach: $('#t-coach').value.trim(), assistant: $('#t-hulp').value.trim(), manager: $('#t-ver').value.trim(), loc: $('#t-loc').value.trim(), payExc: $('#t-exc').checked, payAbs: $('#t-abs').checked };
    if (id && $('#t-toe').checked) for (const e of items(id)) if (e.type === 'training' && e.start >= vandaag() && !Object.values(S.att).some(a => a.eventId === e.id && a.status)) Opslag.zet('events', { ...e, fee: e.fee === t.fee ? fee : e.fee, payExc: n.payExc, payAbs: n.payAbs });
    Opslag.zet('teams', n); toast('Bewaard'); return true;
  });
}
function txForm(pid, xid, min) {
  const x = S.tx[xid], af = x ? x.cents < 0 : !!min, p = S.players[pid];
  open(`<h2>${x ? 'Verrichting aanpassen' : af ? 'Bedrag afhouden' : 'Opladen'}: ${esc(naam(p))}</h2>${x ? '' : `<p class="klein">${af ? 'Voor een andere kost dan een training, bijvoorbeeld een kampioenschap, of als je geld terugbetaalt.' : 'Noteer wat er op de rekening gestort is.'}</p>`}
    ${veld('x-eur', 'Bedrag (€)', x ? invoer(Math.abs(x.cents)) : '', 'inputmode="decimal" autofocus')}${veld('x-dat', 'Datum', x?.date || vandaag(), 'type="date"')}${veld('x-not', af ? 'Waarvoor' : 'Opmerking (niet verplicht)', x?.note || '')}
    ${bewaarKnop()}${x ? `<button type="button" class="knop licht weg" data-act="wis-tx" data-w="${xid}">Verwijderen</button>` : ''}`, () => {
    const c = leesBedrag($('#x-eur').value), date = $('#x-dat').value;
    if (!c) return fout('Vul een bedrag in, bijvoorbeeld 50.');
    if (!date) return fout('Vul een datum in.');
    Opslag.zet('tx', { id: xid || nieuwId(), playerId: pid, date, cents: af ? -c : c, note: $('#x-not').value.trim() });
    toast(`Nieuw saldo: ${eur(saldo(pid))}`); return true;
  });
}
function groepskost(tid) {
  open(`<h2>Kost aanrekenen</h2><p class="klein">Bijvoorbeeld inschrijving of logement voor een kampioenschap. Het bedrag gaat van het saldo van elke aangevinkte speler.</p>${veld('g-wat', 'Waarvoor')}${veld('g-eur', 'Bedrag per speler (€)', '', 'inputmode="decimal"')}${veld('g-dat', 'Datum', vandaag(), 'type="date"')}
    <fieldset><legend>Spelers</legend>${spelers(tid).map(p => `<label class="vink"><input type="checkbox" name="sp" value="${p.id}" checked>${esc(naam(p))}</label>`).join('')}</fieldset>${bewaarKnop('Aanrekenen')}`, () => {
    const c = leesBedrag($('#g-eur').value), wie = [...blad.querySelectorAll('[name=sp]:checked')], note = $('#g-wat').value.trim(), date = $('#g-dat').value;
    if (!note) return fout('Vul in waarvoor de kost is.');
    if (!c) return fout('Vul een bedrag in, bijvoorbeeld 50.');
    if (!date) return fout('Vul een datum in.');
    if (!wie.length) return fout('Kies minstens één speler.');
    wie.forEach(w => Opslag.zet('tx', { id: nieuwId(), playerId: w.value, date, cents: -c, note }));
    toast(`${eur(c)} aangerekend aan ${wie.length} ${wie.length === 1 ? 'speler' : 'spelers'}`); return true;
  });
}

function gebruikerForm(id) {
  const u = S.users[id], ik = id === ikId();
  open(`<h2>Rechten van ${esc(u.naam)}</h2>${veld('g-naam', 'Naam', u.naam)}
    ${ik ? '<p class="klein">Je eigen rechten kan je niet wijzigen. Zo blijft er altijd iemand met alle rechten.</p>' : `<fieldset><legend>Wat mag deze gebruiker?</legend>${[['alles', 'Alle rechten, voor alle teams en gebruikers'], ['team', 'Alleen de teams die je hieronder aanduidt'], ['geen', 'Geen toegang']].map(([w, l]) => `<label class="vink"><input type="radio" name="rol" value="${w}" ${u.rol === w ? 'checked' : ''}>${l}</label>`).join('')}</fieldset>
    <fieldset id="g-teams" ${u.rol === 'team' ? '' : 'hidden'}><legend>Teams</legend>${ploegen().map(t => `<label class="vink"><input type="checkbox" name="gt" value="${t.id}" ${u.teams.includes(t.id) ? 'checked' : ''}>${esc(t.name)}</label>`).join('')}<p class="klein">Mag de kalender, aanwezigheden en portefeuilles van deze teams beheren en spelers toevoegen of archiveren. Mag het team zelf, de coach, hulpcoach en ploegverantwoordelijke niet wijzigen. Andere teams zijn niet zichtbaar.</p></fieldset>`}${bewaarKnop()}`, () => {
    const nm = $('#g-naam').value.trim(); if (!nm) return fout('Vul een naam in.');
    const rol = ik ? u.rol : blad.querySelector('[name=rol]:checked').value, teams = ik ? u.teams : rol === 'team' ? [...blad.querySelectorAll('[name=gt]:checked')].map(x => x.value) : [];
    if (!ik && rol === 'team' && !teams.length) return fout('Duid minstens één team aan.');
    Opslag.zet('users', { ...u, naam: nm, rol, teams }); toast('Bewaard'); return true;
  });
}

/* ================= acties ================= */
const zetStatus = (eid, pid, status) => { const id = `${eid}_${pid}`, o = S.att[id]; Opslag.zet('att', { fee: null, ...o, id, eventId: eid, playerId: pid, status }); };
const D = {
  sluit() { blad.close(); },
  terug(d) { if (diep > 0) { diep--; history.back(); } else location.hash = d.w; },
  kploeg(d) { T.ploeg = d.w; }, sfilter(d) { T.saldo = d.w; }, soort(d) { F.soort = d.w; },
  dag(d) { T.dag = T.dag === d.w ? '' : d.w; },
  maand(d) { const [y, m] = T.maand.split('-').map(Number); T.maand = iso(new Date(y, m - 1 + +d.w, 1)).slice(0, 7); T.dag = ''; },
  'nieuw-item'() { itemForm(); }, item(d) { itemForm(d.w); }, ploeg(d) { ploegForm(d.w); },
  gebruiker(d) { gebruikerForm(d.w); }, tx(d) { txForm(d.w, d.x, d.min); }, groepskost(d) { groepskost(d.w); },
  status(d) {
    const a = aanw(d.w, d.x);
    if (a?.status !== d.s) return zetStatus(d.w, d.x, d.s);
    vraag('Aanwezigheid wissen?', `${naam(S.players[d.x])} staat dan niet meer als ${STATUS[d.s].toLowerCase()} genoteerd.${kost(a) ? ` De bijdrage van ${eur(kost(a))} komt terug in de portefeuille.` : ''}`, 'Wissen', () => Opslag.wis('att', a.id));
  },
  antw(d) {
    const id = `${d.w}_${d.x}`;
    if (S.rsvp[id]?.ans !== d.s) return Opslag.zet('rsvp', { id, eventId: d.w, playerId: d.x, ans: d.s });
    vraag('Antwoord wissen?', `Het antwoord van ${naam(S.players[d.x])} verdwijnt.`, 'Wissen', () => Opslag.wis('rsvp', id));
  },
  rest(d) { deelnemers(S.events[d.w]).forEach(p => { if (!aanw(d.w, p.id)?.status) zetStatus(d.w, p.id, 'A'); }); },
  overnemen(d) { deelnemers(S.events[d.w]).forEach(p => { const a = S.rsvp[`${d.w}_${p.id}`]?.ans; if (a && !aanw(d.w, p.id)?.status) zetStatus(d.w, p.id, a === 'ja' ? 'A' : 'V'); }); },
  prijs(d) {
    const a = aanw(d.w, d.x), std = kost({ ...a, fee: null });
    open(`<h2>Bijdrage van ${esc(naam(S.players[d.x]))}</h2><p class="klein">Alleen voor deze training. Standaard is het hier ${eur(std)}.</p>${veld('pr', 'Bedrag (€)', invoer(kost(a)), 'inputmode="decimal"')}${bewaarKnop()}`, () => {
      const c = leesBedrag($('#pr').value); if (c === null) return fout('Vul een geldig bedrag in. Nul mag ook.');
      Opslag.zet('att', { ...a, fee: c === std ? null : c }); return true;
    });
  },
  spelers(d) {
    open(`<h2>Spelers toevoegen aan ${esc(S.teams[d.w].name)}</h2><label class="v"><span>Eén speler per lijn: voornaam en naam</span><textarea id="s-l" rows="6" autocomplete="off"></textarea></label>${veld('s-van', 'Bij het nationale team sinds', vandaag(), 'type="date"')}<p class="klein">Bij trainingen van voor deze datum staat de speler niet in de lijst.</p>${bewaarKnop('Toevoegen')}`, () => {
      const l = $('#s-l').value.split('\n').map(x => x.trim().replace(/\s+/g, ' ')).filter(Boolean); if (!l.length) return fout('Vul minstens één naam in.');
      const from = $('#s-van').value; if (!from) return fout('Vul een datum in.');
      l.forEach(n => { const [first, ...r] = n.split(' '); Opslag.zet('players', { id: nieuwId(), teamId: d.w, first, last: r.join(' '), archived: false, periods: [{ from, to: null }] }); });
      toast(`${l.length} ${l.length === 1 ? 'speler' : 'spelers'} toegevoegd`); return true;
    });
  },
  speler(d) {
    const p = S.players[d.w];
    open(`<h2>Speler aanpassen</h2>${veld('s-v', 'Voornaam', p.first)}${veld('s-n', 'Naam', p.last)}<fieldset><legend>Bij het nationale team</legend>${p.periods.map((x, i) => `<div class="twee">${veld('p-van-' + i, 'Van', x.from, 'type="date"')}${x.to ? veld('p-tot-' + i, 'Tot en met', x.to, 'type="date"') : '<p class="klein" style="align-self:center">Nog altijd bij het team</p>'}</div>`).join('')}</fieldset>${bewaarKnop()}`, () => {
      const first = $('#s-v').value.trim(); if (!first) return fout('Vul een voornaam in.');
      const periods = p.periods.map((x, i) => ({ from: $('#p-van-' + i).value, to: x.to ? $('#p-tot-' + i).value : null }));
      if (periods.some((x, i) => !x.from || x.to === '' || (x.to && x.to < x.from) || (i && x.from <= periods[i - 1].to))) return fout('De datums kloppen niet. Elke periode moet na de vorige komen.');
      Opslag.zet('players', { ...p, first, last: $('#s-n').value.trim(), periods }); return true;
    });
  },
  archief(d) {
    const p = S.players[d.w], t = S.teams[p.teamId], oud = p.periods.at(-1);
    if (p.archived) return open(`<h2>${esc(naam(p))} terug opnemen?</h2><p>De speler komt weer in de spelerslijst van ${esc(t.name)}, met dezelfde portefeuille (nu ${eur(saldo(d.w))}) en de vroegere geschiedenis.</p>${veld('a-dat', 'Terug bij het team vanaf', vandaag(), 'type="date"')}${bewaarKnop('Terug opnemen')}`, () => {
      const v = $('#a-dat').value; if (!v) return fout('Vul een datum in.');
      if (v < oud.from) return fout(`Kies een datum na ${dat(oud.from)}.`);
      Opslag.zet('players', { ...p, archived: false, periods: v <= plusDagen(oud.to, 1) ? [...p.periods.slice(0, -1), { ...oud, to: null }] : [...p.periods, { from: v, to: null }] });
      toast('Terug bij het team'); return true;
    });
    open(`<h2>${esc(naam(p))} archiveren?</h2><p>De speler verdwijnt uit de spelerslijst van ${esc(t.name)}. De portefeuille (nu ${eur(saldo(d.w))}) en de hele geschiedenis blijven bewaard. Je kan de speler later terug opnemen.</p>${veld('a-dat', 'Laatste dag bij het team', vandaag(), 'type="date"')}${bewaarKnop('Archiveren')}`, () => {
      const v = $('#a-dat').value; if (!v) return fout('Vul een datum in.');
      if (v < oud.from) return fout(`De speler kwam pas bij het team op ${dat(oud.from)}.`);
      Opslag.zet('players', { ...p, archived: true, periods: [...p.periods.slice(0, -1), { ...oud, to: v }] }); toast('Gearchiveerd'); return true;
    });
  },
  'wis-speler'(d) {
    const p = S.players[d.w]; if (heeftGeschiedenis(d.w)) return;
    vraag(`${naam(p)} verwijderen?`, 'Dit kan omdat er nog geen trainingen of betalingen genoteerd zijn. Je kan het niet ongedaan maken.', 'Verwijderen', () => {
      for (const k of ['att', 'rsvp']) for (const o of Object.values(S[k])) if (o.playerId === d.w) delete S[k][o.id];
      Opslag.wis('players', d.w); location.hash = 't-' + p.teamId;
    });
  },
  'ploeg-arch'(d) {
    const t = S.teams[d.w], zet = () => { Opslag.zet('teams', { ...t, archived: !t.archived }); if (T.ploeg === d.w) T.ploeg = ''; if (F.team === d.w) F.team = ''; toast(t.archived ? 'Terug actief' : 'Team gearchiveerd'); };
    if (t.archived) { zet(); return blad.close(); }
    vraag(`${t.name} archiveren?`, 'Het team en zijn kalender verdwijnen uit de gewone schermen. Spelers, portefeuilles en geschiedenis blijven bewaard, en je kan het team later terug actief maken.', 'Archiveren', zet);
  },
  'wis-tx'(d) { const x = S.tx[d.w]; vraag('Verrichting verwijderen?', `${eur(x.cents)} van ${dat(x.date)} telt dan niet meer mee in het saldo.`, 'Verwijderen', () => Opslag.wis('tx', d.w)); },
  'wis-item'(d) {
    const e = S.events[d.w], a = Object.values(S.att).filter(x => x.eventId === d.w && x.status);
    vraag(`${TYPES[e.type]} verwijderen?`, a.length ? `Er zijn ${a.length} aanwezigheden ingevuld. Die verdwijnen, en de bijdragen komen terug op het saldo van de spelers.` : 'Dit verdwijnt uit de kalender.', 'Verwijderen', () => {
      for (const k of ['att', 'rsvp']) for (const o of Object.values(S[k])) if (o.eventId === d.w) delete S[k][o.id];
      Opslag.wis('events', d.w); location.hash = 'kalender';
    });
  },
  deel(d) {
    const e = S.events[d.w], link = online ? new URL('training.html#' + e.token, location.href.split('#')[0]).href : '[link]';
    const tekst = `Training ${S.teams[e.teamId].name} op ${periode(e)}${e.loc ? ' in ' + e.loc : ''}. Kom je? Laat het hier weten: ${link}`;
    open(`<h2>Link voor WhatsApp</h2><p>Dit bericht plaats je in de groep van het team. Je kan de tekst nog aanpassen.</p><textarea id="d-t" rows="5">${esc(tekst)}</textarea>
      ${online ? `<div class="knoppen"><a class="knop" id="d-wa" href="https://wa.me/?text=${encodeURIComponent(tekst)}" target="_blank" rel="noopener">Openen in WhatsApp</a><button type="button" class="knop licht" data-act="kop-deel">Kopiëren</button><a class="knop licht" href="${esc(link)}" target="_blank" rel="noopener">Bekijk als speler</a></div>`
        : `<p class="klein" style="margin-top:8px">In de testversie bestaat de link nog niet. Je kan wel bekijken wat een speler te zien krijgt.</p><div class="knoppen"><a class="knop" href="#antwoord-${e.id}" data-act="sluit-link">Bekijk als speler</a></div>`}
      <button type="button" class="knop licht" data-act="sluit">Sluiten</button>`, () => true);
    $('#d-t').addEventListener('input', x => { if (online) $('#d-wa').href = 'https://wa.me/?text=' + encodeURIComponent(x.target.value); });
  },
  async 'kop-deel'() { const t = $('#d-t'); try { await navigator.clipboard.writeText(t.value); toast('Gekopieerd'); blad.close(); } catch { t.select(); toast('Kopieer de geselecteerde tekst'); } },
  'sluit-link'() { T.wie = ''; blad.close(); },
  wie(d) { T.wie = d.w; },
  'speler-antw'(d) { const id = `${d.w}_${T.wie}`; Opslag.zet('rsvp', { id, eventId: d.w, playerId: T.wie, ans: d.s }); },
  'kop-saldo'() { kopieer(saldoLijst().map(({ p, t, c }) => `${naam(p)} (${t.name}): ${eur(c)}`).join('\n')); },
  csv() { download(`${LIJSTEN[F.soort].naam.toLowerCase()}-${vandaag()}.csv`, maakCsv()); },
  pdf() { download(`${LIJSTEN[F.soort].naam.toLowerCase()}-${vandaag()}.pdf`, maakPdf(LOGO.complete && LOGO.naturalWidth ? LOGO : null)); },
  wachtwoord() { Online.wachtwoord(); }, afmelden() { Online.afmelden(); },
  herbegin() { vraag('Voorbeeld terugzetten?', 'Alles wat je in deze test ingevuld hebt, verdwijnt.', 'Terugzetten', () => { Opslag.voorbeeld(); T.ploeg = T.dag = F.team = F.speler = ''; }); }
};

/* ================= tekenen ================= */
let vorige = '';
function teken() {
  if (online && !Online.klaar) return Online.scherm();
  const h = decodeURIComponent(location.hash.slice(1)) || 'start', [, k, id] = h.match(/^(t|p|e|antwoord)-(.+)$/) || [, h];
  const uit = Object.hasOwn(V, k) && V[k](id);
  if (!uit) { location.replace('#start'); return; }
  const [titel, html, ouder, sub, kaal] = uit, main = $('#main'), f = document.activeElement?.dataset?.act ? { ...document.activeElement.dataset } : null, top = main.scrollTop, zelfde = vorige === h;
  const start = k === 'start', logo = '<img src="icoon-192.png" alt="Red Musketeers">';
  document.body.classList.toggle('start', start);
  $('#kop').innerHTML = `<div class="balk">${online ? Online.balk() : '<div class="test">Testversie met verzonnen namen</div>'}</div><div class="kop">${start ? logo : `<button class="rond" data-act="terug" data-w="${ouder || 'start'}" aria-label="Terug">${I.terug}</button>`}<h1>${esc(titel)}${sub ? `<small>${esc(sub)}</small>` : ''}</h1>${start || kaal ? '' : `<a class="rond" href="#start" aria-label="Naar het startscherm">${I.huis}</a>`}</div>`;
  main.innerHTML = `<div class="in">${html}</div>`;
  main.scrollTop = zelfde ? top : 0;
  if (zelfde && f) [...main.querySelectorAll(`[data-act="${f.act}"]`)].find(b => ['w', 'x', 's'].every(a => b.dataset[a] === f[a]))?.focus({ preventScroll: true });
  if (!zelfde && vorige) main.focus({ preventScroll: true });
  vorige = h;
}
document.addEventListener('click', ev => {
  if (ev.target === blad) return blad.close();
  const b = ev.target.closest('[data-act]'); if (!b) return;
  D[b.dataset.act](b.dataset); if (b.dataset.act !== 'terug' && b.dataset.act !== 'sluit-link') teken();
});
blad.addEventListener('submit', ev => { ev.preventDefault(); const was = bijBewaren; if (was && was()) { if (bijBewaren === was) blad.close(); teken(); } });
blad.addEventListener('change', toonVelden);
$('#main').addEventListener('change', ev => {
  const e = ev.target, k = e.id.startsWith('f-') && e.id.slice(2); if (!k) return;
  F[k] = e.type === 'checkbox' ? e.checked : e.value;
  if (!keuzeSpelers().some(p => p.id === F.speler)) F.speler = '';
  teken(); $('#' + e.id)?.focus({ preventScroll: true });
});
document.addEventListener('click', ev => { if (ev.target.closest('a[href^="#"]')) diep++; });
addEventListener('hashchange', teken);
if (online) Online.start(); else { Opslag.laad(); teken(); }
