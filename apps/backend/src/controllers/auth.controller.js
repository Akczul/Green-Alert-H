// Compatibilidad HTTP: las reglas y efectos se componen en bootstrap/auth.js.
export {
 register,login,refreshAccessToken,exchangeOAuthCallbackCode,logout,
 getPerfil,updatePerfil,updateAvatar,changePassword,forgotPassword,resetPassword,
 getPasswordPolicy,getResetPasswordPolicy,verifyEmail,sendVerificationOtp,verifyEmailOtp,updateNotifications,
 googleLogin,googleAccessTokenLogin,googleCallback,getGoogleAuthUrl,
 getFacebookAuthUrl,facebookLogin,facebookCallback,getMicrosoftAuthUrl,microsoftCallback,
 generateOtpCode,validateOAuthCallbackState,passwordResetMailQueue,
} from '../bootstrap/auth.js';