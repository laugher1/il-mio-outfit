// Crea con l'intelligenza artificiale (OpenAI) la foto dell'outfit proposto dall'app.
// La chiave resta qui sul server: va impostata su Netlify come variabile OPENAI_API_KEY.
const json = (o, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json; charset=utf-8" } });

const SEASON = { primavera: "spring", estate: "summer", autunno: "autumn", inverno: "winter" };
const OCC = { casual: "casual everyday", giorno: "smart casual daytime, suitable for the office", lavoro: "smart office", serata: "elegant evening" };
const WHO = { donna: "woman", uomo: "man" };
const HAIR = { castani: "brown", neri: "black", biondi: "blonde", rossi: "red", grigi: "grey" };
const EYES = { castani: "brown", neri: "dark brown", nocciola: "hazel", verdi: "green", azzurri: "blue", grigi: "grey" };
const BUILD = { slim: "slim", mid: "average", soft: "plus-size" };
// Limite: 10 foto AI al giorno per persona (contate sul server, nel database Supabase, per indirizzo di rete)
const LIMITE = 10;
const SB = "https://gzmzjymumzqufdnsicrx.supabase.co", SBK = "sb_publishable_pHhc4BJIUL9_4RG38sMDMw_Rp6AJ8bP";
async function impronta(ip) {
  const sale = Netlify.env.get("OUTFIT_SALE") || "il-tuo-outfit";
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(sale + "|" + ip));
  return [...new Uint8Array(h)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
async function usa(chiave, prendi) {
  const r = await fetch(`${SB}/rest/v1/rpc/outfit_ai_usa`, {
    method: "POST", headers: { apikey: SBK, "Content-Type": "application/json" },
    body: JSON.stringify({ p_chiave: chiave, p_usa: prendi }),
  });
  if (!r.ok) throw new Error("conteggio non disponibile");
  return Number(await r.json());
}
const clean = (t) => String(t ?? "").normalize("NFC").replace(/[^\p{L}\p{N} ,'-]/gu, "").slice(0, 60).trim();

export default async (req, context) => {
  if (req.method !== "POST") return json({ error: "Metodo non consentito." }, 405);
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== new URL(req.url).host) return json({ error: "Origine non consentita." }, 403);

  // Su Netlify, AI Gateway inserisce da solo OPENAI_API_KEY e OPENAI_BASE_URL: non serve una chiave propria.
  const key = Netlify.env.get("OPENAI_API_KEY");
  if (!key) return json({ error: "Servizio immagini non attivo su questo sito." }, 500);
  const base = (Netlify.env.get("OPENAI_BASE_URL") || "https://api.openai.com/v1").replace(/\/$/, "");

  let b;
  try { b = await req.json(); } catch { return json({ error: "Richiesta non valida." }, 400); }
  if (!SEASON[b.season] || !OCC[b.occ]) return json({ error: "Dati non validi." }, 400);
  const pieces = (Array.isArray(b.pieces) ? b.pieces : []).slice(0, 5)
    .map((p) => `${clean(p.name)} (${clean(p.color)})`).filter((x) => x.length > 4);
  if (!pieces.length) return json({ error: "Outfit vuoto." }, 400);

  const age = Math.round(Math.min(95, Math.max(5, Number(b.age) || 35)));
  const list = pieces.join("; ");
  const look = `${SEASON[b.season]} ${OCC[b.occ]} look`;
  // Per i minorenni nessuna persona: solo i capi disposti in piano.
  const prompt = age < 18
    ? `Photorealistic flat lay photo of a ${look}, the clothes neatly laid out on a light neutral background, no people: ${list}. Garment names are in Italian, colours in brackets. Soft natural light, no text, no logos.`
    : `Photorealistic full-body fashion catalog photo of a ${age}-year-old ${WHO[b.gen] || "person"} with a ${BUILD[b.build] || "average"} build${HAIR[b.hair] ? `, ${HAIR[b.hair]} hair` : ""}${EYES[b.eyes] ? ` and ${EYES[b.eyes]} eyes` : ""}, standing naturally, wearing exactly this outfit: ${list}. Garment names are in Italian, colours in brackets. ${look}. Whole outfit visible from head to shoes, plain light studio background, soft natural light, tasteful, no text, no logos.`;

  // Prima di spendere: si prenota una delle 10 foto di oggi (se il conteggio non risponde, la foto non si crea)
  const chiave = await impronta(context?.ip || req.headers.get("x-nf-client-connection-ip") || "sconosciuto");
  let restanti;
  try { restanti = await usa(chiave, true); } catch { return json({ error: "Servizio momentaneamente non disponibile, riprova tra poco." }, 503); }
  if (restanti < 0) return json({ error: `Hai già creato le ${LIMITE} foto con l'AI di oggi. Domani potrai crearne altre ${LIMITE}; intanto il manichino mostra il look.`, restanti: 0, finite: true }, 429);

  const model = Netlify.env.get("OPENAI_IMAGE_MODEL") || "gpt-image-2";
  const full = { model, prompt, n: 1, size: Netlify.env.get("OPENAI_IMAGE_SIZE") || "1024x1536",
    quality: Netlify.env.get("OPENAI_IMAGE_QUALITY") || "low", output_format: "jpeg", output_compression: 80 };
  const call = (body) => fetch(`${base}/images/generations`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  // La creazione dell'immagine può superare i 40 secondi entro cui va iniziata la risposta:
  // si risponde subito e si mandano spazi (JSON valido) finché l'immagine è pronta.
  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(ctrl) {
      const beat = setInterval(() => ctrl.enqueue(enc.encode(" ")), 5000);
      let out;
      try {
        let jpeg = true, r = await call(full);
        if (r.status === 400) { jpeg = false; r = await call({ model, prompt, n: 1 }); } // modello senza le opzioni extra
        const d = await r.json().catch(() => ({}));
        const it = d?.data?.[0];
        const image = it?.b64_json ? `data:image/${jpeg ? "jpeg" : "png"};base64,${it.b64_json}` : it?.url;
        out = r.ok && image ? { image, restanti } : { error: d?.error?.message || "Il servizio di immagini ha risposto con un errore." };
      } catch {
        out = { error: "Servizio di immagini non raggiungibile." };
      }
      // Foto non riuscita: non conta
      if (!out.image) { try { out.restanti = await usa(chiave, false); } catch {} }
      clearInterval(beat);
      ctrl.enqueue(enc.encode(JSON.stringify(out)));
      ctrl.close();
    },
  });
  return new Response(stream, { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
};

export const config = { path: "/api/outfit-image" };
