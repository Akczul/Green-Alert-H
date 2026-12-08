import * as Crypto from "expo-crypto";
import * as WebBrowser from "expo-web-browser";
import * as SecureStore from "expo-secure-store";
export const mobileRedirectUri = "co.greenalert.mobile://login";
const options = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};
const pendingKey = "greenalert.oauth.pending.v1";
const pendingStore = {
  get: async () => {
    const raw = await SecureStore.getItemAsync(pendingKey, options);
    return raw ? JSON.parse(raw) : null;
  },
  set: (value) =>
    SecureStore.setItemAsync(pendingKey, JSON.stringify(value), options),
  clear: () => SecureStore.deleteItemAsync(pendingKey, options),
};
export function base64url(bytes) {
  const chars =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  let value = 0,
    bits = 0,
    out = "";
  for (const b of bytes) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 6) {
      bits -= 6;
      out += chars[(value >>> bits) & 63];
    }
  }
  if (bits) out += chars[(value << (6 - bits)) & 63];
  return out;
}
const challengeFor = async (value) =>
  (
    await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, value, {
      encoding: Crypto.CryptoEncoding.BASE64,
    })
  )
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
export function parseMobileCallback(value, pending) {
  const url = new URL(value);
  if (
    `${url.protocol}//${url.host}${url.pathname}` !== mobileRedirectUri ||
    url.search ||
    url.username ||
    url.password
  )
    throw Error("Retorno móvil no válido.");
  const p = new URLSearchParams(url.hash.slice(1));
  const allowed = new Set([
    "transactionId",
    "provider",
    "state",
    "code",
    "error",
  ]);
  for (const key of p.keys())
    if (!allowed.has(key) || p.getAll(key).length !== 1)
      throw Error("Retorno móvil manipulado.");
  if (
    p.get("transactionId") !== pending.transactionId ||
    p.get("provider") !== pending.provider ||
    p.get("state") !== pending.state
  )
    throw Error("El retorno no pertenece a este intento de acceso.");
  if (p.has("error")) return { error: p.get("error") };
  if (!/^[\w~-]{32,128}$/.test(p.get("code") || ""))
    throw Error("No se recibió un código móvil válido.");
  return { code: p.get("code") };
}
// Navegador del sistema; la prueba PKCE nunca sale de SecureStore salvo al endpoint HTTPS de canje.
export function createFederatedAccess({
  client,
  store = pendingStore,
  browser = WebBrowser,
  random = Crypto.getRandomBytesAsync,
  challenge = challengeFor,
  clock = Date.now,
  onUser = () => {},
  onStatus = () => {},
}) {
  let opening = false,
    completing = null,
    deferredUrl = null;
  const state = (value) => onStatus(value);
  const server = () => {
    const url = new URL(client.server());
    if (url.protocol !== "https:")
      throw Error(
        "Para Google y Microsoft configura una API HTTPS con certificado confiable. localhost solo llega al computador si preparas el túnel USB.",
      );
    return url;
  };
  const proof = (p) => ({
    transactionId: p.transactionId,
    provider: p.provider,
    state: p.state,
    codeVerifier: p.codeVerifier,
  });
  async function read() {
    const p = await store.get();
    if (!p) return null;
    if (p.expiresAt <= clock() || p.server !== client.server()) {
      await store.clear();
      return null;
    }
    return p;
  }
  async function cancel() {
    const p = await read();
    try {
      if (p)
        await client.publicRequest("/auth/mobile/oauth/cancel", {
          method: "POST",
          body: proof(p),
        });
    } catch {
      /* El servidor descarta el intento por TTL; no hay sesión emitida. */
    } finally {
      await store.clear();
      state(null);
    }
  }
  async function exchange(p, totp) {
    server();
    const user = await client.federatedExchange({
      ...proof(p),
      code: p.code,
      totp,
    });
    await store.clear().catch(() => {});
    state(null);
    onUser(user);
    return user;
  }
  async function complete(url) {
    if (completing) return completing;
    const task = (async () => {
      const p = await read();
      if (!p) return null;
      const result = parseMobileCallback(url, p);
      if (result.error) {
        await cancel();
        const messages = {
          cancelled: "Autorización cancelada.",
          account_conflict:
            "Este correo ya existe. Entra con su método habitual; no se vinculan cuentas automáticamente.",
          account_disabled: "Cuenta desactivada. Contacta al administrador.",
        };
        throw Error(
          messages[result.error] ||
            "El proveedor no pudo completar el acceso. Inicia de nuevo.",
        );
      }
      const next = {
        ...p,
        code: result.code,
        expiresAt: Math.min(p.expiresAt, clock() + 120000),
      };
      await store.set(next);
      try {
        return await exchange(next);
      } catch (error) {
        if (
          error.status === 403 &&
          error.message.startsWith("MFA administrativa requerida:")
        ) {
          state({ provider: p.provider, mfaRequired: true });
          return null;
        }
        await cancel();
        throw error;
      }
    })();
    completing = task;
    try {
      return await task;
    } finally {
      if (completing === task) completing = null;
    }
  }
  return {
    async start(provider) {
      if (opening || completing)
        throw Error("Ya hay un acceso federado en curso.");
      server();
      if (!["google", "microsoft"].includes(provider))
        throw Error("Proveedor no admitido.");
      opening = true;
      deferredUrl = null;
      try {
        await cancel();
        state({ provider, busy: true });
        const verifier = base64url(await random(64)),
          clientState = base64url(await random(32));
        const tx = await client.publicRequest("/auth/mobile/oauth/start", {
          method: "POST",
          body: {
            provider,
            state: clientState,
            codeChallenge: await challenge(verifier),
            codeChallengeMethod: "S256",
          },
        });
        const authUrl = new URL(tx.authorizationUrl),
          base = server();
        if (
          authUrl.origin !== base.origin ||
          authUrl.username ||
          authUrl.password ||
          authUrl.hash ||
          [...authUrl.searchParams.keys()].length !== 1 ||
          authUrl.pathname !==
            base.pathname.replace(/\/+$/, "") +
              "/auth/mobile/oauth/authorize" ||
          authUrl.searchParams.get("transactionId") !== tx.transactionId ||
          tx.redirectUri !== mobileRedirectUri ||
          !/^\w[\w~-]{31,127}$/.test(tx.transactionId)
        )
          throw Error("El servidor devolvió una autorización móvil no válida.");
        await store.set({
          transactionId: tx.transactionId,
          provider,
          state: clientState,
          codeVerifier: verifier,
          server: client.server(),
          expiresAt: clock() + 300000,
        });
        const result = await browser.openAuthSessionAsync(
          authUrl.toString(),
          mobileRedirectUri,
          { preferEphemeralSession: true },
        );
        const url = result.type === "success" ? result.url : deferredUrl;
        if (!url) {
          await cancel();
          return null;
        }
        return await complete(url);
      } catch (error) {
        state({ provider, message: error.message });
        throw error;
      } finally {
        opening = false;
      }
    },
    receive: async (url) => {
      if (!url?.startsWith(mobileRedirectUri)) return null;
      if (opening) {
        deferredUrl = url;
        return null;
      }
      return complete(url);
    },
    async resume() {
      const p = await read();
      if (p?.code) state({ provider: p.provider, mfaRequired: true });
    },
    async finish(totp) {
      const p = await read();
      if (!p?.code)
        throw Error("El intento expiró. Inicia de nuevo con el proveedor.");
      return exchange(p, totp);
    },
    cancel,
  };
}
