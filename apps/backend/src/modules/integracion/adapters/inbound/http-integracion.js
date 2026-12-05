import {FalloCaso} from '../../../comun/domain/fallo.js';
export function createIntegracionHttp({operaciones,machineLearning,consultas}) {
 const wrap=(fn,status=200)=>async(req,res,next)=>{
  try{return res.status(status).json({status:'success',message:'Operación completada',data:await fn(req)});}
  catch(error){if(error instanceof FalloCaso)return res.status(error.kind==='forbidden'?403:400).json({status:'error',message:error.message});return next(error);}
 };
 return {
  riesgo:wrap(req=>operaciones.risk(req.user,req.body)),
  entrenar:wrap(req=>machineLearning.train(req.user,req.body),202),
  entrenamientos:wrap(req=>machineLearning.jobs(req.user)),
  entrenamiento:wrap(req=>machineLearning.job(req.user,req.params.id)),
  modelo:wrap(req=>machineLearning.model(req.user,req.params.id)),
  predecir:wrap(req=>machineLearning.forecast(req.user,req.params.id,req.body)),
  resumen:wrap(req=>machineLearning.summary(req.user)),
  historial:wrap(req=>consultas.historial({actor:req.user,id:req.params.id,query:req.query})),
  indicadores:wrap(req=>consultas.indicadores({actor:req.user,query:req.query})),
  metricas:wrap(req=>consultas.metricas(req.user)),
  reenviar:wrap(req=>consultas.reenviar(req.user)),
  reconciliar:wrap(req=>consultas.reconciliar({actor:req.user,day:req.params.day})),
 };
}
