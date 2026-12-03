"""Informe nuevo de sustentación. Solo escribe en el directorio local autorizado, sin tocar ENTREGA."""
from pathlib import Path
import json
import subprocess
from datetime import datetime, timezone, timedelta
from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
OUT = Path('D:/SUSTENTACION-GREENALERT/auditoria-final-local/artefactos')
OUT.mkdir(parents=True, exist_ok=True)
SUMMARY = json.loads((ROOT / 'docs/auditoria-final-local/resumen-cumplimiento.json').read_text(encoding='utf-8'))
COMMIT = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=ROOT, text=True).strip()
DATE = datetime.now(timezone.utc).astimezone(timezone(timedelta(hours=-5))).strftime('%d/%m/%Y')

# Figura propia, acompañada por la fuente vectorial/Mermaid editable.
image = Image.new('RGB', (1400, 1000), 'white')
draw = ImageDraw.Draw(image)
font = ImageFont.truetype('C:/Windows/Fonts/arial.ttf', 27)
small = ImageFont.truetype('C:/Windows/Fonts/arial.ttf', 23)
boxes = [
    (30, 50, 300, 145, 'React\nNavegador'), (30, 200, 300, 295, 'Android\nSecureStore'),
    (400, 100, 740, 260, 'Express\nComposición y puertos\nOcho núcleos'),
    (930, 30, 1370, 125, 'MySQL\nReportes y outbox'), (930, 170, 1370, 265, 'Redis\nCaché prescindible'),
    (930, 310, 1370, 405, 'Cloudinary\nBinarios de evidencias'),
    (400, 465, 740, 575, 'FastAPI\nPool de procesos'), (930, 465, 1370, 575, 'MongoDB\nEjecuciones analíticas'),
    (400, 725, 740, 835, 'Spring Boot\nEjecutor y puertos'),
    (930, 665, 1370, 765, 'Cassandra\nHistorial por UUID'), (930, 850, 1370, 950, 'Druid\nProyección reconciliada'),
    (30, 430, 300, 620, 'Resto heredado\npor capas\nAlcance explícito'),
]
def arrow(points):
    draw.line(points, fill='#166534', width=4)
    x, y = points[-1]; px, py = points[-2]
    if x > px: draw.polygon([(x,y),(x-15,y-8),(x-15,y+8)], fill='#166534')
    elif x < px: draw.polygon([(x,y),(x+15,y-8),(x+15,y+8)], fill='#166534')
    elif y > py: draw.polygon([(x,y),(x-8,y-15),(x+8,y-15)], fill='#166534')
for p in [[(300,98),(400,150)],[(300,248),(400,210)],[(740,150),(840,150),(840,77),(930,77)],[(740,195),(930,218)],[(740,235),(800,235),(800,358),(930,358)],[(570,260),(570,465)],[(740,245),(850,245),(850,780),(740,780)],[(740,520),(930,520)],[(740,780),(890,780),(890,715),(930,715)],[(1150,765),(1150,850)],[(300,525),(350,525),(350,250),(400,250)]]: arrow(p)
draw.text((585,355), 'snapshot', fill='#374151', font=small)
draw.text((865,600), 'outbox', fill='#374151', font=small)
draw.text((1162,800), 'vía Spring', fill='#374151', font=small)
for x1,y1,x2,y2,text in boxes:
    draw.rounded_rectangle((x1,y1,x2,y2), radius=12, fill='#f0f6f2', outline='#166534', width=3)
    draw.multiline_text(((x1+x2)/2,(y1+y2)/2), text, fill='#111827', font=font, anchor='mm', align='center', spacing=7)
image.save(OUT / 'arquitectura-local.png')

doc = Document()
sec = doc.sections[0]
sec.page_width = Inches(8.5); sec.page_height = Inches(11)
sec.top_margin = sec.bottom_margin = Inches(.7)
sec.left_margin = sec.right_margin = Inches(1)
sec.header_distance = sec.footer_distance = Inches(.35)
for name in ['Normal','Body Text','Caption','Table Grid']:
    style = doc.styles[name]; style.font.name = 'Times New Roman'; style.font.size = Pt(11)
