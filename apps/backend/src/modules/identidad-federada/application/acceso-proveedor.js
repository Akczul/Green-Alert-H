import { FalloCaso } from '../../comun/domain/fallo.js';

// Reutiliza los adaptadores OAuth/OIDC existentes; no cambia algoritmos, scopes, state ni proveedores.
export function createAccesoProveedor({google,facebook,cuentas}) {
 const fail=(message,details)=>Object.assign(new FalloCaso('validation',message),{details});
 const resolver=async (provider,profile) => {
  try{return await cuentas[provider](profile);}
  catch(error){if(error.statusCode){const kind={400:'validation',401:'unauthenticated',403:'forbidden',404:'missing',409:'conflict',500:'internal',503:'unavailable'}[error.statusCode];if(kind)throw new FalloCaso(kind,error.message);}throw error;}
 };
 const googleProfile=async profile=>{
  const user=await resolver('google',profile);
  if(!user)throw fail('No fue posible crear la cuenta con este correo.');
  return user;
 };
 async function googleId(id_token) {
  if(!id_token||typeof id_token!=='string')throw fail('El id_token de Google es requerido.');
  const verified=await google.verify(id_token);
  if(!verified.success)throw new FalloCaso('unauthenticated','Token de Google inválido.');
  const {googleId,email,nombre,apellido,avatar_url}=verified;
  return googleProfile({googleId,email,nombre,apellido,avatar_url});
 }
 const facebookProfile=async accessToken=>{
  const profile=await facebook.profile(accessToken);
  if(!profile.success)throw fail('No fue posible obtener informacion de Facebook.',profile.facebookError||profile.error);
  const user=await resolver('facebook',profile);
  if(!user)throw fail('No fue posible autenticar con Facebook.');
  return user;
 };
 async function facebookCode(code) {
  if(!code||typeof code!=='string')throw fail('Codigo de autorizacion de Facebook requerido.');
  const result=await facebook.exchange(code);
  if(!result.success)throw fail('No fue posible intercambiar el codigo de Facebook.',result.facebookError||result.error);
  return facebookProfile(result.accessToken);
 }
 return {
  googleId,
  async googleAccess({id_token,access_token}) {
   if(id_token)return googleId(id_token);
   if(!access_token||typeof access_token!=='string')throw fail('El access_token de Google es requerido.');
   const profile=await google.profile(access_token);
   if(!profile.success)throw new FalloCaso('unauthenticated','No fue posible obtener informacion de Google.');
   return googleProfile(profile);
  },
  async googleCode({code,context,denied}) {
   if(denied)throw fail('Google canceló o rechazó la autorización.');
   const exchange=await google.exchange(code,context.codeVerifier);
   if(!exchange.success)throw fail('No fue posible intercambiar el código de Google.');
   if(!exchange.tokens?.id_token)throw fail('No se recibieron tokens de Google.');
   const profile=await google.verify(exchange.tokens.id_token,{expectedNonce:context.nonce});
   if(!profile.success)throw new FalloCaso('unauthenticated','Token de Google inválido.');
   const {googleId,email,nombre,apellido,avatar_url}=profile;
   return googleProfile({googleId,email,nombre,apellido,avatar_url});
  },
  facebookCode,
  async facebookAccess({code,access_token}) {return access_token?facebookProfile(access_token):facebookCode(code);},
 };
}
