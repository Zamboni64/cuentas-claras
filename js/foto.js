/* Comprime la foto en el teléfono antes de enviarla.
   Al volver a dibujarla en un canvas también se pierden los datos ocultos, como la ubicación. */
(function () {
  "use strict";
  var MAX_BYTES = 700 * 1000; // las reglas aceptan hasta 716.800; Firestore, 1 MB por documento

  function cargar(archivo) {
    return new Promise(function (bien, mal) {
      var url = URL.createObjectURL(archivo), img = new Image();
      img.onload = function () { URL.revokeObjectURL(url); bien(img); };
      img.onerror = function () { URL.revokeObjectURL(url); mal(new Error("No se pudo abrir esa foto. Pruebe con otra o tome una nueva.")); };
      img.src = url;
    });
  }
  function aJpeg(lienzo, calidad) {
    return new Promise(function (bien, mal) {
      lienzo.toBlob(function (b) { if (b) bien(b); else mal(new Error("No se pudo procesar la foto. Pruebe con otra.")); }, "image/jpeg", calidad);
    });
  }
  function lienzoDe(ancho, alto) {
    var c = document.createElement("canvas"); c.width = Math.max(1, Math.round(ancho)); c.height = Math.max(1, Math.round(alto));
    var x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); // fondo para imágenes transparentes
    return c;
  }
  function bytes(blob) { return new Response(blob).arrayBuffer().then(function (b) { return new Uint8Array(b); }); }

  /* Devuelve { datos, mini }: la foto de máximo 700 KB y una miniatura cuadrada para el historial. */
  async function comprimir(archivo) {
    var img = await cargar(archivo), w = img.naturalWidth, h = img.naturalHeight;
    if (!w || !h) throw new Error("No se pudo abrir esa foto. Pruebe con otra.");
    var lado = 1600, calidad = 0.82, blob = null;
    for (var i = 0; i < 10; i++) {
      var f = Math.min(1, lado / Math.max(w, h)), c = lienzoDe(w * f, h * f);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      blob = await aJpeg(c, calidad);
      if (blob.size <= MAX_BYTES) break;
      if (calidad > 0.6) calidad -= 0.1; else lado = Math.round(lado * 0.8);
    }
    if (blob.size > MAX_BYTES) throw new Error("La foto es demasiado pesada. Pruebe con otra.");
    var m = lienzoDe(120, 120), corte = Math.min(w, h);
    m.getContext("2d").drawImage(img, (w - corte) / 2, (h - corte) / 2, corte, corte, 0, 0, 120, 120);
    return { datos: await bytes(blob), mini: await bytes(await aJpeg(m, 0.7)) };
  }
  window.Foto = { comprimir: comprimir };
})();
