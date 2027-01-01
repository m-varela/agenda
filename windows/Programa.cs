using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.ComTypes;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("Agenda")]
[assembly: AssemblyProduct("Agenda")]
[assembly: AssemblyVersion("1.1.0.0")]

static class Programa
{
    [DllImport("user32")] static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32")] static extern bool ShowWindow(IntPtr h, int modo);
    [DllImport("user32")] static extern bool IsIconic(IntPtr h);

    /// <summary>A versão 1.0 usava a pasta Agenda2027. Traz os dados dela; se não der agora, continua usando a antiga.</summary>
    static string EscolherPasta(string antiga, string nova)
    {
        if (Directory.Exists(Path.Combine(nova, "Agendas")) || !Directory.Exists(Path.Combine(antiga, "Agendas"))) return nova;
        try { Directory.Move(antiga, nova); return nova; }
        catch (IOException) { return antiga; }
        catch (UnauthorizedAccessException) { return antiga; }
    }

    static void MostrarOutra()
    {
        using (Process eu = Process.GetCurrentProcess())
            foreach (Process p in Process.GetProcessesByName(eu.ProcessName))
            {
                if (p.Id == eu.Id || p.MainWindowHandle == IntPtr.Zero) continue;
                if (IsIconic(p.MainWindowHandle)) ShowWindow(p.MainWindowHandle, 9);
                SetForegroundWindow(p.MainWindowHandle);
                return;
            }
    }

    /// <summary>Uso: Agenda.exe [--pasta caminho]</summary>
    [STAThread]
    static void Main(string[] args)
    {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        string dados = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        string raiz = args.Length == 2 && args[0] == "--pasta" ? Path.GetFullPath(args[1]) : EscolherPasta(Path.Combine(dados, "Agenda2027"), Path.Combine(dados, "Agenda"));

        string id;
        using (var h = SHA256.Create()) id = BitConverter.ToString(h.ComputeHash(Encoding.UTF8.GetBytes(raiz.ToLowerInvariant()))).Replace("-", "");
        bool primeira;
        // Duas janelas na mesma pasta poderiam sobrescrever as alterações uma da outra.
        using (new Mutex(true, "Agenda2027-" + id, out primeira))
        {
            if (!primeira)
            {
                MostrarOutra();
                return;
            }
            try { Application.Run(new Janela(raiz)); }
            catch (Exception e) { MessageBox.Show(e.Message, Janela.Titulo, MessageBoxButtons.OK, MessageBoxIcon.Error); }
        }
    }
}

sealed class Janela : Form
{
    public const string Titulo = "Agenda";
    const string Origem = "https://agenda.invalid/";
    const string Cabecalhos = "Cache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nContent-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'\r\nContent-Type: ";

    [DllImport("kernel32", CharSet = CharSet.Unicode, SetLastError = true)] static extern IntPtr LoadLibrary(string caminho);
    [DllImport("WebView2Loader.dll", CharSet = CharSet.Unicode)]
    static extern int CreateCoreWebView2EnvironmentWithOptions(string navegador, string dados, ICoreWebView2EnvironmentOptions opcoes, ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler h);
    [DllImport("shlwapi")] static extern IStream SHCreateMemStream(byte[] dados, int tamanho);
    [DllImport("dwmapi")] static extern int DwmSetWindowAttribute(IntPtr h, int atributo, ref int valor, int tamanho);
    [DllImport("user32")] static extern bool SetWindowPos(IntPtr h, IntPtr depois, int x, int y, int l, int a, int opcoes);

    readonly string raiz;
    readonly Armazem armazem;
    readonly System.Windows.Forms.Timer semResposta = new System.Windows.Forms.Timer { Interval = 8000 };
    readonly List<object> vivos = new List<object>(); // o WebView2 guarda referências que o coletor não enxerga
    ICoreWebView2Environment ambiente;
    ICoreWebView2Controller controle;
    ICoreWebView2 web;
    bool paginaPronta, podeFechar;

