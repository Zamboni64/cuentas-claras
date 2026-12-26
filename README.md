# Cuentas Claras

Aplicación web instalable (PWA) para llevar una deuda entre dos personas, sin intereses. Quien debe registra sus pagos con foto; quien prestó los aprueba o los rechaza con un motivo. Solo los pagos aprobados bajan el saldo.

El código no contiene nombres, correos ni montos: esos datos se escriben en la app y viven en Firestore.

## Cómo está hecha

HTML, CSS y JavaScript puros, sin frameworks ni compilación.

| Archivo | Qué hace |
|---|---|
| `index.html` | Las pantallas: Inicio, Registrar, Historial y Más. |
| `css/estilos.css` | Colores y distribución, con tema claro y oscuro. |
| `js/motor.js` | Los cálculos: saldo, avance y saldo después de cada pago. |
| `js/foto.js` | Comprime la foto en el teléfono y crea la miniatura. |
| `js/app.js` | La interfaz. |
| `js/nube.js` | Inicio de sesión, lectura en vivo y escrituras en Firebase. |
| `js/firebase-config.js` | Identificadores del proyecto de Firebase. No son secretos. |
| `firestore.rules` | Las reglas de seguridad. Se pegan en la consola de Firebase. |
| `sw.js` | Guarda los archivos para que la app abra sin internet. |

## Los datos en Firestore

| Documento | Contenido | Quién escribe |
|---|---|---|
| `miembros/{uid}` | `rol`: `acreedor` o `deudor` | Nadie desde la app; se crean en la consola |
| `deuda/actual` | Monto inicial, los dos nombres y la fecha del próximo pago | El acreedor |
| `pagos/{id}` | Valor, fecha, estado, motivo y miniatura | El deudor crea pendientes; el acreedor decide |
| `fotos/{id}` | La foto comprimida (máximo 700 KB) | Quien registra el pago, junto con él |

Los pagos no se borran ni cambian de valor. El saldo no se guarda: se calcula con los pagos aprobados, por fecha.

## Configurar Firebase (plan gratuito Spark)

1. Cree el proyecto con un nombre neutro, porque el identificador queda visible en el código.
2. **Authentication → Método de acceso**: active solo *Correo electrónico/contraseña*.
3. **Authentication → Configuración → Acciones del usuario**: desactive la creación de cuentas.
4. **Authentication → Configuración → Dominios autorizados**: agregue el dominio donde se publica.
5. **Authentication → Usuarios**: cree las dos cuentas.
6. **Firestore**: cree la base en modo de producción y publique `firestore.rules`.
7. En Firestore, cree la colección `miembros` con un documento por cuenta. El ID del documento es el UID de la cuenta y tiene un campo de texto `rol`: `acreedor` o `deudor`.
8. Registre una app web en el proyecto y copie sus identificadores en `js/firebase-config.js`.

## Probarla en el computador

```
python3 -m http.server 8000
```

Abra `http://localhost:8000`. Con el emulador de Firebase encendido (proyecto `demo-cuentas`), use `http://localhost:8000/?emulador=1`.

## La app de Android y el widget

La carpeta `android/` tiene una app pequeña que abre esta misma página y agrega un widget con el saldo y la fecha del próximo pago. `android/construir.sh` crea la APK con las herramientas del SDK de Android, sin Gradle. Los cambios de la página le llegan solos; solo hay que instalar otra APK si cambia algo dentro de `android/`. En ese caso, suba `VERSION_CODIGO` y `VERSION_NOMBRE` en ese archivo.

La APK se firma con `privado/firma.jks` y la clave de `privado/firma-clave.txt`. No se suben a GitHub: guarde una copia de los dos, porque sin ellos no se puede actualizar la app sin desinstalarla.

## Publicar un cambio

Antes de publicar, suba `VERSION` en `sw.js` y `VERSION_APP` en `js/app.js`, con el mismo número. Así los teléfonos saben que hay una versión nueva.