doc.styles['Normal'].paragraph_format.space_after = Pt(6)
doc.styles['Normal'].paragraph_format.line_spacing = 1.1
for name in ['Title','Heading 1','Heading 2']:
    doc.styles[name].font.name = 'Times New Roman'; doc.styles[name].font.color.rgb = RGBColor(0,0,0)
for style in doc.styles:
    if style.type == 1:
        rpr=style._element.find(qn('w:rPr'))
        if rpr is not None:
            for fonts in rpr.findall(qn('w:rFonts')):
                for attribute in list(fonts.attrib):
                    if 'theme' in attribute.lower(): del fonts.attrib[attribute]
        for border in list(style._element.iter(qn('w:pBdr'))): border.getparent().remove(border)
doc.styles['Caption'].font.color.rgb=RGBColor(55,65,81)
doc.styles['Subtitle'].font.color.rgb=RGBColor(55,65,81)
doc.styles['Subtitle'].font.name='Times New Roman'
doc.styles['Title'].font.size = Pt(23)
doc.styles['Heading 1'].font.size = Pt(16)
doc.styles['Heading 1'].paragraph_format.page_break_before = True
doc.styles['Heading 2'].font.size = Pt(12)
sec.header.paragraphs[0].text = 'GREENALERT 3.0  |  VERSIÓN LOCAL DE SUSTENTACIÓN'
sec.header.paragraphs[0].style = doc.styles['Caption']
footer = sec.footer.paragraphs[0]
footer.add_run('Sustentación local · ' + DATE + ' · Página ')
field = OxmlElement('w:fldSimple'); field.set(qn('w:instr'), 'PAGE'); footer._p.append(field)
def p(text): doc.add_paragraph(text)
def h(text): doc.add_heading(text, 1)
def sub(text): doc.add_heading(text, 2)
def table(headers, rows, widths=None):
    t = doc.add_table(rows=1, cols=len(headers)); t.style = 'Table Grid'; t.autofit = False
    widths = widths or [6.5/len(headers)]*len(headers)
    for c, width in zip(t.columns, widths): c.width = Inches(width)
    for i, text in enumerate(headers): t.rows[0].cells[i].text = text
    repeat = OxmlElement('w:tblHeader'); t.rows[0]._tr.get_or_add_trPr().append(repeat)
    for row in rows:
        cells=t.add_row().cells
        for i, value in enumerate(row): cells[i].text = str(value)
    for row in t.rows:
        no_split=OxmlElement('w:cantSplit'); row._tr.get_or_add_trPr().append(no_split)
        for i, cell in enumerate(row.cells):
            cell.width = Inches(widths[i])
            tc=cell._tc.get_or_add_tcPr(); margins=OxmlElement('w:tcMar')
            for edge in ['top','left','bottom','right']:
                e=OxmlElement('w:'+edge); e.set(qn('w:w'),'85'); e.set(qn('w:type'),'dxa'); margins.append(e)
            tc.append(margins)
            for para in cell.paragraphs:
                para.paragraph_format.space_after=Pt(2)
                for run in para.runs: run.font.size=Pt(10)
    for c in t.rows[0].cells:
        shade=OxmlElement('w:shd'); shade.set(qn('w:fill'),'E8EFEA'); c._tc.get_or_add_tcPr().append(shade)
        for run in c.paragraphs[0].runs: run.bold=True
    # Espacio mínimo para evitar una página en blanco al finalizar una tabla.
    spacer=doc.add_paragraph(); spacer.paragraph_format.space_after=Pt(0)
    spacer.paragraph_format.space_before=Pt(0); spacer.paragraph_format.line_spacing=Pt(1)
    spacer.add_run('').font.size=Pt(1)

