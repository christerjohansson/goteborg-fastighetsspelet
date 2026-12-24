/* Gränssnitt: spelarpaneler, åtgärdsrad, dialoger, kort, logg */
'use strict';

const UI = (() => {
  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const thumbs = {};
  const shownCash = {};

  function thumb(type, color) {
    const k = type + '|' + color;
    if (thumbs[k] === undefined) thumbs[k] = Scene3D.tokenThumb(type, color);
    return thumbs[k];
  }

  function chipColor(i) {
    const s = SQUARES[i];
    if (s.group) return GROUPS[s.group].color;
    if (s.type === 'station') return '#3b4652';
    return '#9aa4ad';
  }

  function ownedBy(S, pid) {
    return Object.keys(S.props).map(Number).filter(i => S.props[i].owner === pid).sort((a, b) => a - b);
  }

  function renderPlayers(S) {
    const el = $('#players');
    el.innerHTML = '';
    S.players.forEach(p => {
      const d = document.createElement('div');
      d.className = 'pcard' + (p.id === S.current && !S.over ? ' active' : '') + (p.bankrupt ? ' out' : '');
      d.style.setProperty('--pc', p.color);
      d.id = 'pcard-' + p.id;
      const owned = ownedBy(S, p.id);
      const chips = owned.map(i => `<span class="chip${S.props[i].mortgaged ? ' mort' : ''}${S.props[i].houses ? ' built' : ''}" style="--c:${chipColor(i)}" title="${esc(SQUARES[i].name)}">${S.props[i].houses === 5 ? 'H' : (S.props[i].houses || '')}</span>`).join('');
      const tags = (p.type === 'cpu' ? '<span class="tag">DATOR</span>' : '') +
        (p.inJail ? '<span class="tag jail">FÄNGELSE</span>' : '') +
        (p.jailCards.length ? `<span class="tag card" title="Kom ut ur fängelset gratis">🔑×${p.jailCards.length}</span>` : '');
      const img = thumb(p.token, p.color);
      d.innerHTML = `<div class="pavatar">${img ? `<img src="${img}" alt="">` : ''}</div>
        <div class="pinfo">
          <div class="pname"><span>${esc(p.name)}</span>${tags}</div>
          <div class="cash">${p.bankrupt ? 'Konkurs' : fmtKr(shownCash[p.id] ?? p.cash)}</div>
          <div class="chips">${chips}</div>
        </div>`;
      el.appendChild(d);
      if (!p.bankrupt) animateCash(p);
    });
  }

  function animateCash(p) {
    const from = shownCash[p.id] ?? p.cash, to = p.cash;
    shownCash[p.id] = to;
    if (from === to) return;
    const el = document.querySelector(`#pcard-${p.id} .cash`);
    if (!el) return;
    floatCash(p.id, to - from);
    const t0 = performance.now(), dur = 700;
    const step = now => {
      const k = Math.min(1, (now - t0) / dur);
      const v = from + (to - from) * (1 - Math.pow(1 - k, 3));
      const e = document.querySelector(`#pcard-${p.id} .cash`);
      if (e) e.textContent = fmtKr(v);
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  function floatCash(pid, delta) {
    const card = document.getElementById('pcard-' + pid);
    if (!card) return;
    const f = document.createElement('div');
    f.className = 'float ' + (delta >= 0 ? 'plus' : 'minus');
    f.textContent = (delta >= 0 ? '+' : '−') + fmtKr(Math.abs(delta));
    card.appendChild(f);
    setTimeout(() => f.remove(), 1600);
  }

  // ---- åtgärdsrad ----
  function setActions(msg, buttons = [], side = []) {
    $('#action-msg').innerHTML = msg;
    const mk = (list, host) => {
      host.innerHTML = '';
      list.forEach(bt => {
        const e = document.createElement('button');
        e.className = 'btn ' + (bt.cls || '');
        e.innerHTML = bt.label;
        e.disabled = !!bt.disabled;
        if (bt.title) e.title = bt.title;
        e.onclick = () => { Sound.click(); bt.onClick && bt.onClick(); };
        host.appendChild(e);
      });
    };
    mk(buttons, $('#action-btns'));
    mk(side, $('#action-side'));
    $('#actionbar').classList.toggle('idle', !buttons.length);
  }

  // ---- logg ----
  function log(html, cls = '') {
    const li = document.createElement('li');
    li.className = cls;
    li.innerHTML = html;
    const ol = $('#log');
    ol.prepend(li);
    while (ol.children.length > 80) ol.lastChild.remove();
  }

  function toast(html, ms = 2200) {
    const t = document.createElement('div');
    t.className = 'toast';
    t.innerHTML = html;
    $('#toasts').appendChild(t);
    setTimeout(() => t.classList.add('out'), ms);
    setTimeout(() => t.remove(), ms + 400);
  }

  // ---- dialoger ----
  function modal({ title = '', html = '', buttons = [{ key: 'ok', label: 'OK', cls: 'primary' }], cls = '', onRender = null, autoClose = 0 }) {
    return new Promise(res => {
      const bd = document.createElement('div');
      bd.className = 'backdrop';
      bd.innerHTML = `<div class="modal panel ${cls}">${title ? `<h2>${title}</h2>` : ''}<div class="mbody">${html}</div><div class="mbtns"></div></div>`;
      const bw = bd.querySelector('.mbtns');
      let done = false;
      const close = k => {
        if (done) return; done = true;
        bd.classList.add('closing');
        setTimeout(() => bd.remove(), 200);
        res(k);
      };
      bd._close = close;
      buttons.forEach(b => {
        const e = document.createElement('button');
        e.className = 'btn ' + (b.cls || '');
        e.innerHTML = b.label;
        e.disabled = !!b.disabled;
        e.dataset.key = b.key;
        e.onclick = () => { Sound.click(); close(b.key); };
        bw.appendChild(e);
      });
      if (!buttons.length) bw.remove();
      $('#modal-root').appendChild(bd);
      if (onRender) onRender(bd.querySelector('.modal'), close);
      if (autoClose) setTimeout(() => close(buttons[0] ? buttons[0].key : 'ok'), autoClose);
    });
  }
  const modalOpen = () => $('#modal-root').children.length > 0;

  document.addEventListener('keydown', e => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const root = $('#modal-root');
    if (root.lastElementChild) {
      const btn = root.lastElementChild.querySelector('.mbtns .btn.primary:not(:disabled)');
      if (btn) { e.preventDefault(); btn.click(); }
      return;
    }
    if ($('#setup') && !$('#setup').classList.contains('hidden')) return;
    const p = document.querySelector('#action-btns .btn.primary:not(:disabled)');
    if (p) { e.preventDefault(); p.click(); }
  });

  // ---- lagfart ----
  function deedHTML(i, S) {
    const s = SQUARES[i];
    const pr = S && S.props[i];
    const owner = pr && pr.owner != null ? S.players[pr.owner] : null;
    const ownerLine = !s.price ? '' : owner
      ? `<div class="owner" style="--pc:${owner.color}">Ägs av <b>${esc(owner.name)}</b>${pr.mortgaged ? ' · <span class="mort">PANTSATT</span>' : ''}${pr.houses ? ` · ${pr.houses === 5 ? 'hotell' : pr.houses + ' hus'}` : ''}</div>`
      : '<div class="owner free">Till salu hos banken</div>';
    if (s.type === 'street') {
      const r = s.rent;
      const row = (l, v, k) => `<tr class="${pr && pr.houses === k && owner ? 'cur' : ''}"><td>${l}</td><td>${fmtKr(v)}</td></tr>`;
      return `<div class="deed"><div class="hd" style="--gc:${GROUPS[s.group].color}"><small>LAGFART</small><b>${esc(s.name)}</b><i>${esc(s.area)}</i></div>
        <table>
          ${row('Hyra (tomt)', r[0], 0)}
          <tr class="dim"><td>Med alla i färggruppen</td><td>${fmtKr(r[0] * 2)}</td></tr>
          ${row('Med 1 hus', r[1], 1)}${row('Med 2 hus', r[2], 2)}${row('Med 3 hus', r[3], 3)}${row('Med 4 hus', r[4], 4)}${row('Med HOTELL', r[5], 5)}
        </table>
        <div class="foot"><span>Köpris <b>${fmtKr(s.price)}</b></span><span>Hus <b>${fmtKr(s.house)}</b></span><span>Pant <b>${fmtKr(s.price / 2)}</b></span></div>
        ${ownerLine}</div>`;
    }
    if (s.type === 'station') {
      return `<div class="deed"><div class="hd station"><small>SPÅRVAGNSHÅLLPLATS</small><b>${esc(s.name)}</b><i>🚋</i></div>
        <table>${STATION_RENT.map((v, k) => `<tr><td>Äger ${k + 1} hållplats${k ? 'er' : ''}</td><td>${fmtKr(v)}</td></tr>`).join('')}</table>
        <div class="foot"><span>Köpris <b>${fmtKr(s.price)}</b></span><span>Pant <b>${fmtKr(s.price / 2)}</b></span></div>${ownerLine}</div>`;
    }
    if (s.type === 'utility') {
      return `<div class="deed"><div class="hd util"><small>VERK</small><b>${esc(s.name)}</b><i>${i === 12 ? '💡' : '💧'}</i></div>
        <p class="util-text">Äger du ett verk är hyran <b>80 kr ×</b> tärningssumman.<br>Äger du båda verken är hyran <b>200 kr ×</b> tärningssumman.</p>
        <div class="foot"><span>Köpris <b>${fmtKr(s.price)}</b></span><span>Pant <b>${fmtKr(s.price / 2)}</b></span></div>${ownerLine}</div>`;
    }
    const desc = {
      go: `Inkassera ${fmtKr(GO_SALARY)} varje gång du passerar eller landar på START.`,
      jail: 'Bara på besök – eller inlåst. Kom ut genom att slå dubbelt, betala ' + fmtKr(JAIL_FINE) + ' eller använda ett frikort.',
      parking: 'Fri parkering. Här händer ingenting – njut av utsikten över Göta älv.',
      gotojail: 'Gå direkt i fängelse. Du passerar inte START.',
      chance: 'Dra ett Chanskort.',
      chest: 'Dra ett Allmänningskort.',
      tax: `Betala ${s.amount ? fmtKr(s.amount) : ''} till banken.`
    }[s.type] || '';
    return `<div class="deed simple"><div class="hd plain"><b>${esc(s.name)}</b></div><p class="util-text">${desc}</p></div>`;
  }

  function showDeed(i, S, extraButtons) {
    return modal({ html: deedHTML(i, S), cls: 'deed-modal', buttons: extraButtons || [{ key: 'ok', label: 'Stäng', cls: 'primary' }] });
  }

  function showCard(kind, text, auto) {
    const chance = kind === 'chance';
    const html = `<div class="gcard-wrap"><div class="gcard ${chance ? 'chance' : 'chest'}">
      <div class="face back"><span>${chance ? '?' : '⚓'}</span><em>${chance ? 'CHANS' : 'ALLMÄNNING'}</em></div>
      <div class="face front"><div class="ct">${chance ? 'CHANS' : 'ALLMÄNNING'}</div><p>${esc(text)}</p><div class="cf">${chance ? '?' : '⚓'}</div></div>
    </div></div>`;
    return modal({ html, cls: 'card-modal', buttons: [{ key: 'ok', label: 'OK', cls: 'primary' }], autoClose: auto ? auto : 0 });
  }

  // ---- tooltip ----
  function tooltip(i, x, y, S) {
    const t = $('#tooltip');
    if (i < 0) { t.classList.remove('show'); return; }
    const s = SQUARES[i];
    let sub = '';
    if (s.price && S) {
      const pr = S.props[i];
      sub = pr.owner != null ? `Ägare: ${esc(S.players[pr.owner].name)}${pr.mortgaged ? ' (pantsatt)' : ''}` : fmtKr(s.price);
    }
    t.innerHTML = `<b>${esc(s.name)}</b>${sub ? `<span>${sub}</span>` : ''}<em>Klicka för detaljer</em>`;
    t.style.left = (x + 16) + 'px';
    t.style.top = (y + 16) + 'px';
    t.classList.add('show');
  }

  return { $, esc, thumb, renderPlayers, setActions, log, toast, modal, modalOpen, deedHTML, showDeed, showCard, tooltip, chipColor, ownedBy, floatCash };
})();
