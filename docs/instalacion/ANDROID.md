# Android: evaluación existente y desarrollo

## Usar una APK

APK vigente local: SHA256235d904309c905b76ce1800dbc155e73a52ee38d9be94b5c8f630703465dff13,32101919bytes, fuentes bd2ee638b53b5c7aedc2009e4d16ef0e0d4ca2ea, arm64-v8a,minSDK24,target36, paquete co.greenalert.mobile, firma de evaluación/debug y release no debuggable. No se publica un release nuevo en esta etapa. Esta APK no está incluida en el repositorio y debe solicitarse al custodio por canal autorizado.

La [descarga publicada anterior](https://github.com/Akczul/Green-Alert-H/releases/tag/h-evaluacion-20261203-f613ba91) tiene hash f613ba910d48f8043319b5842b7b7941568390acfeeb98e945f03eefa54b6574; no es la vigente. La aceptación física5/12 corresponde exclusivamente a esa versión anterior. TalkBack y aceptación de la vigente siguen pendientes.

Antes de instalar comprobar Get-FileHash archivo.apk -Algorithm SHA256, arquitectura y firma. Con Android desbloqueado y USB autorizado: adb install -r archivo.apk; no desactivar Play Protect. Con backend local: adb reverse tcp:8443 tcp:8443 y servidor https://localhost:8443. En WiFi usar https://IP_DEL_PC:8443, mismo segmento de red, WEB_BIND apropiado y certificado confiable con SAN IP. El localhost del teléfono no es el ordenador sin reverse. La APK de evaluación vigente tiene confianza local acotada del equipo original: otro equipo necesita certificado confiable compatible o compilación con su configuración pública propia; no distribuir claves privadas ni aceptar todas las CA.

Comprobar personalmente acceso, reportes, galería/cámara/GPS/permisos, regreso, sesión/cierre, OAuth nativo y TalkBack. No atribuir pruebas de una APK a otra.

## Desde fuentes

Instalar Node24 y npm, npm --prefix apps/mobile ci, Android Studio con SDK/platform-tools, JDK requerido por el build Android generado (ver Dockerfile de compilación), dispositivo/emulador. Usar npx expo desde apps/mobile, nunca CLI global ni actualizar Expo58 para resolver instalación. npx expo start --dev-client requiere development build; Expo Go no sustituye la APK con módulos nativos y broker OAuth.

Procedimiento estable Windows: node scripts/build-apk-docker.mjs, que genera/compila en Linux dentro de Docker y comprueba procedencia de fuentes, firma e integridad. Antes leer scripts/apk-build-plan.mjs, apk-provenance.mjs y docs/android-flujos-seguros.md. Requiere recursos, cachés e Internet para SDK/Gradle; no competir con14servicios si no hay RAM. No ejecutarlo para leer documentación. EXPO_PUBLIC_API_URL y EXPO_PUBLIC_ALLOW_HTTP son configuración pública inicial, no secretos. Configuración FCM Android propia solo si se habilita esa integración. Los errores de rutas largas/CMake en Windows se evitan con el procedimiento Docker; no borrar SDK global ni volúmenes para corregirlos.
