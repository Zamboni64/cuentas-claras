package app.cuentasclaras;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;

/* Actualiza el widget cada tres horas, cuando haya internet. Android decide el momento exacto. */
public class ActualizarJob extends JobService {
  private static final int PERIODICO = 1, AHORA = 2;

  static void programar(Context c, boolean ahora) {
    JobScheduler j = c.getSystemService(JobScheduler.class);
    ComponentName s = new ComponentName(c, ActualizarJob.class);
    if (j.getPendingJob(PERIODICO) == null)
      j.schedule(new JobInfo.Builder(PERIODICO, s).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPeriodic(3 * 3600 * 1000L).build());
    if (ahora) j.schedule(new JobInfo.Builder(AHORA, s).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).build());
  }
  static void cancelar(Context c) { c.getSystemService(JobScheduler.class).cancelAll(); }

  @Override public boolean onStartJob(final JobParameters p) {
    new Thread(() -> jobFinished(p, !Datos.consultar(getApplicationContext()))).start();
    return true;
  }
  @Override public boolean onStopJob(JobParameters p) { return true; }
}
