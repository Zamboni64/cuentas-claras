/* La interfaz: dibuja las pantallas y responde a los botones. Los datos llegan de nube.js por CC.alCambiar. */
(function () {
  "use strict";
  var VERSION_APP = "1.1";
  var M = window.Motor;
  function $(id) { return document.getElementById(id); }

  var est = { fase: "cargando" }, cuenta = null, pestana = "inicio", editandoDatos = false;
  var foto = null, idPago = "", procesando = 0, enviando = false, minis = {};

  function esc(t) { return String(t).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function acreedor() { return est.rol === "acreedor"; }
  function urlDe(bytes) { return URL.createObjectURL(new Blob([bytes], { type: "image/jpeg" })); }
  function pagoPorId(id) { return cuenta.lista.filter(function (p) { return p.id === id; })[0]; }

  var relojAviso = null;
  function avisar(texto) {
    $("aviso").textContent = texto; $("aviso").hidden = false;
    clearTimeout(relojAviso); relojAviso = setTimeout(function () { $("aviso").hidden = true; }, 6000);
    window.scrollTo(0, 0);
  }

  /* ---------- Qué pantalla se ve ---------- */
  var MENSAJES = {
    cargando: ["Cargando…", "Si tarda, revise la conexión a internet."],
    sinConfig: ["Falta conectar Firebase", "Complete js/firebase-config.js con los identificadores del proyecto."],
    error: ["No se pudo conectar", "Revise la conexión a internet y vuelva a abrir la app."],
    sinAcceso: ["Esta cuenta no tiene acceso", "Pídale a quien administra la app que la autorice."],
    sinDatos: ["Todavía no hay datos", "Quien prestó la plata debe entrar primero y escribir los datos de la deuda."]
  };
  function pantalla() {
    if (est.fase === "sinSesion") return "entrar";
    if (est.fase !== "lista") return est.fase;
    if (!est.deuda) return acreedor() ? "datos" : "sinDatos";
    if (!est.pagos) return "cargando";
    return editandoDatos ? "datos" : "app";
  }

  function dibujar() {
    var p = pantalla(), msg = MENSAJES[p];
    $("p-mensaje").hidden = !msg;
    if (msg) { $("msgTitulo").textContent = msg[0]; $("msgTexto").textContent = msg[1]; $("msgSalir").hidden = p !== "sinAcceso" && p !== "sinDatos"; }
    $("p-entrar").hidden = p !== "entrar";
    $("p-datos").hidden = p !== "datos";
    $("cCancelar").hidden = !est.deuda;
    $("tabs").hidden = p !== "app";
    ["inicio", "registrar", "historial", "mas"].forEach(function (t) { $("tab-" + t).hidden = p !== "app" || t !== pestana; });
    document.querySelectorAll("#tabs button").forEach(function (b) {
      if (b.dataset.tab === pestana) { b.setAttribute("aria-current", "page"); } else b.removeAttribute("aria-current");
    });
    $("sinRed").hidden = navigator.onLine;
    $("errorNube").hidden = !est.error; $("errorNube").textContent = est.error || "";
    $("quien").textContent = est.deuda ? (acreedor() ? est.deuda.nombreAcreedor : est.deuda.nombreDeudor) : "";
    if (est.deuda && est.pagos) { cuenta = M.calcular(est.deuda.montoInicial, est.pagos); dibujarCuenta(); }
  }

  /* Solo en la app de Android: le pasa al widget el saldo y el próximo pago. */
  var android = window.CuentasAndroid;
  function avisarWidget(proximo) {
    if (!android || !window.Nube) return;
    android.actualizar(JSON.stringify(Object.assign({ saldo: cuenta.saldo, proximoPago: proximo, rol: est.rol }, window.Nube.paraWidget())));
  }

  function dibujarCuenta() {
    var d = est.deuda, saldada = cuenta.saldo <= 0;
    $("hLab").textContent = saldada ? "Deuda saldada" : acreedor() ? d.nombreDeudor + " le debe" : "Usted le debe a " + d.nombreAcreedor;
    $("hSaldo").textContent = M.money(cuenta.saldo);
    $("hSub").textContent = "de " + M.money(d.montoInicial) + " · " + Math.floor(cuenta.avance) + " % pagado";
    $("hBar").style.width = cuenta.avance + "%";
    $("sPagado").textContent = M.money(cuenta.pagado);
    $("sPorAprobar").textContent = M.money(cuenta.porAprobar);

    var px = saldada ? "" : d.proximoPago || "", vencido = px && px < M.hoy();
    $("proximo").hidden = !px;
    $("proximo").className = "note " + (vencido ? "warn" : "plain");
    $("proximo").textContent = !px ? "" : px === M.hoy() ? "El próximo pago es hoy." : (vencido ? "El pago estaba previsto para el " : "Próximo pago: ") + M.fechaCorta(px) + (vencido ? "." : "");
    avisarWidget(px);

    var recientes = cuenta.lista.slice().reverse();
    var pend = recientes.filter(function (p) { return p.estado === "pendiente"; });
    $("cPendientes").hidden = !pend.length;
    $("pTitulo").textContent = acreedor() ? "Pagos por aprobar" : "Pagos en espera de aprobación";
    $("lPendientes").innerHTML = pend.map(htmlPago).join("");
    $("lHistorial").innerHTML = recientes.length ? recientes.map(htmlPago).join("") : '<p class="empty">Todavía no hay pagos registrados.</p>';
    $("globo").hidden = !(acreedor() && pend.length); $("globo").textContent = pend.length;

    $("rFotoRotulo").textContent = acreedor() ? "Foto del comprobante (opcional)" : "Foto del comprobante";
    $("rAyuda").textContent = acreedor() ? "Este pago queda aprobado de una vez." : "El pago queda pendiente hasta que " + d.nombreAcreedor + " lo apruebe.";
    $("irRegistrar").hidden = saldada;
    $("mDatos").hidden = !acreedor();
    $("mCorreo").textContent = est.correo;
  }

  var ESTADOS = { pendiente: ["warn", "Pendiente"], aprobado: ["ok", "Aprobado"], rechazado: ["bad", "Rechazado"] };
  function htmlPago(p) {
    var e = ESTADOS[p.estado], quien = p.porRol === "acreedor" ? est.deuda.nombreAcreedor : est.deuda.nombreDeudor, id = esc(p.id);
    if (p.mini && !minis[p.id]) minis[p.id] = urlDe(p.mini);
    var h = '<div class="pago" data-id="' + id + '"><div class="cab">' +
      (p.mini ? '<button type="button" class="mini-foto" data-que="foto" aria-label="Ver la foto del pago"><img alt="" src="' + minis[p.id] + '"></button>' : '<div class="sin-foto">Sin foto</div>') +
      '<div class="tx"><b class="num">' + M.money(p.valor) + "</b><span>" + M.fechaCorta(p.fecha) + "</span><span>Registró " + esc(quien) + "</span></div>" +
      '<span class="pill ' + e[0] + '">' + e[1] + "</span></div>";
    if (p.saldoDespues !== null) h += '<div class="saldo"><span class="muted">Saldo después de este pago</span><b class="num">' + M.money(p.saldoDespues) + "</b></div>";
    if (p.estado === "rechazado") h += '<div class="motivo"><span class="muted">Motivo:</span> ' + esc(p.motivo) + "</div>";
    if (acreedor()) {
      if (p.estado === "pendiente") h += '<div class="fila"><button type="button" class="ghost rechazar" data-que="rechazar">Rechazar</button><button type="button" class="primary" data-que="aprobar">Aprobar</button></div>';
      h += '<button type="button" class="link" data-que="fecha">Cambiar fecha</button>';
      if (p.estado === "aprobado") h += ' <button type="button" class="link" data-que="rechazar">Anular aprobación</button>';
    }
    return h + "</div>";
  }

  /* ---------- Formularios ---------- */
  // Bloquea el botón mientras se envía y muestra el error en su sitio.
  function enviar(form, cajaError, tarea) {
    var b = form.querySelector("[type=submit]"), texto = b.textContent;
    if (enviando) return Promise.resolve(false);
    enviando = true; $(cajaError).textContent = ""; b.disabled = true; b.textContent = "Un momento…";
    return Promise.resolve().then(tarea).then(function () { return true; }, function (e) { $(cajaError).textContent = e.message; return false; })
      .then(function (ok) { enviando = false; b.disabled = false; b.textContent = texto; return ok; });
  }
  function falla(texto) { throw new Error(texto); }

  document.addEventListener("input", function (ev) {
    if (!ev.target.classList.contains("plata")) return;
    var n = M.leerValor(ev.target.value.slice(0, 20));
    ev.target.value = n ? M.money(n) : "";
  });

  $("fEntrar").addEventListener("submit", function (ev) {
    ev.preventDefault();
    enviar(this, "eError", function () {
      var correo = $("eCorreo").value.trim();
      if (!correo) falla("Escriba su correo.");
      if (!$("eClave").value) falla("Escriba la contraseña.");
      return window.Nube.entrar(correo, $("eClave").value);
    }).then(function (ok) { if (ok) $("eClave").value = ""; });
  });
  $("eOlvide").addEventListener("click", function () {
    enviar($("fEntrar"), "eError", function () {
      var correo = $("eCorreo").value.trim();
      if (!correo) falla("Escriba primero su correo y vuelva a tocar aquí.");
      return window.Nube.recuperar(correo);
    }).then(function (ok) { if (ok) avisar("Si ese correo tiene cuenta, le llegará un enlace para poner una contraseña. Revise también el correo no deseado."); });
  });

  $("fDatos").addEventListener("submit", function (ev) {
    ev.preventDefault();
    enviar(this, "cError", function () {
      var d = { nombreAcreedor: $("cAcreedor").value.trim(), nombreDeudor: $("cDeudor").value.trim(), montoInicial: M.leerValor($("cMonto").value), proximoPago: $("cProximo").value };
      if (!d.nombreAcreedor || !d.nombreDeudor) falla("Escriba los dos nombres.");
      if (!d.montoInicial) falla("Escriba el monto inicial.");
      if (d.montoInicial > 1000000000) falla("El monto es demasiado grande.");
      if (est.deuda && cuenta && d.montoInicial < cuenta.pagado) falla("El monto no puede ser menor que lo ya pagado (" + M.money(cuenta.pagado) + ").");
      return window.Nube.configurar(d);
    }).then(function (ok) { if (ok) { editandoDatos = false; dibujar(); avisar("Datos guardados."); } });
  });
  $("cCancelar").addEventListener("click", function () { editandoDatos = false; dibujar(); });
  $("mDatos").addEventListener("click", function () {
    $("cAcreedor").value = est.deuda.nombreAcreedor; $("cDeudor").value = est.deuda.nombreDeudor; $("cMonto").value = M.money(est.deuda.montoInicial);
    $("cProximo").value = est.deuda.proximoPago || "";
    $("cError").textContent = ""; editandoDatos = true; dibujar();
  });

  /* ---------- Registrar un pago ---------- */
  function quitarFoto() { if ($("rVista").src) URL.revokeObjectURL($("rVista").src); $("rVista").removeAttribute("src"); $("rVista").hidden = true; foto = null; }
  function limpiarPago() { quitarFoto(); idPago = ""; $("rValor").value = ""; $("rFecha").value = M.hoy(); $("rError").textContent = ""; }
  function elegirFoto(ev) {
    var archivo = ev.target.files[0]; ev.target.value = "";
    if (!archivo || enviando) return;
    var turno = ++procesando;
    quitarFoto(); $("rError").textContent = ""; $("rEnviar").disabled = true; $("rEnviar").textContent = "Preparando la foto…";
    window.Foto.comprimir(archivo).then(function (f) {
      if (turno !== procesando) return;
      foto = f; $("rVista").src = urlDe(f.datos); $("rVista").hidden = false;
    }, function (e) { if (turno === procesando) $("rError").textContent = e.message; }).then(function () {
      if (turno !== procesando) return;
      $("rEnviar").disabled = false; $("rEnviar").textContent = "Registrar pago";
    });
  }
  $("rCamara").addEventListener("change", elegirFoto);
  $("rGaleria").addEventListener("change", elegirFoto);
  $("rTomar").addEventListener("click", function () { $("rCamara").click(); });
  $("rElegir").addEventListener("click", function () { $("rGaleria").click(); });

  $("fPago").addEventListener("submit", function (ev) {
    ev.preventDefault();
    enviar(this, "rError", function () {
      var valor = M.leerValor($("rValor").value), fecha = $("rFecha").value, malaFecha = M.errorFecha(fecha);
      if (!valor) falla("Escriba el valor del pago.");
      if (valor > cuenta.saldo) falla("El pago supera el saldo (" + M.money(cuenta.saldo) + ").");
      if (malaFecha) falla(malaFecha);
      if (!foto && !acreedor()) falla("Agregue la foto del comprobante.");
      idPago = idPago || window.Nube.nuevoId();
      return window.Nube.registrar({ id: idPago, valor: valor, fecha: fecha, foto: foto });
    }).then(function (ok) {
      if (!ok) return;
      limpiarPago(); irA("inicio");
      avisar(acreedor() ? "Pago registrado y aprobado." : "Pago registrado. Queda pendiente de aprobación.");
    });
  });

  /* ---------- Acciones sobre un pago ---------- */
  var accion = null;
  function abrirAccion(que, p) {
    accion = { que: que, id: p.id, antes: p.estado };
    var resumen = M.money(p.valor) + " del " + M.fechaCorta(p.fecha) + ".";
    $("aTitulo").textContent = { aprobar: "Aprobar pago", rechazar: p.estado === "aprobado" ? "Anular aprobación" : "Rechazar pago", fecha: "Cambiar fecha" }[que];
    $("aTexto").textContent = resumen + (que === "aprobar" ? " El saldo quedará en " + M.money(cuenta.saldo - p.valor) + "." :
      que === "rechazar" ? (p.estado === "aprobado" ? " Pasará a rechazado y el saldo volverá a subir." : "") + " No se puede deshacer." : "");
    $("aMotivoL").hidden = que !== "rechazar"; $("aFechaL").hidden = que !== "fecha";
    $("aMotivo").value = ""; $("aFecha").value = p.fecha; $("aFecha").max = M.hoy(); $("aError").textContent = "";
    $("aOk").textContent = { aprobar: "Aprobar", rechazar: "Rechazar", fecha: "Guardar" }[que];
    $("dAccion").showModal();
  }
  $("fAccion").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var a = accion;
    enviar(this, "aError", function () {
      if (a.que === "fecha") {
        var mala = M.errorFecha($("aFecha").value); if (mala) falla(mala);
        return window.Nube.cambiarFecha(a.id, $("aFecha").value);
      }
      if (a.que === "aprobar") {
        if (pagoPorId(a.id).valor > cuenta.saldo) falla("Este pago supera el saldo (" + M.money(cuenta.saldo) + "). Rechácelo y pida que lo registren con el valor correcto.");
        return window.Nube.decidir(a.id, a.antes, "aprobado", "");
      }
      var motivo = $("aMotivo").value.trim(); if (!motivo) falla("Escriba el motivo.");
      return window.Nube.decidir(a.id, a.antes, "rechazado", motivo);
    }).then(function (ok) {
      if (!ok) return;
      $("dAccion").close();
      avisar({ aprobar: "Pago aprobado.", rechazar: "Pago rechazado.", fecha: "Fecha cambiada." }[a.que]);
    });
  });
  $("dAccion").addEventListener("cancel", function (ev) { if (enviando) ev.preventDefault(); });

  var fotoAbierta = "";
  function verFoto(id) {
    fotoAbierta = id; $("dFotoImg").hidden = true; $("dFotoMsg").hidden = false; $("dFotoMsg").textContent = "Cargando la foto…"; $("dFoto").showModal();
    window.Nube.foto(id).then(function (b) {
      if (fotoAbierta !== id) return;
      $("dFotoImg").src = urlDe(b); $("dFotoImg").hidden = false; $("dFotoMsg").hidden = true;
    }, function (e) { if (fotoAbierta === id) $("dFotoMsg").textContent = e.message; });
  }
  $("dFoto").addEventListener("close", function () { fotoAbierta = ""; if ($("dFotoImg").src) URL.revokeObjectURL($("dFotoImg").src); $("dFotoImg").removeAttribute("src"); });

  document.addEventListener("click", function (ev) {
    var b = ev.target.closest("button"); if (!b) return;
    if (b.hasAttribute("data-cerrar")) { if (!enviando) b.closest("dialog").close(); return; }
    if (b.dataset.tab) { irA(b.dataset.tab); return; }
    if (!b.dataset.que) return;
    var p = pagoPorId(b.closest(".pago").dataset.id); if (!p) return;
    if (b.dataset.que === "foto") verFoto(p.id); else abrirAccion(b.dataset.que, p);
  });

  /* ---------- Navegación y cuenta ---------- */
  function irA(t) {
    pestana = t;
    $("rFecha").max = M.hoy(); if (!$("rFecha").value) $("rFecha").value = M.hoy();
    dibujar(); window.scrollTo(0, 0);
  }
  $("irRegistrar").addEventListener("click", function () { irA("registrar"); });
  function salir() { window.Nube.salir().catch(function (e) { est.error = e.message; dibujar(); }); }
  $("mSalir").addEventListener("click", salir);
  $("msgSalir").addEventListener("click", salir);
  $("mClave").addEventListener("click", function () {
    window.Nube.recuperar(est.correo).then(function () { avisar("Le enviamos un correo con el enlace para cambiar la contraseña. Revise también el correo no deseado."); },
      function (e) { est.error = e.message; dibujar(); });
  });
  $("mWidget").hidden = !android; $("mInstalar").hidden = !!android;
  $("mPoner").addEventListener("click", function () {
    if (!android.ponerWidget()) avisar("Mantenga presionada la pantalla de inicio, toque Widgets y busque Cuentas Claras.");
  });
  $("mVersion").textContent = "Versión " + VERSION_APP;

  window.CC = { alCambiar: function (nuevo) {
    est = nuevo; dibujar();
    if (android && (est.fase === "sinSesion" || est.fase === "sinAcceso")) android.borrar(); // el widget no debe seguir mostrando el saldo
  } };
  window.addEventListener("online", dibujar);
  window.addEventListener("offline", dibujar);
  dibujar();

  /* ---------- Funcionar sin internet y actualizarse ---------- */
  if ("serviceWorker" in navigator && location.search.indexOf("emulador") < 0) {
    var yaControlada = !!navigator.serviceWorker.controller, recargaPendiente = false;
    // No se recarga encima de un formulario a medio llenar.
    var ocupada = function () { return enviando || !!foto || !!$("rValor").value || !!document.querySelector("dialog[open]") || editandoDatos || /^(INPUT|TEXTAREA)$/.test((document.activeElement || {}).tagName || ""); };
    navigator.serviceWorker.addEventListener("controllerchange", function () {
      if (!yaControlada) { yaControlada = true; return; }
      if (ocupada()) recargaPendiente = true; else location.reload();
    });
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("sw.js").then(function (reg) {
        document.addEventListener("visibilitychange", function () {
          if (document.hidden) { if (recargaPendiente && !ocupada()) location.reload(); return; }
          reg.update().catch(function () {});
        });
      }).catch(function () {});
    });
  }
})();
