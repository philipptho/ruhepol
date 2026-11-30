'use strict';
(() => {
  const KEY = 'ruhepol.v1';
  const AUDIO_CACHE = 'ruhepol-audio';
  const view = document.getElementById('view');
  const overlay = document.getElementById('overlay');
  const audio = document.getElementById('audio');
  const tabs = document.getElementById('tabs');

  let DATA = null;      // sessions/sessions.json
  let state = loadState();
  let player = null;    // laufende Session
  let picked = {};      // gewählte Dauer je Übung (aktuelle Ansicht)
  let todoTimer = null;

  // ---------- Helfer ----------
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const DAY = 86400000;
  const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
  const dayKey = ts => { const d = new Date(ts); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
  const fmtDate = ts => new Date(ts).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' });
  const fmtClock = s => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const num = (x, d = 1) => x.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });
  const params = new URLSearchParams(location.search);
  const hourNow = () => (params.get('h') ? +params.get('h') : new Date().getHours()); // ?h=22 zum Testen
  const S = id => DATA.sessions.find(s => s.id === id);
  const C = id => DATA.categories.find(c => c.id === id);
  const minutesOf = s => (s.variants ? s.variants.map(v => v.min) : s.times || []);

  function loadState() {
    const fresh = { log: [], todos: [], journal: [], prefs: { dur: {} }, draft: '' };
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (raw && Array.isArray(raw.log)) return Object.assign(fresh, raw, { prefs: Object.assign({ dur: {} }, raw.prefs) });
    } catch (e) { /* Speicher nicht lesbar: mit leerem Stand weiter */ }
    return fresh;
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* Speicher voll oder gesperrt */ }
  }
  function chosenMin(s) {
    const opts = minutesOf(s);
    const want = picked[s.id] || state.prefs.dur[s.id] || s.def;
    return opts.includes(want) ? want : (opts.includes(s.def) ? s.def : opts[0]);
  }

  // ---------- Auswertung: was wirkt bei dir ----------
  function effect(sid) {
    const s = S(sid);
    const rows = state.log.filter(l => l.sid === sid);
    if (s.cat === 'schlaf') {
      const r = rows.filter(l => l.sleep != null);
      return { n: r.length, score: r.length ? avg(r.map(l => l.sleep)) : null, sleep: true };
    }
    const r = rows.filter(l => l.pre != null && l.post != null);
    return { n: r.length, score: r.length ? avg(r.map(l => l.pre - l.post)) : null, sleep: false };
  }
  function bestIn(catId) {
    const list = DATA.sessions.filter(s => s.cat === catId && s.tool !== 'journal').map(s => ({ s, e: effect(s.id) }));
    if (list.reduce((a, x) => a + x.e.n, 0) < 3) return null;
    const cand = list.filter(x => x.e.n >= 2 && x.e.score > 0).sort((a, b) => b.e.score - a.e.score);
    return cand.length ? cand[0].s : null;
  }
  const doneToday = sid => state.log.some(l => l.sid === sid && dayKey(l.ts) === dayKey(Date.now()));

  function suggestion() {
    const h = hourNow();
    if (h < 5) return { s: S('nachts'), why: 'Mitten in der Nacht wach? Kurz und leise.' };
    if (h >= 21) {
      if (!doneToday('kopf-leeren')) return { s: S('kopf-leeren'), why: 'Erst aufschreiben, was morgen ansteht. Dann schlafen.' };
      const b = bestIn('schlaf');
      return b && b.id !== 'kopf-leeren' ? { s: b, why: 'Hat dir beim Einschlafen bisher am meisten geholfen.' } : { s: S('bodyscan'), why: 'Liste steht. Jetzt den Körper herunterfahren.' };
    }
    if (h >= 18) {
      if (!doneToday('reflexion')) return { s: S('reflexion'), why: 'Den Arbeitstag bewusst abschließen.' };
      const b = bestIn('akut');
      return b ? { s: b, why: 'Wirkt bei dir bisher am stärksten.' } : { s: S('resonanz'), why: 'Runterfahren für den Abend.' };
    }
    if (!doneToday('fokus')) return { s: S('fokus'), why: 'Deine tägliche Kernübung. Heute noch offen.' };
    return { s: S('fokus-primer'), why: 'Vor dem nächsten Arbeitsblock.' };
  }

  // Schlaf-Sessions lassen sich erst am nächsten Morgen bewerten
  function pendingSleep() {
    const now = Date.now();
    return state.log.filter(l => l.cat === 'schlaf' && l.sleep == null && !l.sleepSkip && now - l.ts > 4 * 3600000 && now - l.ts < 2 * DAY);
  }
  const journalDue = () => state.journal.filter(j => !j.outcome && j.reviewOn <= Date.now());

  // ---------- Ansichten ----------
  function route() {
    clearInterval(todoTimer);
    const h = location.hash.replace(/^#\/?/, '');
    const [a, b] = h.split('/');
    let tab = 'home';
    if (a === 's' && S(b)) view.innerHTML = viewSession(S(b));
    else if (a === 'verlauf') { tab = 'verlauf'; view.innerHTML = viewVerlauf(); }
    else if (a === 'journal' && b === 'neu') { tab = 'journal'; view.innerHTML = viewJournalNew(); }
    else if (a === 'journal' && b) { tab = 'journal'; view.innerHTML = viewJournalEntry(b); }
    else if (a === 'journal') { tab = 'journal'; view.innerHTML = viewJournal(); }
    else if (a === 'kopf-leeren') { view.innerHTML = viewTodo(); startTodoTimer(); }
    else view.innerHTML = viewHome();
    tabs.querySelectorAll('a').forEach(el => el.classList.toggle('on', el.dataset.tab === tab));
    window.scrollTo(0, 0);
  }
  const go = h => { if (location.hash === h) route(); else location.hash = h; };

  function viewHome() {
    const sug = suggestion();
    const late = hourNow() >= 21 || hourNow() < 5;
    let html = `<header class="top"><h1>Ruhepol</h1><span class="date">${esc(new Date().toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }))}</span></header>`;

    if (pendingSleep().length) {
      html += `<div class="card cat-schlaf"><h3>Wie bist du eingeschlafen?</h3><p>Damit die App lernt, was dir abends hilft.</p>
        <div class="row-btns"><button class="btn small ghost" data-act="sleep" data-v="2">Schnell</button><button class="btn small ghost" data-act="sleep" data-v="1">Mittel</button><button class="btn small ghost" data-act="sleep" data-v="0">Lange wach</button><button class="btn small ghost" data-act="sleep" data-v="skip">Weiß nicht</button></div></div>`;
    }
    const due = journalDue();
    if (due.length) {
      html += `<a class="card cat-klar" href="#/journal/${due[0].id}" style="display:block"><h3>Abgleich fällig</h3><p>„${esc(due[0].title)}“ – was ist daraus geworden?</p></a>`;
    }
    html += `<button class="now cat-${sug.s.cat}" data-act="open" data-id="${sug.s.id}">
      <div class="eyebrow">Jetzt passend</div><h2>${esc(sug.s.title)}</h2><p>${esc(sug.why)}</p><span class="go">▶</span></button>`;

    for (const c of DATA.categories) {
      const best = bestIn(c.id);
      let list = DATA.sessions.filter(s => s.cat === c.id);
      if (best) list = [best, ...list.filter(s => s !== best)];
      html += `<section class="cat cat-${c.id}"><header><h2>${esc(c.title)}</h2><span>${esc(c.sub)}</span></header><div class="list">`;
      for (const s of list) {
        const opts = minutesOf(s);
        html += `<button class="item" data-act="open" data-id="${s.id}"><div class="txt"><b>${esc(s.title)}</b><small>${esc(s.tagline)}</small>
          ${s === best ? '<span class="badge">wirkt bei dir am besten</span>' : ''}
          ${s.id === 'entscheidung' && late ? '<span class="note">Besser tagsüber. Abends lieber „Kopf leeren“.</span>' : ''}</div>
          <span class="dur">${opts.length ? chosenMin(s) + ' min' : ''}</span></button>`;
      }
      html += '</div></section>';
    }
    if (!window.navigator.standalone && /iPhone|iPad|iPod/.test(navigator.userAgent) && !state.prefs.hideInstall) {
      html += `<div class="card"><h3>Als App installieren</h3><p>In Safari auf das Teilen-Symbol tippen und „Zum Home-Bildschirm“ wählen. Dann läuft Ruhepol im Vollbild und offline.</p><div class="row-btns"><button class="btn small ghost" data-act="hide-install">Ausblenden</button></div></div>`;
    }
    return html;
  }

  function viewSession(s) {
    const c = C(s.cat);
    const e = effect(s.id);
    const opts = minutesOf(s);
    const cur = opts.length ? chosenMin(s) : null;
    const late = hourNow() >= 21 || hourNow() < 5;
    let you = '';
    if (e.n) {
      you = e.sleep
        ? `<p class="you">Bei dir bisher: <b>${['meist lange wach', 'mittel', 'meist schnell eingeschlafen'][Math.round(e.score)]}</b> (${e.n}× bewertet)</p>`
        : `<p class="you">Bei dir bisher: Kopf im Schnitt <b>${e.score >= 0 ? '−' : '+'}${num(Math.abs(e.score))} Punkte</b> ${e.score > 0 ? 'leiser' : e.score < 0 ? 'lauter' : 'unverändert'} (${e.n}×)</p>`;
    }
    return `<div class="detail cat-${s.cat}">
      <a class="back" href="#/">Übersicht</a>
      <div class="eyebrow">${esc(c.title)}</div><h1>${esc(s.title)}</h1><p class="tagline">${esc(s.tagline)}</p>
      ${s.id === 'entscheidung' && late ? '<div class="warn">Es ist spät. Problemlösen am Abend kann das Einschlafen verzögern. Jetzt lieber <a href="#/s/kopf-leeren">Kopf leeren</a> und die Entscheidung morgen klären.</div>' : ''}
      ${opts.length ? `<section><h4>Dauer</h4><div class="chips">${opts.map(m => `<button class="chip" data-act="pick" data-id="${s.id}" data-min="${m}" aria-pressed="${m === cur}">${m} min</button>`).join('')}</div></section>` : ''}
      <section><button class="btn" data-act="begin" data-id="${s.id}">${s.type === 'tool' ? (s.tool === 'journal' ? 'Journal öffnen' : 'Liste schreiben') : 'Starten'}</button></section>
      <section><h4>So geht's</h4><p>${esc(s.how)}</p></section>
      ${you ? `<section>${you}</section>` : ''}
      <section><details class="why"><summary>Warum das wirkt</summary><p>${esc(s.why)}</p><span class="ev">Studienlage: ${esc(s.evidence)}</span>
      ${s.sources.length ? `<ul>${s.sources.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</details></section>
    </div>`;
  }

  // ---------- Kopf leeren ----------
  function viewTodo() {
    const s = S('kopf-leeren');
    const past = state.todos.slice(0, 5);
    return `<div class="detail cat-schlaf"><a class="back" href="#/s/kopf-leeren">Zurück</a>
      <div class="eyebrow">Kopf leeren</div><h1>Was steht an?</h1>
      <p class="tagline">Alles, was du morgen und in den nächsten Tagen erledigen musst. Konkret, als Liste. Nicht lösen, nur aufschreiben.</p>
      <textarea class="big" id="todo" placeholder="– Angebot an … schicken&#10;– Rückruf …&#10;– …">${esc(state.draft)}</textarea>
      <p class="timer" id="todoTime" data-left="${chosenMin(s) * 60}" style="margin-top:8px">${chosenMin(s)}:00</p>
      <div class="stack" style="margin-top:14px"><button class="btn" data-act="todo-save">Speichern und loslassen</button></div>
      ${past.length ? `<div class="h2">Letzte Listen</div>${past.map((t, i) => `<div class="card"><h3>${esc(fmtDate(t.ts))}</h3><div class="past">${esc(t.text)}</div><div class="row-btns"><button class="btn small ghost" data-act="todo-copy" data-i="${i}">Kopieren</button></div></div>`).join('')}` : ''}
    </div>`;
  }
  function startTodoTimer() {
    const el = document.getElementById('todoTime');
    const ta = document.getElementById('todo');
    const start = Date.now();
    const total = +el.dataset.left;
    ta.addEventListener('input', () => { state.draft = ta.value; save(); });
    todoTimer = setInterval(() => {
      const left = total - (Date.now() - start) / 1000;
      el.textContent = left > 0 ? fmtClock(left) : 'Zeit ist um. Speichern, und Schluss für heute.';
      el.dataset.spent = Math.round((Date.now() - start) / 1000);
    }, 1000);
  }

  // ---------- Verlauf ----------
  function viewVerlauf() {
    const now = Date.now();
    const weekMin = Math.round(state.log.filter(l => now - l.ts < 7 * DAY).reduce((a, l) => a + l.dur, 0) / 60);
    const days = new Set(state.log.map(l => dayKey(l.ts)));
    let streak = 0;
    for (let t = days.has(dayKey(now)) ? now : now - DAY; days.has(dayKey(t)); t -= DAY) streak++;
    const bars = [];
    for (let i = 6; i >= 0; i--) {
      const k = dayKey(now - i * DAY);
      bars.push({ d: new Date(now - i * DAY).toLocaleDateString('de-DE', { weekday: 'short' }).slice(0, 2), m: state.log.filter(l => dayKey(l.ts) === k).reduce((a, l) => a + l.dur, 0) / 60 });
    }
    const max = Math.max(10, ...bars.map(b => b.m));
    const fx = DATA.sessions.map(s => ({ s, e: effect(s.id) })).filter(x => x.e.n).sort((a, b) => (a.e.sleep - b.e.sleep) || b.e.score - a.e.score);
    const mb = Math.round(DATA.sessions.reduce((a, s) => a + (s.variants || []).reduce((x, v) => x + v.bytes, 0), 0) / 1e6);
    return `<header class="top"><h1>Verlauf</h1></header>
      <div class="stats"><div class="stat"><b>${weekMin}</b><span>Minuten in 7 Tagen</span></div><div class="stat"><b>${streak}</b><span>Tage in Folge</span></div><div class="stat"><b>${state.log.length}</b><span>Einheiten gesamt</span></div></div>
      <div class="card"><h3>Letzte 7 Tage</h3><div class="bars">${bars.map(b => `<div><i class="${b.m ? '' : 'zero'}" style="height:${Math.round(b.m / max * 100)}%"></i><span>${b.d}</span></div>`).join('')}</div></div>
      <div class="card"><h3>Was bei dir wirkt</h3>
        ${fx.length ? `<table class="fx">${fx.map(x => `<tr><td>${esc(x.s.title)}</td><td>${x.e.sleep ? ['lange wach', 'mittel', 'schnell eingeschlafen'][Math.round(x.e.score)] : `<b class="${x.e.score > 0 ? 'pos' : ''}">${x.e.score >= 0 ? '−' : '+'}${num(Math.abs(x.e.score))}</b> Punkte`} · ${x.e.n}×</td></tr>`).join('')}</table>
        <p>Veränderung von „Wie laut ist dein Kopf?“ vor und nach der Übung. Minus heißt leiser.</p>`
        : '<p>Noch keine Daten. Nach jeder Übung fragt die App kurz nach, wie laut dein Kopf ist. Ab drei Einheiten pro Bereich schlägt sie dir vor, was bei dir am besten wirkt.</p>'}
      </div>
      <div class="h2">Zuletzt</div>
      ${state.log.length ? `<div class="list">${state.log.slice(0, 20).map(l => { const s = S(l.sid); return `<div class="item cat-${l.cat}"><div class="txt"><b>${esc(s ? s.title : l.sid)}</b><small>${esc(fmtDate(l.ts))} · ${Math.max(1, Math.round(l.dur / 60))} min${l.done === false ? ' · abgebrochen' : ''}</small></div><span class="dur">${l.pre != null && l.post != null ? l.pre + ' → ' + l.post : ''}</span></div>`; }).join('')}</div>` : '<p class="fine">Noch keine Einheiten.</p>'}
      <div class="h2">Daten und Offline</div>
      <div class="stack" style="margin-top:0">
        <button class="btn ghost" data-act="offline" id="offBtn">Alle Übungen offline speichern (${mb} MB)</button>
        <button class="btn ghost" data-act="export">Backup exportieren</button>
        <button class="btn ghost" data-act="import">Backup einspielen</button>
      </div>
      <p class="fine">Alle Einträge liegen nur auf diesem Gerät. Stimme: ${esc(DATA.voice || '')}.<br>Ruhepol ist ein Übungswerkzeug und kein Medizinprodukt. Bei anhaltenden Schlafproblemen oder starker Belastung sprich mit einer Ärztin oder einem Arzt.</p>
      <input type="file" id="importFile" accept="application/json,.json" hidden>`;
  }

  // ---------- Journal ----------
  const jStatus = j => j.outcome ? '<span class="status ok">abgeglichen</span>' : j.reviewOn <= Date.now() ? '<span class="status due">Abgleich fällig</span>' : `<span class="status">Abgleich ${esc(new Date(j.reviewOn).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' }))}</span>`;
  function viewJournal() {
    const done = state.journal.filter(j => j.outcome);
    let cal = '';
    if (done.length >= 3) {
      const hits = done.reduce((a, j) => a + ({ ja: 1, teils: 0.5, nein: 0 }[j.outcome.hit]), 0);
      cal = `<div class="card cat-klar"><h3>Deine Trefferquote</h3><p>Im Schnitt warst du dir zu <b>${Math.round(avg(done.map(j => j.conf)))} %</b> sicher. Eingetroffen ist deine Erwartung in <b>${Math.round(hits / done.length * 100)} %</b> der ${done.length} abgeglichenen Fälle.</p></div>`;
    }
    return `<header class="top"><h1>Journal</h1></header>
      <a class="btn" href="#/journal/neu" style="margin-bottom:16px">Neue Entscheidung festhalten</a>
      ${cal}
      ${state.journal.length ? `<div class="list">${state.journal.map(j => `<a class="item" href="#/journal/${j.id}"><div class="txt"><b>${esc(j.title)}</b><small>${esc(fmtDate(j.ts))} · ${j.conf} % sicher</small></div>${jStatus(j)}</a>`).join('')}</div>`
        : '<p class="fine">Halte fest, was du entschieden hast, was du erwartest und wie sicher du bist. Zum gewählten Termin erinnert dich die App an den Abgleich. So siehst du mit der Zeit, wie gut deine Einschätzungen sind.</p>'}`;
  }
  function viewJournalNew() {
    return `<div class="detail cat-klar"><a class="back" href="#/journal">Journal</a><h1>Entscheidung festhalten</h1>
      <label class="f">Die Entscheidung in einem Satz<input type="text" id="jTitle" placeholder="z. B. Stelle ich jetzt jemanden für Sales ein?"></label>
      <label class="f">Wofür ich mich entscheide (oder wozu ich neige)<textarea id="jChoice"></textarea></label>
      <label class="f">Was ich erwarte, dass passiert<textarea id="jExpect"></textarea></label>
      <label class="f">Wie sicher bin ich? <span id="jConfV">70 %</span><input type="range" id="jConf" min="50" max="100" step="5" value="70"></label>
      <label class="f">Abgleich in<select id="jReview"><option value="14">2 Wochen</option><option value="30" selected>1 Monat</option><option value="90">3 Monaten</option><option value="180">6 Monaten</option></select></label>
      <div class="stack"><button class="btn" data-act="j-save">Speichern</button></div></div>`;
  }
  function viewJournalEntry(id) {
    const j = state.journal.find(x => String(x.id) === id);
    if (!j) return viewJournal();
    const o = j.outcome;
    return `<div class="detail cat-klar"><a class="back" href="#/journal">Journal</a><h1>${esc(j.title)}</h1>
      <p class="tagline">${esc(fmtDate(j.ts))} · ${j.conf} % sicher · ${jStatus(j)}</p>
      <dl class="kv"><dt>Entscheidung</dt><dd>${esc(j.choice) || '–'}</dd><dt>Erwartung</dt><dd>${esc(j.expect) || '–'}</dd>
      ${o ? `<dt>Was passiert ist</dt><dd>${esc(o.text) || '–'}</dd><dt>Erwartung eingetroffen</dt><dd>${{ ja: 'Ja', teils: 'Teilweise', nein: 'Nein' }[o.hit]}</dd><dt>Was ich mitnehme</dt><dd>${esc(o.learn) || '–'}</dd>` : ''}</dl>
      ${o ? '' : `<div class="h2">Abgleich</div>
        <label class="f">Was ist tatsächlich passiert?<textarea id="oText"></textarea></label>
        <label class="f">Ist die Erwartung eingetroffen?</label>
        <div class="seg" id="oHit">${[['ja', 'Ja'], ['teils', 'Teilweise'], ['nein', 'Nein']].map(([v, t]) => `<button class="chip" data-act="hit" data-v="${v}" aria-pressed="false">${t}</button>`).join('')}</div>
        <label class="f">Was nehme ich mit?<textarea id="oLearn"></textarea></label>
        <div class="stack"><button class="btn" data-act="o-save" data-id="${j.id}">Abgleich speichern</button></div>`}
      <div class="stack"><button class="btn danger" data-act="j-del" data-id="${j.id}">Eintrag löschen</button></div></div>`;
  }

  // ---------- Overlay: Check-in, Player, Abschluss ----------
  function showOverlay(html) { overlay.innerHTML = html; overlay.hidden = false; document.body.classList.add('immersive'); overlay.scrollTop = 0; }
  function hideOverlay() { overlay.hidden = true; overlay.innerHTML = ''; document.body.classList.remove('immersive'); }
  const scaleHtml = act => `<div class="scale">${[1, 2, 3, 4, 5].map(n => `<button data-act="${act}" data-v="${n}">${n}</button>`).join('')}</div><div class="scale-ends"><span>ruhig</span><span>sehr laut</span></div>`;

  function askPre(s) {
    showOverlay(`<div class="sheet cat-${s.cat}"><button class="x" data-act="close">Abbrechen</button><div class="mid">
      <h2>Wie laut ist dein Kopf gerade?</h2><p class="sub">${esc(s.title)} · ${chosenMin(s)} min</p>${scaleHtml('pre')}
      <button class="skip" data-act="pre" data-v="">Ohne Angabe starten</button></div></div>`);
    overlay.dataset.sid = s.id;
  }

  function startSession(s, pre) {
    const min = chosenMin(s);
    const v = s.variants.find(x => x.min === min);
    state.prefs.dur[s.id] = min; save();
    player = { s, v, pre, started: Date.now(), raf: 0, dimT: 0, lock: null };
    audio.src = v.file;
    const p = audio.play(); // muss direkt im Tipp passieren (iOS)
    if (p && p.catch) p.catch(() => playerError());
    const sleep = s.cat === 'schlaf';
    showOverlay(`<div class="player cat-${s.cat}${sleep ? ' sleep' : ''}" data-act="wake">
      <div class="bar"><button data-act="p-end">Beenden</button><span>${esc(s.title)}</span></div>
      <div class="orb-wrap"><div class="orb-ring"></div><div class="orb" id="orb"></div><div class="phase" id="phase"></div></div>
      <p class="caption" id="caption"></p>
      <div class="p-bottom"><div class="p-line"><i id="pbar"></i></div>
      <div class="p-row"><span class="p-time" id="ptime">${fmtClock(v.duration)}</span>
      <button class="p-toggle" data-act="p-toggle" aria-label="Pause" id="ptoggle"></button><span class="p-time"></span></div>
      <p class="p-err" id="perr" hidden></p></div></div>`);
    setToggleIcon();
    if ('mediaSession' in navigator) {
      try {
        navigator.mediaSession.metadata = new MediaMetadata({ title: s.title, artist: 'Ruhepol', album: C(s.cat).title, artwork: [{ src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' }] });
        navigator.mediaSession.setActionHandler('play', () => audio.play());
        navigator.mediaSession.setActionHandler('pause', () => audio.pause());
      } catch (e) { /* nicht unterstützt */ }
    }
    if (!sleep && navigator.wakeLock) navigator.wakeLock.request('screen').then(l => { if (player) player.lock = l; else l.release(); }).catch(() => {});
    if (sleep) armDim();
    player.raf = requestAnimationFrame(tick);
  }
  function armDim() {
    const el = overlay.querySelector('.player');
    if (!el || !player) return;
    el.classList.remove('dim');
    clearTimeout(player.dimT);
    player.dimT = setTimeout(() => el.classList.add('dim'), 12000);
  }
  function setToggleIcon() {
    const b = document.getElementById('ptoggle');
    if (b) b.innerHTML = audio.paused ? '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>';
  }
  function playerError() {
    const el = document.getElementById('perr');
    if (el) { el.hidden = false; el.textContent = audio.error ? 'Audio konnte nicht geladen werden. Offline und diese Übung noch nicht gespeichert?' : 'Tippe auf Play, um zu starten.'; }
    setToggleIcon();
  }
  const ease = x => 0.5 - 0.5 * Math.cos(Math.PI * x);
  function breathAt(v, t) {
    for (const r of v.breath) {
      if (t < r.s || t >= r.e) continue;
      const pat = DATA.patterns[r.p];
      const len = pat.reduce((a, p) => a + p[1], 0);
      const two = pat.some(p => p[0] === 'in2');
      let pos = (t - r.s) % len;
      for (const [kind, d] of pat) {
        if (pos < d) {
          const x = ease(pos / d);
          if (kind === 'in') return { label: 'Ein', v: x * (two ? 0.72 : 1) };
          if (kind === 'in2') return { label: 'Nochmal', v: 0.72 + 0.28 * x };
          if (kind === 'out') return { label: 'Aus', v: 1 - x };
          return { label: '', v: 0 };
        }
        pos -= d;
      }
    }
    return null;
  }
  function tick() {
    if (!player) return;
    const t = audio.currentTime || 0;
    const v = player.v;
    const b = breathAt(v, t);
    const size = b ? b.v : 0.28 + 0.06 * Math.sin(t * 2 * Math.PI / 10);
    const orb = document.getElementById('orb');
    if (orb) {
      orb.style.transform = 'scale(' + (0.5 + 0.5 * size).toFixed(4) + ')';
      document.getElementById('phase').textContent = b ? b.label : '';
      let c = null;
      for (const x of v.captions) { if (x[0] - 0.15 > t) break; if (t <= x[0] + x[1] + 1.6) c = x; }
      const cap = document.getElementById('caption');
      if (c ? cap.textContent !== c[2] : cap.textContent) cap.textContent = c ? c[2] : '';
      document.getElementById('ptime').textContent = fmtClock(v.duration - t);
      document.getElementById('pbar').style.width = Math.min(100, t / v.duration * 100).toFixed(2) + '%';
    }
    player.raf = requestAnimationFrame(tick);
  }
  function stopPlayer() {
    if (!player) return null;
    cancelAnimationFrame(player.raf);
    clearTimeout(player.dimT);
    if (player.lock) player.lock.release().catch(() => {});
    const p = player;
    p.elapsed = audio.currentTime || 0;
    audio.pause();
    player = null;
    return p;
  }
  function finish(completed) {
    const p = stopPlayer();
    if (!p) return;
    audio.removeAttribute('src'); audio.load();
    const dur = completed ? p.v.duration : p.elapsed;
    if (!completed && dur < 20) { hideOverlay(); return; } // kaum begonnen: nicht zählen
    const entry = { id: Date.now(), sid: p.s.id, cat: p.s.cat, min: p.v.min, ts: p.started, dur: Math.round(dur), pre: p.pre, post: null, done: completed };
    state.log.unshift(entry); save();
    if (p.s.cat === 'schlaf') {
      showOverlay(`<div class="sheet cat-schlaf"><div class="mid"><h2>Gute Nacht.</h2><p class="sub">Morgen fragt die App kurz, wie du eingeschlafen bist.</p><div class="stack"><button class="btn ghost" data-act="close">Schließen</button></div></div></div>`);
      return;
    }
    showOverlay(`<div class="sheet cat-${p.s.cat}"><div class="mid"><h2>Und jetzt?</h2><p class="sub">Wie laut ist dein Kopf nach der Übung?</p>${scaleHtml('post')}
      <button class="skip" data-act="post" data-v="">Überspringen</button></div></div>`);
    overlay.dataset.entry = entry.id;
  }
  function showDone(entry) {
    const s = S(entry.sid);
    const has = entry.pre != null && entry.post != null;
    const d = has ? entry.pre - entry.post : 0;
    const msg = !has ? 'Einheit gespeichert.' : d > 0 ? `Dein Kopf ist ${d === 1 ? 'einen Punkt' : d + ' Punkte'} leiser.` : d === 0 ? 'Unverändert. Auch das ist eine Information: Die App merkt sich, was bei dir wirkt.' : 'Heute lauter als vorher. Das kommt vor; probier beim nächsten Mal eine andere Übung.';
    let next = '';
    if (s.id === 'entscheidung') next = '<a class="btn" href="#/journal/neu" data-act="close-go">Im Journal festhalten</a>';
    if (s.id === 'reflexion') next = '<a class="btn" href="#/kopf-leeren" data-act="close-go">Offenes aufschreiben</a>';
    showOverlay(`<div class="sheet cat-${s.cat}"><div class="mid">${has ? `<div class="delta">${entry.pre}<span>→</span>${entry.post}</div>` : ''}<h2 style="margin-top:14px">${esc(s.title)}</h2><p class="sub">${msg}</p>
      <div class="stack">${next}<button class="btn ghost" data-act="close">Fertig</button></div></div></div>`);
  }

  audio.addEventListener('ended', () => finish(true));
  audio.addEventListener('error', () => { if (player) playerError(); });
  audio.addEventListener('play', setToggleIcon);
  audio.addEventListener('pause', setToggleIcon);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && player && !player.lock && player.s.cat !== 'schlaf' && navigator.wakeLock) navigator.wakeLock.request('screen').then(l => { if (player) player.lock = l; else l.release(); }).catch(() => {});
  });

  // ---------- Offline, Export, Import ----------
  const allAudio = () => DATA.sessions.flatMap(s => (s.variants || []).map(v => new URL(v.file, location.href).href));
  async function saveOffline(btn) {
    if (!('caches' in window)) { btn.textContent = 'Offline-Speicher wird hier nicht unterstützt'; return; }
    btn.disabled = true;
    const cache = await caches.open(AUDIO_CACHE);
    const urls = allAudio();
    let ok = 0;
    for (const u of urls) {
      try {
        if (!(await cache.match(u))) { const r = await fetch(u); if (!r.ok) throw new Error(r.status); await cache.put(u, r); }
        ok++;
      } catch (e) { /* einzelne Datei fehlgeschlagen: weiter */ }
      btn.textContent = `Speichere … ${ok} von ${urls.length}`;
    }
    btn.textContent = ok === urls.length ? 'Alle Übungen sind offline verfügbar' : `${ok} von ${urls.length} gespeichert. Erneut tippen, um den Rest zu laden.`;
    btn.disabled = ok === urls.length;
  }
  async function pruneAudioCache() {
    if (!('caches' in window)) return;
    const keep = new Set(allAudio());
    const cache = await caches.open(AUDIO_CACHE);
    for (const req of await cache.keys()) if (!keep.has(req.url)) cache.delete(req);
  }
  async function exportData() {
    const name = 'ruhepol-backup-' + new Date().toISOString().slice(0, 10) + '.json';
    const blob = new Blob([JSON.stringify(state, null, 1)], { type: 'application/json' });
    const file = new File([blob], name, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  function importData(file) {
    const r = new FileReader();
    r.onload = () => {
      try {
        const d = JSON.parse(r.result);
        if (!d || !Array.isArray(d.log) || !Array.isArray(d.journal)) throw new Error('Format');
        if (!confirm(`Backup mit ${d.log.length} Einheiten einspielen? Der aktuelle Stand auf diesem Gerät wird ersetzt.`)) return;
        localStorage.setItem(KEY, JSON.stringify(d)); state = loadState(); route();
      } catch (e) { alert('Diese Datei ist kein gültiges Ruhepol-Backup.'); }
    };
    r.readAsText(file);
  }

  // ---------- Klicks ----------
  const val = id => (document.getElementById(id) || {}).value || '';
  document.addEventListener('click', ev => {
    const el = ev.target.closest('[data-act]');
    if (!el) return;
    const act = el.dataset.act;
    const d = el.dataset;
    switch (act) {
      case 'open': go('#/s/' + d.id); break;
      case 'pick': picked[d.id] = +d.min; state.prefs.dur[d.id] = +d.min; save(); route(); break;
      case 'begin': {
        const s = S(d.id);
        if (s.tool === 'journal') go('#/journal');
        else if (s.tool === 'todo') go('#/kopf-leeren');
        else askPre(s);
        break;
      }
      case 'pre': startSession(S(overlay.dataset.sid), d.v ? +d.v : null); break;
      case 'post': {
        const e = state.log.find(l => String(l.id) === overlay.dataset.entry);
        if (e) { e.post = d.v ? +d.v : null; save(); showDone(e); } else hideOverlay();
        break;
      }
      case 'p-toggle': ev.stopPropagation(); if (audio.paused) audio.play().catch(playerError); else audio.pause(); if (player && player.s.cat === 'schlaf') armDim(); break;
      case 'p-end': ev.stopPropagation(); finish(false); break;
      case 'wake': if (player && player.s.cat === 'schlaf') armDim(); break;
      case 'close': hideOverlay(); route(); break;
      case 'close-go': hideOverlay(); setTimeout(route, 0); break;
      case 'sleep': {
        for (const l of pendingSleep()) { if (d.v === 'skip') l.sleepSkip = true; else l.sleep = +d.v; }
        save(); route(); break;
      }
      case 'hide-install': state.prefs.hideInstall = true; save(); route(); break;
      case 'todo-save': {
        const text = val('todo').trim();
        if (!text) { document.getElementById('todo').focus(); break; }
        const spent = +(document.getElementById('todoTime').dataset.spent || 60);
        state.todos.unshift({ ts: Date.now(), text }); state.todos = state.todos.slice(0, 60);
        state.draft = '';
        state.log.unshift({ id: Date.now(), sid: 'kopf-leeren', cat: 'schlaf', min: chosenMin(S('kopf-leeren')), ts: Date.now(), dur: Math.max(60, spent), pre: null, post: null, done: true });
        save(); clearInterval(todoTimer);
        showOverlay(`<div class="sheet cat-schlaf"><div class="mid"><h2>Liste gespeichert.</h2><p class="sub">Alles steht drin. Dein Kopf muss es nicht mehr festhalten.</p><div class="stack"><a class="btn" href="#/s/bodyscan" data-act="close-go">Weiter mit Körper-Scan</a><a class="btn ghost" href="#/" data-act="close-go">Fertig</a></div></div></div>`);
        break;
      }
      case 'todo-copy': {
        const t = state.todos[+d.i];
        if (t && navigator.clipboard) navigator.clipboard.writeText(t.text).then(() => { el.textContent = 'Kopiert'; }).catch(() => {});
        break;
      }
      case 'j-save': {
        const title = val('jTitle').trim();
        if (!title) { document.getElementById('jTitle').focus(); break; }
        const j = { id: Date.now(), ts: Date.now(), title, choice: val('jChoice').trim(), expect: val('jExpect').trim(), conf: +val('jConf'), reviewOn: Date.now() + (+val('jReview')) * DAY, outcome: null };
        state.journal.unshift(j); save(); go('#/journal/' + j.id); break;
      }
      case 'hit': document.querySelectorAll('#oHit .chip').forEach(c => c.setAttribute('aria-pressed', c === el)); break;
      case 'o-save': {
        const j = state.journal.find(x => String(x.id) === d.id);
        const hit = document.querySelector('#oHit .chip[aria-pressed="true"]');
        if (!hit) { document.getElementById('oHit').scrollIntoView({ block: 'center' }); alert('Bitte wähle, ob die Erwartung eingetroffen ist.'); break; }
        j.outcome = { ts: Date.now(), text: val('oText').trim(), hit: hit.dataset.v, learn: val('oLearn').trim() };
        save(); route(); break;
      }
      case 'j-del':
        if (confirm('Diesen Eintrag endgültig löschen?')) { state.journal = state.journal.filter(x => String(x.id) !== d.id); save(); go('#/journal'); }
        break;
      case 'offline': saveOffline(el); break;
      case 'export': exportData(); break;
      case 'import': document.getElementById('importFile').click(); break;
    }
  });
  document.addEventListener('input', ev => {
    if (ev.target.id === 'jConf') document.getElementById('jConfV').textContent = ev.target.value + ' %';
  });
  document.addEventListener('change', ev => {
    if (ev.target.id === 'importFile' && ev.target.files[0]) importData(ev.target.files[0]);
  });
  window.addEventListener('hashchange', () => { if (!overlay.hidden && !player) hideOverlay(); route(); });

  // ---------- Start ----------
  fetch('sessions/sessions.json').then(r => r.json()).then(d => {
    DATA = d;
    route();
    pruneAudioCache().catch(() => {});
  }).catch(() => { view.innerHTML = '<p class="loading">Die Übungen konnten nicht geladen werden. Bitte einmal mit Internetverbindung öffnen.</p>'; });

  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
