import { OAuth2Client } from 'google-auth-library';
import { getGoogleAuthUrlConfig, getGoogleConfig } from '../config/google.config.js';
import { createOAuthState } from './oauth-state.service.js';
import { randomBytes, createHash } from 'node:crypto';
import { validarIdentidadGoogle } from '../modules/identidad-federada/domain/google-identidad.js';

let oauthClient = null;

export const getOAuthClient = () => {
  if (oauthClient) {
    return oauthClient;
  }

  const config = getGoogleConfig();
  
  oauthClient = new OAuth2Client({
    clientId: config.clientId,
    clientSecret: config.clientSecret,
    redirectUri: config.callbackUrl,
  });

  return oauthClient;
};

export const verifyGoogleToken = async (idToken, { expectedNonce } = {}) => {
  try {
    const client = getOAuthClient();
    const ticket = await client.verifyIdToken({
      idToken,
      audience: getGoogleConfig().clientId,
    });

    const payload = validarIdentidadGoogle(ticket.getPayload(), expectedNonce);
    
    return {
      success: true,
      googleId: payload.sub,
      email: payload.email,
      nombre: payload.given_name || '',
      apellido: payload.family_name || '',
      avatar_url: payload.picture || null,
      email_verified: payload.email_verified || false,
    };
  } catch (error) {
    return {
      success: false,
      error: error.message,
    };
  }
};

export const exchangeCodeForTokens = async (code, codeVerifier) => {
  try {
    const client = getOAuthClient();
    if (!codeVerifier) throw new Error('Verificador PKCE de Google requerido.');
    const { tokens } = await client.getToken({ code, codeVerifier });
    
    return {
      success: true,
      tokens,
    };
  } catch (error) {
    return {
      success: false,
      error: error.message,
    };
  }
};

export const getGoogleUserInfo = async (accessToken) => {
  try {
    const info = await getOAuthClient().getTokenInfo(accessToken);
    if (info.aud !== getGoogleConfig().clientId) throw new Error('Audiencia de Google inválida.');
    const response = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
      signal: AbortSignal.timeout(10000),
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (!response.ok) {
      throw new Error(`Google API error: ${response.statusText}`);
    }

    const userInfo = await response.json();
    validarIdentidadGoogle({ sub: userInfo.id, email: userInfo.email, email_verified: userInfo.verified_email });

    return {
      success: true,
      googleId: userInfo.id,
      email: userInfo.email,
      nombre: userInfo.given_name || userInfo.name || '',
      apellido: userInfo.family_name || '',
      avatar_url: userInfo.picture || null,
    };
  } catch (error) {
    return {
      success: false,
      error: error.message,
    };
  }
};

export const generateAuthUrl = ({ mobileTransactionId } = {}) => {
  try {
    const config = getGoogleAuthUrlConfig();
    const client = new OAuth2Client({
      clientId: config.clientId,
      redirectUri: config.callbackUrl,
    });
    const scopes = [
      'openid',
      'email',
      'profile',
    ];

    const nonce = randomBytes(32).toString('base64url');
    const codeVerifier = randomBytes(48).toString('base64url');
    const codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url');
    const authUrl = client.generateAuthUrl({
      scope: scopes,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
      nonce,
      state: createOAuthState('google', { nonce, codeVerifier, ...(mobileTransactionId ? { mobileTransactionId } : {}) }),
    });

    return {
      success: true,
      authUrl,
      isConfigured: config.isConfigured,
    };
  } catch (error) {
    return {
      success: false,
      error: error.message,
    };
  }
};

