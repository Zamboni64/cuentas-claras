/* Service worker: guarda los archivos de la app en el dispositivo para que abra sin internet.
   Cada vez que publique un cambio, suba VERSION aquí y VERSION_APP en js/app.js, con el mismo número.

   Las cachés se comparten con las demás apps publicadas en la misma dirección. Por eso esta app solo borra
   las suyas (las que empiezan por PREFIJO) y, si otra app borró las de aquí, las vuelve a llenar. */
const VERSION = "1.0";
const PREFIJO = "cuentas-claras-";
const CACHE = PREFIJO + "app-" + VERSION;
const CACHE_FIREBASE = PREFIJO + "firebase";
const ARCHIVOS = [
  "./", "index.html", "css/estilos.css",
  "js/motor.js", "js/foto.js", "js/app.js", "js/firebase-config.js", "js/nube.js",
  "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png"
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE)
    .then((c) => c.addAll(ARCHIVOS.map((u) => new Request(u, { cache: "reload" }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((nombres) => Promise.all(nombres.filter((n) => n.startsWith(PREFIJO) && n !== CACHE && n !== CACHE_FIREBASE).map((n) => caches.delete(n))))
    .then(() => self.clients.claim()));
});

async function desdeCache(nombre, pedido) {
  const cache = await caches.open(nombre);
  const guardado = await cache.match(pedido, { ignoreSearch: true });
  if (guardado) return guardado;
  const resp = await fetch(pedido);
  if (resp.ok) cache.put(pedido, resp.clone());
  return resp;
}

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  if (url.origin === "https://www.gstatic.com" && url.pathname.startsWith("/firebasejs/")) e.respondWith(desdeCache(CACHE_FIREBASE, e.request));
  else if (url.origin === location.origin) e.respondWith(desdeCache(CACHE, e.request));
});
