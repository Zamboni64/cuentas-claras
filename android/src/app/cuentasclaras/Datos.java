package app.cuentasclaras;

import android.content.Context;
import android.content.SharedPreferences;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/* Los últimos datos conocidos, en el almacenamiento privado de la app, y su consulta sin abrirla. */
final class Datos {
  private Datos() {}

  static SharedPreferences prefs(Context c) { return c.getSharedPreferences("widget", Context.MODE_PRIVATE); }

  static synchronized void guardarDesdeApp(Context c, String json) {
    try {
      JSONObject o = new JSONObject(json);
      prefs(c).edit().putString("sesion", o.getString("sesion")).putString("urlSesion", o.getString("urlSesion"))
        .putString("urlDatos", o.getString("urlDatos")).putString("rol", o.getString("rol")).putLong("saldo", o.getLong("saldo"))
        .putString("proximo", o.getString("proximoPago")).putLong("hora", System.currentTimeMillis()).commit();
      WidgetSaldo.dibujar(c);
    } catch (JSONException e) { /* datos incompletos: se conserva lo anterior */ }
  }

  static synchronized void borrar(Context c) {
    if (prefs(c).getAll().isEmpty()) return;
    prefs(c).edit().clear().commit();
    WidgetSaldo.dibujar(c);
  }

  /* Consulta el saldo con la sesión de la app. Devuelve false si conviene reintentar. */
  static boolean consultar(Context c) {
    SharedPreferences p = prefs(c);
    String sesion = p.getString("sesion", "");
    if (sesion.isEmpty()) return true;
    try {
      JSONObject t = new JSONObject(pedir(p.getString("urlSesion", ""), null, "application/x-www-form-urlencoded",
        "grant_type=refresh_token&refresh_token=" + URLEncoder.encode(sesion, "UTF-8")));
      String llave = t.getString("id_token"), base = p.getString("urlDatos", "");
      JSONObject deuda = new JSONObject(pedir(base + "/deuda/actual", llave, null, null)).getJSONObject("fields");
      // Solo se pide el valor de los pagos aprobados, no las fotos.
      JSONArray pagos = new JSONArray(pedir(base + ":runQuery", llave, "application/json",
        "{\"structuredQuery\":{\"select\":{\"fields\":[{\"fieldPath\":\"valor\"}]},\"from\":[{\"collectionId\":\"pagos\"}],"
        + "\"where\":{\"fieldFilter\":{\"field\":{\"fieldPath\":\"estado\"},\"op\":\"EQUAL\",\"value\":{\"stringValue\":\"aprobado\"}}}}}"));
      long saldo = deuda.getJSONObject("montoInicial").getLong("integerValue");
      for (int i = 0; i < pagos.length(); i++) {
        JSONObject d = pagos.getJSONObject(i).optJSONObject("document");
        if (d != null) saldo -= d.getJSONObject("fields").getJSONObject("valor").getLong("integerValue");
      }
      JSONObject px = deuda.optJSONObject("proximoPago");
      synchronized (Datos.class) {
        if (!sesion.equals(p.getString("sesion", ""))) return true; // cerró sesión mientras se consultaba
        p.edit().putLong("saldo", saldo).putString("proximo", px == null || saldo <= 0 ? "" : px.optString("stringValue"))
          .putString("sesion", t.optString("refresh_token", sesion)).putLong("hora", System.currentTimeMillis()).commit();
        WidgetSaldo.dibujar(c);
      }
      return true;
    } catch (SesionVencida e) {
      synchronized (Datos.class) {
        if (sesion.equals(p.getString("sesion", ""))) { p.edit().putString("sesion", "").commit(); WidgetSaldo.dibujar(c); }
      }
      return true;
    } catch (IOException | JSONException e) { return false; }
  }

  private static class SesionVencida extends IOException {}

  private static String pedir(String url, String llave, String tipo, String cuerpo) throws IOException {
    HttpURLConnection h = (HttpURLConnection) new URL(url).openConnection();
    try {
      h.setConnectTimeout(15000); h.setReadTimeout(15000);
      if (llave != null) h.setRequestProperty("Authorization", "Bearer " + llave);
      if (cuerpo != null) {
        h.setDoOutput(true); h.setRequestProperty("Content-Type", tipo);
        h.getOutputStream().write(cuerpo.getBytes("UTF-8"));
      }
      int r = h.getResponseCode();
      // 400 al renovar la sesión: cambió la contraseña o se cerró la cuenta. 403: le quitaron el permiso.
      if ((llave == null && r == 400) || r == 403) throw new SesionVencida();
      if (r != 200) throw new IOException("HTTP " + r);
      InputStream e = h.getInputStream(); ByteArrayOutputStream s = new ByteArrayOutputStream(); byte[] b = new byte[8192];
      for (int n; (n = e.read(b)) > 0; ) s.write(b, 0, n);
      return s.toString("UTF-8");
    } finally { h.disconnect(); }
  }
}
