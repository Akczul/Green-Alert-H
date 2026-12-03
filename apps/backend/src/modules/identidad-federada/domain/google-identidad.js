// La firma, audiencia y caducidad las verifica el SDK en el adaptador.
// El dominio exige una identidad estable, correo verificado y nonce del intento cuando corresponde.
export function validarIdentidadGoogle(payload, expectedNonce) {
  if (!payload || typeof payload.sub !== 'string' || !payload.sub || typeof payload.email !== 'string' || !payload.email || payload.email_verified !== true) {
    throw new Error('Identidad de Google no verificada.');
  }
  if (expectedNonce !== undefined && (!expectedNonce || payload.nonce !== expectedNonce)) throw new Error('Nonce de Google inválido.');
  return payload;
}