doc.add_paragraph('GreenAlert 3.0 H', 'Title')
doc.add_paragraph('Informe técnico para la sustentación local', 'Subtitle')
doc.add_picture(str(ROOT/'apps/mobile/assets/logo.png'), width=Inches(.9))
p('Programación Avanzada y Bases de Datos No Relacionales\nIngeniería de Sistemas · Facultad TICS\nDocente Fredy Jacanamijoy')
p('Equipo: Juan Delgado, Alexander Ardila, David Ortega y Daniel Yanguatin. La atribución individual y su explicación en sustentación requieren confirmación del equipo.')
p('Fecha del corte local: '+DATE+' · Sustentación prevista: 02/12/2026')
p('La versión local corrige fallos de autorización, concurrencia, identidad y accesibilidad. Las pruebas funcionales no acreditan por sí solas el cumplimiento completo: siguen pendientes aceptación de proveedores, cobertura exhaustiva de accesibilidad y partes de arquitectura/documentación. Este informe no reemplaza la entrega histórica de Moodle ni modifica GitHub.')
p('Código del informe: '+COMMIT+'. El manifiesto identifica el commit final del ZIP y comprueba la correspondencia de las fuentes de ejecución. Ruta activa: '+str(ROOT)+'. Evidencias: D:\\SUSTENTACION-GREENALERT\\auditoria-final-local.')

h('1 Planteamiento')
p('Los reportes ambientales dispersos dificultan validar hechos, orientar atención institucional y conocer su evolución. GreenAlert reúne a ciudadanía, moderadores, entidades y administradores en un circuito trazable de reporte, evidencia, seguimiento e indicadores.')
p('El instructivo exige cinco módulos, tres tecnologías de backend, cinco motores y mecanismos avanzados ligados al negocio, junto con clientes web/móvil y controles de seguridad verificables (Jacanamijoy, 2026). Se conserva el desarrollo existente y se comprueba cada tecnología mediante operaciones reales.')
table(['Objetivo','Resultado esperado'], [('O1 Integración','Conectar reporte transaccional, análisis e historial sin duplicar autoridades.'),('O2 Seguridad','Aplicar propiedad, ámbito, sesiones y MFA en el servidor.'),('O3 Demostración','Reproducir casos web/móvil con datos sintéticos y pruebas verificables.'),('O4 Continuidad','Conservar la entrega académica y producir evidencia de la versión local.')], [1.25,5.25])
p('Alcance: Express, FastAPI, Spring Boot, React, Android y MySQL/MongoDB/Cassandra/Redis/Druid. El ML experimental no es la promesa del producto ni el mecanismo principal de riesgo. No hay atomicidad global entre motores y Cloudinary; hay outbox, replay, compensación acotada y reconciliación eventual.')

