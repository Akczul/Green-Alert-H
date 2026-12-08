import { Router } from 'express';
import { verifyToken, verifyTokenWhenAllDevicesLogout } from '../middlewares/auth.middleware.js';
import { upload } from '../middlewares/upload.middleware.js';
import {mobileOAuthHttp} from '../src/bootstrap/auth.js';
import {
	authRateLimit,
	loginRateLimit,
	passwordResetRateLimit,
} from '../middlewares/rateLimit.middleware.js';
import {
	register,
	login,
	refreshAccessToken,
	exchangeOAuthCallbackCode,
	logout,
	forgotPassword,
	resetPassword,
	getPasswordPolicy,
	getResetPasswordPolicy,
	verifyEmail,
	getPerfil,
	updatePerfil,
	updateAvatar,
	changePassword,
	sendVerificationOtp,
	verifyEmailOtp,
	updateNotifications,
	googleLogin,
	googleAccessTokenLogin,
	googleCallback,
	getGoogleAuthUrl,
	facebookLogin,
	facebookCallback,
	getFacebookAuthUrl,
	getMicrosoftAuthUrl,
	microsoftCallback,
} from '../src/controllers/auth.controller.js';

const authRouter = Router();

authRouter.post('/register', authRateLimit, register);
authRouter.post('/login', loginRateLimit, login);
authRouter.post('/refresh', authRateLimit, refreshAccessToken);
authRouter.post('/oauth/exchange', authRateLimit, exchangeOAuthCallbackCode);
authRouter.post('/mobile/oauth/start', authRateLimit, mobileOAuthHttp.start);
authRouter.get('/mobile/oauth/authorize', authRateLimit, mobileOAuthHttp.authorize);
authRouter.post('/mobile/oauth/exchange', authRateLimit, mobileOAuthHttp.exchange);
authRouter.post('/mobile/oauth/cancel', authRateLimit, mobileOAuthHttp.cancel);
authRouter.post('/logout', authRateLimit, verifyTokenWhenAllDevicesLogout, logout);
authRouter.get('/verify-email', authRateLimit, verifyEmail);
authRouter.post('/forgot-password', passwordResetRateLimit, forgotPassword);
authRouter.post('/reset-password', passwordResetRateLimit, resetPassword);
authRouter.post('/reset-password/policy', authRateLimit, getResetPasswordPolicy);
authRouter.get('/password-policy', verifyToken, getPasswordPolicy);
authRouter.get('/perfil', verifyToken, getPerfil);
authRouter.patch('/perfil', verifyToken, updatePerfil);
authRouter.patch('/avatar', verifyToken, upload.single('avatar'), updateAvatar);
authRouter.patch('/cambiar-contrasena', passwordResetRateLimit, verifyToken, changePassword);
authRouter.patch('/notificaciones', verifyToken, updateNotifications);

// Rutas para verificación de email con OTP
authRouter.post('/enviar-verificacion', authRateLimit, verifyToken, sendVerificationOtp);
authRouter.post('/verificar-email', authRateLimit, verifyToken, verifyEmailOtp);

// Rutas para autenticación con Google OAuth
authRouter.get('/google/url', authRateLimit, getGoogleAuthUrl);
authRouter.post('/google', authRateLimit, googleAccessTokenLogin);
authRouter.post('/google/login', authRateLimit, googleLogin);
authRouter.get('/google/callback', authRateLimit, googleCallback);

// Rutas para autenticacion con Facebook OAuth (Authorization Code Flow)
authRouter.get('/facebook/url', authRateLimit, getFacebookAuthUrl);
authRouter.post('/facebook', authRateLimit, facebookLogin);
authRouter.get('/facebook/callback', authRateLimit, facebookCallback);

// OpenID Connect con Microsoft Entra ID (Authorization Code + PKCE)
authRouter.get('/microsoft/url', authRateLimit, getMicrosoftAuthUrl);
authRouter.get('/microsoft/callback', authRateLimit, microsoftCallback);

export default authRouter;
