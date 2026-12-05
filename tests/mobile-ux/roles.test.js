import React from "react";
import {
  render,
  screen,
  fireEvent,
} from "@testing-library/react-native";
import { Shell } from "../../apps/mobile/src/Shell";
import {
  ReportsScreen,
  DetailScreen,
} from "../../apps/mobile/src/ReportsScreen";
import { Notice, Button, Field } from "../../apps/mobile/src/ui";
import { colors } from "../../apps/mobile/src/domain";
import { router } from "expo-router";
let mockUser;
jest.mock("../../apps/mobile/src/session", () => ({
  useSession: () => ({ user: mockUser }),
}));
jest.mock("expo-router", () => ({
  router: { navigate: jest.fn() },
  usePathname: () => "/",
}));
for (const role of ["ciudadano", "moderador", "entidad", "admin", "superadmin"])
  test("recorrido nativo habilitado para " + role, async () => {
    mockUser = {
      id_usuario: 19,
      nombre: "Persona",
      rol: role === "superadmin" ? "admin" : role,
      nivel_admin: role === "superadmin" ? "global" : "ambito",
    };
    const client = {
      request: jest.fn(async route => route === '/reportes/19'
        ? { reporte: { id_reporte: 19, titulo: 'Reporte sintético', descripcion: 'Detalle de laboratorio', estado: 'pendiente' }, evidencias: [] }
        : { reportes: [{ id_reporte: 19, titulo: 'Reporte sintético', estado: 'pendiente' }], total: 1 }),
    };
    function Flow() {
      const [id, setId] = React.useState(null);
      return React.createElement(Shell, null, id
        ? React.createElement(DetailScreen, { client, id, onBack: () => setId(null) })
        : React.createElement(ReportsScreen, { client, entity: role === 'entidad', onDetail: setId }));
    }
    await render(React.createElement(Flow));
    await fireEvent.press(await screen.findByRole('button', { name: 'Ver reporte 19' }));
    expect(await screen.findByText('Detalle de laboratorio')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Volver a reportes' }));
    expect(await screen.findByRole('button', { name: 'Ver reporte 19' })).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Cuenta" }));
    expect(router.navigate).toHaveBeenCalledWith("/cuenta");
    expect(
      screen.queryByRole("button", {
        name: /Superadministración|Administrar usuarios/,
      }),
    ).toBeNull();
  });
test("error y recuperación de consulta nativa; mensajes anunciables", async () => {
  const client = {
    request: jest
      .fn()
      .mockRejectedValueOnce(Error("Fallo sintético"))
      .mockResolvedValue({ reportes: [], total: 0 }),
  };
  await render(
    React.createElement(ReportsScreen, { client, onDetail: jest.fn() }),
  );
  expect(await screen.findByText("Fallo sintético")).toHaveProp(
    "accessibilityLiveRegion",
    "polite",
  );
  await fireEvent.press(screen.getByRole("button", { name: "Reintentar" }));
  expect(
    await screen.findByText("Aún no hay reportes para mostrar."),
  ).toBeTruthy();
});
test("controles con nombre, deshabilitado, tamaño mínimo y aviso accesible", async () => {
  await render(
    React.createElement(
      React.Fragment,
      null,
      React.createElement(Button, { title: "Guardar", disabled: true }),
      React.createElement(Field, {
        label: "Nombre",
        value: "",
        onChangeText: () => {},
      }),
      React.createElement(Notice, { text: "Guardado" }),
    ),
  );
  const button = screen.getByRole("button", { name: "Guardar" });
  expect(button).toHaveProp("accessibilityState", { disabled: true });
  expect(button).toHaveStyle({ minHeight: 48 });
  expect(screen.getByLabelText("Nombre")).toBeTruthy();
  expect(screen.getByText("Guardado")).toHaveProp(
    "accessibilityLiveRegion",
    "polite",
  );
});
function luminance(hex) {
  const rgb = hex
    .match(/\w\w/g)
    .map((s) => parseInt(s, 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}
test("contraste de texto, errores y etiquetas secundarias en superficies móviles", () => {
  for (const fg of [colors.text, colors.muted, colors.error])
    for (const bg of [colors.background, colors.surface]) {
      const a = luminance(fg.slice(1)),
        b = luminance(bg.slice(1));
      expect(
        (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05),
      ).toBeGreaterThanOrEqual(4.5);
    }
});
