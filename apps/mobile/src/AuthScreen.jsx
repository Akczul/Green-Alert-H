import React, { useState } from "react";
import { Image, Text } from "react-native";
import { Button, Field, Loading, Notice, Page, styles, useAction } from "./ui";
import { validateAuth } from "./domain";
import { serverPreference } from "./storage";
import { RecoveryScreen } from './RecoveryScreen';
export function AuthScreen({ client, onUser, federation, federatedStatus }) {
  const [register, setRegister] = useState(false);
  const [recovery, setRecovery] = useState(false);
  const [mfaRequired, setMfaRequired] = useState(false);
  const [editServer, setEditServer] = useState(false);
  const [server, setServer] = useState(client.server?.() || "");
  const [serverNotice, setServerNotice] = useState("");
  const [federatedCode, setFederatedCode] = useState('');
  const [form, setForm] = useState({
    email: "",
    password: "",
    nombre: "",
    apellido: "",
    confirmar: "",
  });
  const action = useAction();
  const [attempted, setAttempted] = useState(false);
  const set = (key) => (value) => {
    if (key === 'email') { setMfaRequired(false); setForm(old => ({ ...old, [key]: value, totp: '' })); }
    else setForm((old) => ({ ...old, [key]: value }));
  };
  if (recovery) return <RecoveryScreen client={client} onBack={() => setRecovery(false)}/>;
  if (federatedStatus?.mfaRequired) return <Page>
    <Text style={styles.title}>Verificación administrativa</Text>
    <Notice text={`Identidad ${federatedStatus.provider === 'google' ? 'Google' : 'Microsoft'} comprobada. Falta el código de tu autenticador; todavía no se abrió una sesión.`} />
    <Field label="Código del autenticador para administradores" value={federatedCode} onChangeText={setFederatedCode} keyboardType="number-pad" autoComplete="one-time-code" maxLength={6} editable={!action.busy} />
    <Notice error text={action.error} />
    {action.busy && <Loading />}
    <Button title="Verificar y continuar" disabled={action.busy} onPress={() => action.run(async () => {
      if (!/^\d{6}$/.test(federatedCode)) throw new Error('Introduce los seis dígitos del autenticador.');
      const next = await federation.finish(federatedCode); if (next) onUser(next);
    })} />
    <Button secondary title="Cancelar acceso federado" disabled={action.busy} onPress={() => action.run(() => federation.cancel())} />
  </Page>;
  return (
    <Page>
      <Image
        source={require("../assets/logo.png")}
        accessibilityLabel="GreenAlert"
        style={{ width: "100%", height: 100, resizeMode: "contain" }}
      />
      <Text style={styles.title}>
        {register ? "Crea tu cuenta" : "Bienvenido a GreenAlert"}
      </Text>
      <Text style={styles.muted}>Tu comunidad, un ambiente mejor.</Text>
      {register && (
        <>
          <Field
            label="Nombre"
            error={
              attempted && form.nombre.trim().length < 2
                ? "Mínimo 2 caracteres."
                : ""
            }
            value={form.nombre}
            onChangeText={set("nombre")}
            autoComplete="given-name"
            editable={!action.busy}
          />
          <Field
            label="Apellido"
            error={
              attempted && form.apellido.trim().length < 2
                ? "Mínimo 2 caracteres."
                : ""
            }
            value={form.apellido}
            onChangeText={set("apellido")}
            autoComplete="family-name"
            editable={!action.busy}
          />
        </>
      )}
      <Field
        label="Correo electrónico"
        error={
          attempted && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())
            ? "Revisa este correo."
            : ""
        }
        value={form.email}
        onChangeText={set("email")}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        editable={!action.busy}
      />
      <Field
        label="Contraseña"
        error={
          attempted &&
          (!form.password || (register && [...form.password].length < 15))
            ? "Revisa la contraseña."
            : ""
        }
        value={form.password}
        onChangeText={set("password")}
        secureTextEntry
        autoCapitalize="none"
        autoComplete={register ? "new-password" : "current-password"}
        editable={!action.busy}
      />
      {!register && mfaRequired && <Field label="Código del autenticador para administradores"
        value={form.totp || ""} onChangeText={set("totp")} keyboardType="number-pad"
        autoComplete="one-time-code" maxLength={6} editable={!action.busy} />}
      {register && (
        <>
          <Text style={styles.muted}>
            Mínimo 15 caracteres. Puedes usar una frase larga.
          </Text>
          <Field
            label="Confirmar contraseña"
            error={
              attempted && form.confirmar !== form.password
                ? "Las contraseñas no coinciden."
                : ""
            }
            value={form.confirmar}
            onChangeText={set("confirmar")}
            secureTextEntry
            editable={!action.busy}
          />
        </>
      )}
      <Notice error text={action.error} />
      {action.busy && <Loading />}
      <Button
        title={register ? "Registrarme" : "Iniciar sesión"}
        disabled={action.busy}
        onPress={() =>
          action.run(async () => {
            setAttempted(true);
            const error = validateAuth(form, register);
            if (error) throw new Error(error);
            try { onUser(await client.authenticate(form, register)); }
            catch (error) {
              setMfaRequired(error.status === 403 && error.message.startsWith('MFA administrativa requerida:'));
              throw error;
            }
            setForm({
              email: "",
              password: "",
              confirmar: "",
              nombre: "",
              apellido: "",
            });
          })
        }
      />
      {!register && <Button secondary title="Olvidé mi contraseña" disabled={action.busy} onPress={() => {setForm(old=>({...old,password:'',totp:''}));setRecovery(true);}}/>}
      {federation && <>
        <Button secondary title="Continuar con Google" disabled={action.busy} onPress={() => action.run(async () => { setForm(old => ({...old,password:'',confirmar:''})); const next = await federation.start('google'); if (next) onUser(next); })} />
        <Button secondary title="Continuar con Microsoft" disabled={action.busy} onPress={() => action.run(async () => { setForm(old => ({...old,password:'',confirmar:''})); const next = await federation.start('microsoft'); if (next) onUser(next); })} />
      </>}
      {editServer ? (
        <>
          <Field
            label="URL del servidor (API)"
            value={server}
            onChangeText={setServer}
            autoCapitalize="none"
            keyboardType="url"
            editable={!action.busy}
          />
          <Button
            title="Guardar servidor"
            disabled={action.busy}
            onPress={() =>
              action.run(async () => {
                const next = client.useServer(server);
                await serverPreference.set(next);
                setServer(next);
                setServerNotice(`Servidor: ${next}`);
                setEditServer(false);
              })
            }
          />
        </>
      ) : (
        <Button
          secondary
          title="Cambiar servidor"
          disabled={action.busy}
          onPress={() => setEditServer(true)}
        />
      )}
      <Notice text={serverNotice} />
      <Button
        secondary
        title={register ? "Ya tengo una cuenta" : "Crear una cuenta"}
        disabled={action.busy}
        onPress={() => {
          setRegister(!register);
          setMfaRequired(false);
          setForm(old => ({ ...old, totp: '' }));
          setAttempted(false);
          action.setError("");
        }}
      />
    </Page>
  );
}