    public Janela(string raiz)
    {
        this.raiz = raiz;
        armazem = new Armazem(Path.Combine(raiz, "Agendas"));
        Text = Titulo;
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        StartPosition = FormStartPosition.CenterScreen;
        using (var g = CreateGraphics())
        {
            float e = g.DpiX / 96f;
            Rectangle tela = Screen.PrimaryScreen.WorkingArea;
            Size = new Size(Math.Min((int)(1120 * e), tela.Width), Math.Min((int)(760 * e), tela.Height));
            MinimumSize = new Size((int)(380 * e), (int)(480 * e));
        }
        object claro = Registry.GetValue(@"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize", "AppsUseLightTheme", 1);
        bool escuro = claro is int && (int)claro == 0;
        BackColor = escuro ? Color.FromArgb(0x15, 0x18, 0x1c) : Color.FromArgb(0xf6, 0xf7, 0xf9);
        int sim = escuro ? 1 : 0;
        DwmSetWindowAttribute(Handle, 20, ref sim, 4);
        semResposta.Tick += delegate
        {
            semResposta.Stop();
            if (MessageBox.Show(this, "O aplicativo não respondeu. Fechar mesmo assim? As últimas alterações podem ser perdidas.", Titulo, MessageBoxButtons.YesNo, MessageBoxIcon.Warning) == DialogResult.Yes) Fechar();
        };
    }

    protected override void OnLoad(EventArgs e)
    {
        base.OnLoad(e);
        string dll = Path.Combine(raiz, "WebView2Loader.dll");
        byte[] loader = Recurso("WebView2Loader.dll");
        if (!File.Exists(dll) || !Iguais(File.ReadAllBytes(dll), loader)) File.WriteAllBytes(dll, loader);
        if (LoadLibrary(dll) == IntPtr.Zero) throw new InvalidOperationException("Não foi possível carregar o WebView2Loader.dll");
        int hr = CreateCoreWebView2EnvironmentWithOptions(null, Path.Combine(raiz, "WebView2"), Manter(new Opcoes()), Manter(new AoCriarAmbiente(ComAmbiente)));
        if (hr != 0) Falhar(hr);
    }

    static bool Iguais(byte[] a, byte[] b)
    {
        if (a.Length != b.Length) return false;
        for (int i = 0; i < a.Length; i++) if (a[i] != b[i]) return false;
        return true;
    }

    T Manter<T>(T o) { vivos.Add(o); return o; }

    void Falhar(int hr)
    {
        MessageBox.Show(this, "Não foi possível iniciar o WebView2 do Windows (0x" + hr.ToString("X8") + ").", Titulo, MessageBoxButtons.OK, MessageBoxIcon.Error);
        Fechar();
    }

    void ComAmbiente(int hr, ICoreWebView2Environment a)
    {
        if (hr != 0) { Falhar(hr); return; }
        ambiente = a;
        a.CreateCoreWebView2Controller(Handle, Manter(new AoCriarControle(ComControle)));
    }

    void ComControle(int hr, ICoreWebView2Controller c)
    {
        if (hr != 0) { Falhar(hr); return; }
        controle = c;
        c.CoreWebView2(out web);
        ICoreWebView2Settings s;
        web.Settings(out s);
        s.SetAreDevToolsEnabled(0);
        s.SetIsStatusBarEnabled(0);
        s.SetAreHostObjectsAllowed(0);
        var s4 = s as ICoreWebView2Settings4;
        if (s4 != null)
        {
            s4.SetAreBrowserAcceleratorKeysEnabled(0);
            s4.SetIsPasswordAutosaveEnabled(0);
            s4.SetIsGeneralAutofillEnabled(0);
        }
        var s8 = s as ICoreWebView2Settings8;
        if (s8 != null) s8.SetIsReputationCheckingRequired(0);

        long t;
        web.add_NavigationStarting(Manter(new AoNavegar()), out t);
        web.add_NewWindowRequested(Manter(new AoAbrirJanela()), out t);
        web.add_WebResourceRequested(Manter(new AoPedirRecurso(Responder)), out t);
        web.AddWebResourceRequestedFilter("*", 0);
        web.add_WebMessageReceived(Manter(new AoReceber(Receber)), out t);
        Ajustar();
        web.Navigate(Origem + "index.html");
        c.MoveFocus(0);
    }

    /* Arquivos da interface, servidos de dentro do .exe */

