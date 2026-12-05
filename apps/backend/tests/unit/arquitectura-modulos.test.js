import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile, access } from 'node:fs/promises';
import { resolve, dirname, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import {parse} from '@babel/parser';

const root = fileURLToPath(new URL('../../src/modules/', import.meta.url));
async function archivos(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  return (await Promise.all(entries.map(e => e.isDirectory() ? archivos(resolve(dir, e.name)) : [resolve(dir, e.name)]))).flat();
}

const src=resolve(root,'..');
const coverage=JSON.parse(await readFile(new URL('../fixtures/arquitectura/cobertura.json',import.meta.url),'utf8'));
const ast=file=>readFile(file,'utf8').then(text=>parse(text,{sourceType:'module'}));
function walk(node,visit){
 if(!node||typeof node!=='object')return;
 if(node.type)visit(node);
 for(const [key,value]of Object.entries(node))if(!['loc','comments','leadingComments','trailingComments','innerComments','tokens'].includes(key)){
  if(Array.isArray(value))value.forEach(n=>walk(n,visit));else if(value&&typeof value==='object')walk(value,visit);
 }
}
const dependencies=tree=>tree.program.body.filter(n=>n.source?.value).map(n=>n.source.value);
function assertControllerBoundary(tree,file){
 for(const node of tree.program.body){
  assert.equal(node.type,'ExportNamedDeclaration',`${file}: únicamente reexportaciones del composition root`);
  assert.ok(!node.declaration&&node.source?.value.startsWith('../bootstrap/'),`${file}: no definir funciones ni importar SDK/modelos`);
 }
}
function assertRouterBoundary(tree){
 walk(tree,node=>{
  assert.ok(!['FunctionDeclaration','FunctionExpression','ArrowFunctionExpression'].includes(node.type),'El router solo ensambla middleware y adaptadores');
  if(node.type==='ImportDeclaration')assert.doesNotMatch(node.source.value,/\/(?:models|config|services)\//,'No saltar casos de uso desde una ruta');
 });
}
test('las reglas detectan introducir lógica/SQL fuera de los módulos migrados',()=>{
 const source=text=>parse(text,{sourceType:'module'});
 assert.throws(()=>assertControllerBoundary(source('export const handler=async(req,res)=>res.json({});'),'ejemplo'),/no definir/);
 assert.throws(()=>assertControllerBoundary(source("import db from '../models/usuario.model.js'; export {handler} from '../bootstrap/auth.js';"),'ejemplo'),/reexportaciones/);
 assert.throws(()=>assertRouterBoundary(source("router.get('/ruta',async(req,res)=>res.json({}));")),/solo ensambla/);
 assert.throws(()=>assertRouterBoundary(source("import store from '../src/models/usuario.model.js';")),/No saltar/);
});
const parsed=new Map();
async function reachable(file,seen=new Set()){
 if(seen.has(file))return seen;seen.add(file);
 let tree=parsed.get(file);if(!tree){tree=await ast(file);parsed.set(file,tree);}
 for(const dep of dependencies(tree))if(dep.startsWith('.')){
  const target=resolve(dirname(file),dep);
  if(target.startsWith(src+sep)&&target.endsWith('.js'))await reachable(target,seen);
 }
 return seen;
}

test('cobertura: ningún controlador ni módulo de negocio queda fuera del inventario',async()=>{
 const controllers=(await archivos(resolve(src,'controllers'))).map(p=>relative(resolve(src,'controllers'),p));
 assert.deepEqual(controllers.sort(),Object.keys(coverage.controllers).sort());
 const modules=(await readdir(root,{withFileTypes:true})).filter(e=>e.isDirectory()).map(e=>e.name).sort();
 const covered=[...new Set([...Object.values(coverage.controllers).flat(),...Object.values(coverage.routeModules).flat(),...coverage.sharedModules])].sort();
 assert.deepEqual(modules,covered,'Un módulo nuevo debe declarar su recorrido de entrada y pruebas');
});

for(const [file,modules] of Object.entries(coverage.controllers))test(`controlador sin lógica/infraestructura: ${file}`,async()=>{
 const full=resolve(src,'controllers',file),tree=await ast(full);
 assertControllerBoundary(tree,file);
 const graph=await reachable(full);
 for(const module of modules)assert.ok([...graph].some(p=>p.startsWith(resolve(root,module,'application')+sep)),`${file}: caso de uso ${module} no alcanzable`);
});

for(const file of await archivos(resolve(src,'..','routes')))if(file.endsWith('.js'))test(`router sin reglas ni infraestructura: ${relative(src,file)}`,async()=>{
 const tree=await ast(file);
 assertRouterBoundary(tree);
 if(coverage.routeModules[relative(resolve(src,'..','routes'),file)]){
  const graph=await reachable(file);
  for(const module of coverage.routeModules[relative(resolve(src,'..','routes'),file)])assert.ok([...graph].some(p=>p.startsWith(resolve(root,module,'application')+sep)));
 }
});

for(const file of (await archivos(root)).filter(p=>/[/\\](domain|application)[/\\]/.test(p)&&p.endsWith('.js')))test(`núcleo sin transporte ni globales: ${relative(root,file)}`,async()=>{
 walk(await ast(file),node=>{
  if(node.type==='Identifier')assert.ok(!['process','fetch','XMLHttpRequest','console','require'].includes(node.name),`Global prohibido: ${node.name}`);
  assert.notEqual(node.type,'ImportExpression','Sin dependencias dinámicas de infraestructura');
  if(['FunctionDeclaration','FunctionExpression','ArrowFunctionExpression','ObjectMethod','ClassMethod'].includes(node.type))
   for(const p of node.params)if(p.type==='Identifier')assert.ok(!['req','res','next','request','response'].includes(p.name),'El núcleo recibe DTO, no objetos HTTP');
 });
});

for(const file of (await archivos(root)).filter(p=>p.endsWith('.js')&&p.includes(sep+'adapters'+sep)))test(`dirección de adaptador: ${relative(root,file)}`,async()=>{
 for(const dep of dependencies(await ast(file))){
  assert.doesNotMatch(dep,/\/(?:bootstrap|controllers)\//,'Los adaptadores no importan composition roots ni controladores');
  if(file.includes(sep+'inbound'+sep))assert.doesNotMatch(dep,/\/(?:models|config|services|outbound)\//,'Entrada no accede directamente a persistencia/SDK');
 }
});

for(const file of await archivos(resolve(src,'services')))if(!coverage.infrastructureServices.includes(relative(resolve(src,'services'),file)))test(`fachada heredada sin reglas: ${relative(src,file)}`,async()=>{
 walk(await ast(file),node=>assert.ok(!['IfStatement','SwitchStatement','TryStatement','ForStatement','ForOfStatement','WhileStatement','ThrowStatement','AwaitExpression'].includes(node.type),'La lógica de negocio debe permanecer en módulos; este archivo es solo compatibilidad'));
});
// Verifica recursivamente todos los núcleos existentes y futuros, no solo los siete originales.
for (const file of (await archivos(root)).filter(p => /\.(m?js)$/.test(p) && /[/\\](domain|application)[/\\]/.test(p))) {
  test(`arquitectura: ${relative(root, file)}`, async () => {
    const source = (await readFile(file, 'utf8')).replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');
    assert.doesNotMatch(source, /\bprocess\b|\b(?:require|import)\s*\(|\b(?:fetch|XMLHttpRequest)\s*\(/, 'El núcleo no lee entorno ni carga infraestructura o red directamente');
    const layer = relative(root, file).split(sep)[1];
    for (const match of source.matchAll(/\b(?:import|export)\s+(?:[^;'"]*?\s+from\s*)?['"]([^'"]+)['"]/g)) {
      assert.ok(match[1].startsWith('.'), `Dependencia externa: ${match[1]}`);
      const target = relative(root, resolve(dirname(file), match[1])).split(sep);
      assert.ok(target.length >= 3 && !target.includes('..'), `Fuera del núcleo: ${match[1]}`);
      assert.ok(target[1] === 'domain' || (layer === 'application' && target[1] === 'application'), `Inversión de dependencia: ${match[1]}`);
      await access(resolve(dirname(file), match[1]));
    }
  });
}
