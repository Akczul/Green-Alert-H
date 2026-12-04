// Compara método/ruta de Express con OpenAPI. No inicia servidor ni contacta proveedores.
import { createRequire } from 'node:module';
import { readFile, writeFile } from 'node:fs/promises';
import { contractIssues } from './openapi-contract-coverage.mjs';
const require = createRequire(import.meta.url);
const yamlPath = process.env.GREENALERT_YAML_MODULE;
const backendRequire=createRequire(new URL('../apps/backend/package.json',import.meta.url));
const YAML = yamlPath?require(yamlPath):backendRequire('yaml');
const SwaggerParser=backendRequire('@apidevtools/swagger-parser');
const spec = YAML.parse(await readFile(new URL('../apps/backend/docs/openapi.yaml', import.meta.url), 'utf8'));
await SwaggerParser.validate(spec,{resolve:{external:false}});
const shape = value => value.replace(/:[^/]+|\{[^}]+\}/g, '{param}').replace(/\/$/, '');
const modules = { health:'health', auth:'auth', reportes:'reporte', categorias:'categoria-riesgo', admin:'admin', chatbot:'chatbot', notificaciones:'notificacion', entidades:'entidad', integracion:'integracion' };
const implemented = new Set(), documented = new Set();
for (const [prefix, file] of Object.entries(modules)) {
  const { default: router } = await import(`../apps/backend/routes/${file}.routes.js`);
  for (const layer of router.stack) if (layer.route) for (const method of Object.keys(layer.route.methods)) {
    implemented.add(method.toUpperCase()+' '+shape('/'+prefix+(layer.route.path === '/' ? '' : layer.route.path)));
  }
}
for (const [path, item] of Object.entries(spec.paths)) for (const method of ['get','post','put','patch','delete','head','options']) if (item[method]) documented.add(method.toUpperCase()+' '+shape(path));
const result = { checkedAt:new Date().toISOString(), version:spec.openapi, implemented:implemented.size, documented:documented.size,
  missing:[...implemented].filter(x=>!documented.has(x)), extra:[...documented].filter(x=>!implemented.has(x)), contractIssues:contractIssues(spec), limit:'Valida sintaxis, rutas, seguridad explícita, parámetros de ruta, cuerpos y respuestas tipados; no acredita cada validación semántica ni aceptación de proveedores.' };
if (process.env.GREENALERT_OPENAPI_OUTPUT) await writeFile(process.env.GREENALERT_OPENAPI_OUTPUT, JSON.stringify(result,null,2));
console.log(JSON.stringify(result));
if (result.missing.length || result.extra.length || result.contractIssues.length) process.exitCode=1;