    static byte[] Recurso(string nome)
    {
        using (Stream s = Assembly.GetExecutingAssembly().GetManifestResourceStream(nome))
        {
            if (s == null) return null;
            using (var m = new MemoryStream()) { s.CopyTo(m); return m.ToArray(); }
        }
    }

    void Responder(ICoreWebView2WebResourceRequestedEventArgs a)
    {
        ICoreWebView2WebResourceRequest p;
        string uri;
        a.Request(out p);
        p.Uri(out uri);
        string nome = uri.StartsWith(Origem, StringComparison.Ordinal) ? uri.Substring(Origem.Length).Split('?', '#')[0] : "";
        byte[] dados = nome.Length > 0 ? Recurso("web/" + nome) : null;
        string tipo = nome.EndsWith(".html") ? "text/html" : nome.EndsWith(".css") ? "text/css" : "text/javascript";
        IntPtr r;
        if (dados == null) ambiente.CreateWebResourceResponse(null, 404, "Not Found", "", out r);
        else ambiente.CreateWebResourceResponse(SHCreateMemStream(dados, dados.Length), 200, "OK", Cabecalhos + tipo + "; charset=utf-8", out r);
        a.SetResponse(r);
        Marshal.Release(r);
    }

    /* Ponte com a página: veja web/plataforma.js */

    void Receber(string origem, string texto)
    {
        if (!origem.StartsWith(Origem, StringComparison.Ordinal)) return;
        string[] m = texto.Split(new[] { '\n' }, 4);
        if (m.Length != 4) return;
        // Fora do evento do WebView2, porque os seletores de arquivo abrem um laço de mensagens próprio.
        BeginInvoke((Action)delegate
        {
            string tipo = "ok", r;
            try { r = Executar(m[1], m[2], m[3]); }
            catch (Exception e) { tipo = "erro"; r = e.Message; }
            if (web != null) web.PostWebMessageAsString(m[0] + "\n" + tipo + "\n" + r);
        });
    }

    string Executar(string op, string a, string b)
    {
        switch (op)
        {
            case "iniciar": paginaPronta = true; return "";
            case "listar": return armazem.Listar();
            case "ler": return Convert.ToBase64String(armazem.Ler(a));
            case "lerBackup": return Convert.ToBase64String(armazem.LerBackup(a));
            case "gravar": armazem.Gravar(a, Convert.FromBase64String(b)); return "";
            case "renomear": armazem.Renomear(a, b); return "";
            case "excluir": armazem.Excluir(a); return "";
            case "exportar": return Exportar(a, Convert.FromBase64String(b));
            case "importar": return Importar();
            case "fechando": semResposta.Stop(); return "";
            case "sair": BeginInvoke((Action)Fechar); return "";
            default: throw new InvalidOperationException("Operação desconhecida");
        }
    }

    const string Filtro = "Agenda criptografada (*.agenda)|*.agenda";

    string Exportar(string nome, byte[] bytes)
    {
        using (var d = new SaveFileDialog { Title = "Exportar agenda", FileName = nome + ".agenda", Filter = Filtro, DefaultExt = "agenda" })
        {
            if (d.ShowDialog(this) != DialogResult.OK) return "";
            armazem.Exportar(d.FileName, bytes);
            return "1";
        }
    }

    string Importar()
    {
        using (var d = new OpenFileDialog { Title = "Importar agenda", Filter = Filtro + "|Todos os arquivos|*.*" })
        {
            if (d.ShowDialog(this) != DialogResult.OK) return "";
            return Path.GetFileName(d.FileName) + "\n" + Convert.ToBase64String(File.ReadAllBytes(d.FileName));
        }
    }

    /* Janela */

    void Ajustar()
    {
        if (controle == null) return;
        bool visivel = WindowState != FormWindowState.Minimized;
        controle.SetIsVisible(visivel ? 1 : 0);
        if (visivel) controle.SetBounds(new RECT { Right = ClientSize.Width, Bottom = ClientSize.Height });
    }

    protected override void OnResize(EventArgs e) { base.OnResize(e); Ajustar(); }
    protected override void OnMove(EventArgs e) { base.OnMove(e); if (controle != null) controle.NotifyParentWindowPositionChanged(); }
    protected override void OnActivated(EventArgs e) { base.OnActivated(e); if (controle != null && WindowState != FormWindowState.Minimized) controle.MoveFocus(0); }

