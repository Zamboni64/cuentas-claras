/* Conexión con Firebase: inicio de sesión, lectura en vivo y escrituras.
   Todas las escrituras van en transacciones: necesitan internet y se guardan completas o no se guardan.
   Así un pago nunca queda sin su foto ni se envía dos veces. */
const VERSION_SDK = "10.12.2";
const BASE = "https://www.gstatic.com/firebasejs/" + VERSION_SDK + "/";
// Pruebas en este computador con el emulador de Firebase: http://localhost:8000/?emulador=1
const EMULADOR = location.hostname === "localhost" && new URLSearchParams(location.search).has("emulador");

let A = null, F = null, auth = null, db = null, escuchas = [];
const estado = { fase: "cargando", correo: "", uid: "", rol: "", deuda: null, pagos: null, error: "" };

function avisar() { window.CC.alCambiar(Object.assign({}, estado)); }
function dejarDeEscuchar() { escuchas.forEach(function (f) { f(); }); escuchas = []; }

const MENSAJES = {
  "auth/invalid-credential": "Correo o contraseña incorrectos.", "auth/wrong-password": "Correo o contraseña incorrectos.",
  "auth/user-not-found": "Correo o contraseña incorrectos.", "auth/invalid-email": "Ese correo no es válido.",
  "auth/user-disabled": "Esta cuenta está desactivada.", "auth/missing-password": "Escriba la contraseña.",
  "auth/network-request-failed": "No hay conexión a internet.", "auth/too-many-requests": "Demasiados intentos. Espere unos minutos.",
  "auth/operation-not-allowed": "El inicio con correo y contraseña no está activado en Firebase.",
  "unavailable": "No hay conexión a internet. Intente de nuevo cuando vuelva la señal.",
  "deadline-exceeded": "La conexión está muy lenta. Intente de nuevo.",
  "permission-denied": "La nube no permitió este cambio.",
  "resource-exhausted": "Se alcanzó el límite gratuito de hoy. Intente mañana."
};
function traducir(e) {
  if (e && e.propio) return e;
  const c = (e && e.code) || "";
  return new Error(MENSAJES[c] || "No se pudo completar. [" + (c || (e && e.message) || "error desconocido") + "]");
}
function propio(texto) { const e = new Error(texto); e.propio = true; return e; }
async function intentar(tarea) {
  if (!auth) throw new Error("La conexión todavía no está lista. Intente de nuevo.");
  if (!navigator.onLine) throw new Error(MENSAJES.unavailable);
  try { return await tarea(); } catch (e) { throw traducir(e); }
}

function pagoDe(d) {
  const r = d.data({ serverTimestamps: "estimate" });
  return { id: d.id, valor: r.valor, fecha: r.fecha, estado: r.estado, motivo: r.motivo, porRol: r.porRol,
    mini: r.mini ? r.mini.toUint8Array() : null, creado: r.creado ? r.creado.toMillis() : 0 };
}
function alFallar(e) {
  if (!auth.currentUser) return; // se cerró la sesión mientras escuchaba
  estado.error = traducir(e).message; avisar();
}

function escuchar(uid) {
  dejarDeEscuchar();
  let abierta = false;
  escuchas.push(F.onSnapshot(F.doc(db, "miembros", uid), { includeMetadataChanges: true }, function (s) {
    if (!s.exists()) {
      if (!s.metadata.fromCache) { estado.fase = "sinAcceso"; avisar(); }
      return; // sin internet y sin copia guardada: se espera la respuesta de la nube
    }
    estado.rol = s.data().rol;
    if (abierta) return;
    abierta = true;
    escuchas.push(F.onSnapshot(F.doc(db, "deuda", "actual"), { includeMetadataChanges: true }, function (d) {
      if (!d.exists() && d.metadata.fromCache) return;
      estado.deuda = d.exists() ? d.data() : null; estado.fase = "lista"; avisar();
    }, alFallar));
    escuchas.push(F.onSnapshot(F.collection(db, "pagos"), { includeMetadataChanges: true }, function (q) {
      if (q.empty && q.metadata.fromCache) return;
      estado.pagos = q.docs.map(pagoDe); avisar();
    }, alFallar));
  }, alFallar));
}

