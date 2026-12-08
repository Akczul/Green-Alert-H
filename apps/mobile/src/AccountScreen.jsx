import React, { useState } from "react";
import { Image, Switch, Text, View, Alert } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { File } from "expo-file-system";
import { retainImage, removeRetainedImage } from "./media";
import { reportDrafts } from "./drafts";
import { Button, Field, Loading, Notice, Page, styles, useAction } from "./ui";
export const roleLabel = (user) =>
  user.rol === "admin"
    ? user.nivel_admin === "global"
      ? "Superadministrador"
      : "Administrador de ámbito"
    : { ciudadano: "Ciudadano", moderador: "Moderador", entidad: "Entidad" }[
        user.rol
      ] || "Rol no habilitado";
export function Account({ client, user, onUser, push }) {
  const action = useAction(),
    [mode, setMode] = useState("main"),
    [code, setCode] = useState(""),
    [message, setMessage] = useState("");
  const [form, setForm] = useState({
    nombre: user.nombre || "",
    apellido: user.apellido || "",
    telefono: user.telefono || "",
  });
  const [prefs, setPrefs] = useState(user.notification_preferences || {});
  const [password, setPassword] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [policy, setPolicy] = useState(null);
  const field = (key, value) => setForm((old) => ({ ...old, [key]: value }));
  const refresh = async () => {
    const next = await client.profile();
    onUser(next);
    return next;
  };
  const back = () => {
    setMode("main");
    setPassword({ currentPassword: "", newPassword: "", confirmPassword: "" });
    action.setError("");
  };
  async function avatar() {
    const owner = client.draftScope();
    const capture = await reportDrafts.beginCapture(owner, "avatar");
    let image;
    try {
      const r = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        quality: 0.8,
        exif: false,
      });
      if (r.canceled) return;
      if (!r.assets?.[0]) throw Error("No se seleccionó una imagen.");
      if (client.draftScope() !== owner)
        throw Error("La sesión cambió. No se actualizará el avatar.");
      image = await retainImage(r.assets[0]);
      if (client.draftScope() !== owner)
        throw Error("La sesión cambió. No se actualizará el avatar.");
      const body = new FormData();
      body.append("avatar", new File(image.uri));
      await client.request("/auth/avatar", {
        method: "PATCH",
        body,
        multipart: true,
        timeoutMs: 60000,
      });
      await refresh();
      setMessage("Avatar actualizado.");
    } finally {
      if (image) removeRetainedImage(image);
      await reportDrafts.finishCapture(capture);
    }
  }
  if (mode === "profile")
    return (
      <Page>
        <Text style={styles.title}>Editar mi perfil</Text>
        {["nombre", "apellido", "telefono"].map((key) => (
          <Field
            key={key}
            label={
              {
                nombre: "Nombre",
                apellido: "Apellido",
                telefono: "Teléfono (opcional)",
              }[key]
            }
            value={form[key]}
            onChangeText={(value) => field(key, value)}
            editable={!action.busy}
            autoCapitalize={key === "telefono" ? "none" : "words"}
          />
        ))}
        <Notice error text={action.error} />
        {action.busy && <Loading />}
        <Button
          title="Guardar mi perfil"
          disabled={action.busy}
          onPress={() =>
            action.run(async () => {
              await client.request("/auth/perfil", {
                method: "PATCH",
                body: { ...form, avatar_url: user.avatar_url || null },
              });
              await refresh();
              setMessage("Perfil actualizado.");
              back();
            })
          }
        />
        <Button
          secondary
          title="Cancelar edición"
          disabled={action.busy}
          onPress={back}
        />
      </Page>
    );
  if (mode === "password")
    return (
      <Page>
        <Text style={styles.title}>Cambiar contraseña</Text>
        <Notice
          text={
            policy
              ? `Mínimo ${policy.minLength} caracteres. El cambio cierra las sesiones activas.`
              : "Consultando requisitos del servidor…"
          }
        />
        {["currentPassword", "newPassword", "confirmPassword"].map((key) => (
          <Field
            key={key}
            label={
              {
                currentPassword: "Contraseña actual",
                newPassword: "Nueva contraseña",
                confirmPassword: "Confirmar nueva contraseña",
              }[key]
            }
            value={password[key]}
            onChangeText={(value) =>
              setPassword((old) => ({ ...old, [key]: value }))
            }
            secureTextEntry
            autoCapitalize="none"
            editable={!action.busy}
            autoComplete={
              key === "currentPassword" ? "current-password" : "new-password"
            }
          />
        ))}
        <Notice error text={action.error} />
        {action.busy && <Loading />}
        <Button
          title="Actualizar contraseña"
          disabled={action.busy || !policy}
          onPress={() =>
            action.run(async () => {
              if (password.newPassword !== password.confirmPassword)
                throw Error("Las contraseñas no coinciden.");
              await client.changePassword(password);
              setPassword({
                currentPassword: "",
                newPassword: "",
                confirmPassword: "",
              });
            })
          }
        />
        <Button
          secondary
          title="Volver a mi cuenta"
          disabled={action.busy}
          onPress={back}
        />
      </Page>
    );
  if (mode === "preferences")
    return (
      <Page>
        <Text style={styles.title}>Preferencias de notificación</Text>
        {Object.entries({
          email_alerts: "Alertas por correo",
          push_notifications: "Notificaciones en este dispositivo",
          report_updates: "Actualizaciones de reportes",
          weekly_summary: "Resumen semanal",
        }).map(([key, label]) => (
          <View key={key} style={styles.row}>
            <Text style={styles.text}>{label}</Text>
            <Switch
              accessibilityLabel={label}
              value={prefs[key] === true}
              disabled={action.busy}
              onValueChange={(value) =>
                setPrefs((old) => ({ ...old, [key]: value }))
              }
            />
          </View>
        ))}
        <Notice error text={action.error} />
        {action.busy && <Loading />}
        <Button
          title="Guardar preferencias"
          disabled={action.busy}
          onPress={() =>
            action.run(async () => {
              if (
                prefs.push_notifications &&
                !user.notification_preferences?.push_notifications
              ) {
                if (!push)
                  throw Error(
                    "Notificaciones nativas pendientes de configuración Android.",
                  );
                await push.enable();
              }
              if (!prefs.push_notifications && push) await push.disable();
              await client.request("/auth/notificaciones", {
                method: "PATCH",
                body: { preferences: prefs },
              });
              await refresh();
              setMessage("Preferencias guardadas.");
              back();
            })
          }
        />
        <Button
          secondary
          title="Volver a mi cuenta"
          disabled={action.busy}
          onPress={back}
        />
      </Page>
    );
  return (
    <Page>
      <Text style={styles.title}>Mi cuenta</Text>
      <Text style={styles.text}>
        {user.nombre} {user.apellido}
      </Text>
      <Text style={styles.muted}>{user.email}</Text>
      <Text style={styles.text}>{roleLabel(user)}</Text>
      {user.avatar_url && (
        <Image
          source={{ uri: user.avatar_url }}
          accessibilityLabel="Mi avatar"
          style={{ width: 88, height: 88, borderRadius: 44 }}
        />
      )}
      {!user.email_verificado && (
        <>
          <Notice text="Tu correo está pendiente de verificación." />
          <Field
            label="Código de verificación"
            value={code}
            onChangeText={setCode}
            keyboardType="number-pad"
            maxLength={6}
            editable={!action.busy}
          />
          <Button
            title="Verificar correo"
            disabled={action.busy}
            onPress={() =>
              action.run(async () => {
                if (!/^\d{6}$/.test(code))
                  throw Error("Introduce el código de 6 dígitos.");
                await client.request("/auth/verificar-email", {
                  method: "POST",
                  body: { codigo: code },
                });
                await refresh();
                setCode("");
                setMessage("Correo verificado.");
              })
            }
          />
          <Button
            secondary
            title="Reenviar código"
            disabled={action.busy}
            onPress={() =>
              action.run(async () => {
                await client.request("/auth/enviar-verificacion", {
                  method: "POST",
                });
                setMessage("Código solicitado. Revisa tu correo.");
              })
            }
          />
        </>
      )}
      <Notice text={message} />
      <Notice error text={action.error} />
      {action.busy && <Loading />}
      <Button
        title="Editar mi perfil"
        secondary
        disabled={action.busy}
        onPress={() => {
          setForm({
            nombre: user.nombre || "",
            apellido: user.apellido || "",
            telefono: user.telefono || "",
          });
          setMode("profile");
        }}
      />
      <Button
        title="Elegir avatar"
        secondary
        disabled={action.busy}
        onPress={() => action.run(avatar)}
      />
      {(user.has_local_password === true ||
        user.has_local_password === 1 ||
        (user.has_local_password === undefined &&
          !user.es_oauth &&
          !user.google_id)) && (
        <Button
          title="Cambiar contraseña"
          secondary
          disabled={action.busy}
          onPress={() =>
            action.run(async () => {
              setPolicy(await client.request("/auth/password-policy"));
              setMode("password");
            })
          }
        />
      )}
      <Button
        title="Preferencias de notificación"
        secondary
        disabled={action.busy}
        onPress={() => {
          setPrefs(user.notification_preferences || {});
          setMode("preferences");
        }}
      />
      <Button
        title="Actualizar permisos"
        secondary
        disabled={action.busy}
        onPress={() => action.run(refresh)}
      />
      <Button
        title="Cerrar todas mis sesiones"
        secondary
        disabled={action.busy}
        onPress={() =>
          Alert.alert(
            "Cerrar todas las sesiones",
            "Se cerrarán tus accesos en otros dispositivos.",
            [
              { text: "Cancelar", style: "cancel" },
              {
                text: "Cerrar sesiones",
                style: "destructive",
                onPress: () =>
                  action.run(async () => {
                    if (push) await push.disable();
                    await client.logout({ allDevices: true });
                  }),
              },
            ],
          )
        }
      />
      <Button
        title="Cerrar sesión"
        disabled={action.busy}
        onPress={() =>
          action.run(async () => {
            if (push) await push.disable();
            await client.logout();
          })
        }
      />
      <Text style={styles.muted}>
        La salida se confirma en el servidor. Si no hay conexión, reintenta
        cuando vuelva la red.
      </Text>
    </Page>
  );
}