    protected override void WndProc(ref Message m)
    {
        if (m.Msg == 0x02E0) // WM_DPICHANGED: usa o tamanho sugerido pelo Windows
        {
            var r = (RECT)Marshal.PtrToStructure(m.LParam, typeof(RECT));
            SetWindowPos(Handle, IntPtr.Zero, r.Left, r.Top, r.Right - r.Left, r.Bottom - r.Top, 0x14);
            return;
        }
        base.WndProc(ref m);
    }

    void Fechar() { podeFechar = true; Close(); }

    protected override void OnFormClosing(FormClosingEventArgs e)
    {
        if (!podeFechar && paginaPronta)
        {
            e.Cancel = true; // a página salva o que falta e depois pede para sair
            semResposta.Start();
            web.PostWebMessageAsString("0\nevento\nfechar");
        }
        base.OnFormClosing(e);
        if (!e.Cancel && controle != null) { controle.Close(); controle = null; web = null; }
    }
}

/* Objetos que o WebView2 chama de volta */

sealed class Opcoes : ICoreWebView2EnvironmentOptions
{
    // Impede qualquer acesso à rede pelo navegador embutido. As páginas do app não passam por aqui.
    public void AdditionalBrowserArguments(out string v) { v = "--host-resolver-rules=\"MAP * ~NOTFOUND\" --disable-background-networking --disable-component-update --disable-domain-reliability --no-pings"; }
    public void SetAdditionalBrowserArguments(string v) { }
    public void Language(out string v) { v = "pt-BR"; }
    public void SetLanguage(string v) { }
    public void TargetCompatibleBrowserVersion(out string v) { v = "110.0.1587.40"; }
    public void SetTargetCompatibleBrowserVersion(string v) { }
    public void AllowSingleSignOnUsingOSPrimaryAccount(out int v) { v = 0; }
    public void SetAllowSingleSignOnUsingOSPrimaryAccount(int v) { }
}

sealed class AoCriarAmbiente : ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler
{
    readonly Action<int, ICoreWebView2Environment> f;
    public AoCriarAmbiente(Action<int, ICoreWebView2Environment> f) { this.f = f; }
    public void Invoke(int hr, ICoreWebView2Environment e) { f(hr, e); }
}

sealed class AoCriarControle : ICoreWebView2CreateCoreWebView2ControllerCompletedHandler
{
    readonly Action<int, ICoreWebView2Controller> f;
    public AoCriarControle(Action<int, ICoreWebView2Controller> f) { this.f = f; }
    public void Invoke(int hr, ICoreWebView2Controller c) { f(hr, c); }
}

sealed class AoPedirRecurso : ICoreWebView2WebResourceRequestedEventHandler
{
    readonly Action<ICoreWebView2WebResourceRequestedEventArgs> f;
    public AoPedirRecurso(Action<ICoreWebView2WebResourceRequestedEventArgs> f) { this.f = f; }
    public void Invoke(ICoreWebView2 w, ICoreWebView2WebResourceRequestedEventArgs a) { f(a); }
}

sealed class AoReceber : ICoreWebView2WebMessageReceivedEventHandler
{
    readonly Action<string, string> f;
    public AoReceber(Action<string, string> f) { this.f = f; }
    public void Invoke(ICoreWebView2 w, ICoreWebView2WebMessageReceivedEventArgs a)
    {
        string origem, texto;
        a.Source(out origem);
        a.TryGetWebMessageAsString(out texto);
        f(origem, texto);
    }
}

sealed class AoNavegar : ICoreWebView2NavigationStartingEventHandler
{
    public void Invoke(ICoreWebView2 w, ICoreWebView2NavigationStartingEventArgs a)
    {
        string uri;
        a.Uri(out uri);
        if (!uri.StartsWith("https://agenda.invalid/", StringComparison.Ordinal)) a.SetCancel(1);
    }
}

sealed class AoAbrirJanela : ICoreWebView2NewWindowRequestedEventHandler
{
    public void Invoke(ICoreWebView2 w, ICoreWebView2NewWindowRequestedEventArgs a) { a.SetHandled(1); }
}
