package app.cuentasclaras;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;
import java.text.DateFormat;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/* El widget: saldo, próximo pago y cuándo se actualizó. Al tocarlo abre la app. */
public class WidgetSaldo extends AppWidgetProvider {
  private static final String[] MESES = { "ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic" };

  @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { dibujar(c); ActualizarJob.programar(c, true); }
  @Override public void onDisabled(Context c) { ActualizarJob.cancelar(c); }

  static void dibujar(Context c) {
    AppWidgetManager m = AppWidgetManager.getInstance(c);
    ComponentName yo = new ComponentName(c, WidgetSaldo.class);
    if (m.getAppWidgetIds(yo).length == 0) return;
    SharedPreferences p = Datos.prefs(c);
    RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);
    if (!p.contains("saldo")) {
      poner(v, "Cuentas Claras", "$ ———", "Toque para iniciar sesión", "");
    } else {
      long saldo = p.getLong("saldo", 0);
      boolean acreedor = "acreedor".equals(p.getString("rol", ""));
      String hora = DateFormat.getDateTimeInstance(DateFormat.SHORT, DateFormat.SHORT, new Locale("es", "CO")).format(new Date(p.getLong("hora", 0)));
      poner(v, saldo <= 0 ? "Deuda saldada" : acreedor ? "Le deben" : "Usted debe", dinero(saldo), saldo <= 0 ? "" : proximo(p.getString("proximo", "")),
        p.getString("sesion", "").isEmpty() ? "Abra la app para actualizar" : "Actualizado " + hora);
    }
    v.setOnClickPendingIntent(R.id.caja, PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class), PendingIntent.FLAG_IMMUTABLE));
    m.updateAppWidget(yo, v);
  }

  private static void poner(RemoteViews v, String rotulo, String saldo, String proximo, String hora) {
    v.setTextViewText(R.id.rotulo, rotulo); v.setTextViewText(R.id.saldo, saldo);
    v.setTextViewText(R.id.proximo, proximo); v.setTextViewText(R.id.hora, hora);
  }
  static String dinero(long n) { return "$ " + String.format(Locale.US, "%,d", n).replace(',', '.'); }
  static String proximo(String f) {
    if (f.length() != 10) return "Sin fecha de próximo pago";
    String hoy = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
    if (f.equals(hoy)) return "Próximo pago: hoy";
    return (f.compareTo(hoy) < 0 ? "Pago previsto: " : "Próximo pago: ")
      + Integer.parseInt(f.substring(8)) + " " + MESES[Integer.parseInt(f.substring(5, 7)) - 1] + " " + f.substring(0, 4);
  }
}
