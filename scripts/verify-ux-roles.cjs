// Navegador real, API simulada y tráfico externo bloqueado: ninguna cuenta/objeto real se modifica.
const { chromium } = require(process.env.ARTIFACT_NODE_MODULES + "/playwright");
const fs = require("node:fs/promises"),
  path = require("node:path"),
  assert = require("node:assert/strict");
const base = process.env.GREENALERT_BROWSER_BASE || "http://127.0.0.1:5175",
  output = process.env.GREENALERT_BROWSER_OUTPUT;
if (!["localhost", "127.0.0.1"].includes(new URL(base).hostname) || !output)
  throw Error("Exige servidor y salida locales");
const report = {
  id_reporte: 19,
  uuid: "00000000-0000-4000-8000-000000000019",
  id_usuario: 19,
  titulo: "Reporte sintético de agua",
  descripcion: "Descripción de laboratorio accesible",
  tipo_contaminacion: "agua",
  estado: "pendiente",
  nivel_severidad: "medio",
  municipio: "Mocoa",
  created_at: "2026-12-01T00:00:00Z",
  asignacion: { estado_atencion: "pendiente", prioridad: "media" },
};
(async () => {
  await fs.mkdir(output, { recursive: true });
  const browser = await chromium.launch({
    headless: true,
    executablePath:
      process.env.ARTIFACT_BROWSER ||
      "C:/Program Files/Google/Chrome/Application/chrome.exe",
  });
  const results = [],
    errors = [];
  try {
    for (const role of [
      "publico",
      "ciudadano",
      "moderador",
      "entidad",
      "admin",
      "superadmin",
    ]) {
      const user = {
        id_usuario: 19,
        nombre: "Persona",
        apellido: "Sintética",
        email: "persona@example.test",
        rol:
          role === "superadmin"
            ? "admin"
            : role === "publico"
              ? "ciudadano"
              : role,
        nivel_admin: role === "superadmin" ? "global" : "ambito",
        email_verificado: true,
      };
      let empty = false,
        failed = false;
      const context = await browser.newContext({
        viewport: { width: 1365, height: 900 },
        reducedMotion: "reduce",
        ignoreHTTPSErrors: true,
        serviceWorkers: "block",
        hasTouch: true,
      });
      await context.route("**/*", async (route) => {
        const u = new URL(route.request().url());
        if (u.origin !== new URL(base).origin) return route.abort();
        if (!u.pathname.startsWith("/api/")) return route.continue();
        let data = {};
        const p = u.pathname.slice(4);
        if (failed && p.includes("reportes"))
          return route.fulfill({
            status: 503,
            json: { status: "error", message: "Error sintético de carga" },
          });
        if (
          p === "/auth/login" &&
          ["admin", "superadmin"].includes(role) &&
          !route.request().postDataJSON()?.totp
        )
          return route.fulfill({
            status: 403,
            json: {
              status: "error",
              message: "MFA administrativa requerida: código sintético",
            },
          });
        if (["/auth/login", "/auth/register"].includes(p))
          data = {
            user: { ...user, email_verificado: p !== "/auth/register" },
            session: "cookie",
          };
        else if (p === "/reportes" && route.request().method() === "POST")
          data = { reporte: report };
        else if (p === "/auth/perfil") data = { user };
        else if (p === "/auth/password-policy") data = { minLength: 15 };
        else if (p.includes("/ml/")) data = [];
        else if (p === "/admin/usuarios/stats")
          data = { usuarios: { total: 1 }, reportes: { total: 1 } };
        else if (p === "/admin/usuarios")
          data = {
            usuarios: [
              { ...user, id_usuario: 20, rol: "ciudadano", nivel_admin: null },
            ],
            total: 1,
            limit: 20,
            offset: 0,
          };
        else if (p === "/admin/parametros")
          data = {
            items: [
              {
                clave: "usuarios.pagina_por_defecto",
                valor: 20,
                revision: 0,
                min: 10,
                max: 100,
              },
            ],
          };
        else if (p === "/admin/auditoria") data = { items: [], total: 0 };
        else if (p === "/entidades")
          data = {
            entidades: [
              { id_entidad: 1, nombre: "Entidad sintética", activo: 1 },
            ],
          };
        else if (p.includes("mis-alertas"))
          data = { alertas: [], no_leidas: 0 };
        else if (p.includes("notificaciones"))
          data = { items: [], meta: { total: 0, no_leidas: 0 } };
        else if (p.includes("stats/")) data = { data: [], total: 0 };
        else if (p === "/reportes/stats")
          data = { stats: { total_reportes: 1 } };
        else if (p.includes("zonas-riesgo")) data = { zonas: [] };
        else if (p.includes("alertas-predictivas")) data = { alertas: [] };
        else if (/\/19(?:\/evidencias)?$/.test(p))
          data = {
            reporte: report,
            autor: { nombre: "Persona" },
            evidencias: [],
          };
        else if (p.includes("categorias"))
          data = {
            categorias: [{ codigo: "agua", nombre: "Agua", activo: 1 }],
            total: 1,
          };
        else
          data = {
            reportes: empty ? [] : [report],
            total: empty ? 0 : 1,
            meta: { total: empty ? 0 : 1, limit: 20, offset: 0 },
          };
        return route.fulfill({
          json: { status: "success", message: "Respuesta sintética", data },
        });
      });
      if (role !== "publico")
        await context.addInitScript((user) => {
          localStorage.setItem("ga_user", JSON.stringify(user));
          localStorage.setItem("ga_access_exp", "2099-01-01T00:00:00Z");
        }, user);
      const page = await context.newPage();
      page.on("pageerror", (e) => errors.push({ role, message: e.message }));
      async function inspect(route, name) {
        if (route) await page.goto(base + route);
        await page.waitForTimeout(2400);
        await page.addScriptTag({ path: process.env.GREENALERT_AXE_PATH });
        const a = await page.evaluate(async () => {
          const r = await axe.run(document, {
            runOnly: {
              type: "tag",
              values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"],
            },
          });
          return {
            violations: r.violations.map((v) => ({
              id: v.id,
              nodes: v.nodes.map((n) => ({
                target: n.target,
                summary: n.failureSummary,
              })),
            })),
            incomplete: r.incomplete.map((v) => v.id),
            overflow: document.documentElement.scrollWidth > innerWidth + 1,
          };
        });
        results.push({ role, route: page.url().replace(base, ""), name, ...a });
        await page.screenshot({
          path: path.join(output, role + "-" + name + ".png"),
          fullPage: true,
        });
        console.log(role + " " + name + ": " + a.violations.length);
        if (a.violations.length) console.log(JSON.stringify(a.violations));
      }
      // Regresión acotada: no repite los demás recorridos al cambiar solo las tarjetas.
      if (process.env.GREENALERT_REPORT_KEYBOARD_ONLY === 'true') {
        await page.goto(base + '/reports');
        for (const view of ['grid', 'lista']) {
          const toggle = page.getByRole('button', { name: `Vista ${view}`, exact: true });
          await toggle.focus();
          await page.keyboard.press('Enter');
          await inspect(null, 'teclado-' + view);
          const title = page.getByRole('link', { name: report.titulo, exact: true });
          await title.focus();
          await page.keyboard.press('Enter');
          await page.waitForURL('**/reports/19');
          const back = page.getByRole('button', { name: 'Volver a Reportes', exact: true });
          await back.focus();
          await page.keyboard.press('Enter');
          await page.waitForURL('**/reports');
        }
        for (const width of [390, 320]) {
          await page.setViewportSize({ width, height: 844 });
          await inspect(null, 'teclado-lista-' + width);
        }
        await context.close();
        continue;
      }
      const routes =
        role === "publico"
          ? ["/", "/login", "/register", "/forgot-password", "/reports"]
          : [
              "/dashboard",
              "/reports",
              "/reports/19",
              "/profile",
              "/settings",
              ...(role === "entidad" ? ["/entidad"] : []),
              ...(["moderador", "admin", "superadmin"].includes(role)
                ? ["/moderacion"]
                : []),
              ...(["admin", "superadmin"].includes(role)
                ? ["/admin", "/admin/usuarios"]
                : []),
            ];
      for (const route of routes)
        await inspect(route, route.replaceAll("/", "-") || "inicio");
      if (["moderador", "admin", "superadmin"].includes(role)) {
        await page.goto(base + "/moderacion");
        const trigger = page
          .getByRole("button", { name: "Asignar entidad", exact: true })
          .first();
        await trigger.click();
        await inspect(null, "dialogo-asignacion");
        const controls = page
          .getByRole("dialog")
          .locator("button,select,textarea,input");
        await controls.last().focus();
        await page.keyboard.press("Tab");
        assert.equal(
          await controls
            .first()
            .evaluate((el) => el === document.activeElement),
          true,
        );
        await page.keyboard.press("Escape");
        await page.waitForTimeout(500);
        assert.equal(await page.getByRole("dialog").count(), 0);
        assert.equal(
          await trigger.evaluate((el) => el === document.activeElement),
          true,
        );
        await page
          .getByRole("button", { name: "a Rechazado", exact: true })
          .first()
          .click();
        await inspect(null, "dialogo-cierre");
        await page.keyboard.press("Escape");
        await page.waitForTimeout(500);
        assert.equal(await page.getByRole("dialog").count(), 0);
      }
      if (role === "entidad") {
        await page.goto(base + "/entidad");
        await page
          .getByRole("button", { name: "Ver detalle", exact: true })
          .first()
          .click();
        await inspect(null, "dialogo-entidad");
        await page.keyboard.press("Escape");
        await page.waitForTimeout(500);
        assert.equal(await page.getByRole("dialog").count(), 0);
      }
      if (role === "ciudadano") {
        await page.goto(base + "/reports/new");
        await page.getByRole("button", { name: /Agua/i }).first().click();
        await page
          .getByRole("button", { name: /^Media/ })
          .first()
          .click();
        await page.getByRole("button", { name: /Siguiente/ }).click();
        await inspect(null, "crear-detalle");
        await page
          .getByRole("textbox", { name: "Título corto", exact: true })
          .fill("Reporte sintético");
        await page
          .getByRole("textbox", { name: "Descripción detallada", exact: true })
          .fill("Descripción sintética para validar el recorrido accesible.");
        await page.getByRole("button", { name: /Siguiente/ }).click();
        await inspect(null, "crear-ubicacion");
        for (const [name, value] of [
          ["Dirección o lugar de referencia", "Laboratorio"],
          ["Municipio", "Mocoa"],
          ["Departamento", "Putumayo"],
        ])
          await page.getByRole("textbox", { name, exact: true }).fill(value);
        await page
          .getByRole("spinbutton", { name: "Latitud", exact: true })
          .fill("1.15");
        await page
          .getByRole("spinbutton", { name: "Longitud", exact: true })
          .fill("-76.65");
        await page.getByRole("button", { name: /Siguiente/ }).click();
        await page
          .locator("input[type=file]")
          .last()
          .setInputFiles(
            path.join(__dirname, "../apps/mobile/assets/logo.png"),
          );
        await inspect(null, "crear-confirmacion");
        await page.getByRole("button", { name: /Enviar Reporte/ }).click();
        await page.waitForURL("**/reports/19");
      }
      if (role === "superadmin") {
        await page.goto(base + "/admin/usuarios");
        await page
          .getByRole("button", { name: /[Dd]esactivar|[Ee]liminar/ })
          .first()
          .click()
          .catch(() => {});
        if (await page.getByRole("alertdialog").count()) {
          await inspect(null, "dialogo-usuario");
          await page.keyboard.press("Escape");
        }
      }
      empty = true;
      await inspect("/reports", "vacio");
      failed = true;
      await inspect("/reports", "error");
      failed = false;
      empty = false;
      for (const width of [390, 320]) {
        await page.setViewportSize({ width, height: 844 });
        await inspect(
          role === "entidad" ? "/entidad" : "/reports",
          "adaptable-" + width,
        );
        const menu = page.getByRole("button", { name: "Menú", exact: true });
        await menu.click();
        assert.equal(await menu.getAttribute("aria-expanded"), "true");
        await page.keyboard.press("Escape");
        assert.equal(await menu.getAttribute("aria-expanded"), "false");
        assert.equal(
          await menu.evaluate((e) => e === document.activeElement),
          true,
        );
      }
      if (role === "ciudadano") {
        const chat = page.getByRole("button", { name: "Abrir chat de AUREL" });
        await chat.click();
        await inspect(null, "chat-320");
        await page.keyboard.press("Escape");
        await page.waitForTimeout(500);
      }
      await page.setViewportSize({ width: 1365, height: 900 });
      if (role !== "publico") {
        await page.goto(base + "/reports");
        const skip = page.getByRole("link", {
          name: "Saltar al contenido principal",
        });
        await skip.focus();
        await page.keyboard.press("Enter");
        assert.equal(
          await page
            .locator("#contenido-principal")
            .evaluate((e) => e === document.activeElement),
          true,
        );
        const chat = page.getByRole("button", { name: "Abrir chat de AUREL" });
        await chat.click();
        await inspect(null, "dialogo-chat");
        await page.keyboard.press("Escape");
        await page.waitForTimeout(500);
        assert.equal(await page.getByRole("dialog").count(), 0);
        assert.equal(
          await chat.evaluate((e) => e === document.activeElement),
          true,
        );
        const menu = page.getByRole("button", { name: "Menú de usuario" });
        await menu.click();
        await page.keyboard.press("Escape");
        assert.equal(await menu.getAttribute("aria-expanded"), "false");
        assert.equal(
          await menu.evaluate((e) => e === document.activeElement),
          true,
        );
        await menu.click();
        await page
          .getByRole("button", { name: "Cerrar sesión", exact: true })
          .click();
        await page.waitForURL(base + "/");
        assert.equal(
          await page.evaluate(() => localStorage.getItem("ga_user")),
          null,
        );
        await page
          .getByRole("link", { name: "Iniciar sesión", exact: true })
          .first()
          .click();
      } else await page.goto(base + "/login");
      await page
        .getByLabel("Correo electrónico", { exact: true })
        .fill("persona@example.test");
      const pw = page.getByLabel("Contraseña", { exact: true });
      await pw.fill("Frase sintética de laboratorio 42");
      await pw.focus();
      await page.keyboard.press("Tab");
      assert.equal(
        await page
          .getByRole("button", { name: "Ver contraseña", exact: true })
          .evaluate((e) => e === document.activeElement),
        true,
      );
      await page.keyboard.press("Space");
      assert.equal(await pw.getAttribute("type"), "text");
      await page
        .getByRole("button", { name: "Iniciar sesión", exact: true })
        .click();
      if (["admin", "superadmin"].includes(role)) {
        await page
          .getByLabel("Código del autenticador para administradores")
          .fill("123456");
        await inspect(null, "acceso-mfa-progresivo");
        await page
          .getByRole("button", { name: "Iniciar sesión", exact: true })
          .click();
      }
      await page.waitForURL(
        base + (role === "entidad" ? "/entidad" : "/dashboard"),
      );
      if (role === "publico") {
        await page.goto(base + "/register");
        for (const [id, value] of [
          ["register-name", "Persona"],
          ["register-lastname", "Sintética"],
          ["register-email", "nueva@example.test"],
          ["register-password", "Frase sintética de laboratorio 42"],
          ["register-confirm", "Frase sintética de laboratorio 42"],
        ])
          await page.locator("#" + id).fill(value);
        await page
          .getByRole("button", { name: "Crear cuenta", exact: true })
          .click();
        await page.waitForURL("**/verificar-email");
        await inspect(null, "registro-verificacion");
        for (const width of [390, 320]) {
          await page.setViewportSize({ width, height: 844 });
          await inspect(null, "verificacion-" + width);
        }
        await page.goto(base + "/register");
        await inspect(null, "registro-320");
        await page.goto(base + "/login");
        await inspect(null, "acceso-320");
      }
      await context.close();
    }
  } finally {
    await browser.close();
    await fs.writeFile(
      path.join(output, "resultado.json"),
      JSON.stringify(
        {
          capturedAt: new Date().toISOString(),
          syntheticHttpOnly: true,
          externalTrafficBlocked: true,
          results,
          errors,
          limit:
            "Navegador y axe; no aceptación humana ni prueba de autorización de backend",
        },
        null,
        2,
      ),
    );
  }
  if (errors.length || results.some((r) => r.violations.length || r.overflow))
    process.exitCode = 1;
})().catch((e) => {
  console.error(e.stack);
  process.exitCode = 1;
});
