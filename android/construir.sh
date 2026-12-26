#!/bin/bash
# Construye la APK solo con las herramientas del SDK de Android, sin Gradle ni descargas.
#   ./construir.sh           APK final, firmada con ../privado/firma.jks
#   ./construir.sh prueba    APK de prueba contra el emulador de Firebase de este computador
set -euo pipefail
cd "$(dirname "$0")"
SDK="${ANDROID_HOME:-$HOME/Library/Android/sdk}"; BT="$SDK/build-tools/36.0.0"; JAR="$SDK/platforms/android-34/android.jar"
VERSION_CODIGO=1; VERSION_NOMBRE=1.0 # suba los dos en cada APK nueva
B=build; mkdir -p "$B"; find "$B" -mindepth 1 -delete; mkdir -p "$B/gen/app/cuentasclaras" "$B/clases" "$B/dex"
URL="https://zamboni64.github.io/cuentas-claras/"; SALIDA=CuentasClaras.apk
cp AndroidManifest.xml "$B/"
if [ "${1:-}" = prueba ]; then
  URL="http://localhost:8000/?emulador=1"; SALIDA=prueba.apk
  sed -i '' 's/usesCleartextTraffic="false"/usesCleartextTraffic="true"/' "$B/AndroidManifest.xml"
fi
echo "package app.cuentasclaras; final class Config { static final String URL = \"$URL\"; }" > "$B/gen/app/cuentasclaras/Config.java"
"$BT/aapt2" compile --dir res -o "$B/res.zip"
"$BT/aapt2" link -o "$B/base.apk" -I "$JAR" --manifest "$B/AndroidManifest.xml" --java "$B/gen" --min-sdk-version 26 --target-sdk-version 34 \
  --version-code $VERSION_CODIGO --version-name $VERSION_NOMBRE "$B/res.zip"
javac -Xlint:-options -encoding UTF-8 --release 11 -cp "$JAR" -d "$B/clases" $(find src "$B/gen" -name '*.java')
"$BT/d8" --release --min-api 26 --lib "$JAR" --output "$B/dex" $(find "$B/clases" -name '*.class')
(cd "$B/dex" && zip -q ../base.apk classes.dex)
"$BT/zipalign" -f 4 "$B/base.apk" "$B/alineada.apk"
if [ "${1:-}" = prueba ]; then
  keytool -genkeypair -keystore "$B/prueba.jks" -storepass prueba -alias p -keyalg RSA -keysize 2048 -validity 30 -dname CN=Prueba 2>/dev/null
  "$BT/apksigner" sign --ks "$B/prueba.jks" --ks-pass pass:prueba --out "$B/$SALIDA" "$B/alineada.apk"
else
  "$BT/apksigner" sign --ks ../privado/firma.jks --ks-pass file:../privado/firma-clave.txt --out "$B/$SALIDA" "$B/alineada.apk"
fi
echo "Lista: android/$B/$SALIDA"
