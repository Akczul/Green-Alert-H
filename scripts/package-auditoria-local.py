"""Empaqueta exclusivamente el cierre local; no contacta GitHub ni escribe en ENTREGA."""
from pathlib import Path
import hashlib
import io
import json
import shutil
import subprocess
import zipfile
from datetime import datetime, timezone

ROOT = Path(__file__).resolve().parents[1]
EVIDENCE = Path('D:/SUSTENTACION-GREENALERT/auditoria-final-local')
OUT = EVIDENCE / 'artefactos'

def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT, text=True).strip()

def load(path):
    return json.loads(path.read_text(encoding='utf-8'))

def copy(source, destination):
    destination.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(source, destination)

def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

if git('status', '--porcelain'):
    raise RuntimeError('Se requiere el árbol local limpio antes de empaquetar.')
commit = git('rev-parse', 'HEAD')
branch = git('branch', '--show-current')
report = load(OUT / 'procedencia-informe.json')
changes = git('diff', '--name-only', report['sourceCommit'], commit, '--', 'apps').splitlines()
if any(name != 'apps/backend/docs/openapi.yaml' for name in changes):
    raise RuntimeError('El código de ejecución difiere del informe; regenerar y verificar el documento.')
apk = load(Path('D:/SUSTENTACION-GREENALERT/apk/apk.json'))
apk_file = Path('D:/SUSTENTACION-GREENALERT/apk/greenalert.apk')
if digest(apk_file) != apk['sha256'] or git('rev-parse', 'HEAD:apps/mobile') != apk['mobileSourceTree']:
    raise RuntimeError('La APK no coincide con su manifiesto o con las fuentes móviles finales.')
integrity = load(EVIDENCE / 'integridad-final.json')
if integrity['currentCommit'] != commit or not integrity['protectedDeliveryUnchanged'] or integrity['sourceSecretFindings']:
    raise RuntimeError('Se requiere una comprobación de integridad actual y sin hallazgos.')
firebase = load(EVIDENCE / 'firebase-navegador.json')
if not all(firebase.get(key) for key in ['foregroundReceived', 'backgroundReceived', 'clientClosedBeforeBackground', 'subscriptionRemoved']):
    raise RuntimeError('La aceptación Firebase descrita no está completa.')
for name in ['pruebas-cierre', 'firebase-regresion', 'firebase-lint', 'integracion-final', 'firebase-web-build']:
    if load(EVIDENCE / (name + '.json'))['exitCode'] != 0:
        raise RuntimeError('Una comprobación requerida no está aprobada: ' + name)
for name in ['h-backend-final', 'h-web-final-test', 'h-web-final-lint', 'h-mobile-actual', 'h-mysql-real', 'h-seguridad-mysql', 'h-python-reintento', 'h-events-final-build']:
    if load(EVIDENCE / (name + '.json'))['exitCode'] != 0:
        raise RuntimeError('Una comprobación H requerida no está aprobada: ' + name)
for name in ['google-mfa-backend-final', 'google-mfa-web-aceptacion', 'google-mfa-lint-aceptacion', 'google-mfa-seguridad-mysql', 'google-mfa-node24-aislado']:
    if load(EVIDENCE / (name + '.json'))['exitCode'] != 0:
        raise RuntimeError('Una comprobación Google/MFA no está aprobada: ' + name)
acceptance = load(ROOT / 'docs/auditoria-final-local/google-mfa-aceptacion-real.json')['personalAcceptance']
if not all(acceptance[key] for key in ['userEnteredTotpPersonally','noSessionBeforeTotp','oneSessionAfterTotp','sessionSurvivesReload','globalAdminPanelOpened','newSessionRevokedInSql']):
    raise RuntimeError('Falta aceptación personal Google/MFA descrita en el informe.')

