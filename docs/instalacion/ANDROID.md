# Android: evaluación existente y desarrollo

## Usar una APK

Para conectar varios teléfonos al mismo PC sin cable, utiliza el [perfil Wi-Fi GreenAlert-PF](ANDROID-WIFI.md). Los usuarios de la APK por USB pueden seguir usando su recorrido de evaluación.

La APK de sustentación del 9 de diciembre de 2026 se compiló desde `b4757fef7487b6416af85c9369e306280f4cd074`. Su SHA-256 es `995391266374c02d20d08731e2b6cadeac495d7987fbbdb48a6340792adb006c`. Mide 32.101.919 bytes. Paquete `co.greenalert.mobile`, versión `1.0.0` (código 1), ABI `arm64-v8a`, SDK mínimo 24 y objetivo 36. Es una APK de evaluación con firma debug y variante release no depurable. El artefacto se distribuye localmente con su checksum.

La APK de sustentación se instaló y abrió en un Android API 34. Se verificó el hash en el dispositivo y se observó el regreso a «Mis reportes» con la sesión conservada. La creación física de un reporte con dos imágenes se verificó con la APK de respaldo `235d9043`, del mismo árbol móvil, antes de instalar la nueva compilación. Siguen pendientes en el artefacto definitivo una captura nueva, la aceptación de TalkBack y el consentimiento OAuth móvil. La [descarga publicada el 3 de diciembre](https://github.com/Akczul/Green-Alert-H/releases/tag/h-evaluacion-20261203-f613ba91) corresponde a una versión histórica con hash `f613ba91`.

Antes de instalar comprobar Get-FileHash archivo.apk -Algorithm SHA256, arquitectura y firma. Con Android desbloqueado y USB autorizado: adb install -r archivo.apk; no desactivar Play Protect. Con backend local: adb reverse tcp:8443 tcp:8443 y servidor https://localhost:8443. En WiFi usar https://IP_DEL_PC:8443, mismo segmento de red, WEB_BIND apropiado y certificado confiable con SAN IP. El localhost del teléfono no es el ordenador sin reverse. La APK de evaluación vigente tiene confianza local acotada del equipo original: otro equipo necesita certificado confiable compatible o compilación con su configuración pública propia; no distribuir claves privadas ni aceptar todas las CA.

Comprobar personalmente acceso, reportes, galería/cámara/GPS/permisos, regreso, sesión/cierre, OAuth nativo y TalkBack. No atribuir pruebas de una APK a otra.

## Desde fuentes

Instalar Node24 y npm, npm --prefix apps/mobile ci, Android Studio con SDK/platform-tools, JDK requerido por el build Android generado (ver Dockerfile de compilación), dispositivo/emulador. Usar npx expo desde apps/mobile, nunca CLI global ni actualizar Expo58 para resolver instalación. npx expo start --dev-client requiere development build; Expo Go no sustituye la APK con módulos nativos y broker OAuth.

Procedimiento estable Windows: node scripts/build-apk-docker.mjs, que genera/compila en Linux dentro de Docker y comprueba procedencia de fuentes, firma e integridad. Antes leer scripts/apk-build-plan.mjs, apk-provenance.mjs y docs/android-flujos-seguros.md. Requiere recursos, cachés e Internet para SDK/Gradle; no competir con14servicios si no hay RAM. No ejecutarlo para leer documentación. EXPO_PUBLIC_API_URL y EXPO_PUBLIC_ALLOW_HTTP son configuración pública inicial, no secretos. Configuración FCM Android propia solo si se habilita esa integración. Los errores de rutas largas/CMake en Windows se evitan con el procedimiento Docker; no borrar SDK global ni volúmenes para corregirlos.
