using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;

/// <summary>Guarda arquivos .agenda em uma única pasta. Só lida com bytes já criptografados.</summary>
public sealed class Armazem
{
    const string Ext = ".agenda", Backup = ".agenda.bak";
    const int TamCabecalho = 58;
    static readonly byte[] Magica = Encoding.ASCII.GetBytes("AGENDA27");
    static readonly Regex Proibido = new Regex(@"[\\/:*?""<>|\p{Cc}]|^[.\s]|[.\s]$|^(con|prn|aux|nul|com\d|lpt\d)(\.|$)", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
    static readonly DateTime Epoca = new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc);
    public readonly string Pasta;

    [DllImport("kernel32", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern bool MoveFileEx(string de, string para, int opcoes);

    public Armazem(string pasta)
    {
        Pasta = Path.GetFullPath(pasta);
        Directory.CreateDirectory(Pasta);
        foreach (string f in Directory.GetFiles(Pasta, "*.tmp")) // sobras de gravações interrompidas
            if (f.EndsWith(Ext + ".tmp") || f.EndsWith(Backup + ".tmp")) try { File.Delete(f); } catch (IOException) { }
    }

    string Caminho(string nome, string ext)
    {
        if (nome.Length == 0 || nome.Length > 60 || Proibido.IsMatch(nome)) throw new ArgumentException("Nome de agenda inválido");
        return Path.Combine(Pasta, nome + ext);
    }

    public string Listar()
    {
        var s = new StringBuilder();
        foreach (string f in Directory.GetFiles(Pasta, "*" + Ext))
        {
            string nome = Path.GetFileNameWithoutExtension(f);
            if (!f.EndsWith(Ext, StringComparison.OrdinalIgnoreCase) || nome.Length == 0 || nome.Length > 60 || Proibido.IsMatch(nome)) continue;
            var inicio = new byte[TamCabecalho];
            int n;
            using (var a = new FileStream(f, FileMode.Open, FileAccess.Read, FileShare.ReadWrite)) n = a.Read(inicio, 0, inicio.Length);
            s.Append(nome).Append('\t').Append((long)(File.GetLastWriteTimeUtc(f) - Epoca).TotalMilliseconds).Append('\t')
             .Append(File.Exists(Caminho(nome, Backup)) ? '1' : '0').Append('\t').Append(Convert.ToBase64String(inicio, 0, n)).Append('\n');
        }
        return s.ToString();
    }

    public byte[] Ler(string nome) { return File.ReadAllBytes(Caminho(nome, Ext)); }
    public byte[] LerBackup(string nome) { return File.ReadAllBytes(Caminho(nome, Backup)); }

    public void Gravar(string nome, byte[] bytes)
    {
        string destino = Caminho(nome, Ext), backup = Caminho(nome, Backup);
        EscreverTemporario(destino + ".tmp", bytes);
        if (File.Exists(destino))
        {
            EscreverTemporario(backup + ".tmp", File.ReadAllBytes(destino));
            Substituir(backup + ".tmp", backup);
        }
        Substituir(destino + ".tmp", destino);
    }

    public void Renomear(string nome, string novo)
    {
        string de = Caminho(nome, Ext), para = Caminho(novo, Ext);
        if (!string.Equals(de, para, StringComparison.OrdinalIgnoreCase) && File.Exists(para)) throw new IOException("Já existe uma agenda com este nome");
        Substituir(de, para);
        if (File.Exists(Caminho(nome, Backup))) Substituir(Caminho(nome, Backup), Caminho(novo, Backup));
    }

    public void Excluir(string nome)
    {
        File.Delete(Caminho(nome, Backup));
        File.Delete(Caminho(nome, Ext));
    }

    /// <summary>Grava uma cópia no local escolhido pelo usuário, sem deixar arquivo pela metade.</summary>
    public void Exportar(string destino, byte[] bytes)
    {
        if (string.Equals(Path.GetDirectoryName(Path.GetFullPath(destino)), Pasta.TrimEnd('\\'), StringComparison.OrdinalIgnoreCase))
            throw new IOException("Escolha outra pasta: esta é usada pelo próprio aplicativo");
        EscreverTemporario(destino + ".tmp", bytes);
        Substituir(destino + ".tmp", destino);
    }

    static void EscreverTemporario(string caminho, byte[] bytes)
    {
        for (int i = 0; i < Magica.Length; i++)
            if (bytes.Length < TamCabecalho || bytes[i] != Magica[i]) throw new IOException("Conteúdo recusado: não está no formato criptografado");
        using (var a = new FileStream(caminho, FileMode.Create, FileAccess.Write, FileShare.None))
        {
            a.Write(bytes, 0, bytes.Length);
            a.Flush(true); // sincroniza com o disco
        }
    }

    static void Substituir(string de, string para)
    {
        // 1 = substituir, 8 = só retornar depois de gravado. Tenta de novo se um antivírus estiver com o arquivo aberto.
        for (int i = 0; !MoveFileEx(de, para, 1 | 8); i++)
        {
            int erro = Marshal.GetLastWin32Error();
            if (i == 4 || (erro != 5 && erro != 32)) throw new IOException(new Win32Exception(erro).Message);
            Thread.Sleep(50);
        }
    }
}
