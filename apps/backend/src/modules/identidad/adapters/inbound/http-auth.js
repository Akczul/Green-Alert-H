import { FalloCaso } from '../../../comun/domain/fallo.js';
import { PasswordPolicyError,CredencialRechazada } from '../../domain/seguridad.js';
import { successResponse,errorResponse } from '../../../../utils/response.js';

// Traducción HTTP y protocolo del navegador. No accede a SQL, SDK, red, archivos ni entorno.
export function createAuthHttp({local,sesiones,mensajes,avatar,policies,proveedores,federado,mobileFederation,urls,estado,settings,logger}) {
 const status={validation:400,unauthenticated:401,forbidden:403,missing:404,conflict:409,saturated:429,internal:500,unavailable:503};
 const forward=(error,res,next)=>{
  if(error instanceof FalloCaso){
   if(error.details&&settings.development())return res.status(status[error.kind]||500).json({status:'error',message:error.message,details:error.details});
   return errorResponse(res,error.message,status[error.kind]||500);
  }
  if(error.code==='ER_DUP_ENTRY')return errorResponse(res,'El correo ya está registrado.',409);
  if(error instanceof PasswordPolicyError)return errorResponse(res,error.message,400);
  if(error instanceof CredencialRechazada)return errorResponse(res,error.message,403);
  return next(error);
 };
 const handle=fn=>async(req,res,next)=>{try{return await fn(req,res);}catch(error){return forward(error,res,next);}};
 const context=req=>({totp:req.body?.totp,metadata:{userAgent:req.get?.('user-agent')?.slice(0,255)||null,ip:req.ip||null}});
 const envelope=(action,input,code=200)=>handle(async(req,res)=>{const r=await action(input(req));return successResponse(res,r.data,r.message,code);});
 const redirect=(res,payload)=>{
  res.set({'Cache-Control':'no-store',Pragma:'no-cache','Referrer-Policy':'no-referrer'});
  return res.redirect(303,urls.frontendCallback(payload));
 };
 const mobileRedirect=(res,url)=>{res.set({'Cache-Control':'no-store',Pragma:'no-cache','Referrer-Policy':'no-referrer'});return res.redirect(303,url);};
 const mobileError=(id,error)=>{
  if(!id||!mobileFederation)return null;
  const reason=error?.denied?'cancelled':error?.statusCode===409?'account_conflict':error?.statusCode===403?'account_disabled':[502,503].includes(error?.statusCode)?'provider_unavailable':'provider_error';
  try{return mobileFederation.error(id,reason);}catch{return null;}
 };
 const complete=async(res,user,req,mobileId,provider,state)=>{
  if(mobileId){if(!mobileFederation)throw new FalloCaso('unavailable','Acceso móvil no disponible.');return mobileRedirect(res,mobileFederation.complete(mobileId,provider,user.id_usuario,state));}
  return redirect(res,await sesiones.completarFederado(user,context(req)));
 };
 const googleLogin=handle(async(req,res)=>successResponse(res,await sesiones.emitir(await proveedores.googleId(req.body?.id_token),context(req)),'Autenticación con Google exitosa.',200));
 return {
  register:envelope(local.registrar,req=>({fields:req.body,context:context(req)}),201),
  login:envelope(local.entrar,req=>({fields:req.body,context:context(req)})),
  refreshAccessToken:handle(async(req,res)=>successResponse(res,await sesiones.renovar({...req.body,metadata:context(req).metadata}),'Token renovado correctamente.')),
  exchangeOAuthCallbackCode:handle(async(req,res)=>successResponse(res,await sesiones.intercambiar({...req.body,...context(req)}),'Autenticacion OAuth completada.',200)),
  logout:envelope(sesiones.salir,req=>({...req.body,actor:req.user})),
  updateAvatar:envelope(avatar,req=>({actor:req.user,file:req.file})),
  forgotPassword:envelope(mensajes.recuperar,req=>req.body??{}),
  sendVerificationOtp:envelope(mensajes.verificarSolicitud,req=>({actor:req.user})),
  getPasswordPolicy:handle(async(req,res)=>successResponse(res,await policies.forUser(req.user.sub),'Politica de contrasena actual.')),
  getResetPasswordPolicy:handle(async(req,res)=>successResponse(res,await policies.forReset(req.body?.token),'Politica de contrasena actual.')),
  googleLogin,
  googleAccessTokenLogin:async(req,res,next)=>{
   if(req.body?.id_token)return googleLogin(req,res,next);
   return handle(async(req,res)=>successResponse(res,await sesiones.emitir(await proveedores.googleAccess(req.body??{}),context(req)),'Autenticacion con Google exitosa.',200))(req,res,next);
  },
  googleCallback:handle(async(req,res)=>{
   const {code,state}=req.query??{},validation=estado.validate(state,'google');
   if(!validation.valid)return errorResponse(res,validation.message,400);
   if(!req.query?.error&&(!code||typeof code!=='string'))return errorResponse(res,'Código de autorización de Google requerido.',400);
   const browserState=String(req.headers?.cookie??'').split(';').map(p=>p.trim()).find(p=>p.startsWith('ga_google_state='))?.slice('ga_google_state='.length);
   if(browserState!==state||!validation.context?.nonce||!validation.context?.codeVerifier)return errorResponse(res,'State OAuth invalido.',400);
   res.clearCookie('ga_google_state',{path:`${settings.apiPrefix()}/auth/google/callback`,secure:true,httpOnly:true,sameSite:'lax'});
   const mobileId=validation.context?.mobileTransactionId;
   try {if(mobileId)mobileFederation?.validateCallback(mobileId,'google',state);return await complete(res,await proveedores.googleCode({code,context:validation.context,denied:req.query?.error}),req,mobileId,'google',state);}
   catch(error){const target=mobileError(mobileId,req.query?.error?{denied:true}:error);if(target)return mobileRedirect(res,target);throw error;}
  }),
  getGoogleAuthUrl:handle(async(req,res)=>{
   const result=urls.google();
   if(!result.success)return errorResponse(res,'No fue posible generar la URL de autenticación de Google.',500);
   res.cookie('ga_google_state',new URL(result.authUrl).searchParams.get('state'),{secure:true,httpOnly:true,sameSite:'lax',maxAge:300000,path:`${settings.apiPrefix()}/auth/google/callback`});
   return successResponse(res,{authUrl:result.authUrl,configured:result.isConfigured},'URL de autenticación generada exitosamente.',200);
  }),
  getFacebookAuthUrl:handle(async(req,res)=>{
   const result=urls.facebook();
   if(!result.success)return errorResponse(res,'No fue posible generar la URL de autenticacion con Facebook.',500);
   return successResponse(res,{authUrl:result.authUrl},'URL de autenticacion con Facebook generada correctamente.',200);
  }),
  facebookLogin:handle(async(req,res)=>successResponse(res,await sesiones.emitir(await proveedores.facebookAccess(req.body??{}),context(req)),'Inicio de sesion con Facebook exitoso.',200)),
  facebookCallback:handle(async(req,res)=>{
   const {code,state}=req.query??{},validation=estado.validate(state,'facebook');
   if(!validation.valid)return errorResponse(res,validation.message,400);
   if(!code||typeof code!=='string')return errorResponse(res,'Codigo de autorizacion de Facebook requerido.',400);
   const payload=await sesiones.emitir(await proveedores.facebookCode(code),context(req));
   const mode=settings.facebookResponse().toLowerCase();
   const shouldRedirect=mode==='redirect'||(mode!=='json'&&!settings.development());
   if(shouldRedirect)return redirect(res,payload);
   return successResponse(res,{token:payload.accessToken,accessToken:payload.accessToken,refreshToken:payload.refreshToken,refreshTokenExpiresAt:payload.refreshTokenExpiresAt,user:payload.user},'Inicio de sesion con Facebook exitoso.',200);
  }),
  getMicrosoftAuthUrl:async(req,res,next)=>{
   try{
    const {url}=await federado.iniciar('microsoft');
    res.cookie('ga_microsoft_state',new URL(url).searchParams.get('state'),{secure:true,httpOnly:true,sameSite:'lax',maxAge:600000,path:`${settings.apiPrefix()}/auth/microsoft/callback`});
    return successResponse(res,{url},'URL de autenticacion de Microsoft generada.',200);
   }catch(error){if(error.statusCode)return errorResponse(res,error.message,error.statusCode);return next(error);}
  },
  microsoftCallback:async(req,res,next)=>{
   let mobileId;
   try{
    const state=req.query?.state;
    const cookie=String(req.headers?.cookie??'').split(';').map(v=>v.trim()).find(v=>v.startsWith('ga_microsoft_state='))?.slice('ga_microsoft_state='.length);
    if(typeof state!=='string'||!state||cookie!==state)return errorResponse(res,'State OIDC no vinculado a este navegador.',400);
    mobileId=(await federado.contexto?.('microsoft',state))?.mobileTransactionId;
    if(mobileId)mobileFederation?.validateCallback(mobileId,'microsoft',state);
    res.clearCookie('ga_microsoft_state',{secure:true,httpOnly:true,sameSite:'lax',path:`${settings.apiPrefix()}/auth/microsoft/callback`});
    if(req.query?.error){
     await federado.cancelar('microsoft',state);
     if(mobileId){const target=mobileError(mobileId,['server_error','temporarily_unavailable'].includes(req.query.error)?{statusCode:503}:{denied:true});if(target)return mobileRedirect(res,target);}
     if(['server_error','temporarily_unavailable'].includes(req.query.error)){
      logger.microsoftFailure();
      return errorResponse(res,'Microsoft no pudo completar el inicio de sesión por un error del proveedor. Vuelve a Iniciar sesión e inténtalo de nuevo.',400);
     }
     return errorResponse(res,'Microsoft canceló o rechazó la autorización.',400);
    }
    return await complete(res,await federado.completar('microsoft',{code:req.query?.code,state:req.query?.state}),req,mobileId,'microsoft',state);
   }catch(error){const target=mobileError(mobileId,error);if(target)return mobileRedirect(res,target);if(error.statusCode)return errorResponse(res,error.message,error.statusCode);return forward(error,res,next);}
  },
 };
}
