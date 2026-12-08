import React, { useState } from "react";
import { Text } from "react-native";
import { Button, Field, Loading, Notice, Page, styles, useAction } from "./ui";

export function RecoveryScreen({ client, onBack }) {
  const action = useAction(),
    [email, setEmail] = useState(""),
    [sent, setSent] = useState(false);
  return (
    <Page>
      <Text style={styles.title}>Recuperar contraseña</Text>
      <Notice text="Introduce el correo de tu cuenta local. Si corresponde, recibirás un enlace de un solo uso. Las cuentas Google o Microsoft conservan su método de acceso." />
      <Field
        label="Correo de recuperación"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        editable={!action.busy}
      />
      <Notice
        text={
          sent
            ? "Si existe una cuenta local habilitada, recibirás instrucciones. Revisa también spam y utiliza el mensaje más reciente en el navegador HTTPS. Después regresa a GreenAlert."
            : ""
        }
      />
      <Notice error text={action.error} />
      {action.busy && <Loading />}
      <Button
        title="Solicitar enlace"
        disabled={action.busy || sent}
        onPress={() =>
          action.run(async () => {
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
              throw Error("Introduce un correo válido.");
            await client.publicRequest("/auth/forgot-password", {
              method: "POST",
              body: { email: email.trim().toLowerCase() },
            });
            setSent(true);
          })
        }
      />
      <Button
        title="Volver a iniciar sesión"
        secondary
        disabled={action.busy}
        onPress={onBack}
      />
    </Page>
  );
}
// Un esquema personalizado puede ser registrado por otra app. No recibe credenciales de recuperación.
export function ResetScreen({ onBack }) {
  return (
    <Page>
      <Text style={styles.title}>Restablecer contraseña</Text>
      <Notice text="Abre el enlace más reciente de tu correo y completa el restablecimiento en el navegador HTTPS de GreenAlert. Después regresa e inicia sesión con la nueva contraseña." />
      <Button secondary title="Volver a GreenAlert" onPress={onBack} />
    </Page>
  );
}
