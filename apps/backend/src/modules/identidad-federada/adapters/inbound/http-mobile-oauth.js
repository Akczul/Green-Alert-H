import {FalloCaso} from '../../../comun/domain/fallo.js';
import {errorResponse,successResponse} from '../../../../utils/response.js';
function usesPrivateIp(host) {
  const address = host?.split(':')[0] ?? '';
  if (!/^\d{1,3}(?:\.\d{1,3}){3}$/.test(address)) return false;
  const [first, second] = address.split('.').map(Number);
  return first === 10 || (first === 172 && second >= 16 && second <= 31) ||
    (first === 192 && second === 168);
}

export function createMobileAuthHttp({mobile,apiPrefix,origin}) {
 const localCallback = origin && ['localhost', '127.0.0.1', '[::1]'].includes(new URL(origin).hostname);
 const status={validation:400,unauthenticated:401,forbidden:403,conflict:409,saturated:429,unavailable:503};
 const safe=fn=>async(req,res,next)=>{res.set({'Cache-Control':'no-store',Pragma:'no-cache','Referrer-Policy':'no-referrer'});try{return await fn(req,res);}catch(error){if(error instanceof FalloCaso)return errorResponse(res,error.message,status[error.kind]||500);if([400,401,403,409,429,502,503].includes(error.statusCode))return errorResponse(res,error.message,error.statusCode);return next(error);}};
 return {
  start:safe(async(req,res)=>{
   // Distingue el host LAN del callback registrado antes de abrir un intento OAuth.
   if (localCallback && usesPrivateIp(req.get?.('host'))) {
    throw new FalloCaso('unavailable', 'En esta red Wi-Fi, inicia sesión con correo y contraseña. Google y Microsoft están configurados para localhost.');
   }
   return successResponse(res,mobile.start(req.body),'Intento móvil preparado.',201);
  }),
  authorize:safe(async(req,res)=>{const result=await mobile.authorize(req.query?.transactionId);res.cookie(`ga_${result.provider}_state`,result.state,{secure:true,httpOnly:true,sameSite:'lax',maxAge:300000,path:`${apiPrefix}/auth/${result.provider}/callback`});return res.redirect(303,result.url);}),
  exchange:safe(async(req,res)=>successResponse(res,await mobile.exchange(req.body,{metadata:{userAgent:req.get?.('user-agent')?.slice(0,255)||null,ip:req.ip||null}}),'Acceso móvil completado.')),
  cancel:safe(async(req,res)=>successResponse(res,mobile.cancel(req.body),'Intento móvil cancelado.')),
 };
}
