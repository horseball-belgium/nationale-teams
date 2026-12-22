/* Afdrukcentrum: lijsten kiezen, filteren, bekijken en bewaren als pdf of csv. */
'use strict';
const F = { soort: 'spelers', team: '', speler: '', saldo: 'alle', type: '', wat: '', van: '', tot: '', wie: 'actief' };
const LIJSTEN = {
  spelers: { naam: 'Spelerslijst', f: ['wie'] },
  saldo: { naam: 'Portefeuilles', f: ['saldo', 'wie'] },
  aanw: { naam: 'Aanwezigheden', f: ['speler', 'periode', 'wie'] },
  verr: { naam: 'Betalingen', f: ['speler', 'wat', 'periode', 'wie'] },
  plan: { naam: 'Planning', f: ['type', 'periode'] }
};
const WIE = { actief: 'Actieve spelers', arch: 'Alleen gearchiveerde spelers', alle: 'Actieve en gearchiveerde spelers' };
const SALDO = { alle: 'Iedereen', laden: 'Op te laden (nul of minder)', bijna: 'Bijna op' };
const WAT = { '': 'Alles', laden: 'Opladingen', kost: 'Andere kosten', training: 'Trainingen' };
const getal = c => (c / 100).toFixed(2).replace('.', ',');
const inPeriode = (a, b = a) => (!F.van || b >= F.van) && (!F.tot || a <= F.tot);
const heeftFilter = f => LIJSTEN[F.soort].f.includes(f);
const keuzeTeams = () => ploegen(heeftFilter('wie') && F.wie !== 'actief').filter(t => !F.team || t.id === F.team);
const isWeg = p => p.archived || S.teams[p.teamId].archived;
function keuzeSpelers() { return keuzeTeams().flatMap(t => [...spelers(t.id), ...spelers(t.id, true)]).filter(p => !heeftFilter('wie') || F.wie === 'alle' || isWeg(p) === (F.wie === 'arch')); }