window.Nube = {
  entrar: function (correo, clave) { return intentar(function () { return A.signInWithEmailAndPassword(auth, correo, clave); }); },
  recuperar: function (correo) { return intentar(function () { auth.languageCode = "es"; return A.sendPasswordResetEmail(auth, correo); }); },
  // Al salir también se borra la copia guardada en el dispositivo.
  salir: async function () {
    dejarDeEscuchar();
    await A.signOut(auth);
    try { await F.terminate(db); await F.clearIndexedDbPersistence(db); } catch (e) { /* otra pestaña la está usando */ }
    location.reload();
  },
  configurar: function (d) { return intentar(function () {
    const ref = F.doc(db, "deuda", "actual");
    return F.runTransaction(db, async function (t) { t.set(ref, d); });
  }); },
  /* Lo que necesita el widget de Android para consultar el saldo sin abrir la app.
     Usa la misma sesión y las mismas reglas; queda en el almacenamiento privado de la app. */
  paraWidget: function () {
    const cfg = auth.app.options;
    return { sesion: auth.currentUser ? auth.currentUser.refreshToken : "",
      urlSesion: (EMULADOR ? "http://localhost:9099/" : "https://") + "securetoken.googleapis.com/v1/token?key=" + cfg.apiKey,
      urlDatos: (EMULADOR ? "http://localhost:8080" : "https://firestore.googleapis.com") + "/v1/projects/" + cfg.projectId + "/databases/(default)/documents" };
  },
  nuevoId: function () { return F.doc(F.collection(db, "pagos")).id; },
  /* El id se crea al empezar el formulario: si se corta la señal y se reintenta, el pago no se duplica. */
  registrar: function (p) { return intentar(function () {
    const ref = F.doc(db, "pagos", p.id), refFoto = F.doc(db, "fotos", p.id), aprobado = estado.rol === "acreedor";
    return F.runTransaction(db, async function (t) {
      if ((await t.get(ref)).exists()) return; // el intento anterior sí había llegado
      t.set(ref, { valor: p.valor, fecha: p.fecha, estado: aprobado ? "aprobado" : "pendiente", motivo: "",
        por: estado.uid, porRol: estado.rol, mini: p.foto ? F.Bytes.fromUint8Array(p.foto.mini) : null,
        creado: F.serverTimestamp(), decidido: aprobado ? F.serverTimestamp() : null });
      if (p.foto) t.set(refFoto, { datos: F.Bytes.fromUint8Array(p.foto.datos), por: estado.uid });
    });
  }); },
  /* `antes` es el estado que se veía en pantalla: si cambió en otro dispositivo, no se pisa. */
  decidir: function (id, antes, nuevo, motivo) { return intentar(function () {
    const ref = F.doc(db, "pagos", id);
    return F.runTransaction(db, async function (t) {
      const s = await t.get(ref);
      if (!s.exists() || s.data().estado !== antes) throw propio("Este pago ya había cambiado. Revise su estado.");
      const c = { estado: nuevo, decidido: F.serverTimestamp() };
      if (nuevo === "rechazado") c.motivo = motivo;
      t.update(ref, c);
    });
  }); },
  cambiarFecha: function (id, fecha) { return intentar(function () {
    const ref = F.doc(db, "pagos", id);
    return F.runTransaction(db, async function (t) { t.update(ref, { fecha: fecha }); });
  }); },
  foto: async function (id) {
    try {
      const s = await F.getDoc(F.doc(db, "fotos", id));
      if (!s.exists()) throw propio("No se encontró la foto.");
      return s.data().datos.toUint8Array();
    } catch (e) { throw traducir(e); }
  }
};

(async function iniciar() {
  const cfg = EMULADOR ? { apiKey: "demo", projectId: "demo-cuentas" } : window.FIREBASE_CONFIG;
  if (!cfg || !cfg.apiKey) { estado.fase = "sinConfig"; avisar(); return; }
  try {
    const [app, a, f] = await Promise.all([import(BASE + "firebase-app.js"), import(BASE + "firebase-auth.js"), import(BASE + "firebase-firestore.js")]);
    A = a; F = f;
    const fb = app.initializeApp(cfg);
    // Sin ventanas emergentes de Google: solo correo y contraseña.
    auth = A.initializeAuth(fb, { persistence: [A.indexedDBLocalPersistence, A.browserLocalPersistence] });
    db = F.initializeFirestore(fb, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) });
    if (EMULADOR) { A.connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true }); F.connectFirestoreEmulator(db, "127.0.0.1", 8080); }
    A.onAuthStateChanged(auth, function (u) {
      dejarDeEscuchar();
      Object.assign(estado, { fase: u ? "cargando" : "sinSesion", correo: u ? u.email : "", uid: u ? u.uid : "", rol: "", deuda: null, pagos: null, error: "" });
      avisar();
      if (u) escuchar(u.uid);
    });
  } catch (e) {
    estado.fase = "error"; avisar();
  }
})();
