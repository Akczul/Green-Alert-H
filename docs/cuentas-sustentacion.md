# Cuentas de sustentación y activación de MFA

Se prepararon exactamente dos cuentas nuevas y se promovió únicamente la cuenta Google personal expresamente autorizada. No se eliminaron usuarios ni se modificaron sus datos personales. Se conservaron los nueve superadministradores de pruebas anteriores; no se usaron sus identidades para atribuirles la promoción.

| Cuenta | Autenticación | Permisos | MFA |
| --- | --- | --- | --- |
| Cuenta Google que completó la aceptación real | Google OIDC, conservando proveedor y perfil | `admin` / `nivel_admin=global`: superadministrador | Factor original validado mediante TOTP introducido personalmente; acceso/panel/logout reales aprobados |
| `admin.demo@greenalert.test` | Correo y contraseña aleatoria privada | `admin` / `nivel_admin=ambito`, comunidad: solo ciudadanos/moderadores | Factor propio provisionado y probado mediante TOTP real local |
| `usuario.demo@greenalert.test` | Correo y contraseña aleatoria privada | `ciudadano`, sin privilegios administrativos | No requiere MFA administrativa |

El material privado está en `D:\Green Alerts\.local\cuentas-sustentacion\ABRIR-CREDENCIALES-Y-MFA.html`. Abrirlo localmente: contiene los dos QR MFA, las claves para entrada manual y las contraseñas de demostración. La carpeta tiene herencia de permisos deshabilitada, acceso del usuario Windows actual y SYSTEM, y está excluida de Git/artefactos. Los QR se generaron localmente, sin enviar semillas a terceros. No compartir ni publicar ese archivo, sus imágenes o los JSON asociados.

## Asignación explícita de privilegios

El inicializador `crear-superadmin.mjs` conserva su rechazo cuando ya hay superadministradores. Para esta solicitud se añadió `promover-superadmin-operador.mjs`: operación local de operador, sin ruta HTTP, que exige repetir el ID exacto y aportar un motivo. La promoción global solo admite la cuenta Google ciudadana activa; el modo demo solo admite `admin.demo@greenalert.test`, con contraseña local, y fija nivel ámbito/comunidad. No crea usuarios ni cambia contraseñas, vínculos, nombre, correo o avatar.

El cambio de rol, incremento de `auth_version`, revocación de sesiones y auditoría se realizan en una transacción. El actor de auditoría es NULL con origen CLI y motivo explícito: no se suplanta a un administrador existente. Un fallo al insertar auditoría revierte la operación. No es una promoción automática por proveedor, dominio de correo o payload de registro. El acceso al servidor y a su configuración privada sigue siendo condición de esta operación de operador.

Las dos cuentas demo se registraron por la API pública y nacieron como ciudadanos incluso enviando campos de privilegios adicionales. Solo después se promovió la cuenta administrativa mediante la operación auditada. Google y Microsoft mantienen sus altas fijas como ciudadano; las cuentas ya autorizadas conservan su rol local al autenticarse.

## Activación personal

1. Abrir el HTML privado desde el equipo. En el autenticador del teléfono, añadir una cuenta TOTP y escanear el QR del superadministrador; también puede introducirse la clave manual. Usar SHA-1, seis dígitos y período de 30 segundos. Mantener hora automática.
2. Etiquetar cada entrada para distinguir superadministrador y administrador demo. Son secretos diferentes; no intercambiar sus códigos.
3. En `https://localhost:8443/login`, entrar con la cuenta Google autorizada. GreenAlert exigirá el TOTP antes de crear la sesión administrativa. Introducir personalmente el código del teléfono.
4. Para el admin demo, usar su correo/contraseña privados y el TOTP de su propia entrada. El usuario normal usa solo correo y contraseña.

La protección ya está exigida en el servidor; «activar» aquí significa importar el factor al teléfono y completar un acceso real. No se afirma que el dispositivo ya lo haya importado. No se reemplazó ningún factor anterior. Los códigos usados en pruebas no pueden reutilizarse: esperar el período siguiente.

## Comprobaciones ejecutadas

La comprobación ampliada de Google/MFA está en [12-google-mfa.md](auditoria-final-local/12-google-mfa.md): factores/QR existentes consistentes, diez controles HTTPS, 461 pruebas backend y tres carreras corregidas. El usuario completó Google como superadministrador con su TOTP: dashboard tras recarga, panel global, gestión de usuarios y logout revocado comprobados realmente. La pantalla del iPhone no fue inspeccionada.

- Ocho pruebas unitarias de la operación de operador: ID/motivo, elegibilidad, transacción, revocación, no suplantación y rollback si falla la auditoría.
- Comparación de huellas de perfil de todos los usuarios existentes antes/después: información preservada; exactamente dos altas, sin bajas.
- Doce comprobaciones HTTP/MySQL por HTTPS: admin sin TOTP/incorrecto/reutilizado rechazado; TOTP real correcto aceptado; ciudadano sin acceso admin; listado de comunidad acotado; superadmin fuera del alcance del admin; auditoría global prohibida; autoelevación, creación de otro admin y desactivación del superadmin rechazadas. Las sesiones de prueba se cerraron y sus JWT quedaron revocados.

Las comprobaciones de TOTP generadas localmente demuestran el control del servidor y se distinguen de la aceptación personal posterior. El recorrido Google del superadministrador ya se completó con el TOTP introducido por el usuario; la guía privada conserva el mismo factor para futuros accesos.

Para probar vinculación real de una cuenta local previa se necesita otra identidad Google controlada por el usuario, con el mismo correo de una cuenta local autorizada todavía sin vínculo. Los correos demo `.test` no pueden utilizarse como cuentas reales del proveedor. No se creó una cuarta cuenta ni se renombró una existente para aparentar esa aceptación. Microsoft y SMTP mantienen la configuración externa pendiente.
