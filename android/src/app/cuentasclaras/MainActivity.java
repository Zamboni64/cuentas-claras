package app.cuentasclaras;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ComponentName;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.provider.MediaStore;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/* Abre la misma app web. Lo único propio de Android es elegir o tomar la foto y pasarle los datos al widget. */
public class MainActivity extends Activity {
  private WebView web;
  private ValueCallback<Uri[]> espera;
  private Uri fotoCamara;

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    web = new WebView(this);
    setContentView(web);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setAllowFileAccess(false);
    s.setAllowContentAccess(false);
    web.setBackgroundColor(0);
    web.addJavascriptInterface(new Puente(), "CuentasAndroid");
    web.setWebViewClient(new WebViewClient() {
      // Solo la app se abre aquí dentro: así ninguna otra página puede hablar con el widget.
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        if (r.getUrl().toString().startsWith(Config.URL)) return false;
        try { startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl())); } catch (ActivityNotFoundException e) { /* no hay con qué abrirlo */ }
        return true;
      }
      @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
        if (!r.isForMainFrame()) return;
        v.loadDataWithBaseURL(null, "<meta name=viewport content='width=device-width'><meta name=color-scheme content='light dark'>"
          + "<body style='font:17px sans-serif;padding:32px 24px'><h2>Sin conexión</h2><p>Revise el internet del teléfono.</p>"
          + "<p><a href='" + Config.URL + "' style='font-weight:bold;line-height:48px'>Intentar de nuevo</a></p>", "text/html", "utf-8", null);
      }
    });
    web.setWebChromeClient(new WebChromeClient() {
      @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
        if (espera != null) espera.onReceiveValue(null);
        espera = cb; fotoCamara = null;
        Intent i;
        if (p.isCaptureEnabled()) {
          fotoCamara = FotoProvider.nueva(MainActivity.this);
          i = new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, fotoCamara);
          i.setClipData(ClipData.newRawUri("", fotoCamara));
          i.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
        } else {
          i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*");
        }
        try { startActivityForResult(i, 1); return true; }
        catch (ActivityNotFoundException e) { espera = null; return false; }
      }
    });
    web.loadUrl(Config.URL);
  }

  @Override protected void onActivityResult(int codigo, int resultado, Intent datos) {
    if (codigo != 1 || espera == null) return;
    Uri u = null;
    if (resultado == RESULT_OK) u = fotoCamara != null ? fotoCamara : datos != null ? datos.getData() : null;
    espera.onReceiveValue(u == null ? null : new Uri[] { u });
    espera = null;
  }

  @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }

  /* Lo que la página puede pedirle a Android. */
  private class Puente {
    @JavascriptInterface public void actualizar(String json) { Datos.guardarDesdeApp(getApplicationContext(), json); }
    @JavascriptInterface public void borrar() { Datos.borrar(getApplicationContext()); }
    @JavascriptInterface public boolean ponerWidget() {
      AppWidgetManager m = getSystemService(AppWidgetManager.class);
      return m.isRequestPinAppWidgetSupported() && m.requestPinAppWidget(new ComponentName(MainActivity.this, WidgetSaldo.class), null, null);
    }
  }
}