/* Geeft de lijst als delen: [{ titel, kop, rijen, rechts: kolomnummers met bedragen, totaal }] */
function maakLijst() {
  const ts = keuzeTeams(), sp = keuzeSpelers().filter(p => !heeftFilter('speler') || !F.speler || p.id === F.speler);
  const van = t => sp.filter(p => p.teamId === t.id), nm = p => naam(p) + (F.wie === 'alle' && isWeg(p) ? ' (gearchiveerd)' : '');
  if (F.soort === 'spelers') return ts.map(t => ({ titel: `${t.name}. Coach: ${t.coach || 'nog niet ingevuld'}${t.assistant ? `, hulpcoach: ${t.assistant}` : ''}${t.manager ? `, verantwoordelijke: ${t.manager}` : ''}`, kop: ['Nr.', 'Voornaam', 'Naam', 'Bij het nationale team'], rijen: van(t).map((p, i) => [i + 1, p.first, p.last, periodes(p, kort).join('\n')]) })).filter(d => d.rijen.length);
  if (F.soort === 'saldo') {
    const l = sp.map(p => ({ p, t: S.teams[p.teamId], c: saldo(p.id) })).filter(({ t, c }) => F.saldo === 'alle' || (F.saldo === 'laden' ? c <= 0 : c > 0 && c < t.fee));
    return l.length ? [{ kop: ['Speler', 'Team', 'Saldo (€)'], rechts: [2], rijen: l.map(({ p, t, c }) => [nm(p), t.name, getal(c)]), totaal: ['Totaal', '', getal(l.reduce((s, x) => s + x.c, 0))] }] : [];
  }
  if (F.soort === 'aanw') return ts.map(t => {
    const tr = items(t.id).filter(e => e.type === 'training' && e.start <= vandaag() && inPeriode(e.start)), l = van(t);
    return { titel: t.name, kop: ['Speler', 'Aanwezig', ...tr.map(e => dat(e.start, { day: '2-digit', month: '2-digit' }) + '/' + e.start.slice(2, 4))], rijen: tr.length ? l.map(p => { const s = tr.map(e => aanw(e.id, p.id)?.status || ''); return [nm(p), `${s.filter(x => x === 'A').length} van ${tr.length}`, ...s]; }) : [] };
  }).filter(d => d.rijen.length);
  if (F.soort === 'verr') {
    const ids = new Set(sp.map(p => p.id)), r = [];
    for (const x of Object.values(S.tx)) if (ids.has(x.playerId) && inPeriode(x.date) && (!F.wat || F.wat === (x.cents < 0 ? 'kost' : 'laden'))) r.push([x.date, x.playerId, x.cents < 0 ? 'Afgehouden' : 'Opgeladen', x.note || '', x.cents]);
    if (!F.wat || F.wat === 'training') for (const a of Object.values(S.att)) { const e = S.events[a.eventId]; if (e && ids.has(a.playerId) && kost(a) && inPeriode(e.start)) r.push([e.start, a.playerId, 'Training', STATUS[a.status], -kost(a)]); }
    r.sort((a, b) => a[0].localeCompare(b[0]) || opNaam(S.players[a[1]], S.players[b[1]]));
    return r.length ? [{ kop: ['Datum', 'Speler', 'Team', 'Wat', 'Opmerking', 'Bedrag (€)'], rechts: [5], rijen: r.map(([d, p, w, n, c]) => [kort(d), nm(S.players[p]), S.teams[S.players[p].teamId].name, w, n, getal(c)]), totaal: ['Totaal', '', '', '', '', getal(r.reduce((s, x) => s + x[4], 0))] }] : [];
  }
  const ev = items(F.team).filter(e => inPeriode(e.start, e.end) && (!F.type || e.type === F.type));
  return ev.length ? [{ kop: ['Datum', 'Uur', 'Team', 'Wat', 'Locatie', 'Opmerking'], rijen: ev.map(e => [kort(e.start) + (e.end > e.start ? ' tot ' + kort(e.end) : ''), e.type === 'training' ? `${e.time} - ${eindUur(e)}` : 'Hele dag', S.teams[e.teamId].name, TYPES[e.type], e.loc || '', e.note || '']) }] : [];
}
function filterTekst() {
  const d = [F.team ? S.teams[F.team].name : 'Alle teams'];
  if (heeftFilter('wie') && F.wie !== 'actief') d.push(WIE[F.wie].toLowerCase());
  if (heeftFilter('speler') && F.speler) d.push(naam(S.players[F.speler]));
  if (heeftFilter('saldo') && F.saldo !== 'alle') d.push(SALDO[F.saldo]);
  if (heeftFilter('wat') && F.wat) d.push(WAT[F.wat]);
  if (heeftFilter('type') && F.type) d.push(TYPES[F.type]);
  if (heeftFilter('periode') && (F.van || F.tot)) d.push(F.van && F.tot ? `${kort(F.van)} tot en met ${kort(F.tot)}` : F.van ? `vanaf ${kort(F.van)}` : `tot en met ${kort(F.tot)}`);
  return d.join(', ');
}
function afdrukScherm() {
  const kies = (id, lbl, o, nu) => `<label class="v"><span>${lbl}</span><select id="${id}">${o.map(([w, l]) => `<option value="${esc(w)}" ${w === nu ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
  const delen = maakLijst(), n = delen.reduce((s, d) => s + d.rijen.length, 0);
  const cel = (d, tag) => (c, i) => `<${tag}${d.rechts?.includes(i) ? ' class="r"' : ''}>${esc(c)}</${tag}>`;
  return `<h2 style="margin-top:0">Welke lijst?</h2>${chips('soort', Object.entries(LIJSTEN).map(([k, l]) => [k, l.naam]), F.soort)}
    <h2>Filters</h2><div class="kaart filters">
    ${kies('f-team', 'Team', [['', 'Alle teams'], ...ploegen(heeftFilter('wie') && F.wie !== 'actief').map(t => [t.id, t.name])], F.team)}
    ${heeftFilter('wie') ? kies('f-wie', 'Welke spelers', Object.entries(WIE), F.wie) : ''}
    ${heeftFilter('speler') ? kies('f-speler', 'Speler', [['', 'Alle spelers'], ...keuzeSpelers().sort(opNaam).map(p => [p.id, naam(p) + (F.team ? '' : ` (${S.teams[p.teamId].name})`)])], F.speler) : ''}
    ${heeftFilter('saldo') ? kies('f-saldo', 'Saldo', Object.entries(SALDO), F.saldo) : ''}
    ${heeftFilter('wat') ? kies('f-wat', 'Wat', Object.entries(WAT), F.wat) : ''}
    ${heeftFilter('type') ? kies('f-type', 'Wat', [['', 'Alles'], ...Object.entries(TYPES)], F.type) : ''}
    ${heeftFilter('periode') ? veld('f-van', 'Van', F.van, 'type="date"') + veld('f-tot', 'Tot en met', F.tot, 'type="date"') : ''}</div>
    ${n ? `<div class="knoppen"><button class="knop" data-act="pdf">Pdf om af te drukken</button><button class="knop licht" data-act="csv">Bestand voor Excel</button></div>
    <h2>Voorbeeld (${n} ${n === 1 ? 'lijn' : 'lijnen'})</h2>${F.soort === 'aanw' ? '<p class="klein">A = aanwezig, V = verontschuldigd, N = afwezig.</p>' : ''}
    ${delen.map(d => `${d.titel ? `<h3>${esc(d.titel)}</h3>` : ''}<div class="scroll" tabindex="0"><table><thead><tr>${d.kop.map(cel(d, 'th')).join('')}</tr></thead><tbody>${d.rijen.map(r => `<tr>${r.map(cel(d, 'td')).join('')}</tr>`).join('')}${d.totaal ? `<tr class="tot">${d.totaal.map(cel(d, 'td')).join('')}</tr>` : ''}</tbody></table></div>`).join('')}` : '<div class="kaart leeg">Geen gegevens voor deze filters.</div>'}`;
}
function maakCsv() {
  const q = c => { c = String(c ?? ''); if (/^[=+@\t\r]|^-(?![\d.,]+$)/.test(c)) c = "'" + c; return `"${c.replace(/"/g, '""')}"`; };
  return '\ufeff' + maakLijst().map(d => [...(d.titel ? [[d.titel]] : []), d.kop, ...d.rijen, ...(d.totaal ? [d.totaal] : [])].map(r => r.map(q).join(';')).join('\r\n')).join('\r\n\r\n');
}
function maakPdf(logo) {
  const delen = maakLijst(), breed = Math.max(...delen.map(d => d.kop.length)), liggend = breed > 8 || F.soort === 'plan';
  const doc = new jspdf.jsPDF({ orientation: liggend ? 'landscape' : 'portrait', unit: 'mm', format: 'a4' }), B = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
  let y = 36;
  const kop = () => {
    if (logo) doc.addImage(logo, 'PNG', 14, 9, 19, 19, 'logo');
    doc.setTextColor(27, 23, 23).setFont('helvetica', 'bold').setFontSize(17).text(LIJSTEN[F.soort].naam, 37, 17);
    doc.setFont('helvetica', 'normal').setFontSize(10).setTextColor(90).text(doc.splitTextToSize(filterTekst(), B - 51)[0], 37, 23);
    [[23, 20, 20], [253, 218, 36], [239, 51, 64]].forEach((k, i) => doc.setFillColor(...k).rect(14 + i * (B - 28) / 3, 30, (B - 28) / 3, 1.1, 'F'));
  };
  kop();
  for (const d of delen) {
    if (d.titel) { if (y > H - 40) { doc.addPage(); kop(); y = 36; } doc.setTextColor(27, 23, 23).setFont('helvetica', 'bold').setFontSize(12).text(d.titel, 14, y + 2); y += 5; }
    doc.autoTable({
      startY: y, margin: { top: 35, left: 14, right: 14, bottom: 16 }, head: [d.kop], body: d.rijen, foot: d.totaal ? [d.totaal] : undefined, showFoot: 'lastPage',
      theme: 'grid', styles: { font: 'helvetica', fontSize: 9.5, textColor: 30, lineColor: 205, cellPadding: 1.8 }, headStyles: { fillColor: [200, 16, 46], textColor: 255 }, footStyles: { fillColor: 238, textColor: 30 },
      horizontalPageBreak: F.soort === 'aanw', horizontalPageBreakRepeat: 0,
      ...(F.soort === 'aanw' ? { columnStyles: Object.fromEntries(d.kop.map((_, i) => [i, i > 1 ? { halign: 'center', cellWidth: 19 } : i ? { cellWidth: 22 } : { cellWidth: 48 }])) } : {}),
      didParseCell: c => { if (d.rechts?.includes(c.column.index)) c.cell.styles.halign = 'right'; },
      didDrawPage: c => { if (doc.internal.getCurrentPageInfo().pageNumber > 1) kop(); }
    });
    y = doc.lastAutoTable.finalY + 10;
  }
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) { doc.setPage(i); doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(110); doc.text(`Nationale Teams, ${kort(vandaag())}${F.soort === 'aanw' ? '. A = aanwezig, V = verontschuldigd, N = afwezig' : ''}`, 14, H - 8); doc.text(`${i} / ${n}`, B - 14, H - 8, { align: 'right' }); }
  return doc.output('blob');
}
