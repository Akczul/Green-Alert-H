// Composición de identidad: casos de uso con puertos; adaptadores con configuración privada.
import {UsuarioModel} from '../models/usuario.model.js';
import {RefreshTokenModel} from '../models/refresh-token.model.js';
import {seguridad,sessionLimits,passwordPolicyQueries} from './seguridad.js';
import {adminMfa} from './admin-mfa.js';
import {accesoLocal} from './acceso-local.js';
import {inicioFederado} from './identidad-federada.js';
import {resolverCuentaGoogle} from './google-cuentas.js';
import {createBoundedMailQueue} from '../services/bounded-mail-queue.js';
import {enviarCorreo,enviarCorreoBienvenida,generarTemplateBaseCorreo} from '../services/email.service.js';
import {verifyGoogleToken,exchangeCodeForTokens,getGoogleUserInfo,generateAuthUrl} from '../services/google-oauth.service.js';
import {exchangeFacebookCodeForToken,generateFacebookAuthUrl,getFacebookUserInfo} from '../services/facebook-oauth.service.js';
import * as callbackService from '../services/oauth-callback-code.service.js';
import {consumeOAuthState} from '../services/oauth-state.service.js';
import {getCloudinaryConfig} from '../config/cloudinary.config.js';
import {deleteFileByPublicId,uploadFileBuffer} from '../services/cloudinary.service.js';
import {createAuthTokens} from '../modules/identidad/adapters/outbound/auth-tokens.js';
import {createAuthPersistencia} from '../modules/identidad/adapters/outbound/auth-persistencia.js';
import {createCorreosCuenta} from '../modules/identidad/adapters/outbound/correos-cuenta.js';
import {createAvatarStorage} from '../modules/identidad/adapters/outbound/avatares.js';
import {createFrontendCallbackUrl} from '../modules/identidad/adapters/outbound/callback-frontend.js';
import {createAutenticacionSesion} from '../modules/identidad/application/autenticar-sesion.js';
import {createMensajesCuenta} from '../modules/identidad/application/mensajes-cuenta.js';
import {createInicioLocal} from '../modules/identidad/application/inicio-local.js';
import {createGestionAvatar} from '../modules/identidad/application/gestionar-avatar.js';
import {createResolverCuentaFacebook} from '../modules/identidad-federada/application/resolver-cuenta-facebook.js';
import {createAccesoProveedor} from '../modules/identidad-federada/application/acceso-proveedor.js';
import {mensajeEstadoCallback} from '../modules/identidad-federada/domain/estado-callback.js';
import {createAuthHttp} from '../modules/identidad/adapters/inbound/http-auth.js';
import {composeMobileOAuth} from './mobile-oauth.js';

const settings={
 secret:()=>process.env.JWT_SECRET,accessExpiry:()=>process.env.JWT_EXPIRES_IN,refreshDays:()=>process.env.REFRESH_TOKEN_EXPIRES_DAYS,
 frontend:()=>process.env.FRONTEND_URL,production:()=>process.env.NODE_ENV==='production',development:()=>process.env.NODE_ENV==='development',
 apiPrefix:()=>process.env.API_PREFIX||'',facebookResponse:()=>process.env.FACEBOOK_CALLBACK_RESPONSE||'',
};
const tokens=createAuthTokens(settings);
const storage=createAuthPersistencia({usuarios:UsuarioModel,refresh:RefreshTokenModel,seguridad,sessionLimits});
const callbacks={peek:callbackService.peekOAuthCallbackCode,claim:callbackService.claimOAuthCallbackCode,consume:callbackService.consumeOAuthCallbackCode,recordFailure:callbackService.recordOAuthCallbackFailure,release:callbackService.releaseOAuthCallbackCode,create:callbackService.createOAuthCallbackCode};
export const autenticacionSesion=createAutenticacionSesion({...storage,tokens,mfa:{habilitada:()=>Boolean(adminMfa),verificar:(...args)=>adminMfa.verify(...args)},callbacks});
const mobileComposition=composeMobileOAuth({sessions:autenticacionSesion,users:{find:id=>storage.usuarios.porId(id)},google:generateAuthUrl,microsoft:inicioFederado,settings});
export const mobileOAuthHttp=mobileComposition.http;
export const passwordResetMailQueue=createBoundedMailQueue({reportFailure:()=>console.error('[recuperacion] Solicitud no entregada; sin datos personales en el registro.')});
const correo=createCorreosCuenta({enviarCorreo:(...a)=>enviarCorreo(...a),enviarCorreoBienvenida:(...a)=>enviarCorreoBienvenida(...a),generarTemplateBaseCorreo,settings});
const mensajes=createMensajesCuenta({usuarios:storage.usuarios,tokens,clock:{now:()=>Date.now()},correo,cola:passwordResetMailQueue,logger:{saturacion:()=>console.warn('[recuperacion] Capacidad de entrega ocupada.')}});
const local=createInicioLocal({cuentas:accesoLocal,sesiones:autenticacionSesion,mensajes,correo,logger:{verificacionFallida:()=>console.error('No fue posible enviar la verificación de registro.'),bienvenidaFallida:()=>console.error('No fue posible enviar el correo de bienvenida.')}});
const avatar=createGestionAvatar({usuarios:storage.usuarios,archivos:createAvatarStorage({configuration:getCloudinaryConfig,upload:uploadFileBuffer,remove:deleteFileByPublicId,now:()=>Date.now()})});
const resolverFacebook=createResolverCuentaFacebook({cuentas:{porFacebook:(...a)=>UsuarioModel.findByFacebookId(...a),porCorreo:(...a)=>UsuarioModel.findByEmail(...a),vincular:(...a)=>UsuarioModel.updateFacebookId(...a),registrarAcceso:(...a)=>UsuarioModel.updateUltimoAcceso(...a),crear:(...a)=>UsuarioModel.createFromFacebook(...a),porId:(...a)=>UsuarioModel.findById(...a)}});
const proveedores=createAccesoProveedor({google:{verify:verifyGoogleToken,exchange:exchangeCodeForTokens,profile:getGoogleUserInfo},facebook:{exchange:exchangeFacebookCodeForToken,profile:getFacebookUserInfo},cuentas:{google:resolverCuentaGoogle,facebook:resolverFacebook}});
export const generateOtpCode=tokens.otp;
export const validateOAuthCallbackState=(state,provider)=>{const validation=consumeOAuthState(state,provider);return validation.valid?validation:{valid:false,message:mensajeEstadoCallback(validation.reason)};};
export const authHttp=createAuthHttp({local,sesiones:autenticacionSesion,mensajes,avatar,policies:passwordPolicyQueries,proveedores,federado:inicioFederado,mobileFederation:mobileComposition.mobile,settings,estado:{validate:validateOAuthCallbackState},urls:{google:generateAuthUrl,facebook:generateFacebookAuthUrl,frontendCallback:createFrontendCallbackUrl({frontend:settings.frontend,callbacks})},logger:{microsoftFailure:()=>console.warn('Microsoft OIDC: error de autorización del proveedor; no se recibió un código utilizable.')}});
export const {register,login,refreshAccessToken,exchangeOAuthCallbackCode,logout,updateAvatar,forgotPassword,sendVerificationOtp,getPasswordPolicy,getResetPasswordPolicy,googleLogin,googleAccessTokenLogin,googleCallback,getGoogleAuthUrl,getFacebookAuthUrl,facebookLogin,facebookCallback,getMicrosoftAuthUrl,microsoftCallback}=authHttp;
export {getPerfil,updatePerfil,changePassword,resetPassword,verifyEmail,verifyEmailOtp,updateNotifications} from './cuenta-personal.js';
