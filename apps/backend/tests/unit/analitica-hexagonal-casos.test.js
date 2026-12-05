import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import {createAnaliticaReportes} from '../../src/modules/reportes-analitica/application/consultas.js';
import {createXlsxReportes} from '../../src/modules/reportes-analitica/adapters/outbound/xlsx-reportes.js';
import {createExportReportesHttp} from '../../src/modules/reportes-analitica/adapters/inbound/http-export.js';
import {createConsultarSalud} from '../../src/modules/operacion/application/consultar-salud.js';
import {createConsultasIntegracion} from '../../src/modules/integracion/application/consultas-http.js';

test('exportación prepara filtros antes del puerto sin importar Excel ni SQL',async()=>{
 let filters;
 const c=createAnaliticaReportes({reader:{findForExport:async f=>{filters=f;return [{titulo:'Sintético'}];}}});
 const data=await c.paraExportacion({hasta:'2026-12-04',municipio:'Muestra',format:'xlsx',rol:'admin'});
 assert.equal(filters.hasta,'2026-12-04 23:59:59');assert.equal(filters.municipio,'Muestra');assert.equal('rol' in filters,false);assert.equal(data.length,1);
});
test('buffer XLSX real conserva celdas, estilos, cabecera y contrato de descarga',async()=>{
 const rows=[{titulo:'Informe sintético',tipo_contaminacion:'agua',nivel_severidad:'alto',estado:'pendiente',municipio:'Muestra',autor_nombre:'Persona',autor_apellido:'Prueba',created_at:'2026-12-04T12:00:00Z'}];
 const handler=createExportReportesHttp({consultas:{paraExportacion:async()=>rows},formatter:createXlsxReportes()});
 const headers={};let buffer,status;
 await handler({query:{format:'xlsx'}},{setHeader:(k,v)=>headers[k]=v,status:code=>{status=code;return {send:b=>buffer=b};}},assert.fail);
 assert.equal(status,200);assert.equal(headers['Content-Length'],buffer.length);assert.match(headers['Content-Disposition'],/^attachment; filename="greenalert_reportes_\d{4}-\d{2}-\d{2}\.xlsx"$/);
 const book=new ExcelJS.Workbook();await book.xlsx.load(buffer);
 const sheet=book.getWorksheet('Reportes');assert.equal(sheet.getCell('A3').value,'Informe sintético');assert.equal(sheet.getCell('A2').value,'Título');assert.equal(sheet.views[0].ySplit,2);assert.equal(sheet.getCell('A3').fill.fgColor.argb,'FFFFF3E0');
});
test('fallo de clasificador libera archivo temporal y propaga la misma excepción',async()=>{
 const error=Error('proveedor sintético'),removed=[];
 const c=createAnaliticaReportes({images:{classify:async()=>{throw error;}},temporary:{remove:async file=>removed.push(file)}});
 await assert.rejects(c.analizarImagen({file:{path:'solo-temporal-sintetico'}}),e=>e===error);assert.deepEqual(removed,['solo-temporal-sintetico']);
});
test('bucket inválido nunca consulta estadísticas',async()=>{
 const c=createAnaliticaReportes({reader:{getStatsTimeline:assert.fail}});
 await assert.rejects(c.getStatsTimeline({filters:{bucket:'day'}}),e=>e.kind==='validation');
});
test('salud conserva formato y no revela el error de infraestructura',async()=>{
 const c=createConsultarSalud({database:{ping:async()=>{throw Error('dato privado sintético');}},clock:{iso:()=> 'fecha-sintetica'}});
 assert.deepEqual(await c(),{status:'error',message:'base de datos no responde',database:'desconectada',timestamp:'fecha-sintetica'});
});
test('consulta integrada rechaza rango inválido y administrador limitado antes del puerto',async()=>{
 const c=createConsultasIntegracion({operaciones:{history:assert.fail},actores:{findState:async()=>({rol:'admin',nivel_admin:'ambito',activo:1})},maintenance:{reenviar:assert.fail},clock:{now:()=>Date.UTC(2026,11,4)}});
 await assert.rejects(c.historial({id:'1',actor:{sub:7},query:{from:'2026-12-05',to:'2026-12-04'}}),e=>e.kind==='validation');
 await assert.rejects(c.reenviar({sub:7}),e=>e.kind==='forbidden');
});