h('2 Requisitos y casos de uso')
table(['ID','Requisito','Caso'], [('RF01','Registrar, autenticar y revocar una sesión','CU01'),('RF02','Crear y consultar un reporte con foto y ubicación','CU02'),('RF03','Validar estado y asignación institucional','CU03'),('RF04','Calcular riesgo sobre un snapshot de reportes validados','CU04'),('RF05','Consultar historial e indicadores reconciliados','CU05'),('RF06','Gestionar usuarios y privilegios en el ámbito autorizado','CU06'),('RF07','Operar y demostrar el stack local sin dañar datos existentes','CU07')], [.7,5.0,.8])
p('RNF01 conserva rutas y formatos HTTP. RNF02 protege secretos y credenciales del dispositivo. RNF03 limita tareas, conexiones y tiempos de espera. RNF04 permite recuperación y repetición idempotente de hechos. RNF05 busca accesibilidad WCAG 2.2 AA sin atribuir conformidad completa. RNF06 reconstruye dependencias con lockfiles separados.')
for text in [
'CU01 Identidad. Precondición: cuenta local activa o proveedor configurado. Flujo: autenticar, verificar MFA cuando corresponde, emitir sesión breve y renovar. Alternativas: contraseña/factor incorrecto, revocación, inactividad, proveedor ausente. Resultado: acceso autorizado o rechazo sin privilegios heredados.',
'CU02 Reporte. Precondición: sesión ciudadana. Flujo: elegir categoría/severidad, describir, ubicar, adjuntar foto y enviar; consultar el detalle persistido. Alternativas: dato inválido, permiso de cámara denegado, falta de red o fallo remoto. Resultado: reporte pendiente y referencias de evidencia, o error explícito.',
'CU03 Moderación. Precondición: rol y ámbito vigentes. Flujo: consultar, justificar cambio permitido y asignar entidad. Alternativas: objeto ajeno, estado terminal o edición concurrente. Resultado: modificación autorizada o 403/409; conservación de historial.',
'CU04 Riesgo. Precondición: rol habilitado y reportes validados con coordenadas. Flujo: Express prepara snapshot, FastAPI calcula con procesos y MongoDB conserva la ejecución. Alternativas: período excesivo, capacidad ocupada o timeout. Resultado: run_id, versión y resultados reproducibles.',
'CU05 Historial e indicadores. Precondición: UUID autorizado y hechos publicados. Flujo: consultar Cassandra; superadmin reconcilia intervalo UTC hacia Druid y consulta agregados. Alternativas: proveedor caído, replay o reconciliación en curso. Resultado: historial ordenado y proyección eventual.',
'CU06 Administración. Precondición: MFA y nivel administrativo actual. Flujo: listar/gestionar cuentas del ámbito y revisar auditoría cuando es global. Alternativas: elevación propia, otro ámbito o eliminación del último superadmin. Resultado: autorización verificable y auditoría durable.',
'CU07 Operación. Precondición: Docker disponible y configuración privada local. Flujo: iniciar datos/apps, preparar datos sintéticos, ejecutar pruebas y ensayar reinicios. Alternativa: restaurar disponibilidad sin borrar volúmenes ajenos. Resultado: demostración reproducible con límites documentados.']: p(text)

h('3 Reglas de negocio')
table(['Regla','Implementación y verificación'], [('RN01 Registro público ciudadano','No acepta privilegios del cuerpo. Controlador de identidad y suite de seguridad.'),('RN02 Propiedad y ámbito','Administración recarga actor; contexto SQL del reporte y asignación. Cinco comprobaciones HTTP/MySQL.'),('RN03 Estados del reporte','pendiente → en_proceso/rechazado; en_proceso → resuelto/rechazado. Estado terminal no se reabre; resolver/rechazar exige comentario.'),('RN04 Atención institucional separada','pendiente, en_atencion, atendido, cerrado; no confundir con estado del reporte.'),('RN05 Edición concurrente','UPDATE compara estado anterior. El perdedor recibe 409 antes de invalidar/notificar.'),('RN06 Evidencias','Nombres multipart conservados, MIME/contenido validado y referencias en MySQL; binario Cloudinary.'),('RN07 Identificadores','UUID de reporte y event_id estables; restricciones UNIQUE en el motor de origen.'),('RN08 Caché','TTL 300 s e invalidación por generación durable; Redis no es autoridad.'),('RN09 Sesiones','JWT breve, rotación/revocación refresh, límites de inactividad y duración absoluta.'),('RN10 Trazabilidad','deleted_at conserva borrado lógico. Auditoría/outbox permanecen; no hay rollback global garantizado.')], [1.55,4.95])
p('Ubicación de reglas: dominios moderacion, administracion, identidad, reportes-lectura y reportes-creacion. Los casos reciben puertos; adaptadores y bootstrap resuelven framework, motor y proveedor (Equipo GreenAlert, 2026a).')

