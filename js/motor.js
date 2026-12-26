/* Los cálculos de la deuda. No toca la pantalla ni la nube.
   El saldo nunca se guarda: siempre se calcula con el monto inicial y los pagos aprobados. */
(function (raiz) {
  "use strict";

  function compararPagos(a, b) {
    if (a.fecha !== b.fecha) return a.fecha < b.fecha ? -1 : 1;
    if (a.creado !== b.creado) return a.creado - b.creado;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  }

  /* pagos: [{ id, valor, fecha: "AAAA-MM-DD", estado, creado: milisegundos }]
     Devuelve los pagos por fecha, cada uno con el saldo que dejó. Solo los aprobados bajan el saldo. */
  function calcular(montoInicial, pagos) {
    var saldo = montoInicial, pagado = 0, porAprobar = 0, pendientes = 0;
    var lista = pagos.slice().sort(compararPagos).map(function (p) {
      var copia = Object.assign({}, p, { saldoDespues: null });
      if (p.estado === "aprobado") { saldo -= p.valor; pagado += p.valor; copia.saldoDespues = saldo; }
      if (p.estado === "pendiente") { porAprobar += p.valor; pendientes++; }
      return copia;
    });
    var avance = montoInicial > 0 ? Math.max(0, Math.min(100, pagado / montoInicial * 100)) : 0;
    return { lista: lista, saldo: saldo, pagado: pagado, porAprobar: porAprobar, pendientes: pendientes, avance: avance };
  }

  function money(n) {
    var texto = String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    return (n < 0 ? "-" : "") + "$ " + texto;
  }
  function leerValor(texto) { return Number(String(texto).replace(/\D/g, "")) || 0; }

  function hoy() {
    var d = new Date();
    return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2);
  }
  var MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  function fechaCorta(f) {
    var p = f.split("-");
    return Number(p[2]) + " " + MESES[Number(p[1]) - 1] + " " + p[0];
  }
  /* Devuelve el mensaje de error, o "" si la fecha sirve. */
  function errorFecha(f) {
    if (!/^20\d\d-\d\d-\d\d$/.test(f)) return "Escriba la fecha del pago.";
    if (f > hoy()) return "La fecha no puede ser después de hoy.";
    return "";
  }

  var Motor = { calcular: calcular, money: money, leerValor: leerValor, hoy: hoy, fechaCorta: fechaCorta, errorFecha: errorFecha };
  if (typeof module !== "undefined" && module.exports) module.exports = Motor; else raiz.Motor = Motor;
})(this);
