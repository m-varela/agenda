# Casca Windows

- `Programa.cs`: janela, WebView2 e ponte com a interface.
- `Armazem.cs`: gravação segura dos arquivos já criptografados.
- `Interop.cs`: interfaces COM do WebView2, declaradas à mão.
- `WebView2Loader.dll` (x64): componente da Microsoft, distribuído no pacote
  Microsoft.Web.WebView2. Esta cópia veio do crate `webview2-com-sys` 0.38.2
  (licença MIT, https://github.com/wravery/webview2-rs), que já estava no cache
  do Cargo. A DLL em si segue a licença do WebView2 SDK, da Microsoft.
