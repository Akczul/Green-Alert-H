// Ciclo de vida FCM. Los tokens nunca se escriben en logs ni se incluyen en rutas.
export function createPushManager({
  client,
  notifications,
  store,
  configured,
  physical = true,
  onOpen = () => {},
  onNotice = () => {},
}) {
  let owner = null,
    generation = 0,
    queue = Promise.resolve(),
    pendingRemoval = null;
  const serial = (fn) => {
    const task = queue.catch(() => {}).then(fn);
    queue = task;
    return task;
  };
  const scope = () => client.draftScope();
  const bounded = async (task) => {
    let timer;
    try {
      return await Promise.race([
        task,
        new Promise((_, reject) => {
          timer = setTimeout(
            () =>
              reject(
                Error(
                  "No se obtuvo respuesta del servicio de notificaciones. Reintenta desde Mi cuenta.",
                ),
              ),
            15000,
          );
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }
  };
  const removeNative = async () => {
    if (!pendingRemoval) {
      const task = notifications.unregisterForNotificationsAsync();
      pendingRemoval = task;
      task.then(
        () => {
          if (pendingRemoval === task) pendingRemoval = null;
        },
        () => {
          if (pendingRemoval === task) pendingRemoval = null;
        },
      );
    }
    await bounded(pendingRemoval);
  };
  async function register(token, version) {
    if (version !== generation || !owner || owner !== scope()) return;
    const target = owner;
    const current = () =>
      version === generation && target === owner && target === scope();
    const old = await store.get();
    if (!current()) return;
    if (old?.token && old.scope === owner && old.token !== token)
      await client.request("/notificaciones/fcm-token", {
        method: "DELETE",
        body: { token: old.token },
      });
    if (!current()) return;
    await client.request("/notificaciones/fcm-token", {
      method: "POST",
      body: { token },
    });
    if (version !== generation || owner !== scope()) {
      await removeNative();
      return;
    }
    await store.set({ scope: owner, token });
  }
  async function activate(ask) {
    if (pendingRemoval) await bounded(pendingRemoval);
    if (!configured)
      throw Error(
        "Falta google-services.json Android del proyecto Firebase. La recepción push no está habilitada en esta APK.",
      );
    if (!physical)
      throw Error(
        "Las notificaciones push requieren un dispositivo Android físico.",
      );
    if (!scope()) throw Error("Inicia sesión para activar notificaciones.");
    owner = scope();
    const version = generation;
    await notifications.setNotificationChannelAsync("reportes", {
      name: "Reportes ambientales",
      importance: 3,
    });
    let permission = await notifications.getPermissionsAsync();
    if (!permission.granted && ask)
      permission = await notifications.requestPermissionsAsync();
    if (!permission.granted)
      throw Error(
        "Permiso de notificaciones no concedido. Puedes activarlo en los ajustes de Android.",
      );
    const token = await bounded(notifications.getDevicePushTokenAsync());
    if (token.type !== "android" || typeof token.data !== "string")
      throw Error("No se obtuvo un token FCM Android válido.");
    await register(token.data, version);
  }
  async function resetLocal() {
    generation++;
    owner = null;
    await notifications.dismissAllNotificationsAsync().catch(() => {});
    if (configured) await removeNative().catch(() => {});
    await store.clear();
  }
  return {
    enable: () => {
      const expected = scope();
      return serial(async () => {
        if (!expected || scope() !== expected)
          throw Error(
            "La sesión cambió. Activa las notificaciones desde tu cuenta actual.",
          );
        try {
          return await activate(true);
        } catch (error) {
          generation++;
          owner = null;
          throw error;
        }
      });
    },
    disable: () =>
      serial(async () => {
        const expected = scope();
        const old = await store.get();
        if (
          expected &&
          expected === scope() &&
          old?.token &&
          old.scope === expected
        )
          await client.request("/notificaciones/fcm-token", {
            method: "DELETE",
            body: { token: old.token },
          });
        await resetLocal();
      }),
    forget: () => {
      generation++;
      owner = null;
      return serial(resetLocal);
    },
    sync: (user) => {
      const expected = scope();
      return serial(async () => {
        if (
          expected !== scope() ||
          (user && !expected?.endsWith("|" + user.id_usuario))
        )
          return;
        if (!user || !user.notification_preferences?.push_notifications) {
          await resetLocal();
          return;
        }
        if (owner && owner !== scope()) await resetLocal();
        if (configured)
          try {
            await activate(false);
          } catch (e) {
            onNotice(e.message);
          }
      });
    },
    listen() {
      notifications.setNotificationHandler({
        handleNotification: async () => {
          if (owner && owner === scope())
            onNotice("Tienes una nueva notificación. Consúltala en Alertas.");
          return {
            shouldShowBanner: false,
            shouldShowList: false,
            shouldPlaySound: false,
            shouldSetBadge: false,
          };
        },
      });
      const rotated = notifications.addPushTokenListener((token) => {
        const version = generation;
        if (owner && token.type === "android")
          serial(() => register(token.data, version)).catch(() =>
            onNotice(
              "No se pudo actualizar el registro de notificaciones. Reintenta desde Mi cuenta.",
            ),
          );
      });
      const open = (response) => {
        if (!owner || owner !== scope()) return;
        const data = response?.notification?.request?.content?.data;
        // No abrir enlaces externos ni confiar en el id de usuario recibido. La API resuelve y autoriza el recurso.
        if (
          data?.referencia_tipo === "reporte" &&
          /^[a-f0-9-]{36}$/i.test(data.referencia_uuid || "")
        )
          onOpen(data.referencia_uuid);
        notifications.clearLastNotificationResponse();
      };
      const tapped =
        notifications.addNotificationResponseReceivedListener(open);
      return () => {
        rotated.remove();
        tapped.remove();
      };
    },
  };
}
