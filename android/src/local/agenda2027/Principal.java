package local.agenda2027;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.res.Configuration;
import android.database.Cursor;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.OpenableColumns;
import android.view.View;
import android.view.Window;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputConnection;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.Base64;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Casca mínima: mostra web/ e movimenta bytes já criptografados. */
public final class Principal extends Activity {
    private static final String ORIGEM = "https://agenda.invalid/";
    private static final String CSP = "default-src 'none'; script-src 'self'; style-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
    private static final int EXPORTAR = 1, IMPORTAR = 2;

    private final ExecutorService fila = Executors.newSingleThreadExecutor(); // uma operação de arquivo por vez
    private Armazem armazem;
    private WebView web;
    private boolean paginaPronta;
    private String pedidoAberto; // exportação ou importação esperando o seletor nativo
    private byte[] paraExportar;

    @Override
    protected void onCreate(Bundle estado) {
        super.onCreate(null);
        // Não mostrar o conteúdo na tela de aplicativos recentes.
        if (Build.VERSION.SDK_INT >= 33) setRecentsScreenshotEnabled(false);
        try {
            armazem = new Armazem(new File(getFilesDir(), "agendas"));
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
        web = new Navegador(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setGeolocationEnabled(false);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        web.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
        web.setWebViewClient(new Cliente());
        web.addJavascriptInterface(new Ponte(), "PonteNativa");
        setContentView(web);
        pintar();
        web.loadUrl(ORIGEM + "index.html");
    }

    /** Pede ao teclado para não aprender com o que é digitado. */
    private static final class Navegador extends WebView {
        Navegador(Context c) { super(c); }

        @Override
        public InputConnection onCreateInputConnection(EditorInfo info) {
            InputConnection c = super.onCreateInputConnection(info);
            info.imeOptions |= EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING;
            return c;
        }
    }

    /* Tema */

    private boolean escuro() {
        return (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
    }

    @SuppressWarnings("deprecation") // as alternativas não existem no Android 8
    private void pintar() {
        int cor = Color.parseColor(escuro() ? "#1D2126" : "#FFFFFF");
        Window j = getWindow();
        web.setBackgroundColor(cor);
        j.setStatusBarColor(cor);
        j.setNavigationBarColor(cor);
        int claras = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        j.getDecorView().setSystemUiVisibility(escuro() ? 0 : claras);
    }

    @Override
    public void onConfigurationChanged(Configuration nova) {
        super.onConfigurationChanged(nova);
        pintar();
        evento(escuro() ? "tema-escuro" : "tema-claro");
    }

    /* Ciclo de vida */

    @Override protected void onPause() { evento("pausar"); super.onPause(); }

    @Override protected void onResume() { super.onResume(); evento("retomar"); }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (paginaPronta) evento("voltar"); else super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        if (web != null) { web.destroy(); web = null; }
        fila.shutdown(); // termina as gravações já pedidas
        super.onDestroy();
    }

    /* Arquivos da interface, servidos de dentro do APK */

    private final class Cliente extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest p) {
            String uri = p.getUrl().toString();
            Map<String, String> h = new HashMap<>();
            h.put("Cache-Control", "no-store");
            h.put("X-Content-Type-Options", "nosniff");
            h.put("Content-Security-Policy", CSP);
            if (uri.startsWith(ORIGEM)) {
                String nome = uri.substring(ORIGEM.length()).split("[?#]", 2)[0];
                String tipo = nome.endsWith(".html") ? "text/html" : nome.endsWith(".css") ? "text/css" : nome.endsWith(".js") ? "text/javascript" : null;
                if (tipo != null && nome.matches("[a-z]+\\.[a-z]+")) {
                    try {
                        return new WebResourceResponse(tipo, "utf-8", 200, "OK", h, getAssets().open(nome));
                    } catch (IOException ignorado) { }
                }
            }
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", h, new ByteArrayInputStream(new byte[0]));
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest p) {
            return !p.getUrl().toString().startsWith(ORIGEM); // true = bloquear
        }

        @Override
        public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
            recreate(); // o sistema encerrou o navegador embutido: volta para a tela inicial
            return true;
        }
    }

    /* Ponte com a página: veja web/plataforma.js */

    private final class Ponte {
        @JavascriptInterface
        public void enviar(final String texto) {
            final String[] m = texto.split("\n", 4);
            if (m.length != 4) return;
            fila.execute(new Runnable() {
                @Override public void run() {
                    try {
                        String r = executar(m[0], m[1], m[2], m[3]);
                        if (r != null) enviarPagina(m[0] + "\nok\n" + r);
                    } catch (Exception | OutOfMemoryError e) {
                        falhar(m[0], e);
                    }
                }
            });
        }
    }

    private String executar(final String id, String op, final String a, String b) throws IOException {
        switch (op) {
            case "iniciar": paginaPronta = true; return escuro() ? "escuro" : "claro";
            case "listar": return armazem.listar();
            case "ler": return Base64.getEncoder().encodeToString(armazem.ler(a));
            case "lerBackup": return Base64.getEncoder().encodeToString(armazem.lerBackup(a));
            case "gravar": armazem.gravar(a, Base64.getDecoder().decode(b)); return "";
            case "renomear": armazem.renomear(a, b); return "";
            case "excluir": armazem.excluir(a); return "";
            case "exportar": {
                byte[] bytes = Base64.getDecoder().decode(b);
                Armazem.conferir(bytes);
                abrirSeletor(id, bytes, EXPORTAR, new Intent(Intent.ACTION_CREATE_DOCUMENT)
                        .setType("application/octet-stream").putExtra(Intent.EXTRA_TITLE, a + ".agenda"));
                return null;
            }
            case "importar":
                abrirSeletor(id, null, IMPORTAR, new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*"));
                return null;
            case "fechando": return "";
            case "sair":
                runOnUiThread(new Runnable() { @Override public void run() { moveTaskToBack(true); } });
                return "";
            default: throw new IOException("Operação desconhecida");
        }
    }

    private void falhar(String id, Throwable e) {
        String m = e instanceof IOException && e.getMessage() != null ? e.getMessage() : "Não foi possível acessar o arquivo";
        enviarPagina(id + "\nerro\n" + m);
    }

    private void evento(String nome) { if (paginaPronta) enviarPagina("0\nevento\n" + nome); }

    private void enviarPagina(String texto) {
        final String js = "receberDaPonte(" + JSONObject.quote(texto) + ")";
        runOnUiThread(new Runnable() {
            @Override public void run() { if (web != null) web.evaluateJavascript(js, null); }
        });
    }

    /* Exportar e importar com os seletores do sistema, sem permissão de armazenamento */

    private void abrirSeletor(final String id, final byte[] bytes, final int codigo, final Intent i) {
        i.addCategory(Intent.CATEGORY_OPENABLE);
        runOnUiThread(new Runnable() {
            @Override public void run() {
                try {
                    if (pedidoAberto != null) enviarPagina(pedidoAberto + "\nok\n");
                    pedidoAberto = id;
                    paraExportar = bytes;
                    startActivityForResult(i, codigo);
                } catch (RuntimeException e) {
                    pedidoAberto = null;
                    falhar(id, new IOException("Este aparelho não tem um seletor de arquivos"));
                }
            }
        });
    }

    @Override
    protected void onActivityResult(final int codigo, int resultado, Intent dados) {
        final String id = pedidoAberto;
        final byte[] bytes = paraExportar;
        pedidoAberto = null;
        paraExportar = null;
        if (id == null) return;
        final Uri uri = resultado == RESULT_OK && dados != null ? dados.getData() : null;
        if (uri == null) { enviarPagina(id + "\nok\n"); return; }
        fila.execute(new Runnable() {
            @Override public void run() {
                try {
                    if (codigo == EXPORTAR) {
                        try (OutputStream s = getContentResolver().openOutputStream(uri, "wt")) {
                            if (s == null) throw new IOException("Não foi possível abrir o destino");
                            s.write(bytes);
                        }
                        enviarPagina(id + "\nok\n1");
                    } else {
                        enviarPagina(id + "\nok\n" + nomeDe(uri) + "\n" + Base64.getEncoder().encodeToString(lerTudo(uri)));
                    }
                } catch (Exception | OutOfMemoryError e) {
                    falhar(id, e);
                }
            }
        });
    }

    private byte[] lerTudo(Uri uri) throws IOException {
        try (InputStream e = getContentResolver().openInputStream(uri)) {
            if (e == null) throw new IOException("Não foi possível abrir o arquivo");
            ByteArrayOutputStream s = new ByteArrayOutputStream();
            byte[] b = new byte[65536];
            for (int n; (n = e.read(b)) > 0; ) s.write(b, 0, n);
            return s.toByteArray();
        }
    }

    private String nomeDe(Uri uri) {
        String nome = null;
        try (Cursor c = getContentResolver().query(uri, new String[] {OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst()) nome = c.getString(0);
        } catch (RuntimeException ignorado) { }
        return (nome == null ? "Agenda importada" : nome).replaceAll("\\p{Cntrl}", " ");
    }
}
