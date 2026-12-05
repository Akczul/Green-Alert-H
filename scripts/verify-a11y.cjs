if(process.env.GREENALERT_ALLOW_SYNTHETIC_PERSISTENCE !== 'true'){require('./verify-ux-roles.cjs');}else{
// Recorridos reales con navegador aislado y axe. Solo admite el servidor local.
const { chromium } = require(process.env.ARTIFACT_NODE_MODULES + '/playwright');
const fs = require('node:fs/promises');
const path = require('node:path');
const { randomBytes } = require('node:crypto');
const assert = require('node:assert/strict');
const base = process.env.GREENALERT_BROWSER_BASE || 'https://localhost:8443';
if (!['localhost', '127.0.0.1'].includes(new URL(base).hostname)) throw new Error('Solo se permiten pruebas locales');
const output = process.env.GREENALERT_BROWSER_OUTPUT;
if (!output || !process.env.GREENALERT_AXE_PATH) throw new Error('Configurar rutas locales de salida y axe');
(async () => {
  await fs.mkdir(output, { recursive: true });
  const browser = await chromium.launch({ headless: true, executablePath: process.env.ARTIFACT_BROWSER || 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  const context = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1365, height: 900 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  const results = [], errors = [];
  page.on('pageerror', e => errors.push(e.message));
  async function inspect(route, name) {
    if (route) await page.goto(base + route);
    await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
    // Evaluar el estado estable del panel, después de la transición entre pasos.
    await page.waitForTimeout(800);
    await page.addScriptTag({ path: process.env.GREENALERT_AXE_PATH });
    const audit = await page.evaluate(async () => {
      const r = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] } });
      return { violations: r.violations.map(v => ({ id: v.id, impact: v.impact, description: v.description, nodes: v.nodes.map(n => ({ target: n.target, summary: n.failureSummary })) })), incomplete: r.incomplete.map(v => ({ id: v.id, count: v.nodes.length })), passes: r.passes.length };
    });
    const layout = await page.evaluate(() => ({ horizontalOverflow: document.documentElement.scrollWidth > innerWidth + 1, title: document.title }));
    await page.screenshot({ path: path.join(output, name + '.png'), fullPage: true });
    results.push({ route, name, ...audit, ...layout });
    console.log(name + ': ' + audit.violations.length + ' reglas con incidencias');
  }
  try {
    for (const [route, name] of [['/', 'inicio'], ['/login', 'login'], ['/register', 'registro'], ['/forgot-password', 'recuperacion'], ['/reports', 'reportes'], ['/trending', 'tendencias']]) await inspect(route, name);
    const tag = randomBytes(5).toString('hex');
    const profile = { nombre: 'Auditoria', apellido: 'Sintetica', email: `a11y-${tag}@example.test`, password: 'Senderos ambientales de prueba ' + tag };
    const registration = await context.request.post(base + '/api/auth/register', { data: profile });
    if (registration.status() !== 201) throw new Error('No se pudo registrar usuario sintético: ' + registration.status());
    await page.goto(base + '/login');
    await page.locator('input[type=email]').fill(profile.email);
    await page.locator('input[autocomplete="current-password"]').fill(profile.password);
    await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click();
    await page.waitForURL('**/dashboard', { timeout: 30000 });
    for (const [route, name] of [['/dashboard', 'dashboard'], ['/reports/new', 'crear'], ['/profile', 'perfil'], ['/settings', 'configuracion']]) await inspect(route, name);
    // Un usuario común no abre paneles de nivel superior por enlace profundo.
    for (const route of ['/admin', '/admin/usuarios', '/moderacion', '/entidad']) {
      await page.goto(base + route); await page.waitForURL('**/dashboard', { timeout: 15000 });
    }
    // Recorrido del asistente completo, incluida persistencia de evidencia sintética.
    await page.goto(base + '/reports/new');
    await page.getByRole('button', { name: /Agua/i }).first().click();
    await page.getByRole('button', { name: /^Media/ }).first().click();
    await page.getByRole('button', { name: /Siguiente/ }).click();
    await inspect(null, 'crear-detalle');
    await page.getByRole('textbox', { name: 'Título corto', exact: true }).fill('DEMOSTRACIÓN navegador ' + tag);
    await page.getByRole('textbox', { name: 'Descripción detallada', exact: true }).fill('Caso sintético de agua para comprobar el formulario y la persistencia.');
    await page.getByRole('button', { name: /Siguiente/ }).click();
    await inspect(null, 'crear-ubicacion');
    for (const [name, value] of [['Dirección o lugar de referencia', 'Laboratorio sintético'], ['Municipio', 'Mocoa'], ['Departamento', 'Putumayo']]) await page.getByRole('textbox', { name, exact: true }).fill(value);
    await page.getByRole('spinbutton', { name: 'Latitud', exact: true }).fill('1.15');
    await page.getByRole('spinbutton', { name: 'Longitud', exact: true }).fill('-76.65');
    await page.getByRole('button', { name: /Siguiente/ }).click();
    await page.locator('input[type=file]').last().setInputFiles(path.join(__dirname, '../apps/mobile/assets/logo.png'));
    await inspect(null, 'crear-confirmacion');
    const [created] = await Promise.all([page.waitForResponse(r => r.url().endsWith('/api/reportes') && r.request().method() === 'POST', { timeout: 60000 }), page.getByRole('button', { name: /Enviar Reporte/ }).click()]);
    assert.equal(created.status(), 201);
    const report = (await created.json()).data.reporte;
    await page.waitForURL('**/reports/' + report.id_reporte);
    await inspect(null, 'detalle-creado');
    results.push({ name: 'formulario-persistido', reportId: report.id_reporte, uuid: report.uuid, status: 'passed', photo: 'logo público sintético', personalLocation: false });
    // Perfil editable, contraseña y navegación básica mediante teclado.
    await page.goto(base + '/profile');
    await page.getByRole('button', { name: 'Editar', exact: true }).click();
    await inspect(null, 'perfil-edicion');
    await page.getByRole('button', { name: /Cancelar/, exact: true }).first().click();
    await page.getByRole('button', { name: 'Seguridad', exact: true }).click();
    await inspect(null, 'perfil-contrasena');
    await page.goto(base + '/reports');
    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: 'Saltar al contenido principal' });
    await skip.focus(); await page.keyboard.press('Enter');
    assert.equal(await page.locator('#contenido-principal').evaluate(el => el === document.activeElement), true);
    results.push({ name: 'teclado-salto-contenido', status: 'passed' });
    await page.setViewportSize({ width: 390, height: 844 });
    await inspect('/reports', 'reportes-390');
    await page.setViewportSize({ width: 320, height: 800 });
    await inspect('/profile', 'perfil-320');
  } finally {
    await fs.writeFile(path.join(output, 'resultado.json'), JSON.stringify({ capturedAt: new Date().toISOString(), base, results, errors, limit: 'axe y recorridos acotados; no certifica WCAG ni lector de pantalla' }, null, 2));
    if (errors.length || results.some(r => r.violations?.length || r.horizontalOverflow)) process.exitCode = 1;
    await browser.close();
  }
})().catch(e => { console.error(e.message); process.exitCode = 1; });

}
