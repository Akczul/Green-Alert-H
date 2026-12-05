import {successResponse} from '../../../../utils/response.js';
export function createExportReportesHttp({consultas,formatter}) {
 return async (req,res,next)=>{
  try {
   const reportes=await consultas.paraExportacion(req.query);
   if(String(req.query?.format).toLowerCase()==='json')return successResponse(res,{reportes},'Exportacion de reportes generada correctamente.');
   const {buffer,dateStr}=await formatter.construir(reportes);
   res.setHeader('Content-Type','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
   res.setHeader('Content-Disposition',`attachment; filename="greenalert_reportes_${dateStr}.xlsx"`);
   res.setHeader('Content-Length',buffer.length);
   return res.status(200).send(buffer);
  }catch(error){return next(error);}
 };
}
