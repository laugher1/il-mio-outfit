// Armadio personale: l'intelligenza artificiale (OpenAI, tramite Netlify AI Gateway)
// 1) "riconosci": guarda la foto di un capo e ne compila la scheda (tipo, nome, colore, stagioni, occasioni)
// 2) "abbina": sceglie tra i capi dell'armadio un outfit completo e spiega in breve perché funziona
// La chiave resta qui sul server (variabile OPENAI_API_KEY, impostata da Netlify AI Gateway).
const json = (o, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });

const TIPI = ["sopra", "sotto", "abito", "capospalla", "scarpe", "accessorio"];
const STAGIONI = ["primavera", "estate", "autunno", "inverno"];
const OCCASIONI = ["casual", "giorno", "lavoro", "serata"];
const OCC_IT = { casual: "tempo libero", giorno: "giorno (smart casual)", lavoro: "lavoro in ufficio", serata: "serata elegante" };
// Gli stessi 15 colori dell'app (nomi e codici): l'AI sceglie il più vicino
const COLORI = { "Nero": "#1c1c1e", "Bianco": "#f7f6f2", "Grigio": "#8e9096", "Blu navy": "#1f2f56", "Azzurro": "#8fb8de", "Verde oliva": "#6b7040", "Verde salvia": "#9fb39a", "Bordeaux": "#6d1f2f", "Rosso": "#c8283a", "Rosa cipria": "#e8b9b5", "Giallo senape": "#d4a326", "Terracotta": "#c0603d", "Beige": "#d9c7a7", "Cammello": "#a97c50", "Lavanda": "#b6a4d6" };

const testo = (t, max = 60) => String(t ?? "").normalize("NFC").replace(/[^\p{L}\p{N} ,'()\-]/gu, "").replace(/\s+/g, " ").trim().slice(0, max);
const soloValidi = (a, validi) => [...new Set((Array.isArray(a) ? a : []).filter((x) => validi.includes(x)))];

async function chiediAI(messages, maxTokens) {
  const key = Netlify.env.get("OPENAI_API_KEY");
  if (!key) throw new Error("Servizio AI non attivo su questo sito.");
  const base = (Netlify.env.get("OPENAI_BASE_URL") || "https://api.openai.com/v1").replace(/\/$/, "");
  const model = Netlify.env.get("OPENAI_VISION_MODEL") || "gpt-4.1-mini";
  const r = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model, messages, max_tokens: maxTokens, temperature: 0.4, response_format: { type: "json_object" } }),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d?.error?.message || "Il servizio AI ha risposto con un errore.");
  const txt = d?.choices?.[0]?.message?.content || "";
  try { return JSON.parse(txt); } catch { throw new Error("Risposta dell'AI non leggibile."); }
}

async function riconosci(b) {
  const img = String(b.image || "");
  if (!img.startsWith("data:image/jpeg;base64,") || img.length > 400000) return json({ error: "Foto non valida." }, 400);
  const out = await chiediAI([
    { role: "system", content: "Sei un esperto di moda. Rispondi solo con JSON valido, in italiano." },
    { role: "user", content: [
      { type: "text", text:
        `Guarda la foto e descrivi il capo d'abbigliamento principale (se ce ne sono più di uno, quello più in evidenza). ` +
        `Rispondi con questo JSON: {"capo":true|false, "tipo":uno tra ${JSON.stringify(TIPI)}, ` +
        `"nome":"nome breve in italiano con materiale o dettaglio, max 5 parole, es. Camicia in lino a righe", ` +
        `"colore":il più vicino tra ${JSON.stringify(Object.keys(COLORI))}, ` +
        `"stagioni":sottoinsieme di ${JSON.stringify(STAGIONI)} in cui si indossa, ` +
        `"occasioni":sottoinsieme di ${JSON.stringify(OCCASIONI)} adatte}. ` +
        `Se nella foto non c'è un capo d'abbigliamento, scarpe o accessorio, metti "capo":false. ` +
        `Gli abiti interi (vestiti, tute intere) sono "abito"; giacche, cappotti e giubbotti sono "capospalla"; borse, cinture, sciarpe, cappelli e gioielli sono "accessorio".` },
      { type: "image_url", image_url: { url: img, detail: "low" } },
    ] },
  ], 200);
  if (out.capo === false) return json({ capo: false });
  const colore = COLORI[out.colore] ? out.colore : "Grigio";
  return json({
    capo: true,
    tipo: TIPI.includes(out.tipo) ? out.tipo : "sopra",
    nome: testo(out.nome, 60) || "Capo",
    colore,
    hex: COLORI[colore],
    stagioni: soloValidi(out.stagioni, STAGIONI),
    occasioni: soloValidi(out.occasioni, OCCASIONI),
  });
}

