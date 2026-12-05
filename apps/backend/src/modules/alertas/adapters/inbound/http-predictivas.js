import {successResponse} from '../../../../utils/response.js';
export const createAlertasPredictivasHttp=({consultar,parseParams})=>async(req,res,next)=>{
 try{return successResponse(res,await consultar(parseParams(req.query)),'Alertas predictivas obtenidas correctamente.');}
 catch(error){return next(error);}
};
