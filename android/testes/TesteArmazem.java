package local.agenda2027;

import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.util.Arrays;

/** Testa o Armazem no computador. Executado pelo build-android.ps1. */
public final class TesteArmazem {
    interface Acao { void fazer() throws IOException; }

    static void exigir(boolean ok, String oQue) { if (!ok) throw new AssertionError(oQue); }

    static void falha(Acao a, String oQue) {
        try { a.fazer(); } catch (IOException e) { return; }
        throw new AssertionError("deveria falhar: " + oQue);
    }

    public static void main(String[] args) throws IOException {
        File p = new File(args[0]);
        Files.createDirectories(p.toPath());
        Files.write(new File(p, "Velha.agenda.tmp").toPath(), new byte[] {1});
        Armazem a = new Armazem(p);
        exigir(!new File(p, "Velha.agenda.tmp").exists(), "apaga temporários");
        byte[] v1 = Arrays.copyOf("AGENDA27".getBytes("US-ASCII"), 100), v2 = v1.clone();
        v2[99] = 2;

        a.gravar("Família 😀", v1);
        exigir(a.listar().startsWith("Família 😀\t") && a.listar().contains("\t0\t"), "lista sem backup");
        a.gravar("Família 😀", v2);
        exigir(Arrays.equals(a.ler("Família 😀"), v2) && Arrays.equals(a.lerBackup("Família 😀"), v1), "mantém a versão anterior");
        falha(() -> a.gravar("Família 😀", "texto puro".getBytes()), "texto puro");
        exigir(Arrays.equals(a.ler("Família 😀"), v2), "recusa não altera o arquivo");

        for (String n : new String[] {"", "../x", "a/b", "a\\b", ".x", "x.", "a\u0000b", "a\nb", "CON"}) falha(() -> a.gravar(n, v1), "nome " + n);
        a.gravar("Outra", v1);
        falha(() -> a.renomear("Outra", "Família 😀"), "renomear sobre outra");
        a.renomear("Família 😀", "Casa");
        exigir(Arrays.equals(a.ler("Casa"), v2) && Arrays.equals(a.lerBackup("Casa"), v1), "renomeia com o backup");
        a.excluir("Casa");
        a.excluir("Outra");
        exigir(a.listar().isEmpty() && p.list().length == 0, "exclui tudo");
        System.out.println("Armazem: testes OK");
    }
}