h('4 Arquitectura y diseño')
doc.add_picture(str(OUT/'arquitectura-local.png'), width=Inches(6.5))
doc.add_paragraph('Figura 1. Servicios y responsabilidades de datos. Fuente: elaboración local a partir del código (Equipo GreenAlert, 2026a). Fuente editable complementaria: arquitectura-local.mmd.', 'Caption')
p('Express contiene ocho núcleos: zonas de riesgo, lectura y creación de reportes, identidad, federación, administración, integración y moderación. Entradas HTTP traducen datos; fábricas y bootstrap inyectan readers, writers, caché, reloj y clientes. Las pruebas recorren sus dependencias, incluidos imports multilínea y destinos inexistentes.')
p('El resto por capas conserva funcionalidades y límites: eliminación, asignaciones, evidencias, alertas, notificaciones, catálogo, chatbot y partes de identidad. No se declara una migración hexagonal completa de Express. FastAPI separa esquema, cálculo, runtime y repositorio. Spring conserva MVC justificado; su reconciliación recibe ProjectionWriter y EventStore, con ejecutor acotado administrado por el framework.')

h('5 Datos y diccionario')
table(['Motor','Autoridad y modelo','Consistencia'], [('MySQL','Usuarios, sesiones, reportes, evidencias, asignaciones, auditoría y outbox; UUID/FK/UNIQUE/soft delete.','Transacción local y restricciones; base nueva para bootstrap.'),('MongoDB','analytics_runs: run_id, versión, snapshot/revisión, parámetros y resultados.','Resultado derivado del snapshot MySQL; no sustituye el reporte.'),('Cassandra','Hechos por reporte y mes; orden por tiempo/event_id.','Replay idempotente y consulta histórica acotada.'),('Redis','Claves versionadas de lecturas frecuentes y TTL.','Cache-aside, generación durable, invalidación y fallback a MySQL.'),('Druid','Datasource ambiental; tiempo, categoría/severidad/zona y medidas de eventos.','Reemplazo por intervalo y reconciliación explícita vía Spring.')], [1.0,3.25,2.25])
p('El diccionario vigente consolida 19 tablas, 261 columnas, 135 entradas de índices, 19 referencias y dos CHECK, incluidas migraciones 023–025, desde INFORMATION_SCHEMA sin exportar filas. Consultar diccionario-mysql-actual.md y el modelo de cinco motores. Quedan por completar ejemplos y semántica individual de algunos campos heredados.')
p('Los datos de demostración usan @example.test, títulos DEMOSTRACIÓN y coordenadas de laboratorio. Los runners SQL no aceptan una base arbitraria ni el servicio MySQL80 del usuario. La geometría SRID 4326 conserva axis-order=long-lat.')

h('6 API y programación avanzada')
p('Los contratos se conservan en apps/backend/docs/openapi.yaml y las especificaciones de FastAPI/Spring. Se corrigieron las descripciones de ámbito, conflicto 409, nonce/cookie Google y métrica IA no evaluada. Persisten operaciones Express con ejemplos sin todos los schemas detallados; no se confunde inventario de rutas con contrato completo.')
table(['Mecanismo real','Código y prueba','Resultado'], [('E/S concurrente Express','Promise.all, clientes con timeout, pool MySQL, integración y lecturas simultáneas.','Respuestas consistentes; solapamiento de espera no garantiza menor latencia.'),('Procesos FastAPI','ComputeRuntime y risk_job; benchmark.py con datos sintéticos equivalentes.','Tres repeticiones, 8 trabajos × 20 000 reportes, 2 workers; mediana 1,519x con mayor CPU/RSS.'),('Ejecutor Spring','ThreadPoolTaskExecutor, lotes y EventService.','Persistencia concurrente e idempotencia; exclusión de reconciliaciones y liberación tras fallo.')], [1.35,2.95,2.2])
p('La medición Python usó cuota de dos CPU, pool caliente y hashes iguales. Sus medianas fueron 4,067 s secuencial y 2,678 s paralelo; RSS máximo de muestra hasta 466 MiB en ejecución paralela. El resultado pertenece a este equipo y conjunto, no a producción. La outbox y la reconciliación añaden recuperación eventual, sin transacción distribuida (Equipo GreenAlert, 2026b).')

