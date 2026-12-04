import { FalloCaso } from '../../comun/domain/fallo.js';
import { DEFAULT_NOTIFICATION_PREFERENCES } from '../domain/preferencias.js';
import { toPublicUser } from '../domain/usuario-publico.js';
import { validarNombreUsuario,validarTelefono } from '../domain/validaciones-perfil.js';

export function createCuentaPersonal({ users,passwords,policy,tokens,clock }) {
const MAX_OTP_ATTEMPTS=5;
return {
async getPerfil(input) {
    const id_usuario = input.actor?.sub;

    if (!id_usuario) {
      throw new FalloCaso('unauthenticated','No autorizado.');
    }

    const user = await users.findByIdWithDetails(id_usuario);
    if (!user) {
      throw new FalloCaso('missing','Usuario no encontrado.');
    }

    return {data:{ user },message:'Perfil obtenido correctamente.'};
  
},
async updatePerfil(input) {
    const id_usuario = input.actor?.sub;

    if (!id_usuario) {
      throw new FalloCaso('unauthenticated','No autorizado.');
    }

    const {
      nombre,
      apellido,
      telefono,
      avatar_url,
    } = input.fields ?? {};

    if (!validarNombreUsuario(nombre)) {
      throw new FalloCaso('validation','El nombre no es valido.');
    }

    if (!validarNombreUsuario(apellido)) {
      throw new FalloCaso('validation','El apellido no es valido.');
    }

    if (!validarTelefono(telefono)) {
      throw new FalloCaso('validation','El telefono no tiene un formato valido.');
    }

    const payload = {
      nombre: nombre.trim(),
      apellido: apellido.trim(),
      telefono: typeof telefono === 'string' ? (telefono.trim() || null) : null,
      avatar_url: typeof avatar_url === 'string' ? (avatar_url.trim() || null) : null,
    };

    const updatedUser = await users.updatePerfil(id_usuario, payload);
    if (!updatedUser) {
      throw new FalloCaso('missing','Usuario no encontrado.');
    }

    return {data:{ user: updatedUser },message:'Perfil actualizado'};
  
},
async changePassword(input) {
    const id_usuario = input.actor?.sub;
    const tokenEmail = input.actor?.email;

    if (!id_usuario) {
      throw new FalloCaso('unauthenticated','No autorizado.');
    }

    const {
      currentPassword,
      newPassword,
      confirmPassword,
    } = input.fields ?? {};

    if (
      typeof currentPassword !== 'string' ||
      typeof newPassword !== 'string' ||
      typeof confirmPassword !== 'string'
    ) {
      throw new FalloCaso('validation','currentPassword, newPassword y confirmPassword son obligatorios.');
    }

    if (newPassword !== confirmPassword) {
      throw new FalloCaso('validation','La nueva contrasena y la confirmacion no coinciden.');
    }

    if (!tokenEmail) {
      throw new FalloCaso('unauthenticated','No autorizado.');
    }

    const user = await users.findByEmail(tokenEmail);
    if (!user || Number(user.id_usuario) !== Number(id_usuario)) {
      throw new FalloCaso('missing','Usuario no encontrado.');
    }

    if (!await passwords.verify(currentPassword, user.password_hash)) {
      throw new FalloCaso('unauthenticated','La contrasena actual es incorrecta.');
    }

    const passwordPolicy = await policy.validarNuevaPassword(newPassword, user);

    const newPasswordHash = await passwords.hash(newPassword);
    const updatedUser = await users.updatePassword(id_usuario, newPasswordHash, {
      authVersion: Number(user.auth_version ?? 0), role: user.rol, mfaGuaranteed: passwordPolicy.mfaGuaranteed,
    });

    if (!updatedUser) {
      throw new FalloCaso('missing','Usuario no encontrado.');
    }

    return {data:null,message:'Contrasena actualizada. Se cerraron las sesiones activas.'};
  
},
async resetPassword(input) {
    const { token, newPassword, confirmPassword } = input.fields ?? {};

    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) {
      throw new FalloCaso('validation','Token invalido.');
    }

    if (
      typeof newPassword !== 'string' ||
      typeof confirmPassword !== 'string'
    ) {
      throw new FalloCaso('validation','newPassword y confirmPassword son obligatorios.');
    }

    if (newPassword !== confirmPassword) {
      throw new FalloCaso('validation','La nueva contrasena y la confirmacion no coinciden.');
    }

    const tokenHash = tokens.hash(token);
    const user = await users.findByResetToken(tokenHash);

    if (!user || !user.token_reset_exp) {
      throw new FalloCaso('validation','Token invalido o expirado.');
    }

    const expiresAt = new Date(user.token_reset_exp);
    if (Number.isNaN(expiresAt.getTime()) || expiresAt.getTime() < clock.now()) {
      await users.clearResetToken(user.id_usuario, tokenHash);
      throw new FalloCaso('validation','Token invalido o expirado.');
    }

    const passwordPolicy = await policy.validarNuevaPassword(newPassword, user);

    const newPasswordHash = await passwords.hash(newPassword);
    const consumed = await users.consumeResetToken(user.id_usuario, tokenHash, newPasswordHash, {
      authVersion: Number(user.auth_version ?? 0), role: user.rol, mfaGuaranteed: passwordPolicy.mfaGuaranteed,
    });
    if (!consumed) {
      throw new FalloCaso('validation','Token invalido o expirado.');
    }

    // Solo un token válido permite conocer el correo de esta recuperación; no hay consulta pública de roles.
    return {data:{ email: user.email },message:'Contrasena actualizada correctamente. Se cerraron las sesiones activas.'};
  
},
async verifyEmail(input) {
    const { token } = input.query ?? {};

    if (typeof token !== 'string' || token.length < 10) {
      throw new FalloCaso('validation','Token de verificacion invalido.');
    }

    const tokenHash = tokens.hash(token);
    const user = await users.findByEmailVerificationToken(tokenHash);

    if (!user || !user.email_verification_exp) {
      throw new FalloCaso('validation','Token de verificacion invalido o expirado.');
    }

    if (user.email_verificado) {
      await users.clearEmailVerificationToken(user.id_usuario);
      return {data:null,message:'El correo ya estaba verificado.'};
    }

    const expiresAt = new Date(user.email_verification_exp);
    if (Number.isNaN(expiresAt.getTime()) || expiresAt.getTime() < clock.now()) {
      await users.clearEmailVerificationToken(user.id_usuario);
      throw new FalloCaso('validation','Token de verificacion invalido o expirado.');
    }

    await users.verifyEmail(user.id_usuario);

    return {data:null,message:'Correo verificado correctamente.'};
  
},
async verifyEmailOtp(input) {
    const id_usuario = input.actor?.sub;

    if (!id_usuario) {
      throw new FalloCaso('unauthenticated','No autorizado.');
    }

    const otp_code = input.fields?.otp_code ?? input.fields?.codigo;

    if (typeof otp_code !== 'string' || otp_code.length !== 6 || !/^\d{6}$/.test(otp_code)) {
      throw new FalloCaso('validation','El código OTP debe ser un número de 6 dígitos.');
    }

    const user = await users.findById(id_usuario);
    if (!user) {
      throw new FalloCaso('missing','Usuario no encontrado.');
    }

    // Si email ya está verificado, retorna 409
    if (user.email_verificado) {
      throw new FalloCaso('conflict','El email ya está verificado.');
    }

    // Verificar si hay un OTP pendiente
    const otpCodeHash = tokens.hashOtp(otp_code);
    const userWithOtp = await users.findByOtpHash(otpCodeHash);

    if (!userWithOtp || Number(userWithOtp.id_usuario) !== Number(id_usuario)) {
      await users.incrementOtpAttempts(id_usuario);
      throw new FalloCaso('validation','Código OTP incorrecto.');
    }

    // Verificar expiración
    const expiresAt = new Date(userWithOtp.otp_exp).getTime();
    if (Number.isNaN(expiresAt) || expiresAt < clock.now()) {
      await users.clearOtp(id_usuario);
      throw new FalloCaso('validation','El código OTP ha expirado. Solicita uno nuevo.');
    }

    // Verificar intentos fallidos
    if (userWithOtp.otp_attempts >= MAX_OTP_ATTEMPTS) {
      await users.clearOtp(id_usuario);
      throw new FalloCaso('saturated','Demasiados intentos fallidos. Se ha generado un nuevo código. Solicítalo nuevamente.');
    }

    // Marcar email como verificado
    await users.verifyEmail(id_usuario);
    
    // Limpiar OTP
    await users.clearOtp(id_usuario);

    const verifiedUser = await users.findByIdWithDetails(id_usuario);

    return {data:{ user: toPublicUser(verifiedUser) },message:'Email verificado correctamente.'};
  
},
async updateNotifications(input) {
    const id_usuario = input.actor?.sub;
    if (!id_usuario) throw new FalloCaso('unauthenticated','No autorizado.');

    const preferences = input.fields?.preferences ?? input.fields;
    if (!preferences || typeof preferences !== 'object' || Array.isArray(preferences)) {
      throw new FalloCaso('validation','Las preferencias deben ser un objeto.');
    }

    const validKeys = ['email_alerts', 'push_notifications', 'report_updates', 'weekly_summary'];
    const validatedPreferences = {};
    const invalidKeys = Object.keys(preferences).filter((key) => !validKeys.includes(key));

    if (invalidKeys.length > 0) {
      throw new FalloCaso('validation',`Preferencias no permitidas: ${invalidKeys.join(', ')}.`);
    }

    for (const key of validKeys) {
      if (key in preferences) validatedPreferences[key] = Boolean(preferences[key]);
    }

    if (Object.keys(validatedPreferences).length === 0) {
      throw new FalloCaso('validation','Debe enviar al menos una preferencia valida.');
    }

    const user = await users.findByIdWithDetails(id_usuario);
    if (!user) {
      throw new FalloCaso('missing','Usuario no encontrado.');
    }

    const notificationPreferences = {
      ...DEFAULT_NOTIFICATION_PREFERENCES,
      ...(user.notification_preferences || {}),
      ...validatedPreferences,
    };

    const updatedUser = await users.updateNotificationPreferences(
      id_usuario,
      notificationPreferences
    );

    if (!updatedUser) {
      throw new FalloCaso('missing','Usuario no encontrado.');
    }

    return {data:{
        preferences: updatedUser.notification_preferences,
        user: toPublicUser(updatedUser),
      },message:'Preferencias de notificaciones actualizadas.'};
  
},
};
}
