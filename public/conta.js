// Statistiche anonime: conta i clic sui tasti, i colori scelti e i vestiti usati.
// Non registra nulla della persona (niente codice, niente dati del modulo): solo "tasto X +1" del giorno.
// I conteggi vanno nella tabella Supabase outfit_conteggi tramite la funzione outfit_conta.
(() => {
const O = window.OUTFIT;
if (!O) return;
let coda = [], timer = 0;

function invia() {
  clearTimeout(timer); timer = 0;
  if (!coda.length) return;
  const eventi = coda.splice(0, 60);
  fetch(`${O.SB}/rest/v1/rpc/outfit_conta`, {
    method: "POST", keepalive: true,
    headers: { apikey: O.SBK, "Content-Type": "application/json" },
    body: JSON.stringify({ p_eventi: eventi }),
  }).catch(() => {});
  if (coda.length) invia();
}
function conta(t, v) {
  v = String(v || "").replace(/\s+/g, " ").trim().slice(0, 60);
  if (!v) return;
  coda.push({ t, v });
  if (coda.length >= 60) invia(); else if (!timer) timer = setTimeout(invia, 4000);
}
window.OUTFIT_CONTA = conta;
addEventListener("pagehide", invia);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") invia(); });

// Installazioni: una volta per telefono, alla prima apertura dell'app installata (Google Play o schermata Home).
// Aperture: al massimo una al giorno per telefono, per sapere quante persone usano davvero l'app installata.
// Sul telefono resta solo un segno "già contato" e il giorno dell'ultima apertura: nessun codice viene inviato.
(() => {
  const leggi = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const salva = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  const nellApp = /IlTuoOutfitApp/.test(navigator.userAgent);
  const schermataHome = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  const tipo = nellApp ? "App Android (Google Play)" : schermataHome ? "Schermata Home" : "";
  const installata = (t) => {
    if (leggi("outfit-installazione-contata")) return;
    salva("outfit-installazione-contata", "1");
    conta("installazione", t);
  };
  if (tipo) {
    installata(tipo);
    const oggi = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
    if (leggi("outfit-ultima-apertura") !== oggi) {
      salva("outfit-ultima-apertura", oggi);
      conta("apertura", tipo);
    }
  }
  // Aggiunta alla schermata Home dal browser (Chrome lo segnala subito)
  addEventListener("appinstalled", () => { installata("Schermata Home"); invia(); });
})();

const pulisci = (n) => String(n || "").replace(/^[DU]:/, "");
// Nome del capo scritto nella riga dell'outfit (senza "♥ ti piace", colore e negozi)
const nomeRiga = (li) => { const n = li && li.querySelector(".n"); return n ? pulisci(n.firstChild && n.firstChild.textContent) : ""; };
const capiOutfit = () => ((O.last && O.last.rows) || []).forEach((r) => conta("capo", pulisci(r[1])));
const capiArmadio = (res) => res.querySelectorAll(".arm-scelti figcaption").forEach((f) =>
  conta("capo", [...f.childNodes].filter((x) => x.nodeType === 3).map((x) => x.textContent).join(" ")));
const gruppo = (el) => { const id = el && el.getAttribute("aria-labelledby"); const l = id && document.getElementById(id); return l ? l.textContent : ""; };

// Si ascolta prima che i tasti facciano il loro lavoro, così si legge lo stato di prima del clic
document.addEventListener("click", (e) => {
  const t = e.target;
  // il clic su un'etichetta ne genera un secondo sulla casella collegata: si conta una volta sola
  if (t.matches && t.matches("input") && t.closest("label")) return;
  const el = t.closest && t.closest("button, a, label, summary");
  if (!el) return;
  let nome;
  if (el.dataset.c) {
    nome = "Colore";
    if (el.getAttribute("aria-pressed") !== "true") conta("colore", el.dataset.c);
  } else if (el.dataset.l) nome = "Capo che ti piace";
  else if (el.closest("#marchi")) nome = "Marchio preferito";
  else if (el.closest(".shop")) {
    nome = "Negozio: " + el.textContent.trim();
    conta("capo", nomeRiga(el.closest("li")));
  } else if (el.closest(".seg")) nome = gruppo(el.closest(".seg")) || "Scelta";
  else if (el.classList.contains("capo")) nome = document.getElementById("arm-sel")?.hidden === false ? "Armadio: scegli un capo" : "Armadio: apri un capo";
  else {
    if (el.id === "copy" || el.id === "aiB") capiOutfit();
    if ((el.hasAttribute("data-foto") || el.hasAttribute("data-copia")) && el.closest("#arm-res")) capiArmadio(el.closest("#arm-res"));
    nome = (el.getAttribute("aria-label") && !el.textContent.trim() ? el.getAttribute("aria-label") : el.textContent)
      .replace(/\s+·\s*\d+$/, "").replace(/\d+\s*capi?$/, "");
    if (el.closest("#armadio, dialog.arm-d") && !/^Armadio/.test(nome.trim())) nome = "Armadio: " + nome.trim();
  }
  conta("clic", nome);
}, true);
})();
