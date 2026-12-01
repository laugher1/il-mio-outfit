package app.iltuooutfit;

import android.annotation.SuppressLint;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;

import androidx.activity.ComponentActivity;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import androidx.core.graphics.Insets;
import androidx.core.splashscreen.SplashScreen;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout;

import java.io.File;
import java.io.IOException;

/**
 * Il tuo outfit: il sito il-tuo-outfit-73.netlify.app mostrato dentro l'app (WebView).
 * - i link del sito restano nell'app, quelli verso altri siti e negozi si aprono nel browser
 * - tasto indietro: torna alla pagina precedente, poi chiude l'app
 * - senza connessione: schermata con il pulsante "Riprova"
 * - trascina in basso dall'inizio della pagina per aggiornare
 * - "Fotografa un capo" apre la Fotocamera, "Dalla galleria" e "Carica la tua foto" aprono la galleria
 */
public class MainActivity extends ComponentActivity {

    private static final String HOST = "il-tuo-outfit-73.netlify.app";
    private static final String INDIRIZZO_INIZIALE = "https://" + HOST + "/?origine=app";

    private WebView web;
    private SwipeRefreshLayout trascina;
    private View senzaRete;

    private boolean primaPaginaCaricata = false;
    private boolean erroreSullaPagina = false;

    // Richiesta di foto del sito in attesa (va sempre chiamata, anche con null, altrimenti il pulsante si blocca)
    private ValueCallback<Uri[]> fotoInAttesa;
    private Uri fotoScattata;

    private final ActivityResultLauncher<Uri> scattaFoto =
            registerForActivityResult(new ActivityResultContracts.TakePicture(),
                    ok -> consegnaFoto(ok && fotoScattata != null ? new Uri[]{fotoScattata} : null));

    private final ActivityResultLauncher<String> unaFoto =
            registerForActivityResult(new ActivityResultContracts.GetContent(),
                    u -> consegnaFoto(u != null ? new Uri[]{u} : null));

