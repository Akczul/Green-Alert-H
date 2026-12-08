import React from "react";
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import { Linking } from "react-native";
import { Account, roleLabel } from "../src/AccountScreen";
import { RecoveryScreen, ResetScreen } from "../src/RecoveryScreen";
jest.mock("expo-image-picker", () => ({ launchImageLibraryAsync: jest.fn() }));
jest.mock("expo-file-system", () => ({ File: jest.fn() }));
const user = {
  id_usuario: 42,
  nombre: "Ana",
  apellido: "Prueba",
  email: "ana@example.test",
  rol: "ciudadano",
  email_verificado: 1,
  avatar_url: "https://example.test/avatar.png",
  has_local_password: true,
  notification_preferences: { push_notifications: false },
};
const fixture = () => ({
  request: jest.fn(async () => ({})),
  profile: jest.fn(async () => user),
  publicRequest: jest.fn(async () => ({ minLength: 15 })),
  changePassword: jest.fn(async () => {}),
  logout: jest.fn(),
});
test.each([
  ["ciudadano", null, "Ciudadano"],
  ["moderador", null, "Moderador"],
  ["entidad", null, "Entidad"],
  ["admin", "ambito", "Administrador de ámbito"],
  ["admin", "global", "Superadministrador"],
])("rol %s/%s comprensible sin inventar permisos", (rol, nivel_admin, label) =>
  expect(roleLabel({ rol, nivel_admin })).toBe(label),
);
test("perfil conserva avatar y no permite cambiar correo ni rol", async () => {
  const client = fixture(),
    onUser = jest.fn();
  await render(<Account client={client} user={user} onUser={onUser} />);
  await fireEvent.press(
    screen.getByRole("button", { name: "Editar mi perfil" }),
  );
  await fireEvent.changeText(screen.getByLabelText("Nombre"), "Otra");
  await fireEvent.press(
    screen.getByRole("button", { name: "Guardar mi perfil" }),
  );
  await waitFor(() =>
    expect(client.request).toHaveBeenCalledWith("/auth/perfil", {
      method: "PATCH",
      body: {
        nombre: "Otra",
        apellido: "Prueba",
        telefono: "",
        avatar_url: user.avatar_url,
      },
    }),
  );
  expect(onUser).toHaveBeenCalledWith(user);
  expect(screen.queryByLabelText("Correo electrónico")).toBeNull();
});
test("cuenta exclusivamente federada no ofrece cambio de contraseña", async () => {
  await render(
    <Account
      client={fixture()}
      user={{ ...user, has_local_password: false, es_oauth: true }}
      onUser={jest.fn()}
    />,
  );
  expect(
    screen.queryByRole("button", { name: "Cambiar contraseña" }),
  ).toBeNull();
});
test("cambio de contraseña consulta política y envía contrato del servidor", async () => {
  const client = fixture();
  client.request.mockResolvedValue({ minLength: 15 });
  await render(<Account client={client} user={user} onUser={jest.fn()} />);
  await fireEvent.press(
    screen.getByRole("button", { name: "Cambiar contraseña" }),
  );
  await fireEvent.changeText(
    await screen.findByLabelText("Contraseña actual"),
    "anterior-sintetica",
  );
  await fireEvent.changeText(
    screen.getByLabelText("Nueva contraseña"),
    "nueva-sintetica-larga",
  );
  await fireEvent.changeText(
    screen.getByLabelText("Confirmar nueva contraseña"),
    "nueva-sintetica-larga",
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Actualizar contraseña" }),
  );
  await waitFor(() =>
    expect(client.changePassword).toHaveBeenCalledWith({
      currentPassword: "anterior-sintetica",
      newPassword: "nueva-sintetica-larga",
      confirmPassword: "nueva-sintetica-larga",
    }),
  );
});
test("push no se declara habilitado sin configuración nativa", async () => {
  const client = fixture();
  await render(<Account client={client} user={user} onUser={jest.fn()} />);
  await fireEvent.press(
    screen.getByRole("button", { name: "Preferencias de notificación" }),
  );
  await fireEvent(
    screen.getByLabelText("Notificaciones en este dispositivo"),
    "valueChange",
    true,
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Guardar preferencias" }),
  );
  expect(
    await screen.findByText(
      "Notificaciones nativas pendientes de configuración Android.",
    ),
  ).toBeTruthy();
  expect(client.request).not.toHaveBeenCalled();
});
test("recuperación usa respuesta neutra y no conserva contraseña", async () => {
  const client = fixture();
  await render(<RecoveryScreen client={client} onBack={jest.fn()} />);
  await fireEvent.changeText(
    screen.getByLabelText("Correo de recuperación"),
    " ANA@EXAMPLE.TEST ",
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Solicitar enlace" }),
  );
  await screen.findByText(/Si existe una cuenta local habilitada/);
  expect(client.publicRequest).toHaveBeenCalledWith("/auth/forgot-password", {
    method: "POST",
    body: { email: "ana@example.test" },
  });
});
test("un enlace personalizado nunca entrega credenciales de recuperación a Android", async () => {
  const token = "a".repeat(64),
    incoming = jest
      .spyOn(Linking, "getInitialURL")
      .mockResolvedValue(
        "co.greenalert.mobile://reset-password#token=" + token,
      );
  const client = fixture();
  await render(<ResetScreen client={client} onBack={jest.fn()} />);
  expect(screen.getByText(/navegador HTTPS/)).toBeTruthy();
  expect(incoming).not.toHaveBeenCalled();
  expect(client.publicRequest).not.toHaveBeenCalled();
  expect(screen.queryByText(token)).toBeNull();
  expect(screen.queryByLabelText("Nueva contraseña")).toBeNull();
});
test("regresa al acceso sin conservar un token de recuperación ni abrir enlaces externos", async () => {
  const client = fixture(),
    back = jest.fn();
  await render(<ResetScreen client={client} onBack={back} />);
  await fireEvent.press(
    screen.getByRole("button", { name: "Volver a GreenAlert" }),
  );
  expect(back).toHaveBeenCalledTimes(1);
  expect(client.publicRequest).not.toHaveBeenCalled();
});

test("avatar elegido para una cuenta no se envía después de cambiar de sesión", async () => {
  let scope = "servidor|A";
  const picker = require("expo-image-picker");
  picker.launchImageLibraryAsync.mockImplementationOnce(async () => {
    scope = "servidor|B";
    return {
      canceled: false,
      assets: [{ uri: "file:///avatar-anterior.png" }],
    };
  });
  const client = { ...fixture(), draftScope: () => scope };
  await render(<Account client={client} user={user} onUser={jest.fn()} />);
  await fireEvent.press(screen.getByRole("button", { name: "Elegir avatar" }));
  expect(
    await screen.findByText("La sesión cambió. No se actualizará el avatar."),
  ).toBeTruthy();
  expect(client.request).not.toHaveBeenCalled();
  expect(client.profile).not.toHaveBeenCalled();
});
