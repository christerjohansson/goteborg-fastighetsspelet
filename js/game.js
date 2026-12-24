/* Spelregler, turordning, datorspelare, handel, auktioner och uppstart */
'use strict';

const Game = (() => {
  const SAVE_KEY = 'gbg-fastighetsspelet-v2';
  let S = null;

  const speedF = () => ({ normal: 1, fast: 2.2, turbo: 16 }[S && S.settings.speed] || 1);
  const sleep = ms => new Promise(r => setTimeout(r, ms / speedF()));
  const cur = () => S.players[S.current];
  const others = p => S.players.filter(o => o.id !== p.id && !o.bankrupt);
  const P = i => S.props[i];
  const isCPU = p => p.type === 'cpu';
  const nm = p => `<b class="pn" style="color:${p.color}">${UI.esc(p.name)}</b>`;
  const sqn = i => `<b>${UI.esc(SQUARES[i].name)}</b>`;
  const refresh = () => UI.renderPlayers(S);
  const owned = pid => UI.ownedBy(S, pid);
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const die = () => { const a = new Uint32Array(1); crypto.getRandomValues(a); return 1 + (a[0] % 6); };
  const rollValues = () => [die(), die()];

  // ====================================================================
  //  REGLER – HJÄLPFUNKTIONER
  // ====================================================================
  const ownsGroup = (pid, g) => GROUP_MEMBERS[g].every(i => P(i).owner === pid);
  const groupHasHouses = g => GROUP_MEMBERS[g].some(i => P(i).houses > 0);
  const countOwned = (pid, list) => list.filter(i => P(i).owner === pid).length;

  function rentFor(i, diceSum, mode) {
    const s = SQUARES[i], pr = P(i);
    if (pr.mortgaged || pr.owner == null) return 0;
    if (s.type === 'street') return pr.houses > 0 ? s.rent[pr.houses] : s.rent[0] * (ownsGroup(pr.owner, s.group) ? 2 : 1);
    if (s.type === 'station') return STATION_RENT[countOwned(pr.owner, STATIONS) - 1] * (mode === 'double' ? 2 : 1);
    if (s.type === 'utility') return (mode === 'util10' ? 10 : countOwned(pr.owner, UTILITIES) === 2 ? 10 : 4) * diceSum * KR;
    return 0;
  }

  function canBuild(p, i) {
    const s = SQUARES[i], pr = P(i);
    if (s.type !== 'street' || pr.owner !== p.id || pr.houses >= 5 || pr.mortgaged) return false;
    if (!ownsGroup(p.id, s.group)) return false;
    const m = GROUP_MEMBERS[s.group];
    if (m.some(j => P(j).mortgaged)) return false;
    return pr.houses === Math.min(...m.map(j => P(j).houses)) && p.cash >= s.house;
  }
  function canSell(p, i) {
    const s = SQUARES[i], pr = P(i);
    if (s.type !== 'street' || pr.owner !== p.id || pr.houses === 0) return false;
    return pr.houses === Math.max(...GROUP_MEMBERS[s.group].map(j => P(j).houses));
  }
  function canMortgage(p, i) {
    const s = SQUARES[i], pr = P(i);
    if (pr.owner !== p.id || pr.mortgaged) return false;
    return !(s.group && groupHasHouses(s.group));
  }
  const unmortgageCost = i => Math.round(SQUARES[i].price / 2 * 1.1 / 10) * 10;
  const canUnmortgage = (p, i) => P(i).owner === p.id && P(i).mortgaged && p.cash >= unmortgageCost(i);

  function build(p, i) {
    const s = SQUARES[i];
    p.cash -= s.house; P(i).houses++;
    Scene3D.setBuildings(i, P(i).houses);
    Scene3D.flyCoins(Scene3D.tokenPos(p.id), Scene3D.squareWorld(i), 3);
    Sound.build();
    UI.log(`${nm(p)} bygger ${P(i).houses === 5 ? 'ett hotell' : 'hus'} på ${sqn(i)}.`, 'build');
    refresh();
  }
  function sellHouse(p, i) {
    const s = SQUARES[i];
    const wasHotel = P(i).houses === 5;
    P(i).houses--; p.cash += s.house / 2;
    Scene3D.setBuildings(i, P(i).houses);
    UI.log(`${nm(p)} säljer ${wasHotel ? 'hotellet' : 'ett hus'} på ${sqn(i)} för ${fmtKr(s.house / 2)}.`);
    refresh();
  }
  function mortgage(p, i) {
    P(i).mortgaged = true; p.cash += SQUARES[i].price / 2;
    Scene3D.setOwner(i, p.color, true);
    UI.log(`${nm(p)} pantsätter ${sqn(i)} (+${fmtKr(SQUARES[i].price / 2)}).`);
    refresh();
  }
  function unmortgage(p, i) {
    p.cash -= unmortgageCost(i); P(i).mortgaged = false;
    Scene3D.setOwner(i, p.color, false);
    UI.log(`${nm(p)} löser in ${sqn(i)} (−${fmtKr(unmortgageCost(i))}).`);
    refresh();
  }

  function liquidationValue(p) {
    let v = 0;
    owned(p.id).forEach(i => { const pr = P(i), s = SQUARES[i]; v += pr.houses * (s.house || 0) / 2; if (!pr.mortgaged) v += s.price / 2; });
    return v;
  }
  function autoLiquidate(p, amt) {
    let guard = 300;
    const inSet = i => SQUARES[i].group && ownsGroup(p.id, SQUARES[i].group);
    while (p.cash < amt && guard--) {
      const loose = owned(p.id).filter(i => canMortgage(p, i) && !inSet(i)).sort((a, b) => SQUARES[a].price - SQUARES[b].price);
      if (loose.length) { mortgage(p, loose[0]); continue; }
      const sellable = owned(p.id).filter(i => canSell(p, i)).sort((a, b) => SQUARES[a].house - SQUARES[b].house);
      if (sellable.length) { sellHouse(p, sellable[0]); continue; }
      const rest = owned(p.id).filter(i => canMortgage(p, i)).sort((a, b) => SQUARES[a].price - SQUARES[b].price);
      if (rest.length) { mortgage(p, rest[0]); continue; }
      break;
    }
  }

  // ====================================================================
  //  PENGAR
  // ====================================================================
  async function pay(p, amt, to, opt = {}) {
    amt = Math.round(amt);
    if (amt <= 0 || p.bankrupt) return true;
    if (p.cash < amt) {
      const ok = await raiseFunds(p, amt);
      if (!ok) { await goBankrupt(p, to); return false; }
    }
    p.cash -= amt;
    if (to) {
      to.cash += amt;
      Scene3D.flyCoins(Scene3D.tokenPos(p.id), Scene3D.tokenPos(to.id), amt / 500);
    } else {
      if (opt.pot && S.settings.freeParking) S.pot += amt;
      Scene3D.flyCoins(Scene3D.tokenPos(p.id), Scene3D.bankPos(), amt / 500);
    }
    Sound.pay();
    setTimeout(() => Sound.cash(), 700 / speedF());
    refresh();
    return true;
  }
  function receive(p, amt) {
    p.cash += amt;
    Scene3D.flyCoins(Scene3D.bankPos(), Scene3D.tokenPos(p.id), amt / 500);
    setTimeout(() => Sound.cash(), 650 / speedF());
    refresh();
  }

  async function raiseFunds(p, amt) {
    if (isCPU(p)) { autoLiquidate(p, amt); return p.cash >= amt; }
    while (p.cash < amt) {
      const max = p.cash + liquidationValue(p);
      if (max < amt) {
        await UI.modal({ title: 'Konkurs', html: `<p>${nm(p)} ska betala <b>${fmtKr(amt)}</b> men kan som mest få ihop <b>${fmtKr(max)}</b> genom att sälja hus och pantsätta.</p>`, buttons: [{ key: 'ok', label: 'Gå i konkurs', cls: 'danger primary' }] });
        return false;
      }
      const k = await UI.modal({
        title: 'Pengarna räcker inte',
        html: `<p>${nm(p)} ska betala <b>${fmtKr(amt)}</b> men har bara <b>${fmtKr(p.cash)}</b>.</p><p>Sälj hus eller pantsätt fastigheter för att få ihop resten.</p>`,
        buttons: [{ key: 'manage', label: '🏠 Hantera fastigheter', cls: 'primary' }, { key: 'auto', label: 'Sälj/pantsätt automatiskt' }, { key: 'give', label: 'Ge upp', cls: 'danger' }]
      });
      if (k === 'manage') await openManage(p, amt);
      else if (k === 'auto') autoLiquidate(p, amt);
      else return false;
    }
    return true;
  }

  async function goBankrupt(p, creditor) {
    UI.log(`💥 ${nm(p)} går i konkurs!`, 'bad');
    UI.toast(`💥 ${UI.esc(p.name)} går i konkurs!`, 3000);
    owned(p.id).forEach(i => { const pr = P(i); if (pr.houses) { p.cash += pr.houses * SQUARES[i].house / 2; pr.houses = 0; Scene3D.setBuildings(i, 0); } });
    if (creditor && !creditor.bankrupt) {
      creditor.cash += p.cash;
      owned(p.id).forEach(i => { P(i).owner = creditor.id; Scene3D.setOwner(i, creditor.color, P(i).mortgaged); });
      creditor.jailCards.push(...p.jailCards);
      UI.log(`${nm(creditor)} tar över alla tillgångar.`);
    } else {
      owned(p.id).forEach(i => { P(i).owner = null; P(i).mortgaged = false; Scene3D.setOwner(i, null); });
      p.jailCards.forEach(c => S[c.kind].push(c.ci));
      UI.log('Fastigheterna går tillbaka till banken.');
    }
    p.jailCards = []; p.cash = 0; p.bankrupt = true; p.inJail = false;
    Sound.bad();
    await Scene3D.eliminate(p.id);
    refresh();
    checkWinner();
  }

  function checkWinner() {
    const alive = S.players.filter(p => !p.bankrupt);
    if (alive.length === 1 && !S.over) {
      S.over = true;
      try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
      showWinner(alive[0]);
    }
  }

  // ====================================================================
  //  RÖRELSE
  // ====================================================================
  async function moveSteps(p, n) {
    const dir = Math.sign(n), steps = Math.abs(n);
    Scene3D.hideHighlight();
    for (let k = 0; k < steps; k++) {
      const from = p.pos;
      p.pos = (p.pos + dir + 40) % 40;
      await Scene3D.hop(p.id, from, p.pos, k, steps > 12);
      if (dir > 0 && p.pos === 0) passGo(p);
    }
    Scene3D.relayout(S.players);
    Scene3D.showHighlight(p.pos, p.color);
    Sound.land();
  }
  async function moveTo(p, target) {
    const n = (target - p.pos + 40) % 40;
    if (n) await moveSteps(p, n);
  }
  function passGo(p) {
    p.cash += GO_SALARY;
    Scene3D.flyCoins(Scene3D.bankPos(), Scene3D.tokenPos(p.id), 8);
    Scene3D.celebrate(1.8);
    Sound.go();
    UI.log(`${nm(p)} passerar START och får ${fmtKr(GO_SALARY)}.`, 'good');
    refresh();
  }
  async function sendToJail(p) {
    p.pos = 10; p.inJail = true; p.jailTurns = 0;
    Sound.jail();
    UI.log(`🚔 ${nm(p)} skickas i fängelse!`, 'bad');
    UI.setActions(`🚔 ${nm(p)} skickas i fängelse!`, []);
    Scene3D.hideHighlight();
    await Scene3D.jumpTo(p.id, 10, true);
    Scene3D.relayout(S.players);
    refresh();
    await sleep(400);
  }
  function release(p) { p.inJail = false; p.jailTurns = 0; Scene3D.relayout(S.players); refresh(); }

  // ====================================================================
  //  TURORDNING
  // ====================================================================
  async function loop() {
    while (!S.over) {
      const p = cur();
      if (!p.bankrupt) { save(); await playTurn(p); }
      if (S.over) break;
      do { S.current = (S.current + 1) % S.players.length; } while (S.players[S.current].bankrupt);
      S.turn++;
    }
  }

  async function playTurn(p) {
    Scene3D.setActive(p.id);
    refresh();
    Scene3D.focusSquare(p.pos);
    UI.log(`<span class="turnline">Tur ${S.turn} · ${nm(p)}</span>`, 'turn');
    if (p.inJail) {
      const r = await jailTurn(p);
      if (r === 'done') { if (!p.bankrupt && !S.over) await endTurn(p); return; }
    }
    let doubles = 0;
    for (;;) {
      await preRoll(p, doubles > 0);
      if (S.over || p.bankrupt) return;
      const [d1, d2] = rollValues();
      UI.setActions(`${nm(p)} slår tärningarna…`, []);
      await Scene3D.rollDice(d1, d2);
      const sum = d1 + d2, dbl = d1 === d2;
      UI.log(`${nm(p)} slår <span class="dice">${d1}</span><span class="dice">${d2}</span> = ${sum}${dbl ? ' · dubbelt!' : ''}`);
      UI.setActions(`${nm(p)} slog <span class="dice">${d1}</span><span class="dice">${d2}</span> och går ${sum} steg${dbl ? ' – dubbelslag!' : ''}`, []);
      if (dbl) {
        doubles++;
        if (doubles === 3) { UI.log('Tre dubbelslag i rad – det luktar fusk!'); await sendToJail(p); break; }
      }
      await moveSteps(p, sum);
      await landOn(p, sum);
      if (p.bankrupt || S.over) return;
      if (p.inJail || !dbl) break;
    }
    if (!p.bankrupt && !S.over) await endTurn(p);
  }

  function askHuman(p, msg, buttons, side = true) {
    return new Promise(res => {
      const render = () => {
        UI.setActions(msg,
          buttons.map(b => ({ ...b, disabled: typeof b.disabled === 'function' ? b.disabled() : b.disabled, onClick: () => { UI.setActions(msg, []); res(b.key); } })),
          side ? [
            { label: '🏠 Fastigheter', onClick: async () => { await openManage(p); render(); } },
            { label: '🤝 Byteshandel', disabled: !others(p).length, onClick: async () => { await openTrade(p); render(); } }
          ] : []);
      };
      render();
    });
  }

  async function preRoll(p, again) {
    if (isCPU(p)) {
      UI.setActions(`${nm(p)} ${again ? 'slår igen efter dubbelslag' : 'funderar'}…`, []);
      if (!again) await cpuTryTrade(p);
      cpuManage(p);
      await sleep(again ? 600 : 900);
      return;
    }
    if (again) UI.toast(`🎲 Dubbelslag! ${UI.esc(p.name)} slår igen.`);
    await askHuman(p, again ? `🎲 Dubbelslag! Slå igen, ${nm(p)}.` : `Din tur, ${nm(p)}! <span class="hint">(mellanslag = slå)</span>`, [{ key: 'roll', label: '🎲 Slå tärningarna', cls: 'primary big' }]);
  }

  async function endTurn(p) {
    if (isCPU(p)) { cpuManage(p); await sleep(700); return; }
    await askHuman(p, `Något mer, ${nm(p)}? Bygg, pantsätt eller handla innan du lämnar över.`, [{ key: 'end', label: 'Avsluta tur ➜', cls: 'primary' }]);
  }

  async function jailTurn(p) {
    p.jailTurns++;
    refresh();
    let choice;
    if (isCPU(p)) {
      UI.setActions(`${nm(p)} sitter i fängelse…`, []);
      cpuManage(p);
      choice = cpuJailChoice(p);
      await sleep(800);
    } else {
      choice = await askHuman(p, `🔒 ${nm(p)}, du sitter i fängelse (försök ${p.jailTurns} av 3).`, [
        { key: 'roll', label: '🎲 Försök slå dubbelt', cls: 'primary' },
        { key: 'pay', label: `Betala ${fmtKr(JAIL_FINE)}`, disabled: () => p.cash < JAIL_FINE },
        { key: 'card', label: '🔑 Använd frikort', disabled: () => !p.jailCards.length }
      ]);
    }
    if (choice === 'pay') {
      UI.log(`${nm(p)} betalar ${fmtKr(JAIL_FINE)} och lämnar fängelset.`);
      if (!await pay(p, JAIL_FINE, null, { pot: true })) return 'done';
      release(p); return 'free';
    }
    if (choice === 'card') {
      const c = p.jailCards.shift();
      S[c.kind].push(c.ci);
      UI.log(`${nm(p)} använder ett frikort och lämnar fängelset.`, 'good');
      release(p); return 'free';
    }
    const [d1, d2] = rollValues();
    await Scene3D.rollDice(d1, d2);
    UI.log(`${nm(p)} slår <span class="dice">${d1}</span><span class="dice">${d2}</span> i fängelset.`);
    if (d1 === d2) {
      UI.log(`${nm(p)} slår dubbelt och är fri!`, 'good');
      release(p);
      await moveSteps(p, d1 + d2);
      await landOn(p, d1 + d2);
      return 'done';
    }
    if (p.jailTurns >= 3) {
      UI.log(`${nm(p)} har suttit tre varv och måste betala ${fmtKr(JAIL_FINE)}.`);
      if (!await pay(p, JAIL_FINE, null, { pot: true })) return 'done';
      release(p);
      await moveSteps(p, d1 + d2);
      await landOn(p, d1 + d2);
      return 'done';
    }
    UI.log(`${nm(p)} blir kvar i fängelset.`);
    return 'done';
  }

  // ====================================================================
  //  LANDA PÅ RUTOR
  // ====================================================================
  async function landOn(p, diceSum, mode) {
    const i = p.pos, s = SQUARES[i];
    switch (s.type) {
      case 'street': case 'station': case 'utility': return landProperty(p, i, diceSum, mode);
      case 'tax':
        UI.log(`${nm(p)} betalar ${s.name.toLowerCase()}: ${fmtKr(s.amount)}.`, 'pay');
        await pay(p, s.amount, null, { pot: true });
        return;
      case 'chance': case 'chest': return drawCard(p, s.type, diceSum);
      case 'gotojail': return sendToJail(p);
      case 'parking':
        if (S.settings.freeParking && S.pot > 0) {
          const v = S.pot; S.pot = 0;
          UI.log(`🅿️ ${nm(p)} vinner potten på Fri parkering: ${fmtKr(v)}!`, 'good');
          UI.toast(`🅿️ ${UI.esc(p.name)} vinner ${fmtKr(v)}!`);
          receive(p, v);
          Scene3D.burst(Scene3D.squareWorld(20), [p.color, '#ffd27a', '#ffffff'], 60);
        } else UI.log(`${nm(p)} njuter av fri parkering.`);
        return;
      case 'go': UI.log(`${nm(p)} landar på START.`); return;
      case 'jail': UI.log(`${nm(p)} är bara på besök i fängelset.`); return;
    }
  }

  async function landProperty(p, i, diceSum, mode) {
    const s = SQUARES[i], pr = P(i);
    if (pr.owner == null) {
      let buy = false;
      if (isCPU(p)) {
        buy = cpuWantsBuy(p, i);
        await sleep(650);
      } else {
        for (;;) {
          const k = await askHuman(p, `${sqn(i)} är till salu för <b>${fmtKr(s.price)}</b>.`, [
            { key: 'buy', label: `Köp för ${fmtKr(s.price)}`, cls: 'primary', disabled: () => p.cash < s.price },
            { key: 'auction', label: '🔨 Auktionera ut' },
            { key: 'deed', label: '📄 Lagfart' }
          ]);
          if (k === 'deed') { await UI.showDeed(i, S); continue; }
          buy = k === 'buy' && p.cash >= s.price;
          break;
        }
      }
      if (buy) await buyProperty(p, i, s.price);
      else await auction(i);
      return;
    }
    if (pr.owner === p.id) { UI.log(`${nm(p)} landar på egna ${sqn(i)}.`); return; }
    const owner = S.players[pr.owner];
    if (pr.mortgaged) { UI.log(`${sqn(i)} är pantsatt – ingen hyra.`); return; }
    let rent;
    if (s.type === 'utility' && mode === 'util10') {
      UI.setActions(`${nm(p)} slår för att räkna ut hyran…`, []);
      const [a, b] = rollValues();
      await Scene3D.rollDice(a, b);
      rent = 10 * (a + b) * KR;
      UI.log(`${nm(p)} slår ${a + b} → hyra ${fmtKr(rent)}.`);
    } else rent = rentFor(i, diceSum, mode);
    UI.log(`${nm(p)} betalar ${fmtKr(rent)} i hyra till ${nm(owner)} för ${sqn(i)}.`, 'pay');
    UI.setActions(`${nm(p)} betalar <b>${fmtKr(rent)}</b> till ${nm(owner)}`, []);
    await pay(p, rent, owner);
    await sleep(500);
  }

  async function buyProperty(p, i, price) {
    p.cash -= price;
    P(i).owner = p.id;
    Scene3D.setOwner(i, p.color, false);
    Scene3D.flyCoins(Scene3D.tokenPos(p.id), Scene3D.bankPos(), price / 500);
    Scene3D.burst(Scene3D.squareWorld(i), [p.color, '#ffffff', '#ffd27a'], 45);
    Sound.buy();
    UI.log(`🏷️ ${nm(p)} köper ${sqn(i)} för ${fmtKr(price)}.`, 'buy');
    const s = SQUARES[i];
    if (s.group && ownsGroup(p.id, s.group)) {
      UI.toast(`⭐ ${UI.esc(p.name)} äger nu hela den ${GROUPS[s.group].name.toLowerCase()}a gruppen – dubbel hyra!`, 3200);
      Scene3D.celebrate(2);
    }
    refresh();
    await sleep(500);
  }

  // ====================================================================
  //  AUKTION
  // ====================================================================
  async function auction(i) {
    const s = SQUARES[i];
    const bidders = [];
    for (let k = 1; k <= S.players.length; k++) { const p = S.players[(S.current + k) % S.players.length]; if (!p.bankrupt) bidders.push(p); }
    let high = 0, leader = null, idx = 0;
    const limits = {};
    UI.log(`🔨 Auktion om ${sqn(i)}!`, 'card');
    const status = () => UI.setActions(`🔨 Auktion: ${sqn(i)} · högsta bud <b>${fmtKr(high)}</b>${leader ? ` (${nm(leader)})` : ''}`, []);
    status();
    let guard = 400;
    while (bidders.length && guard--) {
      if (bidders.length === 1 && leader === bidders[0]) break;
      const pos = idx % bidders.length;
      const p = bidders[pos];
      if (p === leader) { idx = pos + 1; continue; }
      let bid = null;
      if (p.cash >= high + 100) {
        if (isCPU(p)) {
          if (limits[p.id] === undefined) limits[p.id] = cpuAuctionLimit(p, i);
          const inc = high < s.price * 0.4 ? 500 : high < s.price ? 200 : 100;
          const next = high + inc <= limits[p.id] ? high + inc : (high + 100 <= limits[p.id] ? high + 100 : null);
          bid = next;
          await sleep(420);
        } else bid = await humanBid(p, i, high, leader);
      }
      if (bid == null) { bidders.splice(pos, 1); idx = pos; UI.log(`${nm(p)} passar.`); }
      else { high = bid; leader = p; idx = pos + 1; UI.log(`${nm(p)} bjuder ${fmtKr(bid)}.`); Sound.click(); }
      status();
    }
    if (leader) {
      UI.log(`${nm(leader)} vinner auktionen!`, 'good');
      await buyProperty(leader, i, high);
    } else UI.log(`Ingen bjöd – ${sqn(i)} stannar hos banken.`);
  }

  function humanBid(p, i, high, leader) {
    const incs = [100, 500, 1000, 5000];
    return UI.modal({
      title: '🔨 Auktion',
      cls: 'auction-modal',
      html: `<div class="auction">${UI.deedHTML(i, S)}<div class="abox"><div class="alabel">Högsta bud</div><div class="abid">${fmtKr(high)}</div><div class="alead">${leader ? `av ${nm(leader)}` : 'Inga bud ännu'}</div><p>${nm(p)}, vill du bjuda?<br><small>Du har ${fmtKr(p.cash)}</small></p></div></div>`,
      buttons: incs.map((v, k) => ({ key: String(v), label: `+${fmtKr(v)}`, cls: k === 0 ? 'primary' : '', disabled: high + v > p.cash })).concat([{ key: 'pass', label: 'Passa', cls: 'danger' }])
    }).then(k => k === 'pass' ? null : high + Number(k));
  }

  // ====================================================================
  //  KORT
  // ====================================================================
  async function drawCard(p, kind, diceSum) {
    const deck = S[kind];
    const ci = deck.shift();
    const card = (kind === 'chance' ? CHANCE : CHEST)[ci];
    if (card.a.t !== 'jailfree') deck.push(ci);
    UI.setActions(`${nm(p)} drar ett ${kind === 'chance' ? 'Chanskort' : 'Allmänningskort'}…`, []);
    await Scene3D.drawCard(kind);
    UI.log(`${kind === 'chance' ? '❓' : '⚓'} ${nm(p)}: <i>${UI.esc(card.text)}</i>`, 'card');
    await UI.showCard(kind, card.text, isCPU(p) ? 2600 / speedF() : 0);
    await applyCard(p, card.a, kind, ci, diceSum);
  }

  async function applyCard(p, a, kind, ci, diceSum) {
    switch (a.t) {
      case 'move':
        await moveTo(p, a.to);
        if (a.to !== 0) await landOn(p, diceSum);
        return;
      case 'money':
        if (a.amt > 0) receive(p, a.amt); else await pay(p, -a.amt, null, { pot: true });
        return;
      case 'jailfree':
        p.jailCards.push({ kind, ci }); refresh(); return;
      case 'jail':
        return sendToJail(p);
      case 'back':
        await moveSteps(p, -a.n);
        return landOn(p, diceSum);
      case 'nearest': {
        const list = a.kind === 'station' ? STATIONS : UTILITIES;
        let t = p.pos;
        do { t = (t + 1) % 40; } while (!list.includes(t));
        await moveTo(p, t);
        return landOn(p, diceSum, a.kind === 'station' ? 'double' : 'util10');
      }
      case 'repairs': {
        let h = 0, ht = 0;
        owned(p.id).forEach(i => { const n = P(i).houses; if (n === 5) ht++; else h += n; });
        const cost = h * a.house + ht * a.hotel;
        if (cost > 0) { UI.log(`${nm(p)} betalar ${fmtKr(cost)} för ${h} hus och ${ht} hotell.`, 'pay'); await pay(p, cost, null, { pot: true }); }
        else UI.log(`${nm(p)} har inga hus – slipper betala.`);
        return;
      }
      case 'payEach':
        for (const o of others(p)) { if (p.bankrupt) break; await pay(p, a.amt, o); }
        return;
      case 'collectEach':
        for (const o of others(p)) { await pay(o, a.amt, p); }
        return;
    }
  }

  // ====================================================================
  //  DATORSPELARE
  // ====================================================================
  function opponentNeeds(p, i) {
    const s = SQUARES[i];
    if (!s.group) return false;
    return others(p).some(o => GROUP_MEMBERS[s.group].filter(j => j !== i).every(j => P(j).owner === o.id));
  }
  function cpuWantsBuy(p, i) {
    const s = SQUARES[i];
    let reserve = 2400;
    if (s.group && countOwned(p.id, GROUP_MEMBERS[s.group]) > 0) reserve = 600;
    if (opponentNeeds(p, i)) reserve = 600;
    if (s.type === 'station') reserve = 1600;
    if (s.type === 'utility') reserve = 3000;
    return p.cash - s.price >= reserve;
  }
  function cpuAuctionLimit(p, i) {
    const s = SQUARES[i];
    let mult = 0.8 + Math.random() * 0.35;
    if (s.group) {
      const n = countOwned(p.id, GROUP_MEMBERS[s.group]);
      if (n === GROUP_MEMBERS[s.group].length - 1) mult += 0.8; else if (n > 0) mult += 0.3;
      if (opponentNeeds(p, i)) mult += 0.45;
    }
    if (s.type === 'station') mult += 0.15 * countOwned(p.id, STATIONS);
    return Math.max(0, Math.min(s.price * mult, p.cash - 1200));
  }
  function cpuJailChoice(p) {
    const unowned = Object.values(S.props).filter(x => x.owner == null).length;
    if (p.jailCards.length && unowned > 5) return 'card';
    if (unowned > 8 && p.cash > 6000) return 'pay';
    if (p.jailTurns >= 3 && p.jailCards.length) return 'card';
    return 'roll';
  }

  // Datorn försöker komplettera färggrupper genom byteshandel
  async function cpuTryTrade(p) {
    if (p.bankrupt || S.over) return;
    S.tradeLog = S.tradeLog || {};
    const last = S.tradeLog[p.id] || -99;
    if (S.turn - last < 3) return;
    for (const g of Object.keys(GROUP_MEMBERS)) {
      const mem = GROUP_MEMBERS[g];
      const mine = mem.filter(i => P(i).owner === p.id).length;
      if (mine < mem.length - 1 || mine === mem.length) continue;
      if (groupHasHouses(g)) continue;
      const i = mem.find(j => P(j).owner !== p.id);
      if (P(i).owner == null) continue;
      const o = S.players[P(i).owner];
      if (o.bankrupt) continue;
      // 1) byte där båda får en komplett grupp
      const swap = tradable(p.id).find(j => {
        const sg = SQUARES[j].group; if (!sg || sg === g) return false;
        return GROUP_MEMBERS[sg].every(k => k === j || P(k).owner === o.id);
      });
      const offers = [];
      if (swap != null) offers.push({ give: [swap], cash: 0 });
      [1.6, 2.2, 2.8].forEach(f => { const c = Math.round(SQUARES[i].price * f / 100) * 100; if (p.cash - c >= 2500) offers.push({ give: [], cash: c }); });
      for (const off of offers) {
        const key = `${p.id}:${i}:${off.give.join(',')}:${off.cash}`;
        if (S.declined && S.declined[key]) continue;
        let ok;
        if (isCPU(o)) ok = cpuAcceptsTrade(o, p, off.give, [i], off.cash, 0, 0.45);
        else {
          S.tradeLog[p.id] = S.turn;
          const lines = `<div class="tsum"><div><h4>${nm(p)} ger</h4>${off.give.map(j => `<div>${sqn(j)}</div>`).join('')}${off.cash ? `<div>${fmtKr(off.cash)}</div>` : ''}</div><div><h4>${nm(o)} ger</h4><div>${sqn(i)}</div></div></div>`;
          ok = (await UI.modal({ title: `🤝 ${UI.esc(p.name)} vill göra en affär`, html: `${lines}<p>${nm(o)}, accepterar du?</p>`, buttons: [{ key: 'yes', label: 'Ja', cls: 'primary' }, { key: 'no', label: 'Nej tack', cls: 'danger' }] })) === 'yes';
          if (!ok) { S.declined = S.declined || {}; S.declined[key] = true; UI.log(`${nm(o)} tackar nej till ${nm(p)}s förslag.`); return; }
        }
        if (!ok) continue;
        S.tradeLog[p.id] = S.turn;
        off.give.forEach(j => { P(j).owner = o.id; Scene3D.setOwner(j, o.color, P(j).mortgaged); });
        P(i).owner = p.id; Scene3D.setOwner(i, p.color, P(i).mortgaged);
        if (off.cash) { p.cash -= off.cash; o.cash += off.cash; Scene3D.flyCoins(Scene3D.tokenPos(p.id), Scene3D.tokenPos(o.id), off.cash / 500); }
        Sound.buy();
        UI.log(`🤝 ${nm(p)} köper ${sqn(i)} av ${nm(o)}${off.give.length ? ` i utbyte mot ${off.give.map(sqn).join(', ')}` : ''}${off.cash ? ` för ${fmtKr(off.cash)}` : ''}.`, 'good');
        UI.toast(`🤝 ${UI.esc(p.name)} och ${UI.esc(o.name)} gör en affär`);
        refresh();
        await sleep(600);
        return;
      }
    }
  }

  function cpuManage(p) {
    if (p.bankrupt) return;
    let guard = 80;
    const inSet = i => SQUARES[i].group && ownsGroup(p.id, SQUARES[i].group);
    while (guard--) {
      const mort = owned(p.id).filter(i => P(i).mortgaged).sort((a, b) => (inSet(b) - inSet(a)) || SQUARES[b].price - SQUARES[a].price);
      const um = mort.find(i => p.cash - unmortgageCost(i) >= (inSet(i) ? 3000 : 7000));
      if (um != null) { unmortgage(p, um); continue; }
      const gain = i => SQUARES[i].rent[P(i).houses + 1] - SQUARES[i].rent[P(i).houses];
      const buildable = owned(p.id).filter(i => canBuild(p, i)).sort((a, b) => gain(b) - gain(a));
      const b = buildable.find(i => p.cash - SQUARES[i].house >= 2500);
      if (b != null) { build(p, b); continue; }
      break;
    }
  }

  // ====================================================================
  //  FASTIGHETSHANTERING
  // ====================================================================
  function openManage(p, debt = 0) {
    const groupOrder = ['brown', 'lightblue', 'pink', 'orange', 'red', 'yellow', 'green', 'darkblue'];
    const body = () => {
      const list = owned(p.id);
      if (!list.length) return '<p class="empty">Du äger inga fastigheter ännu.</p>';
      const sections = [];
      groupOrder.forEach(g => { const items = list.filter(i => SQUARES[i].group === g); if (items.length) sections.push({ title: GROUPS[g].name + (ownsGroup(p.id, g) ? ' · komplett ⭐' : ` · ${items.length}/${GROUP_MEMBERS[g].length}`), color: GROUPS[g].color, items }); });
      const st = list.filter(i => SQUARES[i].type === 'station'); if (st.length) sections.push({ title: `Hållplatser · ${st.length}/4`, color: '#3b4652', items: st });
      const ut = list.filter(i => SQUARES[i].type === 'utility'); if (ut.length) sections.push({ title: `Verk · ${ut.length}/2`, color: '#9aa4ad', items: ut });
      return sections.map(sec => `<div class="msec"><div class="mtitle" style="--c:${sec.color}">${sec.title}</div>${sec.items.map(i => {
        const s = SQUARES[i], pr = P(i);
        const status = pr.mortgaged ? '<span class="mort">Pantsatt</span>' : s.type === 'street' ? (pr.houses === 5 ? '🏨 Hotell' : pr.houses ? '🏠'.repeat(pr.houses) : 'Tomt') : '';
        const btn = (act, label, ok, cls = '') => `<button class="btn sm ${cls}" data-act="${act}" data-i="${i}" ${ok ? '' : 'disabled'}>${label}</button>`;
        return `<div class="mrow"><span class="chip" style="--c:${UI.chipColor(i)}"></span><span class="mname">${UI.esc(s.name)}</span><span class="mstat">${status}</span><span class="macts">
          ${s.type === 'street' ? btn('build', `+${pr.houses === 4 ? 'Hotell' : 'Hus'} ${fmtKr(s.house)}`, canBuild(p, i) && !debt, 'ok') : ''}
          ${s.type === 'street' ? btn('sell', `Sälj +${fmtKr(s.house / 2)}`, canSell(p, i)) : ''}
          ${pr.mortgaged ? btn('unmort', `Lös in −${fmtKr(unmortgageCost(i))}`, canUnmortgage(p, i) && !debt) : btn('mort', `Pantsätt +${fmtKr(s.price / 2)}`, canMortgage(p, i))}
        </span></div>`;
      }).join('')}</div>`).join('');
    };
    const head = () => `<div class="mhead"><span>Kassa: <b>${fmtKr(p.cash)}</b></span>${debt ? `<span class="debt">Att betala: <b>${fmtKr(debt)}</b>${p.cash < debt ? ` · saknas ${fmtKr(debt - p.cash)}` : ' · ✓ räcker'}</span>` : ''}</div>`;
    return UI.modal({
      title: `🏠 ${UI.esc(p.name)}s fastigheter`,
      cls: 'manage-modal',
      html: `<div class="mh">${head()}</div><div class="mb">${body()}</div>`,
      buttons: [{ key: 'ok', label: 'Klar', cls: 'primary' }],
      onRender: (el) => {
        el.addEventListener('click', e => {
          const b = e.target.closest('button[data-act]');
          if (!b || b.disabled) return;
          const i = Number(b.dataset.i);
          ({ build, sell: sellHouse, mort: mortgage, unmort: unmortgage })[b.dataset.act](p, i);
          el.querySelector('.mh').innerHTML = head();
          el.querySelector('.mb').innerHTML = body();
        });
      }
    });
  }

  // ====================================================================
  //  BYTESHANDEL
  // ====================================================================
  const tradable = pid => owned(pid).filter(i => !(SQUARES[i].group && groupHasHouses(SQUARES[i].group)));

  async function openTrade(p) {
    const partners = others(p);
    if (!partners.length) return;
    const sel = { partner: partners[0].id, give: new Set(), get: new Set(), cashGive: 0, cashGet: 0 };
    const list = (pid, set, side) => {
      const items = tradable(pid);
      if (!items.length) return '<p class="empty">Inga fastigheter att byta.</p>';
      return items.map(i => `<label class="trow"><input type="checkbox" data-side="${side}" value="${i}" ${set.has(i) ? 'checked' : ''}><span class="chip" style="--c:${UI.chipColor(i)}"></span>${UI.esc(SQUARES[i].name)}${P(i).mortgaged ? ' <em>(pantsatt)</em>' : ''}</label>`).join('');
    };
    const cols = () => {
      const o = S.players[sel.partner];
      return `<div class="tcol"><h4>${nm(p)} ger</h4>${list(p.id, sel.give, 'give')}<label class="tcash">Kontanter <input type="number" min="0" step="100" max="${p.cash}" data-cash="give" value="${sel.cashGive}"></label></div>
        <div class="tcol"><h4>${nm(o)} ger</h4>${list(o.id, sel.get, 'get')}<label class="tcash">Kontanter <input type="number" min="0" step="100" max="${o.cash}" data-cash="get" value="${sel.cashGet}"></label></div>`;
    };
    const k = await UI.modal({
      title: '🤝 Byteshandel',
      cls: 'trade-modal',
      html: `<div class="tpartner">Handla med: <select id="tsel">${partners.map(o => `<option value="${o.id}">${UI.esc(o.name)}${isCPU(o) ? ' (dator)' : ''}</option>`).join('')}</select></div><div class="tcols">${cols()}</div><p class="hint">Fastigheter i färggrupper med hus kan inte bytas. Pantsatta fastigheter följer med som pantsatta.</p>`,
      buttons: [{ key: 'propose', label: 'Föreslå affär', cls: 'primary' }, { key: 'cancel', label: 'Avbryt' }],
      onRender: el => {
        el.querySelector('#tsel').addEventListener('change', e => { sel.partner = Number(e.target.value); sel.get.clear(); sel.cashGet = 0; el.querySelector('.tcols').innerHTML = cols(); });
        el.addEventListener('change', e => {
          const t = e.target;
          if (t.dataset.side) { const set = t.dataset.side === 'give' ? sel.give : sel.get; t.checked ? set.add(Number(t.value)) : set.delete(Number(t.value)); }
        });
        el.addEventListener('input', e => {
          const t = e.target;
          if (t.dataset.cash) sel[t.dataset.cash === 'give' ? 'cashGive' : 'cashGet'] = Math.max(0, Math.floor(Number(t.value) || 0));
        });
      }
    });
    if (k !== 'propose') return;
    const o = S.players[sel.partner];
    const give = [...sel.give], get = [...sel.get];
    sel.cashGive = Math.min(sel.cashGive, p.cash); sel.cashGet = Math.min(sel.cashGet, o.cash);
    if (!give.length && !get.length && !sel.cashGive && !sel.cashGet) { UI.toast('Affären är tom.'); return; }
    const summary = `<div class="tsum"><div><h4>${nm(p)} ger</h4>${give.map(i => `<div>${sqn(i)}</div>`).join('') || ''}${sel.cashGive ? `<div>${fmtKr(sel.cashGive)}</div>` : ''}${!give.length && !sel.cashGive ? '<div class="dim">ingenting</div>' : ''}</div>
      <div><h4>${nm(o)} ger</h4>${get.map(i => `<div>${sqn(i)}</div>`).join('') || ''}${sel.cashGet ? `<div>${fmtKr(sel.cashGet)}</div>` : ''}${!get.length && !sel.cashGet ? '<div class="dim">ingenting</div>' : ''}</div></div>`;
    let accepted;
    if (isCPU(o)) {
      accepted = cpuAcceptsTrade(o, p, give, get, sel.cashGive, sel.cashGet);
      await UI.modal({ title: accepted ? '✅ Affären godkänd' : '❌ Nej tack', html: `${summary}<p>${nm(o)} ${accepted ? 'tackar ja!' : 'tycker inte att affären är tillräckligt bra.'}</p>`, buttons: [{ key: 'ok', label: 'OK', cls: 'primary' }] });
    } else {
      accepted = (await UI.modal({ title: `${UI.esc(o.name)}, accepterar du?`, html: summary, buttons: [{ key: 'yes', label: 'Ja, kör!', cls: 'primary' }, { key: 'no', label: 'Nej', cls: 'danger' }] })) === 'yes';
    }
    if (!accepted) { UI.log(`${nm(o)} tackar nej till ${nm(p)}s förslag.`); return; }
    give.forEach(i => { P(i).owner = o.id; Scene3D.setOwner(i, o.color, P(i).mortgaged); });
    get.forEach(i => { P(i).owner = p.id; Scene3D.setOwner(i, p.color, P(i).mortgaged); });
    if (sel.cashGive) { p.cash -= sel.cashGive; o.cash += sel.cashGive; Scene3D.flyCoins(Scene3D.tokenPos(p.id), Scene3D.tokenPos(o.id), sel.cashGive / 500); }
    if (sel.cashGet) { o.cash -= sel.cashGet; p.cash += sel.cashGet; Scene3D.flyCoins(Scene3D.tokenPos(o.id), Scene3D.tokenPos(p.id), sel.cashGet / 500); }
    Sound.buy();
    UI.log(`🤝 ${nm(p)} och ${nm(o)} gör en affär.`, 'good');
    refresh();
  }

  function cpuAcceptsTrade(cpu, human, give, get, cashGive, cashGet, ratio = 0.85) {
    // give: människa → dator, get: dator → människa
    if (cashGet > cpu.cash) return false;
    const before = {}, after = {};
    Object.keys(S.props).forEach(k => { before[k] = S.props[k].owner; after[k] = S.props[k].owner; });
    give.forEach(i => after[i] = cpu.id);
    get.forEach(i => after[i] = human.id);
    const val = (pid, own) => {
      let v = 0;
      Object.keys(own).forEach(k => {
        const i = Number(k);
        if (own[i] !== pid) return;
        const s = SQUARES[i];
        let x = s.price * (S.props[i].mortgaged ? 0.55 : 1);
        if (s.group && GROUP_MEMBERS[s.group].every(j => own[j] === pid)) x *= 2.4;
        if (s.type === 'station') x *= 1 + 0.25 * STATIONS.filter(j => own[j] === pid).length;
        v += x;
      });
      return v;
    };
    const cpuGain = val(cpu.id, after) - val(cpu.id, before) + cashGive - cashGet;
    const humanGain = val(human.id, after) - val(human.id, before) - cashGive + cashGet;
    return cpuGain > 200 && cpuGain >= humanGain * ratio;
  }

  // ====================================================================
  //  SPARA / LADDA / VINST
  // ====================================================================
  function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) {} }
  function loadSaved() { try { const j = localStorage.getItem(SAVE_KEY); const s = j ? JSON.parse(j) : null; return s && !s.over ? s : null; } catch (e) { return null; } }

  function showWinner(p) {
    Sound.win();
    Scene3D.fireworks([p.color, '#ffd27a', '#ffffff', '#8fd3f4']);
    Scene3D.overview();
    const worth = p.cash + owned(p.id).reduce((a, i) => a + SQUARES[i].price + P(i).houses * (SQUARES[i].house || 0), 0);
    UI.setActions(`🏆 ${nm(p)} vinner!`, []);
    UI.modal({
      title: '',
      cls: 'win-modal',
      html: `<div class="win"><div class="trophy">🏆</div><img src="${UI.thumb(p.token, p.color)}" alt=""><h2>${UI.esc(p.name)} äger Göteborg!</h2>
        <p>Efter ${S.turn} drag är alla andra i konkurs.</p>
        <div class="wstats"><div><b>${fmtKr(p.cash)}</b><span>kontanter</span></div><div><b>${owned(p.id).length}</b><span>fastigheter</span></div><div><b>${fmtKr(worth)}</b><span>totalt värde</span></div></div></div>`,
      buttons: [{ key: 'new', label: 'Nytt spel', cls: 'primary' }]
    }).then(() => location.reload());
  }

  // ====================================================================
  //  START
  // ====================================================================
  function startGame(cfg, restored) {
    if (restored) {
      S = restored;
    } else {
      S = {
        players: cfg.players.map((c, i) => ({ id: i, name: c.name, type: c.type, token: c.token, color: c.color, cash: cfg.startCash, pos: 0, inJail: false, jailTurns: 0, jailCards: [], bankrupt: false })),
        props: {}, current: 0, turn: 1, pot: 0, over: false,
        chance: shuffle([...Array(16).keys()]), chest: shuffle([...Array(16).keys()]),
        settings: { speed: cfg.speed, freeParking: cfg.freeParking }
      };
      SQUARES.forEach(s => { if (s.price) S.props[s.idx] = { owner: null, houses: 0, mortgaged: false }; });
    }
    Scene3D.setSpeed(speedF());
    Scene3D.setAttract(false);
    Scene3D.overview();
    Scene3D.createTokens(S.players);
    Object.keys(S.props).forEach(k => {
      const i = Number(k), pr = S.props[i];
      if (pr.owner != null) { Scene3D.setOwner(i, S.players[pr.owner].color, pr.mortgaged); if (pr.houses) Scene3D.setBuildings(i, pr.houses, false); }
    });
    document.getElementById('setup').classList.add('hidden');
    document.getElementById('hud').classList.remove('hidden');
    updateToolbar();
    refresh();
    UI.log(restored ? 'Sparat spel återupptaget.' : 'Välkommen till Göteborg! Må den bästa fastighetsmogulen vinna.', 'good');
    loop();
  }

  // ---- startskärm ----
  function showSetup() {
    const saved = loadSaved();
    const rows = [0, 1, 2, 3, 4, 5].map(k => ({
      on: k < 3, name: k === 0 ? 'Spelare 1' : CPU_NAMES[k - 1], type: k === 0 ? 'human' : 'cpu', token: TOKENS[k].id, color: PLAYER_COLORS[k]
    }));
    const el = document.getElementById('setup');
    el.classList.remove('hidden');
    const render = () => {
      el.querySelector('#prows').innerHTML = rows.map((r, k) => `
        <div class="prow ${r.on ? '' : 'off'}" style="--pc:${r.color}" data-k="${k}">
          <button class="ptoggle" data-act="toggle" title="${r.on ? 'Ta bort spelare' : 'Lägg till spelare'}">${r.on ? '✓' : '+'}</button>
          <input class="pname-in" data-act="name" value="${UI.esc(r.name)}" maxlength="14" ${r.on ? '' : 'disabled'}>
          <div class="ptype">
            <button data-act="type" data-v="human" class="${r.type === 'human' ? 'sel' : ''}" ${r.on ? '' : 'disabled'}>👤 Människa</button>
            <button data-act="type" data-v="cpu" class="${r.type === 'cpu' ? 'sel' : ''}" ${r.on ? '' : 'disabled'}>🤖 Dator</button>
          </div>
          <div class="ptokens">${TOKENS.map(t => `<button data-act="token" data-v="${t.id}" class="${r.token === t.id ? 'sel' : ''}" title="${t.name}" ${r.on ? '' : 'disabled'}><img src="${UI.thumb(t.id, r.color)}" alt="${t.name}"></button>`).join('')}</div>
        </div>`).join('');
      const n = rows.filter(r => r.on).length;
      el.querySelector('#start-btn').disabled = n < 2;
      el.querySelector('#pcount').textContent = `${n} spelare`;
    };
    el.querySelector('#prows').onclick = e => {
      const b = e.target.closest('[data-act]');
      if (!b || b.tagName === 'INPUT') return;
      const k = Number(b.closest('.prow').dataset.k), r = rows[k];
      Sound.init(); Sound.click();
      if (b.dataset.act === 'toggle') { r.on = !r.on; }
      if (b.dataset.act === 'type') { r.type = b.dataset.v; }
      if (b.dataset.act === 'token') {
        const other = rows.find((x, j) => j !== k && x.token === b.dataset.v);
        if (other) other.token = r.token;
        r.token = b.dataset.v;
      }
      render();
    };
    el.querySelector('#prows').oninput = e => {
      if (e.target.dataset.act !== 'name') return;
      rows[Number(e.target.closest('.prow').dataset.k)].name = e.target.value;
    };
    const cont = el.querySelector('#continue-btn');
    cont.classList.toggle('hidden', !saved);
    if (saved) {
      cont.innerHTML = `↻ Fortsätt sparat spel <small>(tur ${saved.turn}, ${saved.players.filter(p => !p.bankrupt).length} spelare kvar)</small>`;
      cont.onclick = () => { Sound.init(); startGame(null, saved); };
    }
    el.querySelector('#start-btn').onclick = () => {
      Sound.init();
      const players = rows.filter(r => r.on).map((r, k) => ({ ...r, name: r.name.trim() || `Spelare ${k + 1}` }));
      startGame({
        players,
        startCash: Number(el.querySelector('#opt-cash').value),
        speed: el.querySelector('#opt-speed').value,
        freeParking: el.querySelector('#opt-parking').checked
      });
    };
    el.querySelector('#rules-btn').onclick = showRules;
    render();
  }

  function showRules() {
    UI.modal({
      title: '📖 Så spelar du',
      cls: 'rules-modal',
      html: `<ul class="rules">
        <li><b>Mål:</b> bli den sista spelaren som inte gått i konkurs.</li>
        <li><b>Slå tärningarna</b> och flytta motsols runt Göteborg. Passerar du START får du ${fmtKr(GO_SALARY)}.</li>
        <li><b>Köp</b> gator, hållplatser och verk du landar på – eller låt dem gå på <b>auktion</b>.</li>
        <li>Landar någon på din fastighet betalar de <b>hyra</b>. Äger du hela färggruppen dubblas tomthyran.</li>
        <li>Med en hel färggrupp kan du <b>bygga hus</b> (jämnt fördelat) och till sist <b>hotell</b>.</li>
        <li><b>Dubbelslag</b> ger ett extra slag – tre i rad skickar dig i fängelse.</li>
        <li>I <b>fängelset</b>: slå dubbelt, betala ${fmtKr(JAIL_FINE)} eller använd ett frikort. Efter tre försök måste du betala.</li>
        <li>Saknar du pengar kan du <b>sälja hus</b> (halva priset) eller <b>pantsätta</b>. Räcker det inte går du i konkurs.</li>
        <li><b>Byteshandel</b>: byt fastigheter och kontanter med andra spelare under din tur.</li>
        <li><b>Kamera:</b> dra för att rotera, högerklick/shift-dra för att panorera, scrolla för att zooma. Klicka på en ruta för detaljer.</li>
      </ul>`,
      buttons: [{ key: 'ok', label: 'Uppfattat', cls: 'primary' }]
    });
  }

  // ---- verktygsrad ----
  function updateToolbar() {
    const t = document.getElementById('toolbar');
    t.querySelector('[data-tool="cam"]').classList.toggle('on', Scene3D.autoCam);
    t.querySelector('[data-tool="sound"]').innerHTML = Sound.enabled ? '🔊' : '🔇';
    t.querySelector('[data-tool="speed"]').classList.toggle('on', S && S.settings.speed !== 'normal');
  }
  function initToolbar() {
    document.getElementById('toolbar').addEventListener('click', e => {
      const b = e.target.closest('[data-tool]'); if (!b) return;
      Sound.init(); Sound.click();
      const tool = b.dataset.tool;
      if (tool === 'cam') Scene3D.setAuto(!Scene3D.autoCam);
      if (tool === 'overview') Scene3D.overview();
      if (tool === 'sound') Sound.setEnabled(!Sound.enabled);
      if (tool === 'speed' && S) { S.settings.speed = S.settings.speed === 'normal' ? 'fast' : 'normal'; Scene3D.setSpeed(speedF()); UI.toast(S.settings.speed === 'fast' ? '⏩ Snabbt tempo' : '▶️ Normalt tempo', 1200); }
      if (tool === 'log') document.getElementById('logpanel').classList.toggle('open');
      if (tool === 'menu') openMenu();
      updateToolbar();
    });
  }
  async function openMenu() {
    const k = await UI.modal({
      title: 'Meny',
      html: '<p>Spelet sparas automatiskt i webbläsaren i början av varje tur.</p>',
      buttons: [{ key: 'resume', label: 'Fortsätt spela', cls: 'primary' }, { key: 'rules', label: '📖 Regler' }, { key: 'new', label: 'Nytt spel', cls: 'danger' }]
    });
    if (k === 'rules') showRules();
    if (k === 'new') {
      const c = await UI.modal({ title: 'Starta nytt spel?', html: '<p>Det pågående spelet avslutas.</p>', buttons: [{ key: 'yes', label: 'Ja, nytt spel', cls: 'danger primary' }, { key: 'no', label: 'Avbryt' }] });
      if (c === 'yes') { try { localStorage.removeItem(SAVE_KEY); } catch (e) {} location.reload(); }
    }
  }

  function showPlayer(pid) {
    if (!S) return;
    const p = S.players[pid];
    const list = owned(pid);
    UI.modal({
      title: `${UI.esc(p.name)}`,
      html: `<div class="pview"><img src="${UI.thumb(p.token, p.color)}" alt=""><div><div>Kassa: <b>${fmtKr(p.cash)}</b></div><div>Fastigheter: <b>${list.length}</b></div>${p.jailCards.length ? `<div>Frikort: <b>${p.jailCards.length}</b></div>` : ''}</div></div>
        <div class="plist">${list.map(i => `<div class="mrow"><span class="chip" style="--c:${UI.chipColor(i)}"></span><span class="mname">${UI.esc(SQUARES[i].name)}</span><span class="mstat">${P(i).mortgaged ? '<span class="mort">Pantsatt</span>' : P(i).houses === 5 ? '🏨' : '🏠'.repeat(P(i).houses)}</span></div>`).join('') || '<p class="empty">Inga fastigheter.</p>'}</div>`,
      buttons: [{ key: 'ok', label: 'Stäng', cls: 'primary' }]
    });
  }

  async function boot() {
    Scene3D.init(document.getElementById('stage'));
    const fontWait = Promise.all(['700', '600', '500'].map(w => document.fonts ? document.fonts.load(`${w} 40px Oswald`) : Promise.resolve())).catch(() => {});
    await Promise.race([fontWait, new Promise(r => setTimeout(r, 3000))]);
    Scene3D.buildBoard();
    Scene3D.setAttract(true);
    Scene3D.onHover((i, x, y) => { if (!UI.modalOpen()) UI.tooltip(i, x, y, S); });
    Scene3D.onClick(i => { UI.tooltip(-1); UI.showDeed(i, S); });
    document.getElementById('players').addEventListener('click', e => { const c = e.target.closest('.pcard'); if (c) showPlayer(Number(c.id.split('-')[1])); });
    document.addEventListener('pointerdown', () => Sound.init());
    initToolbar();
    document.getElementById('loading').classList.add('done');
    const q = new URLSearchParams(location.search);
    if (q.has('norender')) Scene3D.setPaused(true);
    if (q.has('autotest')) {
      const n = Number(q.get('autotest')) || 4;
      startGame({ players: [...Array(n).keys()].map(k => ({ name: CPU_NAMES[k], type: 'cpu', token: TOKENS[k].id, color: PLAYER_COLORS[k] })), startCash: START_CASH, speed: 'turbo', freeParking: false });
    } else showSetup();
  }

  window.addEventListener('DOMContentLoaded', boot);
  return { get state() { return S; } };
})();
