package local.agenda2027;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.channels.FileChannel;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.nio.file.StandardOpenOption;
import java.util.Arrays;
import java.util.Base64;
import java.util.regex.Pattern;

/** Guarda arquivos .agenda em uma única pasta. Só lida com bytes já criptografados. Não depende do Android. */
final class Armazem {
    private static final String EXT = ".agenda", BACKUP = ".agenda.bak";
    private static final int TAM_CABECALHO = 58;
    private static final byte[] MAGICA = "AGENDA27".getBytes(StandardCharsets.US_ASCII);
    private static final Pattern PROIBIDO = Pattern.compile(
            "[\\\\/:*?\"<>|\\p{Cntrl}]|^[.\\s]|[.\\s]$|^(con|prn|aux|nul|com\\d|lpt\\d)(\\.|$)", Pattern.CASE_INSENSITIVE);
    private final File pasta;

    Armazem(File pasta) throws IOException {
        this.pasta = pasta;
        Files.createDirectories(pasta.toPath());
        for (File f : arquivos()) { // sobras de gravações interrompidas
            if (f.getName().endsWith(EXT + ".tmp") || f.getName().endsWith(BACKUP + ".tmp")) f.delete();
        }
    }

    private File[] arquivos() throws IOException {
        File[] l = pasta.listFiles();
        if (l == null) throw new IOException("Não foi possível ler a pasta das agendas");
        return l;
    }

    private static boolean nomeValido(String n) {
        return !n.isEmpty() && n.length() <= 60 && !PROIBIDO.matcher(n).find();
    }

    private File caminho(String nome, String ext) throws IOException {
        if (!nomeValido(nome)) throw new IOException("Nome de agenda inválido");
        return new File(pasta, nome + ext);
    }

    String listar() throws IOException {
        StringBuilder s = new StringBuilder();
        for (File f : arquivos()) {
            if (!f.getName().endsWith(EXT)) continue;
            String nome = f.getName().substring(0, f.getName().length() - EXT.length());
            if (!nomeValido(nome)) continue;
            byte[] inicio = new byte[TAM_CABECALHO];
            int n = 0;
            try (FileInputStream a = new FileInputStream(f)) {
                for (int k; n < inicio.length && (k = a.read(inicio, n, inicio.length - n)) > 0; ) n += k;
            }
            s.append(nome).append('\t').append(f.lastModified()).append('\t').append(caminho(nome, BACKUP).exists() ? '1' : '0')
                    .append('\t').append(Base64.getEncoder().encodeToString(Arrays.copyOf(inicio, n))).append('\n');
        }
        return s.toString();
    }

    byte[] ler(String nome) throws IOException { return Files.readAllBytes(caminho(nome, EXT).toPath()); }

    byte[] lerBackup(String nome) throws IOException { return Files.readAllBytes(caminho(nome, BACKUP).toPath()); }

    void gravar(String nome, byte[] bytes) throws IOException {
        File destino = caminho(nome, EXT), backup = caminho(nome, BACKUP);
        File tmp = caminho(nome, EXT + ".tmp"), tmpBackup = caminho(nome, BACKUP + ".tmp");
        escrever(tmp, bytes);
        if (destino.exists()) {
            escrever(tmpBackup, Files.readAllBytes(destino.toPath()));
            substituir(tmpBackup, backup);
        }
        substituir(tmp, destino);
    }

    void renomear(String nome, String novo) throws IOException {
        File de = caminho(nome, EXT), para = caminho(novo, EXT);
        if (!nome.equalsIgnoreCase(novo) && para.exists()) throw new IOException("Já existe uma agenda com este nome");
        substituir(de, para);
        if (caminho(nome, BACKUP).exists()) substituir(caminho(nome, BACKUP), caminho(novo, BACKUP));
    }

    void excluir(String nome) throws IOException {
        Files.deleteIfExists(caminho(nome, BACKUP).toPath());
        Files.deleteIfExists(caminho(nome, EXT).toPath());
        sincronizarPasta();
    }

    static void conferir(byte[] b) throws IOException {
        if (b.length < TAM_CABECALHO || !Arrays.equals(Arrays.copyOf(b, MAGICA.length), MAGICA)) {
            throw new IOException("Conteúdo recusado: não está no formato criptografado");
        }
    }

    private static void escrever(File f, byte[] bytes) throws IOException {
        conferir(bytes);
        try (FileOutputStream a = new FileOutputStream(f)) {
            a.write(bytes);
            a.getFD().sync(); // sincroniza com o disco
        }
    }

    private void substituir(File de, File para) throws IOException {
        Files.move(de.toPath(), para.toPath(), StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
        sincronizarPasta();
    }

    /** Garante que a troca de nome também chegou ao disco. Alguns sistemas não permitem; a troca continua atômica. */
    private void sincronizarPasta() {
        try (FileChannel c = FileChannel.open(pasta.toPath(), StandardOpenOption.READ)) {
            c.force(true);
        } catch (IOException ignorado) { }
    }
}
