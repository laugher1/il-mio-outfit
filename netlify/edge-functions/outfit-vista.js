// "Gira": crea con l'AI la stessa persona della foto dell'outfit vista di fianco o di spalle.
// Un giro sono 3 viste (fianco destro, spalle, fianco sinistro) della stessa foto frontale.
// Limite: 2 giri al giorno per persona, separati dalle 10 foto AI (contati in Supabase, tabella outfit_giri).
const json = (o, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json; charset=utf-8" } });

const SEASON = { primavera: "spring", estate: "summer", autunno: "autumn", inverno: "winter" };
const OCC = { casual: "casual everyday", giorno: "smart casual daytime, suitable for the office", lavoro: "smart office", serata: "elegant evening" };
const WHO = { donna: "woman", uomo: "man" };
const HAIR = { castani: "brown", neri: "black", biondi: "blonde", rossi: "red", grigi: "grey" };
const BUILD = { slim: "slim", mid: "average", soft: "plus-size" };
const VISTA = {
  destra: "seen from their right side (full profile, body turned 90 degrees to the left of the viewer)",
  spalle: "seen from behind (back view, body turned 180 degrees, face not visible)",
  sinistra: "seen from their left side (full profile, body turned 90 degrees to the right of the viewer)",
};
const SB = "https://gzmzjymumzqufdnsicrx.supabase.co", SBK = "sb_publishable_pHhc4BJIUL9_4RG38sMDMw_Rp6AJ8bP";
async function impronta(ip) {
  const sale = Netlify.env.get("OUTFIT_SALE") || "il-tuo-outfit";
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(sale + "|" + ip));
  return [...new Uint8Array(h)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
async function giro(chiave, id, prendi) {
  const r = await fetch(`${SB}/rest/v1/rpc/outfit_giro_usa`, {
    method: "POST", headers: { apikey: SBK, "Content-Type": "application/json" },
    body: JSON.stringify({ p_chiave: chiave, p_giro: id, p_usa: prendi }),
  });
  if (!r.ok) throw new Error("conteggio non disponibile");
  return Number(await r.json());
}
const clean = (t) => String(t ?? "").normalize("NFC").replace(/[^\p{L}\p{N} ,'-]/gu, "").slice(0, 60).trim();

export default async (req, context) => {
  if (req.method !== "POST") return json({ error: "Metodo non consentito." }, 405);
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== new URL(req.url).host) return json({ error: "Origine non consentita." }, 403);

  const key = Netlify.env.get("OPENAI_API_KEY");
  if (!key) return json({ error: "Servizio immagini non attivo su questo sito." }, 500);
  const base = (Netlify.env.get("OPENAI_BASE_URL") || "https://api.openai.com/v1").replace(/\/$/, "");

  let b;
  try { b = await req.json(); } catch { return json({ error: "Richiesta non valida." }, 400); }
  if (!SEASON[b.season] || !OCC[b.occ] || !VISTA[b.vista]) return json({ error: "Dati non validi." }, 400);
  const id = String(b.giro || "");
  if (!/^[a-z0-9]{8,40}$/.test(id)) return json({ error: "Dati non validi." }, 400);
  const age = Math.round(Math.min(95, Math.max(5, Number(b.age) || 35)));
  if (age < 18) return json({ error: "Per i minorenni la foto mostra solo i capi: non si può girare." }, 400);
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(b.image || ""));
  if (!m || m[2].length > 4_000_000) return json({ error: "Foto di partenza non valida." }, 400);
  const pieces = (Array.isArray(b.pieces) ? b.pieces : []).slice(0, 5)
    .map((p) => `${clean(p.name)} (${clean(p.color)})`).filter((x) => x.length > 4);
  if (!pieces.length) return json({ error: "Outfit vuoto." }, 400);

  const list = pieces.join("; ");
  const look = `${SEASON[b.season]} ${OCC[b.occ]} look`;
  const editPrompt = `Show exactly the same person from this photo, ${VISTA[b.vista]}. Keep the same face, hair, body shape, the same clothes with identical colours and details, the same plain light studio background and lighting. Full body visible from head to shoes, standing naturally. Outfit: ${list} (garment names in Italian, colours in brackets). Photorealistic, no text, no logos.`;
  const genPrompt = `Photorealistic full-body fashion catalog photo of a ${age}-year-old ${WHO[b.gen] || "person"} with a ${BUILD[b.build] || "average"} build${HAIR[b.hair] ? ` and ${HAIR[b.hair]} hair` : ""}, ${VISTA[b.vista]}, wearing exactly this outfit: ${list}. Garment names are in Italian, colours in brackets. ${look}. Whole outfit visible from head to shoes, plain light studio background, soft natural light, tasteful, no text, no logos.`;

  // Prima di spendere si prenota la vista: il primo scatto di un giro nuovo consuma uno dei 2 giri di oggi
  const chiave = await impronta(context?.ip || req.headers.get("x-nf-client-connection-ip") || "sconosciuto");
  let giri;
  try { giri = await giro(chiave, id, true); } catch { return json({ error: "Servizio momentaneamente non disponibile, riprova tra poco." }, 503); }
  if (giri === -1) return json({ error: "Hai già fatto i 2 giri di oggi. Domani potrai farne altri 2.", giri: 0, finiti: true }, 429);
  if (giri === -2) return json({ error: "Questo giro è già completo." }, 409);

  const model = Netlify.env.get("OPENAI_IMAGE_MODEL") || "gpt-image-2";
  const size = Netlify.env.get("OPENAI_IMAGE_SIZE") || "1024x1536";
  const quality = Netlify.env.get("OPENAI_IMAGE_QUALITY") || "low";
  const auth = { Authorization: `Bearer ${key}` };

  // 1) modifica della foto frontale (più fedele); 2) se il servizio non la accetta, foto nuova dal testo
  const modifica = () => {
    const bin = Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0));
    const f = new FormData();
    f.append("model", model); f.append("prompt", editPrompt); f.append("n", "1");
    f.append("size", size); f.append("quality", quality);
    f.append("output_format", "jpeg"); f.append("output_compression", "80");
    f.append("image[]", new Blob([bin], { type: `image/${m[1]}` }), `fronte.${m[1] === "jpeg" ? "jpg" : m[1]}`);
    return fetch(`${base}/images/edits`, { method: "POST", headers: auth, body: f });
  };
  const nuova = (extra) => fetch(`${base}/images/generations`, {
    method: "POST", headers: { ...auth, "Content-Type": "application/json" },
    body: JSON.stringify({ model, prompt: genPrompt, n: 1, ...extra }),
  });

  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(ctrl) {
      const beat = setInterval(() => ctrl.enqueue(enc.encode(" ")), 5000);
      let out;
      try {
        let jpeg = true, r = await modifica();
        if (!r.ok && r.status !== 429) {
          r = await nuova({ size, quality, output_format: "jpeg", output_compression: 80 });
          if (r.status === 400) { jpeg = false; r = await nuova({}); }
        }
        const d = await r.json().catch(() => ({}));
        const it = d?.data?.[0];
        const image = it?.b64_json ? `data:image/${jpeg ? "jpeg" : "png"};base64,${it.b64_json}` : it?.url;
        out = r.ok && image ? { image, giri } : { error: d?.error?.message || "Il servizio di immagini ha risposto con un errore." };
      } catch {
        out = { error: "Servizio di immagini non raggiungibile." };
      }
      // Vista non riuscita: non conta (e se era la prima del giro, il giro torna disponibile)
      if (!out.image) { try { out.giri = await giro(chiave, id, false); } catch {} }
      clearInterval(beat);
      ctrl.enqueue(enc.encode(JSON.stringify(out)));
      ctrl.close();
    },
  });
  return new Response(stream, { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
};

export const config = { path: "/api/outfit-vista" };