    private final ActivityResultLauncher<String> piuFoto =
            registerForActivityResult(new ActivityResultContracts.GetMultipleContents(),
                    l -> consegnaFoto(l != null && !l.isEmpty() ? l.toArray(new Uri[0]) : null));

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle stato) {
        SplashScreen avvio = SplashScreen.installSplashScreen(this);
        super.onCreate(stato);
        // La schermata iniziale resta finché la prima pagina non è pronta (al massimo 4 secondi)
        long inizio = System.currentTimeMillis();
        avvio.setKeepOnScreenCondition(() -> !primaPaginaCaricata && System.currentTimeMillis() - inizio < 4000);

        setContentView(R.layout.activity_main);
        sistemaBordi();

        web = findViewById(R.id.web);
        trascina = findViewById(R.id.trascina);
        senzaRete = findViewById(R.id.senza_rete);
        Button riprova = findViewById(R.id.riprova);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true); // serve per passare al sito le foto della fotocamera e della galleria
        s.setSupportMultipleWindows(false); // i link con target="_blank" passano da shouldOverrideUrlLoading
        s.setUserAgentString(s.getUserAgentString() + " IlTuoOutfitApp/" + BuildConfig.VERSION_NAME);
        CookieManager.getInstance().setAcceptCookie(true);

        web.setWebViewClient(new Client());
        web.setWebChromeClient(new Chrome());

        trascina.setColorSchemeColors(ContextCompat.getColor(this, R.color.viola));
        trascina.setOnRefreshListener(this::ricarica);
        // Il trascinamento aggiorna solo se la pagina è già in cima
        trascina.setOnChildScrollUpCallback((parent, child) -> web.getScrollY() > 0);

        riprova.setOnClickListener(v -> ricarica());

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (senzaRete.getVisibility() == View.VISIBLE && web.canGoBack()) {
                    mostraErrore(false);
                    web.goBack();
                } else if (web.canGoBack()) {
                    web.goBack();
                } else {
                    setEnabled(false);
                    getOnBackPressedDispatcher().onBackPressed();
                }
            }
        });

        if (stato != null && web.restoreState(stato) != null) {
            primaPaginaCaricata = true;
        } else {
            web.loadUrl(indirizzoDa(getIntent()));
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        Uri u = intent.getData();
        if (u != null && HOST.equals(u.getHost())) web.loadUrl(u.toString());
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
    }

    @Override
    protected void onPause() {
        web.onPause();
        CookieManager.getInstance().flush();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            web.stopLoading();
            web.destroy();
        }
        super.onDestroy();
    }

    // ---------- Pagine ----------

    private String indirizzoDa(Intent intent) {
        Uri u = intent != null ? intent.getData() : null;
        return u != null && HOST.equals(u.getHost()) ? u.toString() : INDIRIZZO_INIZIALE;
    }

    private void ricarica() {
        erroreSullaPagina = false;
        String attuale = web.getUrl();
        if (attuale == null || attuale.isEmpty() || attuale.startsWith("about:")) {
            web.loadUrl(INDIRIZZO_INIZIALE);
        } else {
            web.reload();
        }
    }

    private void mostraErrore(boolean errore) {
        senzaRete.setVisibility(errore ? View.VISIBLE : View.GONE);
        trascina.setVisibility(errore ? View.GONE : View.VISIBLE);
    }

    private static boolean delSito(Uri u) {
        return u != null && "https".equals(u.getScheme()) && HOST.equals(u.getHost());
    }

    private void apriFuori(Uri u) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, u).addCategory(Intent.CATEGORY_BROWSABLE));
        } catch (ActivityNotFoundException ignorata) {
            // nessuna app in grado di aprire il link
        }
    }

    private class Client extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
            Uri u = req.getUrl();
            if (delSito(u)) return false; // resta nell'app
            apriFuori(u);                  // negozi, altri siti, email, WhatsApp: app esterne
            return true;
        }

        @Override
        public void onPageStarted(WebView view, String url, Bitmap favicon) {
            erroreSullaPagina = false;
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            primaPaginaCaricata = true;
            trascina.setRefreshing(false);
            if (!erroreSullaPagina) mostraErrore(false);
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError err) {
            if (req.isForMainFrame()) {
                erroreSullaPagina = true;
                primaPaginaCaricata = true;
                trascina.setRefreshing(false);
                mostraErrore(true);
            }
        }
    }

    // ---------- Foto (fotocamera e galleria) ----------

    private class Chrome extends WebChromeClient {
        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> risposta, FileChooserParams p) {
            if (fotoInAttesa != null) fotoInAttesa.onReceiveValue(null);
            fotoInAttesa = risposta;

            String tipo = tipoAccettato(p);
            boolean multipla = p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE;

            // capture="environment": si apre direttamente la Fotocamera
            if (p.isCaptureEnabled() && tipo.startsWith("image") && apriFotocamera()) return true;

            try {
                if (multipla) piuFoto.launch(tipo); else unaFoto.launch(tipo);
            } catch (ActivityNotFoundException e) {
                consegnaFoto(null);
            }
            return true;
        }
    }

    private static String tipoAccettato(WebChromeClient.FileChooserParams p) {
        String[] tipi = p.getAcceptTypes();
        if (tipi != null) for (String t : tipi) if (t != null && !t.trim().isEmpty()) return t.trim();
        return "image/*";
    }

    private boolean apriFotocamera() {
        try {
            File cartella = new File(getCacheDir(), "foto");
            if (!cartella.exists() && !cartella.mkdirs()) return false;
            // Toglie le foto rimaste dalle volte precedenti
            File[] vecchie = cartella.listFiles();
            if (vecchie != null) for (File f : vecchie) //noinspection ResultOfMethodCallIgnored
                f.delete();
            File file = File.createTempFile("capo_", ".jpg", cartella);
            fotoScattata = FileProvider.getUriForFile(this, getPackageName() + ".foto", file);
            scattaFoto.launch(fotoScattata);
            return true;
        } catch (IOException | IllegalArgumentException | ActivityNotFoundException e) {
            fotoScattata = null;
            return false; // nessuna fotocamera: si apre la galleria
        }
    }

    private void consegnaFoto(Uri[] foto) {
        if (fotoInAttesa != null) fotoInAttesa.onReceiveValue(foto);
        fotoInAttesa = null;
    }

    // ---------- Bordi dello schermo (Android 15+ disegna sotto le barre di sistema) ----------

    private void sistemaBordi() {
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        WindowInsetsControllerCompat barre = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        barre.setAppearanceLightStatusBars(false);     // icone bianche sulla barra viola
        barre.setAppearanceLightNavigationBars(true);  // icone scure sulla barra chiara in basso
        View radice = findViewById(R.id.radice);
        View contenuto = findViewById(R.id.contenuto);
        ViewCompat.setOnApplyWindowInsetsListener(radice, (v, insets) -> {
            Insets b = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            Insets tastiera = insets.getInsets(WindowInsetsCompat.Type.ime());
            v.setPadding(b.left, b.top, b.right, 0);
            contenuto.setPadding(0, 0, 0, Math.max(b.bottom, tastiera.bottom));
            return WindowInsetsCompat.CONSUMED;
        });
    }
}