archive_bytes = subprocess.check_output(['git', 'archive', '--format=zip', commit], cwd=ROOT)
excluded = []
with zipfile.ZipFile(io.BytesIO(archive_bytes)) as source, zipfile.ZipFile(OUT / 'codigo-sustentacion-local.zip', 'w', zipfile.ZIP_DEFLATED) as target:
    for entry in source.infolist():
        name = Path(entry.filename).name
        if name.startswith('~$'):
            excluded.append(entry.filename)
            continue
        if name in {'.env', '.env.integracion', '.env.local', '.env.production', '.env.development', '.env.test'}:
            raise RuntimeError('Configuración privada inesperada en el árbol versionado.')
        target.writestr(entry, source.read(entry))
copy(apk_file, OUT / 'greenalert.apk')
copy(Path('D:/SUSTENTACION-GREENALERT/apk/apk.json'), OUT / 'procedencia-apk.json')
copy(EVIDENCE / 'apk-firma-actual.txt', OUT / 'apk-firma-actual.txt')
for entry in (ROOT / 'docs/auditoria-final-local').iterdir():
    if entry.suffix in {'.md', '.json', '.mmd'}:
        copy(entry, OUT / 'documentacion' / entry.name)
copy(ROOT / 'docs/auditoria-final-local/arquitectura-local.mmd', OUT / 'arquitectura-local.mmd')
for name in ['firebase-configuracion.json', 'firebase-conexion.json', 'firebase-navegador.json', 'firebase-produccion.json', 'firebase-primer-plano.png', 'benchmark-python.json', 'openapi-rutas.json', 'apk-procedencia.json', 'secretos-codigo.json', 'integridad-final.json', 'backend-audit-final.json', 'frontend-audit-final.json', 'nodemailer-json-final.json']:
    copy(EVIDENCE / name, OUT / 'evidencias' / name)
for folder in ['web-definitivo', 'integracion-final', 'stack-limpio', 'ambitos', 'cloudinary']:
    for entry in (EVIDENCE / folder).iterdir():
        if entry.is_file() and entry.suffix in {'.json', '.png'}:
            copy(entry, OUT / 'evidencias' / folder / entry.name)
for entry in EVIDENCE.glob('h-*'):
    if entry.is_file() and entry.suffix in {'.json', '.sarif', '.log'}:
        copy(entry, OUT / 'evidencias-h' / entry.name)
for entry in EVIDENCE.glob('google-mfa-*'):
    if entry.is_file() and entry.suffix in {'.json', '.log'}:
        copy(entry, OUT / 'evidencias-google-mfa' / entry.name)
copy(ROOT / 'docs/cuentas-sustentacion.md', OUT / 'documentacion/cuentas-sustentacion.md')
copy(ROOT / 'docs/diccionario-mysql-actual.md', OUT / 'documentacion/diccionario-mysql-actual.md')
copy(ROOT / 'docs/diccionario-mysql-estructura.json', OUT / 'documentacion/diccionario-mysql-estructura.json')
copy(ROOT / 'scripts/rename-local-h.ps1', OUT / 'RENOMBRAR-A-GREEN-ALERT-3.0-H.ps1')
summary = load(ROOT / 'docs/auditoria-final-local/resumen-cumplimiento.json')

