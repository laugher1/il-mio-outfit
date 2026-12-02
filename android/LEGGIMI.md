# Il tuo outfit – app Android (WebView)

Il sito https://il-tuo-outfit-73.netlify.app si apre dentro l'app. È costruita come l'app di Offerte vicine (versione WebView), con in più la fotocamera per «Il mio armadio».

- Pacchetto (applicationId): `com.il_tuo_outfit.app` (dopo il primo caricamento su Google Play non si può più cambiare)
- Versione: versionCode 1, versionName 1.0.0. Ad ogni nuovo caricamento alza versionCode di 1 in `app/build.gradle`.
- Icona e colori del sito (viola #3A1F3D).

## Cosa fa

- Schermata iniziale viola con l'icona.
- «📷 Fotografa un capo» apre la Fotocamera del telefono; «+ Dalla galleria» permette di sceglierne più di uno; «Carica la tua foto» apre la galleria.
- Nessun permesso da chiedere: né fotocamera né posizione.
- I link ai negozi (Amazon, Zalando, SHEIN…) e agli altri siti si aprono nel browser.
- Tasto indietro, schermata «Nessuna connessione» con **Riprova**, trascina in basso per aggiornare.

Nota: l'app ha una memoria separata dal browser. Chi ha già un armadio nel browser del telefono non lo ritrova nell'app, a meno di aprirla con il proprio link personale.

## Firma

Si può usare **la stessa chiave di Offerte vicine** (Google Play lo permette). Così i 4 secrets sono gli stessi.

## Come ottenere il file .aab (GitHub, senza installare niente)

Il progetto è nella cartella `android/` del repository il-mio-outfit; la compilazione è in `.github/workflows/compila-android.yml`.

1. In *Settings > Secrets and variables > Actions* del repository aggiungi gli stessi 4 secrets di Offerte vicine: `CHIAVE_BASE64`, `CHIAVE_PASSWORD`, `CHIAVE_ALIAS`, `CHIAVE_PASSWORD_ALIAS`.
2. Scheda *Actions* > "Compila app Android" > *Run workflow*. Dopo circa 5 minuti scarica `il-tuo-outfit-aab`.

## Pagina privacy

Google Play vuole l'indirizzo dell'informativa privacy: https://il-tuo-outfit-73.netlify.app/privacy.html (file `public/privacy.html`).

## Play Console: nuova app

1. *Crea app*: nome «Il tuo outfit», lingua italiano, **App**, **Gratuita**. Accetta le dichiarazioni.
2. *Contenuti app* (Configura la tua app):
   - Norme sulla privacy: https://il-tuo-outfit-73.netlify.app/privacy.html
   - Accesso alle app: tutte le funzionalità sono disponibili senza restrizioni.
   - Annunci: **No**.
   - Classificazione dei contenuti: questionario (categoria "Tutte le altre app"; nessun contenuto sensibile; gli utenti non interagiscono tra loro; acquisti online: **No**, l'app apre solo i siti dei negozi).
   - Pubblico di destinazione: **18 anni e oltre** (evita gli obblighi delle app per bambini).
   - App di notizie: No. App governative: No. Funzionalità finanziarie: nessuna. Salute: nessuna.
   - **Sicurezza dei dati**:
     - Raccoglie dati: **Sì**. Crittografati in transito: **Sì**. Richiesta di eliminazione: tramite email (vedi privacy).
     - *Foto e video > Foto*: raccolte, non condivise; scopo **Funzionalità dell'app**; facoltative (solo per «Il mio armadio»).
     - *Attività nelle app > Interazioni con l'app*: raccolte, scopo **Analisi**; anonime.
     - *Dispositivo o altri ID*: raccolti (codice anonimo dell'armadio), scopo **Funzionalità dell'app**.
     - OpenAI e Supabase lavorano per conto tuo (fornitori di servizi): per Google questo **non** è "condivisione".
3. *Scheda dello store principale*:
   - Breve descrizione (max 80): `Ti suggerisce l'outfit giusto e abbina i vestiti del tuo armadio con l'AI.`
   - Descrizione completa: vedi sotto.
   - Icona 512×512: `icona-512-play.png` (in questa cartella).
   - Grafica in evidenza 1024×500 e almeno 2 screenshot del telefono (fai le catture dall'app installata o dal sito sul telefono).
   - Categoria: **Lifestyle** (o Moda e bellezza, se presente).

### Descrizione completa (da copiare)

    Il tuo outfit ti suggerisce cosa indossare in base a età, altezza, peso, stagione e colori che preferisci.

    • Ricevi un outfit completo e crea con l'AI la foto di come starebbe.
    • Il mio armadio: fotografa i tuoi vestiti, l'AI li riconosce e li mette in ordine.
    • Scegli un capo e l'app ti propone con cosa abbinarlo, usando solo quello che hai.
    • Cerca ogni capo nei tuoi negozi preferiti con un tocco.

    Senza registrazione: il tuo armadio è legato a un codice anonimo del telefono.

## Test chiuso (obbligatorio per gli account personali)

Come per Offerte vicine: servono almeno **12 tester per 14 giorni** prima di poter chiedere la produzione.

1. *Test > Test chiusi* > *Crea traccia* (o usa "Alpha"). Paesi: Italia (e quelli che vuoi).
2. Tester: aggiungi il gruppo `testers-community@googlegroups.com` e la tua lista.
3. *Crea nuova release*, carica il file .aab (la prima volta accetta **Firma dell'app di Google Play**), note: "Prima versione".
4. *Esamina release* > *Avvia implementazione*. La prima revisione di Google può richiedere alcuni giorni.
5. Quando è approvata, invia l'app su https://www.testerscommunity.com/submit-app con il link
   https://play.google.com/apps/testing/com.il_tuo_outfit.app
6. Dopo 14 giorni con 12 tester attivi: *Dashboard* > *Richiedi accesso alla produzione*.