h('7 Seguridad y calidad')
table(['Rol','Permiso y límite'], [('Ciudadano','Cuenta propia, reporte propio pendiente y consulta pública permitida; no paneles privados.'),('Moderador','Validación y asignación conforme a reglas; no privilegios administrativos globales.'),('Entidad','Atención y alertas de la entidad asociada; no consultar otra entidad.'),('Admin de ámbito','Usuarios de comunidad u organización y reportes dentro del contexto autorizado; no elevación ni exportación global.'),('Superadministrador','Gestión global, administradores, parámetros y auditoría de lectura; no borrar rastros ni retirar el último superadmin.')], [1.5,5.0])
p('Ámbito, roles, MFA y revocación se verifican en servidor. Google valida nonce, cookie, correo y audiencia; Microsoft PKCE/JWKS/state/nonce. Web usa HTTPS/CSRF; Android SecureStore. TLS local es autofirmado de laboratorio.')
p('H corrige cookie Microsoft, vínculo Google atómico, prefijos de secretos, límites OAuth y logs con parámetros. La resolución Google recibe puertos. Se corrigió la incompatibilidad JRE/Druid de trailers; dos regresiones HTTP y el recorrido real lo verifican.')
p('Node 24.23.0, Nginx 1.30.8 UID 101, Python 3.12 y JRE 17 fijados por digest; Boot 3.5.16 y parches Tomcat/Netty/Jackson. npm: 2/2/20 moderadas backend/web/móvil, cero altas/críticas. Scout conserva un alto musl por imagen backend/web, dos avisos Spring y 19 altos del SO analítico. El informe 11 documenta exposición y límites.')
table(['Verificación','Resultado de cierre','Límite'], [('Express y React','461 backend + 55 frontend; cero fallos finales.','Pruebas unitarias/contratos, no cobertura universal.'),('Android y procedencia','62 pruebas; hash/firma V2 y árbol coincidentes.','Sin teléfono conectado para repetición actual.'),('FastAPI y Spring','35 Python + 10 Java.','Python: primer intento 34/35, reintento 35/35; se conserva el fallo inicial.'),('MySQL y seguridad','63 SQL + 27 seguridad; 10 controles TOTP HTTPS.','Instancias y datos sintéticos autorizados.'),('Contratos de reportes','33 lectura y 38 creación del corte anterior.','Fixtures originales conservados; no se presentan como nueva ejecución.'),('Cinco motores','Recorrido H y 14 servicios saludables; detalle en informe 11.','Integración 16/16 y arranque limpio son evidencia histórica. No restauración completa.'),('Navegador','Tres estados axe sin incidencias; teclado/Escape y roles demo.','Complementa 20 comprobaciones previas; no certifica WCAG.')], [1.45,2.75,2.3])

