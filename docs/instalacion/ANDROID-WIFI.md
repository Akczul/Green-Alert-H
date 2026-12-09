# APK por Wi-Fi para el equipo

La [release Android Wi-Fi](https://github.com/Akczul/Green-Alert-H/releases/tag/h-wifi-20261209) incluye `GreenAlert-H-WiFi.apk` y su SHA-256. Usa Android 7 o posterior con ABI `arm64-v8a`. Es una compilación de evaluación que comparte el mismo servidor del PC.

1. En el PC, inicia GreenAlert y la zona Wi-Fi **GreenAlert-PF**.
2. En cada Android, conéctate a **GreenAlert-PF**. La contraseña está en Configuración de Windows → Red e Internet → Zona con cobertura inalámbrica móvil → Propiedades.
3. Instala y abre la APK. Las instalaciones nuevas traen `https://192.168.137.1:8443/api` como servidor predeterminado. Si una instalación anterior conserva otra dirección, cierra sesión con su servidor aún disponible y usa **Cambiar servidor** en la pantalla de acceso.
4. Usa **Correo electrónico y contraseña** con tu cuenta local de evaluación. Si pulsas Google o Microsoft en este perfil, el servidor indica por qué debes usar el acceso local. Los callbacks de esos proveedores siguen registrados para localhost.

Puedes reactivar la zona móvil con este comando, desde la raíz del proyecto:

```powershell
powershell.exe -NoProfile -File scripts/start-greenalert-wifi.ps1 -Action start
```

Windows asigna `192.168.137.1` a la red compartida de este equipo. El lanzador comprueba esa dirección y desactiva el apagado por falta de clientes. Si Windows apaga la zona móvil al cambiar la conexión de Internet del PC, vuelve a ejecutar el comando. El proyecto debe permanecer encendido para que los Android consulten y creen reportes.

En este entorno, Nginx sirve un certificado de servidor con SAN para `192.168.137.1`, `127.0.0.1` y `localhost`, firmado por la CA local existente. Se monta como `server-lan.crt` y `server-lan.key` en `.local/tls`. La APK contiene el certificado público de la CA como ancla de confianza solo para la IP privada configurada y localhost. Otro PC necesita su propia CA y un APK construido para su entorno.
