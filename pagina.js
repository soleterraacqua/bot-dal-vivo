"use strict";
// Bot dal vivo: riceve i numeri cifrati dal PC attraverso un canale MQTT e li apre con la chiave scritta nel link dopo #.
(() => {
  const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const stato = { vista: "tutti", ordina: "punti", filtro: "tutti", cerca: "" };
  const SERVER = ["wss://broker.hivemq.com:8884/mqtt", "wss://broker.emqx.io:8084/mqtt"];
  const nf2 = new Intl.NumberFormat("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always" });
  const nf0 = new Intl.NumberFormat("it-IT", { maximumFractionDigits: 0 });
  const eur = x => x == null ? "—" : (x > 0 ? "+" : x < 0 ? "−" : "") + nf2.format(Math.abs(x)) + " €";
  const giorno = s => s ? s.slice(8, 10) + "/" + s.slice(5, 7) + "/" + s.slice(0, 4) : "";
  const cls = x => x > 0.004 ? "pos" : x < -0.004 ? "neg" : "zero";
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const ridotto = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let dati = null, storico = null, aperta = 0, arrivo = 0, finito = false;

  // ------------------------------------------------------------ sfondo del Monitor 28
  const sf = $("#sfondo"), sx = sf.getContext("2d"), t0 = performance.now();
  let W = 0, H = 0;
  const parti = Array.from({ length: 60 }, () => ({ x: Math.random(), y: Math.random(), v: 0.00008 + Math.random() * 0.00025, r: Math.random() * 1.6 + 0.3 }));
  function misura() { const d = devicePixelRatio || 1; W = innerWidth; H = innerHeight; sf.width = W * d; sf.height = H * d; sx.setTransform(d, 0, 0, d, 0, 0); }
  function sfondo(now) {
    sx.clearRect(0, 0, W, H);
    const o = H * 0.62, t = ((now - t0) / 1000) % 1; sx.lineWidth = 1;
    for (let i = 0; i < 22; i++) { const p = (i + t) / 22, y = o + (H - o) * p * p; sx.strokeStyle = `rgba(0,240,255,${0.03 + 0.1 * p})`; sx.beginPath(); sx.moveTo(0, y); sx.lineTo(W, y); sx.stroke(); }
    sx.strokeStyle = "rgba(0,240,255,0.07)";
    for (let i = -18; i <= 18; i++) { sx.beginPath(); sx.moveTo(W / 2 + i * 14, o); sx.lineTo(W / 2 + i * W * 0.16, H); sx.stroke(); }
    for (const q of parti) { q.y -= q.v * 16; if (q.y < 0) { q.y = 1; q.x = Math.random(); } sx.fillStyle = `rgba(150,245,255,${0.25 + q.r * 0.2})`; sx.beginPath(); sx.arc(q.x * W, q.y * H, q.r, 0, 6.283); sx.fill(); }
    if (!ridotto && !document.hidden) requestAnimationFrame(sfondo);
  }
  misura(); requestAnimationFrame(sfondo);
  addEventListener("resize", () => { misura(); if (ridotto) sfondo(performance.now()); cursore(); firme.clear(); if (dati) disegna(); });

  // ------------------------------------------------------------ comandi
  const carte = new Map(), firme = new Map(), prima = {};
  function cursore() {
    const b = $(`.interruttore button[data-vista="${stato.vista}"]`), c = $(".interruttore .cursore");
    $$(".interruttore button").forEach(x => { x.classList.toggle("attivo", x === b); x.setAttribute("aria-pressed", x === b); });
    c.style.width = b.offsetWidth + "px"; c.style.transform = `translateX(${b.offsetLeft}px)`;
  }
  $$(".interruttore button").forEach(b => b.addEventListener("click", () => { stato.vista = b.dataset.vista; cursore(); firme.clear(); if (dati) disegna(); }));
  $$(".filtri button").forEach(b => b.addEventListener("click", () => { stato.filtro = b.dataset.filtro; $$(".filtri button").forEach(x => x.classList.toggle("attivo", x === b)); if (dati) griglia(); }));
  $("#ordina").addEventListener("change", e => { stato.ordina = e.target.value; if (dati) griglia(); });
  $("#cerca").addEventListener("input", e => { stato.cerca = e.target.value.trim().toLowerCase(); if (dati) griglia(); });
  cursore(); if (document.fonts) document.fonts.ready.then(cursore);

  // ------------------------------------------------------------ disegno
  const somma = (l, f) => l.reduce((a, b) => a + (f(b) || 0), 0);
  const nellaVista = () => dati.bot.filter(b => stato.vista === "tutti" || b.g === stato.vista);
  function numero(id, x, fmt, colore) {
    const el = $(id), v = prima[id + stato.vista]; prima[id + stato.vista] = x;
    if (colore) el.className = cls(x);
    el.textContent = fmt(x);
    if (v != null && v !== x) { const k = el.closest(".k"); k.classList.remove("lampo-su", "lampo-giu"); void k.offsetWidth; k.classList.add(x > v ? "lampo-su" : "lampo-giu"); }
  }
  function disegna() {
    const l = nellaVista(), op = somma(l, b => b.op), vinte = somma(l, b => b.vinte), ap = l.flatMap(b => b.aperte);
    $("#quanti").textContent = dati.bot.length;
    numero("#kNetto", somma(l, b => b.netto), eur, true);
    const dal = l.map(b => b.dal).filter(Boolean).sort()[0];
    $("#kNettoS").textContent = `${l.length} bot, ${nf0.format(op)} operazioni chiuse${dal ? ", dal " + giorno(dal) : ""}`;
    numero("#kFlot", somma(ap, p => p[1]), eur, true);
    $("#kFlotS").textContent = ap.length === 1 ? "1 posizione aperta" : `${ap.length} posizioni aperte`;
    numero("#kOggi", somma(l, b => b.oggi), eur, true);
    numero("#kBot", l.length, nf0.format); numero("#kOp", op, nf0.format); numero("#kVin", vinte, nf0.format);
    $("#kWr").textContent = op ? nf0.format(100 * vinte / op) + "%" : "—";
    $("#gWr").style.strokeDashoffset = 264 - 264 * (op ? vinte / op : 0);
    for (const s in dati.prezzi) {
      const el = $(`#px${s} b`), x = dati.prezzi[s], v = prima[s]; if (!el || x == null) continue;
      el.textContent = nf2.format(x); if (v != null && v !== x) el.className = x > v ? "su" : "giu"; prima[s] = x;
    }
    $("#ora").textContent = dati.ora; $("#data").textContent = dati.data + " · ORA ITALIANA";
    $("#fine").textContent = "ONLINE FINO AL " + dati.fine.toUpperCase();
    griglia(); eventi(l); scheda();
  }
  function carta(b, pos) {
    const wr = b.op ? 100 * b.vinte / b.op : 0, pf = b.pf === "inf" ? "∞" : b.pf == null ? "—" : nf2.format(b.pf);
    const ap = b.aperte.map(p => `<div class="chip ${p[0] === "BUY" ? "buy" : "sell"}"><span>${p[0] === "BUY" ? "BUY" : "SELL"} ${esc(p[2] || "")} ${p[3] ? nf2.format(p[3]) : ""}</span><b class="${cls(p[1])}">${eur(p[1])}</b></div>`).join("");
    return `<div class="c-testa"><span class="c-num">${String(pos).padStart(2, "0")}</span><div class="c-nome"><b title="${esc(b.nome)}">${esc(b.nome)}</b>` +
      `<small>${b.g === "28" ? "28 BOT" : "Altri bot"} · ${esc(b.mercato)}${b.op < 5 ? " · poche operazioni" : ""}</small>${b.dal ? `<small class="dal">al lavoro dal ${giorno(b.dal)}</small>` : ""}</div>${b.aperte.length ? '<span class="led acceso" title="posizione aperta"></span>' : ""}</div>` +
      `<div class="c-netto"><span class="${cls(b.netto)}">${eur(b.netto)}</span></div>` +
      `<div class="c-griglia"><div><label>OPER.</label><b>${b.op}</b></div><div><label>WR</label><b>${nf0.format(wr)}%</b><div class="wrbar"><i style="width:${wr}%"></i></div></div>` +
      `<div><label>PF</label><b>${pf}</b></div><div><label>CALO</label><b>${nf0.format(b.calo)}</b></div></div><canvas class="spark" aria-hidden="true"></canvas>` +
      (ap ? `<div class="c-aperte">${ap}</div>` : "") +
      `<div class="c-piede"><span>oggi <b class="${cls(b.oggi)}">${eur(b.oggi)}</b></span><span>${b.ult ? `ultima ${esc(b.ult)} <b class="${cls(b.ultn)}">${eur(b.ultn)}</b>` : ""}</span></div>` +
      `<button type="button" class="c-vedi">${b.op + b.aperte.length === 1 ? "vedi l'operazione" : `vedi le ${b.op + b.aperte.length} operazioni`} <span aria-hidden="true">›</span></button>`;
  }

  // ------------------------------------------------------------ scheda di un bot: tutte le sue operazioni
  const dlg = $("#scheda");
  let firmaS = "";
  const quando = s => s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(2, 4)} ${s.slice(11, 16)}` : "—";
  function durata(a, b) {
    if (!a || !b) return "";
    const m = Math.max(0, Math.round((new Date(b + ":00Z") - new Date(a + ":00Z")) / 60000)), g = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60);
    return g ? `${g} g ${h} h` : h ? `${h} h ${m % 60} min` : m ? `${m} min` : "meno di 1 min";
  }
  const voce = (verso, simbolo, lotti, tempo, x) => `<li><span class="verso ${verso === "BUY" ? "buy" : "sell"}">${verso === "BUY" ? "BUY" : "SELL"}</span>` +
    `<div><b>${esc(simbolo)} <i>${nf2.format(lotti)} lotti</i></b><small>${tempo}</small></div><strong class="${cls(x)}">${eur(x)}</strong></li>`;
  function scheda() {
    if (!aperta || !dati) return;
    const b = dati.bot.find(x => x.id === aperta); if (!b) return dlg.close();
    const l = storico && storico[b.id], f = JSON.stringify([b.netto, b.aperte, l && l.length, l && l[0]]); if (f === firmaS) return; firmaS = f;
    $("#sNome").textContent = b.nome;
    $("#sInfo").textContent = `${b.g === "28" ? "28 BOT" : "Altri bot"} · ${b.mercato}${b.dal ? " · al lavoro dal " + giorno(b.dal) : ""}`;
    $("#sNetto").textContent = eur(b.netto); $("#sNetto").className = cls(b.netto);
    $("#sVinte").textContent = `${b.vinte} vinte su ${b.op}`;
    $("#sAperte").hidden = !b.aperte.length; $("#sApN").textContent = b.aperte.length;
    $("#sApL").innerHTML = b.aperte.map(p => voce(p[0], p[2], p[3], `aperta il ${quando(p[4])}`, p[1])).join("");
    $("#sChN").textContent = l ? l.length : "";
    $("#sChL").innerHTML = !l ? '<li class="attendi">Carico le operazioni…</li>' : l.map(o => voce(o[2], o[3], o[4], `<span>${quando(o[0])} →</span> <span>${quando(o[1])}</span><em>${durata(o[0], o[1])}</em>`, o[5])).join("");
  }
  $("#griglia").addEventListener("click", e => {
    const c = e.target.closest(".carta"); if (!c || String(getSelection())) return;
    aperta = +c.dataset.id; firmaS = ""; scheda(); dlg.showModal(); $(".s-corpo").scrollTop = 0;
  });
  dlg.addEventListener("click", e => { if (e.target === dlg || e.target.closest(".s-chiudi")) dlg.close(); });
  dlg.addEventListener("close", () => { aperta = 0; });
  function linea(cv, curva) {
    const d = devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight, g = cv.getContext("2d"); if (!w) return;
    cv.width = w * d; cv.height = h * d; g.setTransform(d, 0, 0, d, 0, 0);
    const p = [0, ...curva], mn = Math.min(...p), sp = Math.max(...p) - mn || 1, X = i => i / (p.length - 1) * (w - 2) + 1, Y = y => 3 + (h - 6) * (1 - (y - mn) / sp);
    g.strokeStyle = "rgba(255,255,255,0.15)"; g.setLineDash([2, 4]); g.beginPath(); g.moveTo(0, Y(0)); g.lineTo(w, Y(0)); g.stroke(); g.setLineDash([]);
    g.shadowBlur = 8; g.shadowColor = g.strokeStyle = "#39ff88"; g.lineWidth = 1.6; g.beginPath(); p.forEach((y, i) => i ? g.lineTo(X(i), Y(y)) : g.moveTo(X(i), Y(y))); g.stroke();
  }
  function griglia() {
    const tutti = nellaVista(), k = stato.ordina, box = $("#griglia");
    const l = tutti.filter(b => (stato.filtro === "tutti" || b.aperte.length) && (!stato.cerca || (b.nome + " " + b.mercato).toLowerCase().includes(stato.cerca)))
      .sort((a, b) => (k === "ep" ? (b.ep > a.ep ? 1 : b.ep < a.ep ? -1 : 0) : b[k] - a[k]) || b.netto - a.netto);
    $("#nBot").textContent = l.length === tutti.length ? l.length : `${l.length}/${tutti.length}`;
    const vivi = new Set(l.map(b => b.id));
    for (const [n, c] of carte) if (!vivi.has(n)) { c.remove(); carte.delete(n); firme.delete(n); }
    let vuoto = $(".vuoto", box);
    if (!l.length && !vuoto) { vuoto = document.createElement("div"); vuoto.className = "vuoto"; vuoto.textContent = "Nessun bot con questa scelta."; box.appendChild(vuoto); }
    if (l.length && vuoto) vuoto.remove();
    l.forEach((b, i) => {
      let c = carte.get(b.id); if (!c) { c = document.createElement("article"); c.className = "carta utile"; c.dataset.id = b.id; carte.set(b.id, c); }
      const f = JSON.stringify([b, i]);
      if (firme.get(b.id) !== f) { c.innerHTML = carta(b, i + 1); firme.set(b.id, f); requestAnimationFrame(() => { const s = $(".spark", c); if (s) linea(s, b.curva); }); }
      if (box.children[i] !== c) box.insertBefore(c, box.children[i] || null);
    });
  }
  let firmaEv = "";
  function eventi(l) {
    const e = dati.eventi.filter(x => stato.vista === "tutti" || x[0] === stato.vista), f = JSON.stringify(e); if (f === firmaEv) return; firmaEv = f;
    $("#eventi").innerHTML = e.length ? e.map(x => `<li><span class="t">${x[1].slice(8, 10)}/${x[1].slice(5, 7)} ${x[1].slice(11, 16)}</span><span class="tag CHIUSA">${x[3] === "BUY" ? "BUY" : "SELL"}</span><span class="nb"></span><span class="cm">${esc(x[2])}</span><span class="v"><b class="${cls(x[4])}">${eur(x[4])}</b></span></li>`).join("")
      : `<li><span class="t">—</span><span></span><span></span><span class="cm">nessuna operazione recente</span><span></span></li>`;
  }

  // ------------------------------------------------------------ stato del collegamento
  function pillola(c, t, d) { $("#stato").className = "pill pill-" + c; $("#statoT").textContent = t; $("#statoD").textContent = d; }
  function controlla() {
    if (finito) return pillola("off", "TRASMISSIONE FINITA", dati ? "ultimi numeri delle " + dati.ora : "il PC non trasmette più");
    if (!dati) { if (performance.now() - t0 > 15000) pillola("attesa", "IN ATTESA DEL PC", "la pagina si riempie da sola appena trasmette"); return; }
    const fa = Date.now() / 1000 - dati.t;
    if (performance.now() - arrivo > 30000 || fa > 120) pillola("off", "FERMO", `ultimi numeri delle ${dati.ora} del ${dati.data}`);
    else if (!dati.ok) pillola("attesa", "MT5 SCOLLEGATO", "si riprende da solo");
    else pillola("on", "DAL VIVO", "aggiornato alle " + dati.ora);
  }
  setInterval(controlla, 1000);

  // ------------------------------------------------------------ canale (MQTT su WebSocket, solo ascolto)
  const enc = new TextEncoder(), hash = async s => new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s)));
  const testo = s => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
  const pacco = (t, c) => { const r = [t]; let n = c.length; do { let x = n % 128; n = n >> 7; if (n) x |= 128; r.push(x); } while (n); return new Uint8Array([...r, ...c]); };
  async function apri(b, chiave, op) {
    if (!b.length) { if (op) return; finito = true; return controlla(); }
    const p = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b.slice(0, 12) }, chiave, b.slice(12));
    const d = JSON.parse(await new Response(new Blob([p]).stream().pipeThrough(new DecompressionStream("deflate"))).text());
    if (op) { storico = d; return scheda(); }
    if (dati && d.t < dati.t) return;
    dati = d; arrivo = performance.now(); finito = false; disegna(); controlla();
  }
  function ascolta(url, canale, chiave) {
    let buf = new Uint8Array(0), ping, sentito = Date.now(), ws;
    try { ws = new WebSocket(url, "mqtt"); } catch (e) { return setTimeout(() => ascolta(url, canale, chiave), 10000); }
    ws.binaryType = "arraybuffer";
    ws.onopen = () => ws.send(pacco(0x10, [...testo("MQTT"), 4, 2, 0, 60, ...testo("w" + crypto.randomUUID().slice(0, 18))]));
    ws.onmessage = ev => {
      sentito = Date.now();
      const n = new Uint8Array(ev.data), u = new Uint8Array(buf.length + n.length); u.set(buf); u.set(n, buf.length); buf = u;
      for (;;) {
        let i = 1, len = 0, m = 1, x; if (buf.length < 2) return;
        do { if (i >= buf.length) return; x = buf[i++]; len += (x & 127) * m; m *= 128; } while (x & 128);
        if (buf.length < i + len) return;
        const tipo = buf[0] >> 4, c = buf.slice(i, i + len); buf = buf.slice(i + len);
        if (tipo === 2) { ws.send(pacco(0x82, [0, 1, ...testo(canale), 0, ...testo(canale + "/op"), 0])); ping = setInterval(() => { if (Date.now() - sentito > 70000) ws.close(); else if (ws.readyState === 1) ws.send(new Uint8Array([0xc0, 0])); }, 25000); }
        if (tipo === 3) apri(c.slice(2 + (c[0] << 8 | c[1])), chiave, (c[0] << 8 | c[1]) > canale.length).catch(e => console.warn("messaggio non leggibile", e.name));
      }
    };
    ws.onclose = () => { clearInterval(ping); setTimeout(() => ascolta(url, canale, chiave), 4000); };
  }
  (async () => {
    const k = decodeURIComponent(location.hash.slice(1));
    if (!k) return pillola("off", "LINK INCOMPLETO", "apri il link intero, compresa la parte dopo #");
    if (!window.DecompressionStream) return pillola("off", "BROWSER TROPPO VECCHIO", "aggiornalo o usa Chrome");
    const chiave = await crypto.subtle.importKey("raw", await hash("chiave" + k), "AES-GCM", false, ["decrypt"]);
    const canale = "v/" + [...await hash("canale" + k)].map(x => x.toString(16).padStart(2, "0")).join("").slice(0, 40);
    SERVER.forEach(s => ascolta(s, canale, chiave));
    document.addEventListener("visibilitychange", () => { if (!document.hidden && !ridotto) requestAnimationFrame(sfondo); });
  })();
  addEventListener("hashchange", () => location.reload());
})();