h('8 Operación y uso')
p('La única carpeta activa es D:\\Green Alerts. Los artefactos están en D:\\SUSTENTACION-GREENALERT. Usar Node 24 de referencia, Docker Desktop y los lockfiles por aplicación. setup y setup:integracion no sustituyen una revisión de la base existente. No ejecutar los scripts históricos de entrega ni inicializar esquemas sobre datos personales.')
table(['Tarea','Comando o recorrido'], [('Verificar configuración','npm.cmd run services:check; npm.cmd run infra:final:config'),('Arrancar demostración','INICIAR-SUSTENTACION.cmd existente; revisar health y https://localhost:8443.'),('Validar SQL aislado','npm.cmd run test:mysql:docker'),('Validar integración','npm.cmd run test:integracion crea entorno propio; reuse exige marcador sintético.'),('Arranque limpio','Consultar stack-limpio/aislamiento.json. No ejecutar el runner histórico con limpieza de volúmenes en esta fase.'),('Android','Configurar API LAN en Cambiar servidor; usar HTTPS confiable fuera del laboratorio.'),('Pruebas web de accesibilidad','Configurar rutas locales Playwright/axe/salida y ejecutar scripts/verify-a11y.cjs.'),('Detener demostración','DETENER-SUSTENTACION.cmd; no borrar volúmenes para resolver un fallo.')], [1.65,4.85])
p('Manual por rol: ciudadanía crea y revisa Mis reportes; moderación valida y asigna con motivo; entidad gestiona atención/alertas institucionales; admin de ámbito gestiona su panel y cuentas permitidas; superadmin gestiona administradores, catálogo y auditoría. La APK cubre las tareas ciudadanas principales; no se presenta como réplica nativa de todos los paneles web.')
p('La demostración enlaza Android → Express/MySQL/Cloudinary → React → moderación/outbox → Cassandra → FastAPI/MongoDB → reconciliación Druid, con Redis como caché. Se demuestra recuperación mediante interrupción controlada en entorno sintético. Falta un ensayo completo de restauración de backups; reiniciar y conservar datos no equivale a restaurar un respaldo.')

h('9 Identidad y autorización')
p('El registro público asigna ciudadano; los privilegios son locales. El primer superadmin se inicializa de forma controlada. Se rechazan sesiones revocadas, cuentas desactivadas y cambios de versión. La rotación no renueva indefinidamente la duración absoluta. TOTP administrativo exige enrolamiento y no debe compartirse.')
p('Google fue aceptado realmente con PKCE S256, state/nonce y cookie del navegador; no solicita offline ni consentimiento repetitivo. Se promovió expresamente esa cuenta a superadministrador, conservando el perfil y revocando sesiones anteriores. El usuario completó el TOTP personal, recarga, panel global y logout con revocación SQL comprobada. Microsoft conserva PKCE/JWKS/state/nonce y nueva cookie/cancelación segura, pero sigue sin credenciales ni aceptación. Firebase web y Cloudinary conservan sus aceptaciones reales previas. Android no acredita push nativo. SMTP JSON no acredita entrega/recepción.')
p('Completar exclusivamente .env.integracion ignorado por Git. No pegar contraseñas ni claves privadas en el chat. 06-servicios-externos.md contiene una lista consolidada de nombres, ubicación segura, consola de obtención y prueba posterior. Cloudinary ya está configurado y fue comprobado con subida/descarga/hash y eliminación de un activo sintético propio.')

h('10 Integridad y rendimiento')
p('MySQL conserva unicidad y relaciones; la outbox registra hechos en el origen. Cassandra deduplica por identificador y Druid recompone intervalos sin prometer UNIQUE relacional. Redis valida su generación durable para no reutilizar resultados viejos después de modificar el origen. La revocación y el contexto institucional no dependen solo de botones de la web.')
p('La comparación optimista protege la transición validada, no todos los campos del reporte. La eliminación sigue siendo lógica y no borra automáticamente binarios ni rastros. Cloudinary y SQL conservan compensación best effort; no se promete rollback atómico global ni limpieza garantizada.')
p('El benchmark de cálculo no se extrapola a todos los servicios. La muestra de E/S Express y los recursos se conservan con sus resultados observados, incluso si la concurrencia no mejora latencia. Los pools y timeouts limitan carga; no son una certificación de rendimiento de producción.')
initial, final = SUMMARY['initial'], SUMMARY['final']
table(['Indicador','Inicial','Cierre'], [('Criterios atómicos',227,227),('Completos',initial['cumplen'],final['cumplen']),('Aplicables',initial['aplicables'],final['aplicables']),('Cumplimiento estricto',str(initial['estricto'])+' %',str(final['estricto'])+' %'),('Obligatorios completos',str(initial['obligatoriosCumplen'])+'/'+str(initial['obligatoriosAplicables']),str(final['obligatoriosCumplen'])+'/'+str(final['obligatoriosAplicables'])),('Pendientes','Parciales y no verificados',SUMMARY['pendientes'])], [2.6,1.95,1.95])
p('No se concede medio punto a parciales. D35 es el único no aplicable: no hay sesiones Redis. Las tres filas de organización Compose recomendada se separan del denominador obligatorio. El porcentaje mide evidencias acotadas de la matriz, no una nota del docente ni cobertura de código. El detalle íntegro conserva los 227 ID y explica problemas, acciones y pruebas.')

