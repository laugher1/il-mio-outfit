// Il mio armadio: ogni persona (con il link personale o con un codice anonimo salvato sul telefono) fotografa i propri capi,
// l'AI li riconosce e li salva; poi l'app suggerisce un abbinamento usando solo quei capi.
// Le foto stanno nel database Supabase (non su Netlify), ridotte di dimensione sul telefono prima dell'invio.
(() => {
const O = window.OUTFIT;
const box = document.getElementById("armadio");
if (!O || !box) return;

const TIPI = [["sopra", "Sopra"], ["sotto", "Sotto"], ["abito", "Abito"], ["capospalla", "Capospalla"], ["scarpe", "Scarpe"], ["accessorio", "Accessorio"]];
const NOME_TIPO = Object.fromEntries(TIPI);
const ORDINE = ["capospalla", "abito", "sopra", "sotto", "scarpe", "accessorio"];
const esc = O.hesc;
const jpeg = (u) => typeof u === "string" && u.startsWith("data:image/jpeg;base64,") ? u : "";
const hexOk = (h) => /^#[0-9a-f]{6}$/i.test(h || "") ? h : "#cccccc";
// Colore libero: il nome è quello che vede l'AI (o che scrive la persona). Per confrontarlo con i colori
// preferiti del modulo si usa il colore della tavolozza più vicino al suo codice.
const rgb = (h) => { const n = parseInt(hexOk(h).slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const vicino = (h) => {
  if (!/^#[0-9a-f]{6}$/i.test(h || "")) return "";
  const [r, g, b] = rgb(h); let best = "", d0 = Infinity;
  for (const [n, x] of O.COLORS) { const [r2, g2, b2] = rgb(x); const d = 2 * (r - r2) ** 2 + 4 * (g - g2) ** 2 + 3 * (b - b2) ** 2; if (d < d0) { d0 = d; best = n; } }
  return best;
};
const hexDiNome = (n) => O.HEX[Object.keys(O.HEX).find((k) => k.toLowerCase() === String(n).trim().toLowerCase())] || "";

// Codice dell'armadio: quello del link personale (?u=CODICE) oppure uno anonimo, creato al primo capo
// e conservato sul telefono. Niente registrazione: chi cancella i dati del browser perde l'accesso all'armadio.
const CHIAVE = "outfit-armadio";
const leggi = () => { try { return (JSON.parse(localStorage.getItem(CHIAVE)) || "").replace(/[^a-z0-9]/g, ""); } catch { return ""; } };
let codice = O.codice || leggi();
async function serveCodice() {
  if (codice) return codice;
  const c = String((await rpc("outfit_nuovo_armadio", {})) || "").replace(/[^a-z0-9]/g, "");
  if (!c) throw new Error("Non riesco a creare il tuo armadio, riprova.");
  codice = c;
  try { localStorage.setItem(CHIAVE, JSON.stringify(c)); } catch {}
  return codice;
}

let capi = [], filtro = "", ultimo = null, giro = 0, occupato = false;
// scelta: capi che la persona sta selezionando (null = selezione spenta); fissi: capi da cui parte l'abbinamento
let scelta = null, fissi = [];

async function rpc(fn, args) {
  const r = await fetch(`${O.SB}/rest/v1/rpc/${fn}`, {
    method: "POST", headers: { apikey: O.SBK, "Content-Type": "application/json" }, body: JSON.stringify(args),
  });
  const d = await r.json().catch(() => null);
  if (!r.ok) throw new Error(d?.message || "Collegamento non riuscito, riprova.");
  return d;
}
async function ai(body) {
  const r = await fetch("api/armadio-ai", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (r.status === 404) throw new Error("Funzione AI non ancora attiva su questo sito.");
  if (r.status === 429) throw new Error("Troppe richieste ravvicinate: aspetta un minuto e riprova.");
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || "Servizio AI non disponibile.");
  return d;
}

// Riduce la foto sul telefono: una versione da 640 px per il dettaglio e una miniatura da 220 px
function riduci(file) {
  return new Promise((ok, ko) => {
    const url = URL.createObjectURL(file), im = new Image();
    im.onload = () => {
      const fai = (max, q) => {
        const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k));
        const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
        return c.toDataURL("image/jpeg", q);
      };
      // miniatura quadrata, ritagliata al centro
      const s = Math.min(im.naturalWidth, im.naturalHeight), c = document.createElement("canvas");
      c.width = c.height = 220;
      const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, 220, 220);
      g.drawImage(im, (im.naturalWidth - s) / 2, (im.naturalHeight - s) / 2, s, s, 0, 0, 220, 220);
      URL.revokeObjectURL(url);
      ok({ foto: fai(640, 0.8), miniatura: c.toDataURL("image/jpeg", 0.72) });
    };
    im.onerror = () => { URL.revokeObjectURL(url); ko(new Error(/heic|heif/i.test(file.type + file.name)
      ? "Questa foto è in formato HEIC e il browser non la legge: scattala con «📷 Fotografa un capo» oppure apri l'app in Safari o Chrome."
      : "Non riesco a leggere questa foto: prova a scattarla di nuovo o ad aprire l'app nel browser (Chrome o Safari) invece che da WhatsApp.")); };
    im.src = url;
  });
}

// ---------- Disegno della sezione ----------
function scheletro() {
  box.innerHTML = `
  <div class="arm-head"><h2 id="arm-t">Il mio armadio</h2><span class="arm-n" id="arm-n"></span></div>
  <p class="sub">Fotografa un capo alla volta, steso o appeso su uno sfondo semplice e senza persone: l'AI lo riconosce e lo aggiunge (puoi correggere la scheda toccando il capo). Dalla galleria puoi sceglierne più di uno insieme. Poi tocca «Suggerisci un abbinamento», oppure «Parti dai capi che scelgo io» per costruire il look intorno ai capi che preferisci. Riconoscere i capi e abbinarli non conta nelle ${O.AI_MAX} foto AI al giorno: contano solo le foto create con «✨ Crea la foto con l'AI».</p>
  <div class="acts">
    <label class="b" id="arm-cam-l">📷 Fotografa un capo<input type="file" id="arm-cam" accept="image/*" capture="environment"></label>
    <label class="b ghost" id="arm-add-l">+ Dalla galleria<input type="file" id="arm-file" accept="image/*" multiple></label>
    <button type="button" class="b ghost" id="arm-abb">Suggerisci un abbinamento</button>
    <button type="button" class="b ghost" id="arm-scegli">Parti dai capi che scelgo io</button>
  </div>
  <div class="arm-sel" id="arm-sel" hidden>
    <p id="arm-sel-t"></p>
    <div class="acts"><button type="button" class="b" id="arm-sel-ok">Completa l'outfit</button><button type="button" class="b ghost" id="arm-sel-no">Annulla</button></div>
  </div>
  <p class="arm-stato" id="arm-stato" role="status" hidden></p>
  <div id="arm-res"></div>
  <div class="arm-filtri chips" id="arm-filtri"></div>
  <div class="arm-grid" id="arm-grid"></div>`;
  box.hidden = false;
  document.getElementById("arm-file").addEventListener("change", aggiungiFile);
  document.getElementById("arm-cam").addEventListener("change", aggiungiFile);
  document.getElementById("arm-abb").addEventListener("click", () => { selezione(false); fissi = []; giro = 0; ultimo = null; abbina(); });
  document.getElementById("arm-scegli").addEventListener("click", () => selezione(scelta === null));
  document.getElementById("arm-sel-no").addEventListener("click", () => selezione(false));
  document.getElementById("arm-sel-ok").addEventListener("click", () => {
    if (!scelta.size) { stato("Tocca prima almeno un capo da cui partire.", true); return; }
    fissi = [...scelta]; selezione(false); giro = 0; ultimo = null; abbina();
  });
  document.getElementById("arm-filtri").addEventListener("click", (e) => {
    const b = e.target.closest("[data-f]"); if (!b) return; filtro = b.dataset.f; griglia();
  });
  document.getElementById("arm-grid").addEventListener("click", (e) => {
    const b = e.target.closest("[data-id]"); if (!b) return; const c = capi.find((x) => x.id === Number(b.dataset.id)); if (!c) return;
    if (scelta) { scelta.has(c.id) ? scelta.delete(c.id) : scelta.add(c.id); griglia(); aggiornaSelezione(); }
    else scheda(c);
  });
}
// Modalità "scegli i capi": toccando i capi li si seleziona invece di aprirli
function selezione(on) {
  scelta = on ? new Set(fissi.filter((id) => capi.some((c) => c.id === id))) : null;
  document.getElementById("arm-sel").hidden = !on;
  const b = document.getElementById("arm-scegli");
  b.textContent = on ? "Fine scelta" : "Parti dai capi che scelgo io"; b.setAttribute("aria-pressed", on);
  if (on) { stato(""); filtro = ""; }
  griglia(); aggiornaSelezione();
  if (on) document.getElementById("arm-sel").scrollIntoView({ behavior: "smooth", block: "nearest" });
}
function aggiornaSelezione() {
  if (!scelta) return;
  const n = scelta.size, nomi = [...scelta].map((id) => capi.find((c) => c.id === id)?.nome).filter(Boolean);
  document.getElementById("arm-sel-t").textContent = n
    ? `Hai scelto: ${nomi.join(", ")}. Tocca «Completa l'outfit» e l'AI aggiunge il resto dal tuo armadio.`
    : "Tocca qui sotto i capi che vuoi indossare (per esempio una giacca o un pantalone): l'AI completa l'outfit intorno a loro.";
}
function stato(t, err) {
  const p = document.getElementById("arm-stato"); if (!p) return;
  p.hidden = !t; p.textContent = t || ""; p.classList.toggle("err", !!err);
}
function griglia() {
  document.getElementById("arm-n").textContent = capi.length === 1 ? "1 capo" : `${capi.length} capi`;
  const conta = (t) => capi.filter((c) => c.tipo === t).length;
  document.getElementById("arm-filtri").innerHTML = capi.length ? [["", "Tutti", capi.length]].concat(TIPI.map(([t, n]) => [t, n, conta(t)]).filter((x) => x[2]))
    .map(([t, n, k]) => `<button type="button" class="chip t" data-f="${t}" aria-pressed="${filtro === t}">${n} · ${k}</button>`).join("") : "";
  const lista = capi.filter((c) => !filtro || c.tipo === filtro);
  document.getElementById("arm-grid").innerHTML = lista.length ? lista.map((c) => `
    <button type="button" class="capo" data-id="${c.id}" ${scelta ? `aria-pressed="${scelta.has(c.id)}" aria-label="${esc(c.nome)}, ${esc(c.colore)}: ${scelta.has(c.id) ? "scelto, tocca per togliere" : "tocca per sceglierlo"}"` : `aria-label="${esc(c.nome)}, ${esc(c.colore)}: apri la scheda"`}>
      <img src="${jpeg(c.miniatura)}" alt="" loading="lazy">
      <span>${esc(c.nome)}<small><i style="background:${hexOk(c.colore_hex)}"></i>${esc(NOME_TIPO[c.tipo] || "")} · ${esc(c.colore)}</small></span>
    </button>`).join("")
    : `<p class="arm-vuoto">${capi.length ? "Nessun capo in questa categoria." : "Il tuo armadio è vuoto: aggiungi il primo capo con una foto."}</p>`;
}

async function carica() {
  scheletro(); stato("Apro il tuo armadio…");
  if (!codice) { capi = []; stato(""); griglia(); return; }
  try { capi = (await rpc("outfit_armadio", { p_codice: codice })) || []; stato(""); }
  catch (e) { stato("Non riesco ad aprire l'armadio: " + e.message, true); capi = []; }
  griglia();
}

// ---------- Aggiunta dei capi ----------
async function aggiungiFile(e) {
  // alcune fotocamere e i browser interni di WhatsApp/Facebook passano la foto senza tipo: si prova a leggerla lo stesso
  const files = [...e.target.files].filter((f) => !f.type || f.type.startsWith("image/")).slice(0, 20);
  if (e.target.files.length && !files.length) stato("Questo file non è una foto.", true);
  e.target.value = "";
  if (!files.length || occupato) return;
  if (files.length === 1) {
    stato("Preparo la foto…");
    try { const img = await riduci(files[0]); stato(""); scheda(null, img); }
    catch (err) { stato(err.message, true); }
    return;
  }
  // Più foto insieme: ognuna viene riconosciuta e salvata; dopo si può correggere toccandola
  occupato = true; document.getElementById("arm-add-l").classList.add("off"); document.getElementById("arm-cam-l").classList.add("off");
  let fatti = 0, saltati = 0;
  for (let i = 0; i < files.length; i++) {
    stato(`Riconosco e salvo i capi: ${i + 1} di ${files.length}…`);
    try {
      const img = await riduci(files[i]);
      const r = await ai({ azione: "riconosci", image: img.foto });
      if (!r.capo) { saltati++; continue; }
      await rpc("outfit_capo_aggiungi", { p_codice: await serveCodice(), p_tipo: r.tipo, p_nome: r.nome, p_colore: r.colore, p_colore_hex: r.hex || hexDiNome(r.colore) || null,
        p_stagioni: r.stagioni, p_occasioni: r.occasioni, p_foto: img.foto, p_miniatura: img.miniatura });
      fatti++;
    } catch (err) { saltati++; if (/pieno|minuti|Link/.test(err.message)) { stato(err.message, true); break; } }
  }
  occupato = false; document.getElementById("arm-add-l").classList.remove("off"); document.getElementById("arm-cam-l").classList.remove("off");
  capi = (await rpc("outfit_armadio", { p_codice: codice }).catch(() => capi)) || capi; griglia();
  stato(`${fatti === 1 ? "Aggiunto 1 capo" : `Aggiunti ${fatti} capi`}${saltati ? `; ${saltati} foto non riconosciute o non salvate` : ""}. Tocca un capo per correggerne la scheda.`, !fatti);
}

// Scheda di un capo: nuovo (img = foto appena scelta) oppure esistente (c)
function scheda(c, img) {
  const nuovo = !c;
  const v = c ? { ...c } : { tipo: "sopra", nome: "", colore: "", colore_hex: "#8e9096", stagioni: [], occasioni: [] };
  const d = document.createElement("dialog"); d.className = "arm-d";
  const chipSet = (nome, opts, sel) => `<div class="chips" data-set="${nome}">${opts.map(([k, l]) =>
    `<button type="button" class="chip t" data-v="${k}" aria-pressed="${sel.includes(k)}">${l}</button>`).join("")}</div>`;
  d.innerHTML = `<form method="dialog">
    <button type="button" class="arm-x" data-chiudi aria-label="Chiudi">×</button>
    <h2>${nuovo ? "Nuovo capo" : "Il tuo capo"}</h2>
    <img class="arm-anteprima" alt="" src="${jpeg(img ? img.foto : c.miniatura)}">
    <p class="arm-stato" data-stato hidden></p>
    <div class="row"><label class="f" for="d-tipo">Tipo</label><select id="d-tipo">${TIPI.map(([k, l]) => `<option value="${k}"${v.tipo === k ? " selected" : ""}>${l}</option>`).join("")}</select></div>
    <div class="row"><label class="f" for="d-nome">Nome</label><input type="text" id="d-nome" maxlength="60" value="${esc(v.nome)}" placeholder="Es. Camicia in lino a righe" required></div>
    <div class="row"><label class="f" for="d-col">Colore <span class="unit">(qualsiasi: tocca il cerchio per sceglierlo)</span></label>
      <div class="arm-col"><input type="color" id="d-hex" value="${hexOk(v.colore_hex)}" aria-label="Colore esatto"><input type="text" id="d-col" maxlength="30" value="${esc(v.colore)}" placeholder="Es. marrone scuro" list="d-col-l"></div>
      <datalist id="d-col-l">${O.COLORS.map(([n]) => `<option value="${esc(n)}">`).join("")}</datalist></div>
    <div class="row"><span class="f">Stagioni <span class="unit">(nessuna = tutte)</span></span>${chipSet("stagioni", O.SEASONS, v.stagioni)}</div>
    <div class="row"><span class="f">Occasioni <span class="unit">(nessuna = tutte)</span></span>${chipSet("occasioni", O.OCCS, v.occasioni)}</div>
    <div class="acts">
      <button type="submit" class="b" data-salva>${nuovo ? "Salva nell'armadio" : "Salva le modifiche"}</button>
      ${nuovo ? "" : `<button type="button" class="b ghost" data-parti>Abbina a partire da questo</button><button type="button" class="b del" data-elimina>Elimina</button>`}
    </div></form>`;
  document.body.appendChild(d);
  const $ = (s) => d.querySelector(s), st = (t, err) => { const p = $("[data-stato]"); p.hidden = !t; p.textContent = t || ""; p.classList.toggle("err", !!err); };
  d.addEventListener("close", () => d.remove());
  $("[data-chiudi]").addEventListener("click", () => d.close());
  d.querySelectorAll("[data-set]").forEach((g) => g.addEventListener("click", (e) => {
    const b = e.target.closest("[data-v]"); if (b) b.setAttribute("aria-pressed", b.getAttribute("aria-pressed") !== "true");
  }));
  const leggiSet = (n) => [...d.querySelectorAll(`[data-set="${n}"] [aria-pressed="true"]`)].map((b) => b.dataset.v);
  const imposta = (r) => {
    $("#d-tipo").value = r.tipo; $("#d-nome").value = r.nome; $("#d-col").value = r.colore;
    const h = /^#[0-9a-f]{6}$/i.test(r.hex || "") ? r.hex : hexDiNome(r.colore); if (h) $("#d-hex").value = h;
    ["stagioni", "occasioni"].forEach((n) => d.querySelectorAll(`[data-set="${n}"] [data-v]`).forEach((b) => b.setAttribute("aria-pressed", r[n].includes(b.dataset.v))));
  };
  // scrivendo un colore della tavolozza il cerchio prende quel colore
  $("#d-col").addEventListener("input", () => { const h = hexDiNome($("#d-col").value); if (h) $("#d-hex").value = h; });
  d.showModal();

  // Foto grande del capo già salvato
  if (!nuovo) rpc("outfit_capo_foto", { p_codice: codice, p_id: c.id }).then((f) => { if (jpeg(f)) $(".arm-anteprima").src = f; }).catch(() => {});
  // Riconoscimento automatico del capo nuovo
  if (nuovo) {
    st("L'AI sta riconoscendo il capo…"); $("[data-salva]").disabled = true;
    ai({ azione: "riconosci", image: img.foto })
      .then((r) => { if (!r.capo) st("Non vedo un capo d'abbigliamento in questa foto. Puoi compilare tu la scheda, o scegliere un'altra foto.", true); else { imposta(r); st("Controlla la scheda e correggi se serve."); } })
      .catch((err) => st(`${err.message} Compila tu la scheda.`, true))
      .finally(() => { $("[data-salva]").disabled = false; });
  }

  $("form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const nome = $("#d-nome").value.trim().replace(/\s+/g, " ");
    if (nome.length < 2) { st("Scrivi il nome del capo (almeno 2 lettere).", true); $("#d-nome").focus(); return; }
    const hex = hexOk($("#d-hex").value);
    const colore = $("#d-col").value.trim().replace(/\s+/g, " ").slice(0, 30) || vicino(hex) || "Colore";
    const dati = { p_codice: codice, p_tipo: $("#d-tipo").value, p_nome: nome, p_colore: colore, p_colore_hex: hex,
      p_stagioni: leggiSet("stagioni"), p_occasioni: leggiSet("occasioni") };
    $("[data-salva]").disabled = true; st("Salvo…");
    try {
      if (nuovo) await rpc("outfit_capo_aggiungi", { ...dati, p_codice: await serveCodice(), p_foto: img.foto, p_miniatura: img.miniatura });
      else await rpc("outfit_capo_modifica", { ...dati, p_id: c.id });
      capi = (await rpc("outfit_armadio", { p_codice: codice })) || capi; griglia(); d.close();
      stato(nuovo ? `«${nome}» aggiunto al tuo armadio.` : "Modifiche salvate.");
    } catch (err) { st(err.message, true); $("[data-salva]").disabled = false; }
  });
  $("[data-parti]")?.addEventListener("click", () => { d.close(); selezione(false); fissi = [c.id]; giro = 0; ultimo = null; abbina(); });
  $("[data-elimina]")?.addEventListener("click", async () => {
    if (!confirm(`Eliminare «${c.nome}» dal tuo armadio?`)) return;
    try {
      await rpc("outfit_capo_elimina", { p_codice: codice, p_id: c.id });
      capi = capi.filter((x) => x.id !== c.id); fissi = fissi.filter((x) => x !== c.id); griglia(); d.close(); stato(`«${c.nome}» eliminato.`);
      if (ultimo?.ids.includes(c.id)) document.getElementById("arm-res").innerHTML = "";
    } catch (err) { st(err.message, true); }
  });
}

// ---------- Abbinamento ----------
// Riserva senza AI: sceglie per tipo, preferendo stagione, occasione e colori preferiti
function abbinaLocale() {
  const s = O.st, adatto = (c) => (!c.stagioni.length || c.stagioni.includes(s.season)) && (!c.occasioni.length || c.occasioni.includes(s.occ));
  const scegli = (t, k) => {
    let a = capi.filter((c) => c.tipo === t); if (!a.length) return null;
    const b = a.filter(adatto); if (b.length) a = b;
    const f = a.filter((c) => s.fav.includes(c.colore) || s.fav.includes(vicino(c.colore_hex))); if (f.length && (giro + k) % 2 === 0) a = f;
    return a[(giro + k) % a.length];
  };
  // I capi scelti dalla persona restano; si completano solo i tipi che mancano
  const ids = fissi.filter((id) => capi.some((c) => c.id === id));
  const ha = (t) => ids.some((id) => capi.find((c) => c.id === id)?.tipo === t);
  if (!ha("abito") && !ha("sopra") && !ha("sotto")) {
    const abito = scegli("abito", 0), sopra = scegli("sopra", 1), sotto = scegli("sotto", 2);
    if (abito && (!sopra || !sotto || giro % 3 === 2)) ids.push(abito.id);
    else { if (sopra) ids.push(sopra.id); if (sotto) ids.push(sotto.id); }
  } else if (!ha("abito")) {
    if (!ha("sopra")) { const x = scegli("sopra", 1); if (x) ids.push(x.id); }
    if (!ha("sotto")) { const x = scegli("sotto", 2); if (x) ids.push(x.id); }
  }
  if (s.season !== "estate" && !ha("capospalla")) { const cs = scegli("capospalla", 3); if (cs) ids.push(cs.id); }
  if (!ha("scarpe")) { const sc = scegli("scarpe", 4); if (sc) ids.push(sc.id); }
  if (!ha("accessorio")) { const ac = scegli("accessorio", 5); if (ac) ids.push(ac.id); }
  return { ids, perche: fissi.length ? "Ho completato i capi che hai scelto con quelli più adatti a stagione e occasione, privilegiando i tuoi colori preferiti."
    : "Ho scelto i capi più adatti a stagione e occasione, privilegiando i tuoi colori preferiti.", manca: "", locale: true };
}

async function abbina() {
  const res = document.getElementById("arm-res");
  if (capi.length < 2) { stato("Aggiungi almeno due capi (per esempio una maglia e un pantalone) per avere un abbinamento.", true); return; }
  fissi = fissi.filter((id) => capi.some((c) => c.id === id));
  if (fissi.length && fissi.length >= capi.length) { stato("Hai scelto tutti i capi dell'armadio: aggiungine altri, o scegline meno, così l'AI ha qualcosa da abbinare.", true); return; }
  const s = O.st, sn = O.SEASONS.find((x) => x[0] === s.season)[1], on = O.OCCS.find((x) => x[0] === s.occ)[1];
  const btn = document.getElementById("arm-abb"); btn.disabled = true;
  res.innerHTML = `<div class="arm-res"><p class="arm-stato">Sto scegliendo tra i tuoi capi un look per ${esc(on.toLowerCase())}, ${esc(sn.toLowerCase())}…</p></div>`;
  let r;
  try {
    r = await ai({ azione: "abbina", season: s.season, occ: s.occ, gen: s.gen, colori: s.fav, evita: ultimo ? ultimo.ids : [], fissi,
      capi: capi.map(({ id, tipo, nome, colore, stagioni, occasioni }) => ({ id, tipo, nome, colore, stagioni, occasioni })) });
  } catch (err) { r = abbinaLocale(); r.avviso = err.message; }
  btn.disabled = false;
  r.ids = [...new Set(fissi.concat(Array.isArray(r.ids) ? r.ids : []))]; // i capi scelti ci sono sempre
  const scelti = r.ids.map((id) => capi.find((c) => c.id === id)).filter(Boolean)
    .sort((a, b) => ORDINE.indexOf(a.tipo) - ORDINE.indexOf(b.tipo));
  if (!scelti.length) { res.innerHTML = ""; stato("Non sono riuscito a comporre un abbinamento: aggiungi qualche capo in più.", true); return; }
  ultimo = { ids: scelti.map((c) => c.id), scelti, s: { ...s } }; giro++;
  res.innerHTML = `<div class="arm-res">
    <h3>Dal tuo armadio: ${esc(on.toLowerCase())}, ${esc(sn.toLowerCase())}</h3>
    ${fissi.length ? `<p class="hint">Partendo da: ${esc(fissi.map((id) => capi.find((c) => c.id === id)?.nome).filter(Boolean).join(", "))} · <button type="button" class="link-b" data-cambia>cambia</button></p>` : ""}
    <p class="hint">Stagione, occasione e colori sono quelli scelti nel modulo in alto: cambiali lì per un altro tipo di look.</p>
    <div class="arm-scelti">${scelti.map((c) => `<figure${fissi.includes(c.id) ? ` class="fisso" title="Scelto da te"` : ""}><img src="${jpeg(c.miniatura)}" alt=""><figcaption><b>${esc(NOME_TIPO[c.tipo])}</b>${esc(c.nome)}<small style="display:flex;align-items:center;gap:5px;color:var(--soft)"><i style="background:${hexOk(c.colore_hex)}"></i>${esc(c.colore)}</small></figcaption></figure>`).join("")}</div>
    ${r.perche ? `<p>${esc(r.perche)}</p>` : ""}
    ${r.manca ? `<p class="hint">💡 ${esc(r.manca)}</p>` : ""}
    ${r.locale ? `<p class="hint">Abbinamento automatico semplice (${esc(r.avviso || "AI non disponibile")}).</p>` : ""}
    <div class="acts">
      <button type="button" class="b" data-altro>Un'altra proposta</button>
      <button type="button" class="b ghost" data-foto>✨ Crea la foto con l'AI</button>
      <button type="button" class="b ghost" data-copia>Copia</button>
    </div>
    <div data-ai-foto></div></div>`;
  const q = (sel) => res.querySelector(sel);
  q("[data-altro]").addEventListener("click", abbina);
  q("[data-cambia]")?.addEventListener("click", () => selezione(true));
  q("[data-copia]").addEventListener("click", async (e) => {
    const t = `Dal mio armadio — ${on}, ${sn.toLowerCase()}\n` + scelti.map((c) => `${NOME_TIPO[c.tipo]}: ${c.nome} (${c.colore.toLowerCase()})`).join("\n");
    try { await navigator.clipboard.writeText(t); e.target.textContent = "Copiato!"; } catch { e.target.textContent = "Copia non riuscita"; }
    setTimeout(() => (e.target.textContent = "Copia"), 1800);
  });
  q("[data-foto]").addEventListener("click", () => fotoOutfit(scelti, q("[data-ai-foto]"), q("[data-foto]")));
  res.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

// Foto dell'outfit creata dall'AI con i capi del proprio armadio (usa la funzione già esistente /api/outfit-image)
async function fotoOutfit(scelti, dove, btn) {
  const s = O.st, p = O.last || {};
  if (!O.aiRestanti()) { dove.innerHTML = `<p class="arm-stato err">Hai usato le ${O.AI_MAX} foto con l'AI di oggi: domani potrai crearne altre ${O.AI_MAX}.</p>`; return; }
  btn.disabled = true; dove.innerHTML = `<p class="arm-stato">Sto creando la foto dell'outfit… (circa 20 secondi)</p>`;
  try {
    const img = await O.chiediFoto({ gen: s.gen, season: s.season, occ: s.occ, hair: s.hair, eyes: s.eyes, age: p.age || s.age, build: p.build || "mid",
      pieces: scelti.slice(0, 5).map((c) => ({ kind: NOME_TIPO[c.tipo], name: c.nome, color: c.colore })) });
    const ok = /^data:image\/(jpeg|png);base64,|^https:\/\//.test(img), r = O.aiRestanti();
    dove.innerHTML = ok ? `<img class="arm-foto-ai" alt="Foto creata con l'intelligenza artificiale con l'outfit del tuo armadio"><p class="credit">Immagine creata con l'intelligenza artificiale: i capi sono simili ai tuoi, non identici. ${r ? `Ti ${r === 1 ? "resta 1 foto" : `restano ${r} foto`} oggi.` : "Per oggi le foto sono finite."}</p>` : "";
    if (ok) dove.querySelector("img").src = img;
  } catch (err) { dove.innerHTML = `<p class="arm-stato err">Non sono riuscito a creare la foto: ${esc(err.message)}</p>`; }
  btn.disabled = false;
}

carica();
})();
