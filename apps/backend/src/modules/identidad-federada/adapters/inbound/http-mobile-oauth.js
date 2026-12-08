import {FalloCaso} from '../../../comun/domain/fallo.js';
import {errorResponse,successResponse} from '../../../../utils/response.js';
export function createMobileAuthHttp({mobile,apiPrefix}) {
 const status={validation:400,unauthenticated:401,forbidden:403,conflict:409,saturated:429,unavailable:503};
 const safe=fn=>async(req,res,next)=>{res.set({'Cache-Control':'no-store',Pragma:'no-cache','Referrer-Policy':'no-referrer'});try{return await fn(req,res);}catch(error){if(error instanceof FalloCaso)return errorResponse(res,error.message,status[error.kind]||500);if([400,401,403,409,429,502,503].includes(error.statusCode))return errorResponse(res,error.message,error.statusCode);return next(error);}};
 return {
  start:safe(async(req,res)=>successResponse(res,mobile.start(req.body),'Intento móvil preparado.',201)),
  authorize:safe(async(req,res)=>{const result=await mobile.authorize(req.query?.transactionId);res.cookie(`ga_${result.provider}_state`,result.state,{secure:true,httpOnly:true,sameSite:'lax',maxAge:300000,path:`${apiPrefix}/auth/${result.provider}/callback`});return res.redirect(303,result.url);}),
  exchange:safe(async(req,res)=>successResponse(res,await mobile.exchange(req.body,{metadata:{userAgent:req.get?.('user-agent')?.slice(0,255)||null,ip:req.ip||null}}),'Acceso móvil completado.')),
  cancel:safe(async(req,res)=>successResponse(res,mobile.cancel(req.body),'Intento móvil cancelado.')),
 };
}
