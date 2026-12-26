package app.cuentasclaras;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.File;
import java.io.FileNotFoundException;

/* Presta a la cámara un único archivo temporal donde dejar la foto. */
public class FotoProvider extends ContentProvider {
  private static File archivo(Context c) { return new File(c.getCacheDir(), "comprobante.jpg"); }

  static Uri nueva(Context c) {
    archivo(c).delete();
    return Uri.parse("content://app.cuentasclaras.foto/" + System.currentTimeMillis() + ".jpg");
  }
  @Override public ParcelFileDescriptor openFile(Uri u, String modo) throws FileNotFoundException {
    return ParcelFileDescriptor.open(archivo(getContext()), ParcelFileDescriptor.parseMode(modo));
  }
  @Override public Cursor query(Uri u, String[] col, String s, String[] a, String o) {
    MatrixCursor m = new MatrixCursor(new String[] { OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE });
    m.addRow(new Object[] { "comprobante.jpg", archivo(getContext()).length() });
    return m;
  }
  @Override public String getType(Uri u) { return "image/jpeg"; }
  @Override public boolean onCreate() { return true; }
  @Override public Uri insert(Uri u, ContentValues v) { return null; }
  @Override public int delete(Uri u, String s, String[] a) { return 0; }
  @Override public int update(Uri u, ContentValues v, String s, String[] a) { return 0; }
}
