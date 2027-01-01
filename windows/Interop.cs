// Interfaces COM do WebView2 usadas pela casca, na ordem exata da tabela de métodos.
// Ordem e GUIDs extraídos das definições do crate webview2-com-sys 0.38.2.
// Métodos sem parâmetros são apenas marcadores de posição: não devem ser chamados.
using System;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.ComTypes;

[StructLayout(LayoutKind.Sequential)]
public struct RECT { public int Left, Top, Right, Bottom; }

[ComImport, Guid("b96d755e-0319-4e92-a296-23436f46a1fc"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface ICoreWebView2Environment
{
    void CreateCoreWebView2Controller(IntPtr janela, ICoreWebView2CreateCoreWebView2ControllerCompletedHandler h);
    void CreateWebResourceResponse(IStream conteudo, int codigo, [MarshalAs(UnmanagedType.LPWStr)] string motivo, [MarshalAs(UnmanagedType.LPWStr)] string cabecalhos, out IntPtr resposta);
    void BrowserVersionString();
    void add_NewBrowserVersionAvailable();
    void remove_NewBrowserVersionAvailable();
}

[ComImport, Guid("2fde08a8-1e9a-4766-8c05-95a9ceb9d1c5"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface ICoreWebView2EnvironmentOptions
{
    void AdditionalBrowserArguments([MarshalAs(UnmanagedType.LPWStr)] out string v);
    void SetAdditionalBrowserArguments([MarshalAs(UnmanagedType.LPWStr)] string v);
    void Language([MarshalAs(UnmanagedType.LPWStr)] out string v);
    void SetLanguage([MarshalAs(UnmanagedType.LPWStr)] string v);
    void TargetCompatibleBrowserVersion([MarshalAs(UnmanagedType.LPWStr)] out string v);
    void SetTargetCompatibleBrowserVersion([MarshalAs(UnmanagedType.LPWStr)] string v);
    void AllowSingleSignOnUsingOSPrimaryAccount(out int v);
    void SetAllowSingleSignOnUsingOSPrimaryAccount(int v);
}

[ComImport, Guid("4d00c0d1-9434-4eb6-8078-8697a560334f"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface ICoreWebView2Controller
{
    void IsVisible();
    void SetIsVisible(int v);
    void Bounds();
    void SetBounds(RECT r);
    void ZoomFactor();
    void SetZoomFactor();
    void add_ZoomFactorChanged();
    void remove_ZoomFactorChanged();
    void SetBoundsAndZoomFactor();
    void MoveFocus(int motivo);
    void add_MoveFocusRequested();
    void remove_MoveFocusRequested();
    void add_GotFocus();
    void remove_GotFocus();
    void add_LostFocus();
    void remove_LostFocus();
    void add_AcceleratorKeyPressed();
    void remove_AcceleratorKeyPressed();
    void ParentWindow();
    void SetParentWindow();
    void NotifyParentWindowPositionChanged();
    void Close();
    void CoreWebView2(out ICoreWebView2 w);
}

[ComImport, Guid("76eceacb-0462-4d94-ac83-423a6793775e"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface ICoreWebView2
{
    void Settings(out ICoreWebView2Settings s);
    void Source();
    void Navigate([MarshalAs(UnmanagedType.LPWStr)] string uri);
    void NavigateToString();
    void add_NavigationStarting(ICoreWebView2NavigationStartingEventHandler h, out long t);
    void remove_NavigationStarting();
    void add_ContentLoading();
    void remove_ContentLoading();
    void add_SourceChanged();
    void remove_SourceChanged();
    void add_HistoryChanged();
    void remove_HistoryChanged();
    void add_NavigationCompleted();
    void remove_NavigationCompleted();
    void add_FrameNavigationStarting();
    void remove_FrameNavigationStarting();
    void add_FrameNavigationCompleted();
    void remove_FrameNavigationCompleted();
    void add_ScriptDialogOpening();
    void remove_ScriptDialogOpening();
    void add_PermissionRequested();
    void remove_PermissionRequested();
    void add_ProcessFailed();
    void remove_ProcessFailed();
    void AddScriptToExecuteOnDocumentCreated();
    void RemoveScriptToExecuteOnDocumentCreated();
    void ExecuteScript();
    void CapturePreview();
    void Reload();
    void PostWebMessageAsJson();
    void PostWebMessageAsString([MarshalAs(UnmanagedType.LPWStr)] string texto);
    void add_WebMessageReceived(ICoreWebView2WebMessageReceivedEventHandler h, out long t);
    void remove_WebMessageReceived();
    void CallDevToolsProtocolMethod();
    void BrowserProcessId();
    void CanGoBack();
    void CanGoForward();
    void GoBack();
    void GoForward();
    void GetDevToolsProtocolEventReceiver();
    void Stop();
    void add_NewWindowRequested(ICoreWebView2NewWindowRequestedEventHandler h, out long t);
    void remove_NewWindowRequested();
    void add_DocumentTitleChanged();
    void remove_DocumentTitleChanged();
    void DocumentTitle();
    void AddHostObjectToScript();
    void RemoveHostObjectFromScript();
    void OpenDevToolsWindow();
    void add_ContainsFullScreenElementChanged();
    void remove_ContainsFullScreenElementChanged();
    void ContainsFullScreenElement();
    void add_WebResourceRequested(ICoreWebView2WebResourceRequestedEventHandler h, out long t);
    void remove_WebResourceRequested();
    void AddWebResourceRequestedFilter([MarshalAs(UnmanagedType.LPWStr)] string uri, int contexto);
    void RemoveWebResourceRequestedFilter();
    void add_WindowCloseRequested();
    void remove_WindowCloseRequested();
}

[ComImport, Guid("e562e4f0-d7fa-43ac-8d71-c05150499f00"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface ICoreWebView2Settings
{
    void IsScriptEnabled();
    void SetIsScriptEnabled();
    void IsWebMessageEnabled();
    void SetIsWebMessageEnabled();
    void AreDefaultScriptDialogsEnabled();
    void SetAreDefaultScriptDialogsEnabled();
    void IsStatusBarEnabled();
    void SetIsStatusBarEnabled(int v);
    void AreDevToolsEnabled();
    void SetAreDevToolsEnabled(int v);
    void AreDefaultContextMenusEnabled();
    void SetAreDefaultContextMenusEnabled();
    void AreHostObjectsAllowed();
    void SetAreHostObjectsAllowed(int v);
    void IsZoomControlEnabled();
    void SetIsZoomControlEnabled(int v);
    void IsBuiltInErrorPageEnabled();
    void SetIsBuiltInErrorPageEnabled();
}

[ComImport, Guid("cb56846c-4168-4d53-b04f-03b6d6796ff2"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface ICoreWebView2Settings4
{
    void IsScriptEnabled();
    void SetIsScriptEnabled();
    void IsWebMessageEnabled();
    void SetIsWebMessageEnabled();
    void AreDefaultScriptDialogsEnabled();
    void SetAreDefaultScriptDialogsEnabled();
    void IsStatusBarEnabled();
    void SetIsStatusBarEnabled();
    void AreDevToolsEnabled();
    void SetAreDevToolsEnabled();
    void AreDefaultContextMenusEnabled();
    void SetAreDefaultContextMenusEnabled();
    void AreHostObjectsAllowed();
    void SetAreHostObjectsAllowed();
    void IsZoomControlEnabled();
    void SetIsZoomControlEnabled();
    void IsBuiltInErrorPageEnabled();
    void SetIsBuiltInErrorPageEnabled();
    void UserAgent();
    void SetUserAgent();
    void AreBrowserAcceleratorKeysEnabled();
    void SetAreBrowserAcceleratorKeysEnabled(int v);
    void IsPasswordAutosaveEnabled();
    void SetIsPasswordAutosaveEnabled(int v);
    void IsGeneralAutofillEnabled();
    void SetIsGeneralAutofillEnabled(int v);
}

[ComImport, Guid("9e6b0e8f-86ad-4e81-8147-a9b5edb68650"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface ICoreWebView2Settings8
{
    void IsScriptEnabled();
    void SetIsScriptEnabled();
    void IsWebMessageEnabled();
    void SetIsWebMessageEnabled();
    void AreDefaultScriptDialogsEnabled();
    void SetAreDefaultScriptDialogsEnabled();
    void IsStatusBarEnabled();
    void SetIsStatusBarEnabled();
    void AreDevToolsEnabled();
    void SetAreDevToolsEnabled();
    void AreDefaultContextMenusEnabled();
    void SetAreDefaultContextMenusEnabled();
    void AreHostObjectsAllowed();
    void SetAreHostObjectsAllowed();
    void IsZoomControlEnabled();
    void SetIsZoomControlEnabled();
    void IsBuiltInErrorPageEnabled();
    void SetIsBuiltInErrorPageEnabled();
    void UserAgent();
    void SetUserAgent();
    void AreBrowserAcceleratorKeysEnabled();
    void SetAreBrowserAcceleratorKeysEnabled();
    void IsPasswordAutosaveEnabled();
    void SetIsPasswordAutosaveEnabled();
    void IsGeneralAutofillEnabled();
    void SetIsGeneralAutofillEnabled();
    void IsPinchZoomEnabled();
    void SetIsPinchZoomEnabled();
    void IsSwipeNavigationEnabled();
    void SetIsSwipeNavigationEnabled();
    void HiddenPdfToolbarItems();
    void SetHiddenPdfToolbarItems();
    void IsReputationCheckingRequired();
    void SetIsReputationCheckingRequired(int v);
}

[ComImport, Guid("453e667f-12c7-49d4-be6d-ddbe7956f57a"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface ICoreWebView2WebResourceRequestedEventArgs
{
    void Request(out ICoreWebView2WebResourceRequest r);
    void Response();
    void SetResponse(IntPtr r);
    void GetDeferral();
    void ResourceContext();
}

[ComImport, Guid("97055cd4-512c-4264-8b5f-e3f446cea6a5"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface ICoreWebView2WebResourceRequest
{
    void Uri([MarshalAs(UnmanagedType.LPWStr)] out string v);
    void SetUri();
    void Method();
    void SetMethod();
    void Content();
    void SetContent();
    void Headers();
}

[ComImport, Guid("0f99a40c-e962-4207-9e92-e3d542eff849"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface ICoreWebView2WebMessageReceivedEventArgs
{
    void Source([MarshalAs(UnmanagedType.LPWStr)] out string v);
    void WebMessageAsJson();
    void TryGetWebMessageAsString([MarshalAs(UnmanagedType.LPWStr)] out string v);
}

[ComImport, Guid("5b495469-e119-438a-9b18-7604f25f2e49"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface ICoreWebView2NavigationStartingEventArgs
{
    void Uri([MarshalAs(UnmanagedType.LPWStr)] out string v);
    void IsUserInitiated();
    void IsRedirected();
    void RequestHeaders();
    void Cancel();
    void SetCancel(int v);
    void NavigationId();
}

[ComImport, Guid("34acb11c-fc37-4418-9132-f9c21d1eafb9"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface ICoreWebView2NewWindowRequestedEventArgs
{
    void Uri();
    void SetNewWindow();
    void NewWindow();
    void SetHandled(int v);
    void Handled();
    void IsUserInitiated();
    void GetDeferral();
    void WindowFeatures();
}

[ComImport, Guid("4e8a3389-c9d8-4bd2-b6b5-124fee6cc14d"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler
{
    void Invoke(int hr, ICoreWebView2Environment e);
}

[ComImport, Guid("6c4819f3-c9b7-4260-8127-c9f5bde7f68c"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface ICoreWebView2CreateCoreWebView2ControllerCompletedHandler
{
    void Invoke(int hr, ICoreWebView2Controller c);
}

[ComImport, Guid("ab00b74c-15f1-4646-80e8-e76341d25d71"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface ICoreWebView2WebResourceRequestedEventHandler
{
    void Invoke(ICoreWebView2 w, ICoreWebView2WebResourceRequestedEventArgs a);
}

[ComImport, Guid("57213f19-00e6-49fa-8e07-898ea01ecbd2"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface ICoreWebView2WebMessageReceivedEventHandler
{
    void Invoke(ICoreWebView2 w, ICoreWebView2WebMessageReceivedEventArgs a);
}

[ComImport, Guid("9adbe429-f36d-432b-9ddc-f8881fbd76e3"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface ICoreWebView2NavigationStartingEventHandler
{
    void Invoke(ICoreWebView2 w, ICoreWebView2NavigationStartingEventArgs a);
}

[ComImport, Guid("d4c185fe-c81c-4989-97af-2d3fa7ab5651"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface ICoreWebView2NewWindowRequestedEventHandler
{
    void Invoke(ICoreWebView2 w, ICoreWebView2NewWindowRequestedEventArgs a);
}