async function abbina(b) {
  if (!STAGIONI.includes(b.season) || !OCCASIONI.includes(b.occ)) return json({ error: "Dati non validi." }, 400);
  const capi = (Array.isArray(b.capi) ? b.capi : []).slice(0, 150)
    .filter((c) => Number.isInteger(c.id) && TIPI.includes(c.tipo))
    .map((c) => ({ id: c.id, tipo: c.tipo, nome: testo(c.nome), colore: testo(c.colore, 40),
      stagioni: soloValidi(c.stagioni, STAGIONI), occasioni: soloValidi(c.occasioni, OCCASIONI) }));
  if (capi.length < 2) return json({ error: "Servono almeno due capi nell'armadio." }, 400);
  const ids = new Set(capi.map((c) => c.id));
  const evita = (Array.isArray(b.evita) ? b.evita : []).filter((x) => ids.has(x)).slice(0, 10);
  // Capi scelti dalla persona: devono esserci per forza, l'AI completa il resto
  const fissi = [...new Set((Array.isArray(b.fissi) ? b.fissi : []).filter((x) => ids.has(x)))].slice(0, 6);
  const colori = (Array.isArray(b.colori) ? b.colori : []).map((x) => testo(x, 30)).filter(Boolean).slice(0, 5);
  const chi = b.gen === "uomo" ? "un uomo" : b.gen === "donna" ? "una donna" : "una persona";

  const out = await chiediAI([
    { role: "system", content: "Sei uno stylist esperto e gentile. Rispondi solo con JSON valido, in italiano." },
    { role: "user", content:
      `Componi un outfit per ${chi}, stagione ${b.season}, occasione ${OCC_IT[b.occ]}, usando SOLO capi di questo armadio (JSON): ${JSON.stringify(capi)}.\n` +
      `Regole: o un "abito" oppure un "sopra" con un "sotto"; aggiungi "scarpe" se ci sono; un "capospalla" se adatto alla stagione; al massimo un "accessorio". ` +
      `Un capo con stagioni o occasioni vuote va bene sempre. Preferisci capi adatti a stagione e occasione; se mancano, scegli i più vicini. ` +
      `Abbina i colori con gusto (massimo tre colori principali, un neutro come base)` + (colori.length ? `; colori preferiti della persona: ${colori.join(", ")}` : "") + `. ` +
      (fissi.length ? `OBBLIGATORIO: l'outfit deve contenere questi capi scelti dalla persona, id ${JSON.stringify(fissi)}, anche se non sono perfetti per stagione o occasione; completa l'outfit con altri capi che stiano bene con loro (non aggiungere un secondo capo dello stesso tipo di un capo scelto, salvo accessori). Nel "perche" spiega come gli altri capi valorizzano quelli scelti. ` : "") +
      (evita.length ? `Proponi un abbinamento diverso dal precedente: cambia almeno ${fissi.length ? "uno dei capi non obbligatori" : "due capi"} rispetto a questi id: ${JSON.stringify(evita.filter((x) => !fissi.includes(x)))}. ` : "") +
      `Rispondi con {"ids":[id dei capi scelti], "perche":"2 frasi brevi e concrete sul perché funziona", "manca":"se nell'armadio manca un capo importante per questa occasione, indicalo in una frase breve, altrimenti stringa vuota"}.` },
  ], 300);

  // I capi scelti dalla persona ci sono sempre, anche se l'AI li avesse dimenticati
  const scelti = [...new Set(fissi.concat((Array.isArray(out.ids) ? out.ids : []).map(Number).filter((x) => ids.has(x))))].slice(0, 8);
  if (!scelti.length) throw new Error("L'AI non ha proposto un abbinamento valido.");
  return json({ ids: scelti, perche: String(out.perche || "").slice(0, 400), manca: String(out.manca || "").slice(0, 200) });
}

export default async (req) => {
  if (req.method !== "POST") return json({ error: "Metodo non consentito." }, 405);
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== new URL(req.url).host) return json({ error: "Origine non consentita." }, 403);
  let b;
  try { b = await req.json(); } catch { return json({ error: "Richiesta non valida." }, 400); }
  try {
    if (b.azione === "riconosci") return await riconosci(b);
    if (b.azione === "abbina") return await abbina(b);
    return json({ error: "Azione sconosciuta." }, 400);
  } catch (e) {
    return json({ error: e?.message || "Errore del servizio AI." }, 502);
  }
};

// Limite contro gli abusi: al massimo 40 richieste al minuto per persona (indirizzo IP)
export const config = {
  path: "/api/armadio-ai",
  rateLimit: { windowLimit: 40, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
