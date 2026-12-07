# Il tuo outfit

App web che suggerisce l'outfit in base a età, altezza, peso, sesso, stagione e colori preferiti, e crea con l'AI una foto dell'outfit proposto.

Sito: https://il-tuo-outfit-73.netlify.app

## Struttura

- `public/` – la pagina (`index.html`), la pagina degli altri negozi (`negozi.html`), il service worker, il manifest e le icone
- `netlify/edge-functions/outfit-image.js` – la funzione sul server che chiede l'immagine a OpenAI (indirizzo `/api/outfit-image`)
- `netlify.toml` – dice a Netlify dove sono la pagina e la funzione

## Il mio armadio

Tutti trovano in fondo all'app la sezione «Il mio armadio» (`public/armadio.js`), senza registrazione:

- chi ha il link personale (`?u=CODICE`) usa quel codice; gli altri ricevono un codice anonimo (32 caratteri, funzione `outfit_nuovo_armadio`) quando salvano il primo capo, conservato sul telefono (`localStorage`, chiave `outfit-armadio`). Chi cancella i dati del browser o cambia telefono non ritrova l'armadio
- «📷 Fotografa un capo» apre direttamente la fotocamera; «+ Dalla galleria» permette di sceglierne più di uno
- fotografa un capo (o ne sceglie più di uno dalla galleria); la foto viene ridotta sul telefono (640 px + miniatura 220 px)
- la funzione `netlify/edge-functions/armadio-ai.js` (indirizzo `/api/armadio-ai`) chiede all'AI tipo, nome, colore, stagioni e occasioni; la persona può correggere
- i capi sono salvati nel database Supabase (tabella `outfit_capi`), raggiungibile solo tramite le funzioni `outfit_armadio`, `outfit_capo_foto`, `outfit_capo_aggiungi`, `outfit_capo_modifica`, `outfit_capo_elimina`, che controllano il codice personale. Massimo 150 capi a persona
- «Parti dai capi che scelgo io» (o «Abbina a partire da questo» nella scheda di un capo): la persona sceglie uno o più capi, l'AI completa l'outfit con il resto dell'armadio; i capi scelti restano sempre nel risultato
- «Suggerisci un abbinamento» fa scegliere all'AI un outfit tra i capi dell'armadio, usando stagione, occasione, sesso e colori del modulo; se l'AI non risponde l'app sceglie da sola con regole semplici. Dal risultato si può creare la foto con `/api/outfit-image`

Facoltativa: `OPENAI_VISION_MODEL` (predefinito `gpt-4.1-mini`) per il riconoscimento e l'abbinamento.
I nuovi link personali hanno 12 caratteri (quelli già dati da 6 restano validi).

## Negozi

Sotto ogni capo ci sono i pulsanti di ricerca su Amazon, H&M, Zalando, SHEIN e ASOS (Temu e Privé by Zalando tolti perché chiedono il login) (elenco `SHOPS` in `index.html`). Gli altri marchi sono in `negozi.html` (elenco `NEGOZI`). Nel modulo c'è la zona "I tuoi marchi preferiti": ogni persona sceglie fino a 5 marchi (dai suggerimenti dell'elenco `BRANDS` o scrivendone uno qualsiasi), può toglierli con × e cambiarli quando vuole; restano salvati sul suo telefono e compaiono per primi sotto ogni capo. Per ora i link non hanno codici di affiliazione: il campo `aff` di ogni negozio è vuoto.

## Limite foto AI

Ogni persona può creare al massimo **10 foto con l'AI al giorno** (dal look del modulo e dall'armadio insieme). La foto non parte più da sola: si crea con il pulsante «✨ Crea la foto con l'AI», che mostra quante ne restano.
Il conto lo tiene il server: `outfit-image.js` prenota una foto con la funzione Supabase `outfit_ai_usa` (tabella `outfit_ai_uso`, chiave = impronta SHA-256 dell'indirizzo di rete, giorno di Roma) e la restituisce se la creazione non riesce. Riconoscere i capi e abbinarli (`armadio-ai.js`) non conta. Facoltativa: `OUTFIT_SALE` per l'impronta.

In cima alla pagina c'è la guida «Come si usa» (aperta alla prima visita).

## Chiave per le immagini

La chiave non è nel codice. La funzione legge da Netlify la variabile `OPENAI_API_KEY`, che viene impostata in automatico da Netlify AI Gateway oppure a mano in Project configuration → Environment variables.

Facoltative: `OPENAI_IMAGE_MODEL` (predefinito `gpt-image-2`), `OPENAI_IMAGE_SIZE` (`1024x1536`), `OPENAI_IMAGE_QUALITY` (`low`).

## Pubblicare

Dalla cartella del progetto:

    netlify deploy --prod

## Statistiche anonime

`public/conta.js` conta in forma anonima i clic su ogni tasto, i colori scelti e i vestiti usati (quelli di un outfit copiato, trasformato in foto AI o cercato in un negozio, anche dall'armadio). Non registra nulla della persona: ogni 4 secondi manda a Supabase (funzione `outfit_conta`) solo "tipo, valore", che finiscono sommati per giorno nella tabella `outfit_conteggi`. La tabella non è leggibile dal sito: si consulta dal pannello statistiche.

Conta anche le **installazioni** (tipo `installazione`, una volta per telefono alla prima apertura dell'app installata: «App Android (Google Play)» o «Schermata Home») e le **aperture** dell'app installata (tipo `apertura`, al massimo una al giorno per telefono). Sul telefono restano solo le chiavi `outfit-installazione-contata` e `outfit-ultima-apertura`; non viene inviato nessun codice.

## App Android

La cartella `android/` contiene l'app per Google Play (il sito dentro l'app, con fotocamera per «Il mio armadio»). Istruzioni in `android/LEGGIMI.md`; il file .aab si crea da *Actions* > "Compila app Android".
