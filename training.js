/* Pagina achter de WhatsApp-link: een speler laat zonder aanmelden weten of die komt. */
'use strict';
{
  const C = window.NT_CONFIG, vak = document.getElementById('in'), code = location.hash.slice(1), sleutel = 'nt-antwoord-' + code;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rpc = async (f, body) => { const r = await fetch(`${C.url}/rest/v1/rpc/${f}`, { method: 'POST', headers: { apikey: C.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); if (!r.ok) throw new Error(r.status); return r.json(); };
  let t = null, ik = { wie: '', ans: '' }, bezig = false, fout = '';
  try { ik = { ...ik, ...JSON.parse(localStorage.getItem(sleutel)) }; } catch { /* eerste bezoek */ }
  const weg = s => { vak.innerHTML = `<div class="kaart leeg">${s}</div>`; };
  const teken = () => {
    const [j, m, d] = t.start.split('-').map(Number), [u, mi] = t.time.split(':').map(Number), e = (u * 60 + mi + t.dur) % 1440;
    const eind = `${String(Math.floor(e / 60)).padStart(2, '0')}:${String(e % 60).padStart(2, '0')}`, dag = new Intl.DateTimeFormat('nl-BE', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(j, m - 1, d));
    const p = t.players.find(x => x.id === ik.wie);
    vak.innerHTML = `<div class="kaart"><dl><dt>Team</dt><dd>${esc(t.team)}</dd><dt>Wanneer</dt><dd>${esc(dag)}, ${esc(t.time)} tot ${eind}</dd><dt>Waar</dt><dd>${esc(t.loc) || 'Volgt nog'}</dd></dl></div>` + (p
      ? `<h2>${esc(p.name.replace(/\.$/, ""))}, ben je er?</h2><div class="keuze">${[['ja', 'Ja, ik kom'], ['nee', 'Nee, ik kom niet']].map(([k, s]) => `<button class="knop ${ik.ans === k ? '' : 'licht'}" data-ans="${k}" aria-pressed="${ik.ans === k}" ${bezig ? 'disabled' : ''}>${s}</button>`).join('')}</div>
        <p role="status" style="margin-top:14px" class="${fout ? 'fout' : ''}">${fout || (bezig ? 'Even geduld' : ik.ans ? 'Bedankt, je antwoord is genoteerd. Je kan het nog wijzigen.' : '')}</p><button class="knop licht" data-wie="">Dit ben ik niet</button>`
      : `<h2>Wie ben je?</h2><div class="chips">${t.players.map(x => `<button class="chip" data-wie="${esc(x.id)}">${esc(x.name)}</button>`).join('')}</div>`);
  };
  vak.addEventListener('click', async ev => {
    const b = ev.target.closest('button'); if (!b || bezig) return;
    if (b.dataset.wie !== undefined) { ik = { wie: b.dataset.wie, ans: '' }; fout = ''; return teken(); }
    bezig = true; fout = ''; teken();
    try {
      if (await rpc('training_antwoord', { code, speler: ik.wie, antwoord: b.dataset.ans })) { ik.ans = b.dataset.ans; try { localStorage.setItem(sleutel, JSON.stringify(ik)); } catch { /* niet onthouden */ } }
      else fout = 'Dit antwoord kan niet meer genoteerd worden.';
    } catch { fout = 'Het lukte niet. Kijk je verbinding na en probeer opnieuw.'; }
    bezig = false; teken();
  });
  addEventListener('hashchange', () => location.reload());
  if (!C || !/^[0-9a-f-]{36}$/.test(code)) weg('Deze link klopt niet. Vraag een nieuwe link in de groep.');
  else rpc('training_info', { code }).then(r => { if (!r) return weg('Deze training is voorbij of bestaat niet meer.'); t = r; teken(); }).catch(() => weg('De training kan nu niet geladen worden. Probeer het later opnieuw.'));
}
