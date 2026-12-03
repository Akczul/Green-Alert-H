# Ajuste visual del acceso y la portada

Corte del 1 de diciembre de 2026, America/Bogota. Base local `c7ff5c1`. Cambios limitados al frontend activo en `apps/frontend`; sin modificar autenticación, permisos, proveedores, bases ni entrega original.

## Cambios

- El acceso utilizaba un icono de instalación que ya tenía la marca comprimida horizontalmente. `BrandMark` encuadra el símbolo del PNG original mediante SVG, conservando proporciones y el archivo original.
- Acceso y registro comparten un marco de ancho limitado, jerarquía tipográfica consistente, panel de presentación y controles adaptables. El diseño admite un único scroll de documento; los formularios no tienen un contenedor de desplazamiento interior.
- El marco se compacta en portátiles bajos sin reducir los controles. Los campos usan texto de 16 px y el registro apila nombre/apellido en pantallas estrechas.
- Se reserva espacio para la barra vertical para evitar cambios de ancho al variar la altura. Las transiciones son breves y respetan la preferencia de movimiento reducido.
- Se corrigió un fallo observado a 320 px: cambiar de acceso a registro conservaba `scrollY=317,6` y dejaba el título fuera de vista. Ambos sentidos del cambio ahora abren desde `scrollY=0`, con el título visible; también se contempla la navegación atrás/adelante.
- La portada, la navegación y el pie tienen anchuras acotadas. Las secciones siguen su contenido en vez de forzar todas una pantalla completa. Se redujo la tipografía que desbordaba las tarjetas y se evita mantener el bucle JavaScript del parallax activo cuando ya se asentó o cuando el puntero es táctil.

## Verificación

| Comprobación | Resultado |
| --- | --- |
| Vitest del frontend | 55/55, 12 archivos |
| ESLint | Correcto, cero warnings |
| Build de producción Docker | Correcto |
| Acceso y registro, cada uno en 320×568, 390×844, 768×1024, 1024×768 y 1366×768 | Diez encuadres sin desbordamiento horizontal, controles recortados ni scroll interior |
| Cambio acceso ↔ registro a 320 px | Ambos retornan al inicio del formulario |
| Pie y foco por teclado a 320 px | Pie accesible y contorno de foco visible |
| Portada a 320 y 1366 px y consulta a 1024 px | Sin desbordamiento horizontal; tarjeta «Con revisión» dentro de su ancho |
| Consola del navegador en el recorrido final | Cero errores capturados |
| HTTPS `/`, `/login`, `/register` | HTTP 200 |
| Servicios Docker | Se compararon 14 servicios; solo se recreó frontend y los otros 13, incluido backend, conservaron sus contenedores |
| Secretos privados dentro del frontend servido | Cero coincidencias con los valores privados comprobados |

La revisión se hizo en Brave con tamaños de viewport controlados, restablecidos al terminar. No equivale a aceptación en un teléfono físico, conformidad WCAG completa ni medición de FPS. Los recorridos visuales no enviaron formularios de registro ni autenticaron usuarios reales. Las pruebas existentes de autenticación del frontend siguen pasando.

Evidencias: `D:\SUSTENTACION-GREENALERT\auditoria-final-local\visual-acceso\navegador-final.json`, `despliegue-verificado.json`, `escritorio.jpg`, `movil.jpg` y `portada-movil.jpg`. Logs `visual-frontend-test`, `visual-lint`, `visual-build` y `visual-despliegue` en el directorio superior. Git exclusivamente local.
