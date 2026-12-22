/* Aanmelden en gelijk houden met de databank (Supabase).
   Elke wijziging staat meteen op het scherm en in een wachtrij op het toestel.
   De wachtrij gaat naar de databank zodra er verbinding is. */
'use strict';
const TABEL = {
  /* Rechten. Een login zelf wordt in Supabase gemaakt; hier wijzigt alleen naam, rol en teams. */
  users: { tabel: 'beheerders', sleutel: 'user_id', wijzig: true, uit: o => ({ naam: o.naam, rol: o.rol, teams: o.teams }), in: r => ({ id: r.user_id, naam: r.naam, email: r.email, rol: r.rol, teams: r.teams }) },
  teams: { uit: o => ({ id: o.id, name: o.name, color: o.color, sort: o.order, archived: o.archived, coach: o.coach, assistant: o.assistant, manager: o.manager || '', fee: o.fee, dur: o.dur, loc: o.loc, pay_exc: o.payExc, pay_abs: o.payAbs }),
    in: r => ({ id: r.id, name: r.name, color: r.color, order: r.sort, archived: r.archived, coach: r.coach, assistant: r.assistant, manager: r.manager, fee: r.fee, dur: r.dur, loc: r.loc, payExc: r.pay_exc, payAbs: r.pay_abs }) },
  players: { uit: o => ({ id: o.id, team_id: o.teamId, first: o.first, last: o.last, archived: o.archived, periods: o.periods }), in: r => ({ id: r.id, teamId: r.team_id, first: r.first, last: r.last, archived: r.archived, periods: r.periods }) },
  events: { uit: o => ({ id: o.id, team_id: o.teamId, type: o.type, start_on: o.start, end_on: o.end, start_at: o.time || null, dur: o.dur ?? null, loc: o.loc, note: o.note, fee: o.fee ?? null, pay_exc: !!o.payExc, pay_abs: !!o.payAbs, token: o.token }),
    in: r => ({ id: r.id, teamId: r.team_id, type: r.type, start: r.start_on, end: r.end_on, loc: r.loc, note: r.note, token: r.token, ...(r.type === 'training' ? { time: r.start_at.slice(0, 5), dur: r.dur, fee: r.fee, payExc: r.pay_exc, payAbs: r.pay_abs } : {}) }) },
  att: { paar: true, uit: o => ({ event_id: o.eventId, player_id: o.playerId, status: o.status, fee: o.fee }), in: r => ({ id: `${r.event_id}_${r.player_id}`, eventId: r.event_id, playerId: r.player_id, status: r.status, fee: r.fee }) },
  rsvp: { paar: true, uit: o => ({ event_id: o.eventId, player_id: o.playerId, ans: o.ans }), in: r => ({ id: `${r.event_id}_${r.player_id}`, eventId: r.event_id, playerId: r.player_id, ans: r.ans }) },
  tx: { uit: o => ({ id: o.id, player_id: o.playerId, on_date: o.date, cents: o.cents, note: o.note }), in: r => ({ id: r.id, playerId: r.player_id, date: r.on_date, cents: r.cents, note: r.note }) }
};
const Online = {
  sb: null, user: null, klaar: false, bezig: false, weer: false, timer: 0, rij: [], weg: false, bericht: '',
  lees(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  schrijf(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* geen plaats: de databank blijft de bron */ } },
  async start() {
    Opslag.sleutel = 'nt-cache'; Opslag.blijft = true;
    this.sb = supabase.createClient(window.NT_CONFIG.url, window.NT_CONFIG.key, { auth: { storageKey: 'nt-aanmelding' } });
    Opslag.na = (soort, id, o) => { this.rij.push({ soort, id, o }); this.schrijf('nt-rij', this.rij); this.straks(); };
    const { data } = await this.sb.auth.getSession();
    if (data.session) this.binnen(data.session.user); else this.scherm();
    this.sb.auth.onAuthStateChange(ev => { if (ev === 'SIGNED_OUT' && this.klaar) { this.klaar = false; this.scherm('Meld je opnieuw aan. Wat nog niet verstuurd was, blijft op dit toestel staan.'); } });
    addEventListener('online', () => this.straks(0));
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.straks(0); });
    setInterval(() => { if (!document.hidden) this.straks(0); }, 60000);
  },
  binnen(user) {
    this.user = user; this.rij = this.lees('nt-rij', []);
    const c = this.lees('nt-cache', null);
    if (c?.wie === user.id) { for (const k of SOORTEN) S[k] = c[k] || {}; this.klaar = true; teken(); }
    else { this.rij = []; this.schrijf('nt-rij', []); this.scherm('', true); }
    this.straks(0);
  },
  straks(ms = 600) { if (!this.user) return; clearTimeout(this.timer); this.timer = setTimeout(() => this.gelijk(), ms); },
  async gelijk() {
    if (this.bezig) { this.weer = true; return; }
    this.bezig = true; let fout = null;
    try {
      while (this.rij.length) { await this.stuur(this.rij[0]); this.rij.shift(); this.schrijf('nt-rij', this.rij); }
      const nieuw = await this.haal();
      if (!this.rij.length) {
        const zelfde = this.klaar && JSON.stringify(nieuw) === JSON.stringify(Object.fromEntries(SOORTEN.map(k => [k, S[k]])));
        Object.assign(S, nieuw); this.weg = false; this.klaar = true; this.schrijf('nt-cache', { ...S, wie: this.user.id });
        if (!zelfde) this.teken();
      }
    } catch (e) { fout = e; }
    this.bezig = false;
    if (fout) {
      if (fout.geenToegang) { this.klaar = false; try { localStorage.removeItem('nt-cache'); } catch { /* niets bewaard */ } this.scherm('Deze login heeft nog geen rechten in de app. Vraag een beheerder om ze in te stellen.'); return; }
      const was = this.weg; this.weg = true; console.warn('databank', fout.message || fout);
      if (!this.klaar) this.scherm('Geen verbinding met de databank. Probeer het later opnieuw.'); else if (!was) this.teken();
    } else if (this.weer || this.rij.length) { this.weer = false; this.straks(0); }
  },
  teken() { if (blad.open || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName)) { $('#kop .balk') && ($('#kop .balk').innerHTML = this.balk()); return; } teken(); },
  /* Een fout van de databank zelf (code 22… of 23…) lost niet vanzelf op: die wijziging vervalt, met een melding. */
  async stuur({ soort, id, o }) {
    const t = TABEL[soort], q = this.sb.from(t.tabel || soort); let r;
    if (t.wijzig) r = await q.update(t.uit(o)).eq(t.sleutel, id);
    else if (o) r = await q.upsert(t.uit(o), { onConflict: t.paar ? 'event_id,player_id' : 'id' });
    else if (t.paar) { const [e, p] = id.split('_'); r = await q.delete().eq('event_id', e).eq('player_id', p); }
    else r = await q.delete().eq('id', id);
    if (!r.error) return;
    if (/^2[23]/.test(r.error.code || '') || /row-level security/.test(r.error.message || '')) { console.warn('geweigerd', soort, r.error.message); toast('Een wijziging kon niet bewaard worden. De laatste gegevens zijn opnieuw geladen.'); return; }
    throw r.error;
  },
  async haal() {
    const uit = {};
    for (const k of SOORTEN) {
      const t = TABEL[k]; uit[k] = {};
      for (let i = 0; ; i += 1000) {
        let q = this.sb.from(t.tabel || k).select('*');
        q = t.paar ? q.order('event_id').order('player_id') : q.order(t.sleutel || 'id');
        const { data, error } = await q.range(i, i + 999);
        if (error) throw error;
        for (const r of data) { const o = t.in(r); uit[k][o.id] = o; }
        if (data.length < 1000) break;
      }
      if (k === 'users' && (uit.users[this.user.id]?.rol || 'geen') === 'geen') throw { geenToegang: true };
    }
    return uit;
  },
  balk() {
    const n = this.rij.length, s = this.weg ? `Geen verbinding. ${n ? `${n === 1 ? '1 wijziging wacht op dit toestel en wordt' : `${n} wijzigingen wachten op dit toestel en worden`} later verstuurd.` : 'Je ziet de laatst geladen gegevens.'}` : window.NT_CONFIG.test ? 'Testgegevens: alle namen zijn verzonnen' : '';
    return s ? `<div class="test">${s}</div>` : '';
  },
  voet() { return `<h2>Aangemeld</h2><p class="klein">${esc(this.user.email)}${magAlles() ? '' : ', met rechten voor ' + (ploegen(true).map(t => esc(t.name)).join(' en ') || 'nog geen team')}</p><div class="knoppen"><button class="knop licht" data-act="wachtwoord">Wachtwoord wijzigen</button><button class="knop licht" data-act="afmelden">Afmelden</button></div>`; },
  scherm(melding = '', laden = false) {
    $('#kop').innerHTML = ''; blad.open && blad.close();
    $('#main').innerHTML = `<div class="in log"><img src="icoon-512.png" alt="Red Musketeers"><h1>Nationale Teams</h1>${laden ? '<p style="margin-top:20px">De gegevens worden geladen.</p>' : `<form id="log" novalidate><label class="v"><span>E-mailadres</span><input id="l-mail" type="email" autocomplete="username" autocapitalize="none"></label><label class="v"><span>Wachtwoord</span><input id="l-ww" type="password" autocomplete="current-password"></label><button class="knop" style="width:100%">Aanmelden</button><p class="fout" id="l-fout" role="alert">${esc(melding)}</p></form>`}${MAKER}</div>`;
    $('#log')?.addEventListener('submit', async ev => {
      ev.preventDefault(); $('#l-fout').textContent = 'Even geduld';
      const { data, error } = await this.sb.auth.signInWithPassword({ email: $('#l-mail').value.trim(), password: $('#l-ww').value });
      if (error) $('#l-fout').textContent = error.code === 'invalid_credentials' ? 'E-mailadres of wachtwoord klopt niet.' : 'Aanmelden lukt nu niet. Kijk je verbinding na.';
      else this.binnen(data.user);
    });
  },
  wachtwoord() {
    open(`<h2>Wachtwoord wijzigen</h2><label class="v"><span>Nieuw wachtwoord, minstens 10 tekens</span><input id="w-n" type="password" autocomplete="new-password"></label>${bewaarKnop()}`, () => {
      const password = $('#w-n').value; if (password.length < 10) return fout('Kies minstens 10 tekens.');
      this.sb.auth.updateUser({ password }).then(({ error }) => toast(error ? 'Het wachtwoord is niet gewijzigd. Probeer een ander.' : 'Wachtwoord gewijzigd')); return true;
    });
  },
  afmelden() {
    vraag('Afmelden?', this.rij.length ? `Er wachten nog ${this.rij.length} wijzigingen die niet verstuurd zijn. Die gaan verloren als je nu afmeldt.` : 'De gegevens verdwijnen van dit toestel en blijven bewaard in de databank.', 'Afmelden', async () => {
      this.klaar = false; this.user = null; clearTimeout(this.timer); this.rij = [];
      try { localStorage.removeItem('nt-cache'); localStorage.removeItem('nt-rij'); } catch { /* niets bewaard */ }
      for (const k of SOORTEN) S[k] = {};
      await this.sb.auth.signOut({ scope: 'local' }); this.scherm();
    });
  }
};
