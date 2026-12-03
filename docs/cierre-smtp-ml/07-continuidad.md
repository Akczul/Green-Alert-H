# Punto recuperable de GreenAlert H

## Publicación verificada

El primer corte saneado se publicó en `Akczul/Green-Alert-H`, rama `main`, commit `7f13896a3a712cc75c9ac1c3736f0480bbfee912`. HEAD remoto coincidió después del push. Ese corte tiene un único commit raíz, sin ancestros académicos; autor de publicación genérico y sin workflows. Se revisaron los blobs realmente publicables contra las credenciales locales y marcadores de claves privadas. Un marcador PEM heredado en un README se retiró antes de publicar. No se mostraron claves.

Se excluyeron reportes ofimáticos, capturas históricas y artefactos privados. Los datos de prueba conservados son fixtures o resultados sintéticos identificados; la dirección de contacto empresarial pública no es una contraseña ni una cuenta personal de prueba. La publicación progresiva debe añadir commits saneados sobre esa rama, sin hacer ancestro al historial local importado ni usar force push. `PUBLICACION-H.json` registra el commit local del que se extrajo cada corte.

El primer cierre local comprobado corresponde a `be0cb3f533940cf8de59fd36840bc8b3399c2eef`; el mapa de métodos conserva código y líneas del commit local `2ac6ed81a19ed40ad2aae287966d4fa03caae419`. Los SHA locales documentan procedencia; sus ancestros no se suben. Las fuentes de los 26 métodos se conservan en el corte publicado.

## Estado operativo después de la interrupción Android

Docker Desktop y los 14 servicios volvieron a responder y quedaron `running/healthy`. Se reutilizaron las bases y volúmenes existentes; la consulta posterior conserva Google/MFA de superadmin, identidad Microsoft, cuenta local y SMTP. Se compararon los siete archivos de la entrega original con sus hashes iniciales: permanecen intactos. No se volvió a ejecutar una recuperación de contraseña ni se regeneró MFA.

SMTP está cerrado por aceptación personal y contraste SQL/HTTP. ML, persistencia, inferencia, paralelismo, agregaciones y pipeline de eventos ya tienen evidencias. No repetir suites completas ni benchmarks sin un cambio que lo justifique. El historial real todavía no permite validar ambientalmente el predictor.

## Siguiente trabajo concreto

1. Comprobar capacidad disponible y perfilar la compilación APK de forma controlada. Después de recuperar Docker, el motor informó ocho CPU y 8.247.701.504 bytes de memoria total asignada a su VM; eso no es memoria libre para el build, pues aloja los 14 servicios. El intento anterior dejó de producir progreso durante CMake y Docker/WSL dejó de responder. No se demostró una causa concreta de memoria o CPU. Detener el build y recuperar Docker permitió restaurar los servicios; no repetir el mismo intento costoso durante la sustentación.
2. Completar la compilación desde el árbol móvil actual, verificar firma, bundle, hash y procedencia, y después instalar/probar Android. Las 63 pruebas y tipos móviles ya aprobaron. La APK histórica está respaldada; no corresponde al mínimo ocho/MFA progresiva nuevos.
3. Ejecutar el renombrado externo a `D:\Green Alert H` después de cerrar Codex/terminales en el origen. El script está preparado, no ejecutado. Conserva proyecto Compose, volúmenes, TLS y archivo privado; compara montajes y salud. Abrir la carpeta nueva al terminar.
4. Publicar avances posteriores mediante el mismo historial saneado, validando cambios afectados. Actualizar mapa si cambia una fuente mapeada; cambiar de carpeta solo altera el prefijo absoluto.

Documentos vigentes: `D:\SUSTENTACION-GREENALERT\preparacion-sustentacion\cierre-2026-12-02`. Abrir `LEER-PRIMERO.txt` y el TXT consolidado para preparar el guion. No usar la antigua pausa como estado actual.