h('11 Experiencia y marca')
p('Se preservan logo, verde de identidad, superficies oscuras, tipografía Inter y componentes originales. Se mejoraron contraste secundario y selección activa, etiquetas de filtros/campos, objetivos táctiles, movimiento reducido, resumen accesible de gráficas, salto al contenido y foco visible. Los diálogos de evidencia, recorte y eliminación contienen el foco, manejan Escape y lo devuelven al activador.')
p('El asistente se recorrió completo: categoría, detalle, ubicación, foto sintética, envío y consulta persistida. Se revisaron perfil editable, contraseña, estados principales y anchos de 390/320 px. Se corrigió el marcador del mapa que simulaba un botón sin nombre. Las capturas son de páginas reales y no montajes (Equipo GreenAlert, 2026b).')
p('Pendientes: lector de pantalla/TalkBack, todos los roles y diálogos, comprobación táctil actual y conformidad WCAG integral. La ausencia de incidencias axe no cierra esas obligaciones. La pantalla de IA dice Sin evaluación mientras no haya resultados humanos medidos; no confunde procesados con exactitud.')
sub('Acciones que requieren al equipo')
p('Conservar los factores MFA ya validados y su guía privada. Primera vinculación local/Google y cancelación personal pendientes. Configurar Entra ID y SMTP sin cambiar proveedores aceptados. Conectar Android y repetir permisos/TalkBack. Confirmar aportes individuales y explicar cada parte el 2 de diciembre. El cambio a D:\\Green Alert 3.0 H se deja en un script externo: cerrar Codex primero; nunca borrar volúmenes. Consultar informe 11 y guía de cuentas para instrucciones concretas.')
sub('Referencias')
refs = [
 'Equipo GreenAlert. (2026a). GreenAlert 3.0 Código de la versión local de sustentación [Software]. Repositorio local D:\\Green Alerts, commit '+COMMIT+'.',
 'Equipo GreenAlert. (2026b). Evidencias de auditoría y verificación local de GreenAlert [Conjunto de datos sintéticos y resultados]. D:\\SUSTENTACION-GREENALERT\\auditoria-final-local.',
 'Jacanamijoy, F. (2026). Instructivo del proyecto final de Programación Avanzada y Bases de Datos No Relacionales [Documento docente no publicado]. Facultad TICS, Ingeniería de Sistemas. Copia original local preservada, siete páginas.',
]
for ref in refs:
    para = doc.add_paragraph()
    title_start = ref.index('). ') + 3
    title_end = ref.index(' [')
    para.add_run(ref[:title_start]); para.add_run(ref[title_start:title_end]).italic=True; para.add_run(ref[title_end:])
    para.paragraph_format.left_indent = Inches(.5); para.paragraph_format.first_line_indent = Inches(-.5)
doc.core_properties.title = 'GreenAlert 3.0 Informe técnico para la sustentación local'
doc.core_properties.subject = 'Versión local mejorada y evidencia verificable'
doc.core_properties.author = 'Equipo GreenAlert'
doc.save(OUT/'informe-sustentacion-local.docx')
(OUT/'procedencia-informe.json').write_text(json.dumps({'generatedAt':datetime.now(timezone.utc).isoformat(),'sourceCommit':COMMIT,'summary':SUMMARY,'editableText':True,'historicalDeliveryModified':False},ensure_ascii=False,indent=2),encoding='utf-8')
print(str(OUT/'informe-sustentacion-local.docx'))