readme = f'''GREENALERT — CIERRE EXCLUSIVAMENTE LOCAL
Ruta activa: D:\\Green Alerts
Rama: {branch}
SHA inicial: {integrity['initialCommit']}
SHA final del código ZIP: {commit}
SHA funcional del informe: {report['sourceCommit']}
Cambios posteriores dentro de apps: documentación OpenAPI, sin cambios de ejecución.

EJECUCIÓN Y DEMOSTRACIÓN
Usar D:\\SUSTENTACION-GREENALERT\\INICIAR-SUSTENTACION.cmd con Docker Desktop.
Abrir https://localhost:8443. La configuración privada permanece en este equipo.
Para push, el navegador de demostración debe confiar en el certificado local y permitir notificaciones.
El ensayo Firebase real aprobó recepción con página abierta/cerrada y retiro al salir en localhost:5173.
Consultar documentacion/07-guia-sustentacion.md para roles, datos sintéticos y recorrido de los cinco motores.
La preparación mediante validate-integration.mjs exige sandbox propio o marcador synthetic:true;
no ejecutar esquemas, migraciones históricas o scripts de entrega sobre datos ajenos.

APK
SHA-256: {apk['sha256']}
Commit de compilación: {apk['commit']}
Árbol móvil: {apk['mobileSourceTree']} (igual al commit final).
Firma V2 verificada; sin teléfono conectado para repetir la aceptación física de este corte.
Servidor LAN de laboratorio configurable antes de iniciar sesión. No incluye push nativo Firebase.

ALCANCE
227 criterios; {summary['final']['cumplen']} completos, 32 parciales, 8 no verificados y 1 no aplicable.
{summary['final']['cumplen']}/226 = {summary['final']['estricto']} % estricto; obligatorios {summary['final']['obligatoriosCumplen']}/223 = {summary['final']['porcentajeObligatorio']} %. No es una nota docente.
Google/MFA personal, panel global, recarga y logout revocado aceptados realmente.
Pendientes: primera vinculación local/Google y cancelación personal, Microsoft, SMTP, aceptación física/lectores, arquitectura heredada,
esquemas OpenAPI/ejemplos del diccionario, recuperación integral de respaldos y evidencias individuales.
461 pruebas backend, 55 web, 33 enfocadas Node 24, 62 móvil, 35 Python (primer intento 34/35), 10 Java.
La integración 16/16 corresponde al corte previo; evidencias-h documenta las comprobaciones actuales.
Informe PDF/DOCX nuevo, diagramas, matrices, resultados y evidencias en este directorio.
Los logs completos e intentos fallidos se conservan en el directorio padre.

PRESERVACIÓN
No se contactó ni modificó GitHub. Las referencias remotas locales conservan sus valores.
Los siete archivos de D:\\ENTREGA-GREENALERT conservan sus hashes iniciales.
No se incluyen .env, cuenta Admin, respaldos privados ni dependencias instaladas.
La guía privada de contraseñas/QR queda exclusivamente en la carpeta local ignorada, fuera de este paquete.
Cambio de nombre pendiente de ejecución humana tras cerrar Codex: script externo con -Execute.
'''
(OUT / 'LEEME.txt').write_text(readme, encoding='utf-8')
artifacts = [{'path': str(p.relative_to(OUT)).replace('\\', '/'), 'bytes': p.stat().st_size, 'sha256': digest(p)}
             for p in sorted(OUT.rglob('*')) if p.is_file() and p.name != 'MANIFIESTO.json']
manifest = {'generatedAt': datetime.now(timezone.utc).isoformat(), 'branch': branch, 'initialCommit': integrity['initialCommit'], 'finalCommit': commit,
            'reportSourceCommit': report['sourceCommit'], 'runtimeSourcesMatchReport': True, 'documentaryChangesInApps': changes,
            'localCommits': git('log', '--reverse', '--format=%H %s', integrity['initialCommit'] + '..HEAD').splitlines(),
            'sourceArchiveFromFinalCommit': True, 'archiveExcludedOfficeLocks': excluded,
            'apk': {'sha256': apk['sha256'], 'buildCommit': apk['commit'], 'mobileSourceTree': apk['mobileSourceTree'], 'matchesFinalMobileSources': True},
            'protectedDeliveryUnchanged': True, 'githubContactOrModification': False, 'privateConfigurationIncluded': False,
            'summary': load(ROOT / 'docs/auditoria-final-local/resumen-cumplimiento.json'), 'artifacts': artifacts}
(OUT / 'MANIFIESTO.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding='utf-8')
print(json.dumps({'output': str(OUT), 'finalCommit': commit, 'artifacts': len(artifacts), 'officeLocksExcluded': len(excluded)}))
