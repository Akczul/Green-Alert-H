import * as SecureStore from "expo-secure-store";
const options = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};
const lifetime = 24 * 60 * 60 * 1000;
const keyFor = (scope) => {
  let n = 2166136261;
  for (const c of scope) n = Math.imul(n ^ c.charCodeAt(0), 16777619);
  return "greenalert.draft." + (n >>> 0).toString(16);
};
// El hash solo nombra una clave; la coincidencia exacta de ámbito se comprueba antes de entregar datos.
export function createDraftStore(store = SecureStore, now = Date.now) {
  let queue = Promise.resolve();
  let captureSequence = 0;
  const captureKey = "greenalert.capture.v1";
  const serial = (fn) => {
    queue = queue.catch(() => {}).then(fn);
    return queue;
  };
  return {
    beginCapture(scope, kind = "report") {
      if (!scope)
        return Promise.reject(
          Error("La sesión cambió. Inicia sesión antes de abrir el selector."),
        );
      const value = {
        scope,
        kind,
        id: `${now()}-${++captureSequence}`,
        expiresAt: now() + 600000,
      };
      return serial(async () => {
        await store.setItemAsync(captureKey, JSON.stringify(value), options);
        return value;
      });
    },
    async readCapture() {
      await queue.catch(() => {});
      const raw = await store.getItemAsync(captureKey, options);
      if (!raw) return null;
      try {
        const value = JSON.parse(raw);
        return value.expiresAt > now() ? value : null;
      } catch {
        return null;
      }
    },
    finishCapture(capture) {
      if (!capture) return Promise.resolve();
      return serial(async () => {
        const raw = await store.getItemAsync(captureKey, options);
        let current;
        try {
          current = JSON.parse(raw || "null");
        } catch {
          return;
        }
        if (current?.id === capture.id && current?.scope === capture.scope)
          await store.deleteItemAsync(captureKey, options);
      });
    },
    async read(scope) {
      await queue.catch(() => {});
      if (!scope) return null;
      const raw = await store.getItemAsync(keyFor(scope), options);
      if (!raw) return null;
      let value;
      try {
        value = JSON.parse(raw);
      } catch {
        return null;
      }
      if (
        value.scope !== scope ||
        value.expiresAt <= now() ||
        !value.form ||
        !Array.isArray(value.files) ||
        value.files.length > 10
      )
        return null;
      return value;
    },
    save(scope, form, files) {
      if (!scope) return Promise.resolve();
      return serial(() =>
        store.setItemAsync(
          keyFor(scope),
          JSON.stringify({ scope, form, files, expiresAt: now() + lifetime }),
          options,
        ),
      );
    },
    clear(scope) {
      if (!scope) return Promise.resolve();
      return serial(() => store.deleteItemAsync(keyFor(scope), options));
    },
  };
}
export const reportDrafts = createDraftStore();
