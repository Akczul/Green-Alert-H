import React from "react";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  act,
} from "@testing-library/react-native";
import { AuthScreen } from "../src/AuthScreen";
import { ReportsScreen, DetailScreen } from "../src/ReportsScreen";
import { CreateScreen } from "../src/CreateScreen";
import { Button, useAction } from "../src/ui";
jest.mock("expo-crypto", () => ({
  randomUUID: () => "00000000-0000-4000-8000-000000000042",
}));
jest.mock("expo-location", () => ({
  requestForegroundPermissionsAsync: jest.fn(),
  hasServicesEnabledAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
  Accuracy: { Balanced: 3 },
}));
jest.mock("expo-image-picker", () => ({
  requestCameraPermissionsAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
  getPendingResultAsync: jest.fn(async () => null),
}));
jest.mock("../src/media", () => ({
  ...jest.requireActual("../src/media"),
  retainImage: jest.fn(async (asset) => ({ ...asset, sourceUri: asset.uri })),
  retainedImageExists: jest.fn(() => true),
  removeRetainedImage: jest.fn(),
  pruneRetainedImages: jest.fn(),
}));
jest.mock("expo-file-system", () => ({ File: jest.fn() }));
import * as Location from "expo-location";
import * as ImagePicker from "expo-image-picker";
import { File } from "expo-file-system";
test("login nativo muestra validación y éxito; nunca envía correo inválido", async () => {
  const client = { authenticate: jest.fn(async () => ({ nombre: "Ana" })) };
  const onUser = jest.fn();
  await render(<AuthScreen client={client} onUser={onUser} />);
  expect(
    screen.queryByLabelText("Código del autenticador para administradores"),
  ).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: "Iniciar sesión" }));
  expect(await screen.findByText("Introduce un correo válido.")).toBeTruthy();
  expect(client.authenticate).not.toHaveBeenCalled();
  await fireEvent.changeText(
    screen.getByLabelText("Correo electrónico"),
    "ana@example.org",
  );
  await fireEvent.changeText(screen.getByLabelText("Contraseña"), "contraseña");
  await fireEvent.press(screen.getByRole("button", { name: "Iniciar sesión" }));
  await waitFor(() => expect(onUser).toHaveBeenCalledWith({ nombre: "Ana" }));
});

test("MFA nativa aparece después de credenciales verificadas y no por consultar un correo", async () => {
  const error = Object.assign(
    new Error("MFA administrativa requerida: introduce un código vigente."),
    { status: 403 },
  );
  const client = {
    authenticate: jest
      .fn()
      .mockRejectedValueOnce(error)
      .mockResolvedValueOnce({ nombre: "Admin", rol: "admin" }),
  };
  const onUser = jest.fn();
  await render(<AuthScreen client={client} onUser={onUser} />);
  await fireEvent.changeText(
    screen.getByLabelText("Correo electrónico"),
    "admin@example.test",
  );
  await fireEvent.changeText(
    screen.getByLabelText("Contraseña"),
    "clave-de-prueba",
  );
  expect(
    screen.queryByLabelText("Código del autenticador para administradores"),
  ).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: "Iniciar sesión" }));
  await screen.findByLabelText("Código del autenticador para administradores");
  await fireEvent.changeText(
    screen.getByLabelText("Código del autenticador para administradores"),
    "123456",
  );
  await fireEvent.press(screen.getByRole("button", { name: "Iniciar sesión" }));
  await waitFor(() =>
    expect(onUser).toHaveBeenCalledWith({ nombre: "Admin", rol: "admin" }),
  );
  expect(client.authenticate).toHaveBeenLastCalledWith(
    expect.objectContaining({ totp: "123456" }),
    false,
  );
});
test("navega de login a registro y permite regresar", async () => {
  await render(<AuthScreen client={{}} onUser={jest.fn()} />);
  await fireEvent.press(
    screen.getByRole("button", { name: "Crear una cuenta" }),
  );
  expect(screen.getByLabelText("Confirmar contraseña")).toBeTruthy();
  await fireEvent.press(
    screen.getByRole("button", { name: "Ya tengo una cuenta" }),
  );
  expect(screen.queryByLabelText("Confirmar contraseña")).toBeNull();
});
test("guardia síncrona evita doble envío antes del render", async () => {
  let resolve;
  const action = jest.fn(
    () =>
      new Promise((r) => {
        resolve = r;
      }),
  );
  function Test() {
    const { run } = useAction();
    return (
      <Button
        title="Guardar"
        onPress={() => {
          run(action);
        }}
      />
    );
  }
  await render(<Test />);
  const button = screen.getByRole("button");
  await fireEvent.press(button);
  await fireEvent.press(button);
  expect(action).toHaveBeenCalledTimes(1);
  resolve();
  await waitFor(() => expect(action).toHaveBeenCalledTimes(1));
});
test("listado nativo permite abrir detalle y paginar con offset real", async () => {
  const onDetail = jest.fn();
  const client = {
    request: jest
      .fn()
      .mockResolvedValueOnce({
        reportes: [
          {
            id_reporte: 7,
            titulo: "Agua contaminada",
            direccion: "Calle 5",
            estado: "pendiente",
          },
        ],
        total: 2,
      })
      .mockResolvedValueOnce({
        reportes: [{ id_reporte: 8, titulo: "Residuos", estado: "pendiente" }],
        total: 2,
      }),
  };
  await render(<ReportsScreen client={client} onDetail={onDetail} />);
  await fireEvent.press(
    await screen.findByRole("button", { name: "Ver reporte 7" }),
  );
  expect(onDetail).toHaveBeenCalledWith(7);
  await fireEvent.press(screen.getByRole("button", { name: "Cargar más" }));
  await screen.findByText("Residuos");
  expect(client.request).toHaveBeenLastCalledWith(
    "/reportes?limit=20&offset=1",
  );
});
test("listado vacío y fallo recuperable de API", async () => {
  const client = {
    request: jest
      .fn()
      .mockRejectedValueOnce(new Error("Sin red"))
      .mockResolvedValueOnce({ reportes: [], total: 0 }),
  };
  await render(<ReportsScreen client={client} own />);
  expect(await screen.findByText("Sin red")).toBeTruthy();
  await fireEvent.press(screen.getByRole("button", { name: "Reintentar" }));
  expect(
    await screen.findByText("Aún no hay reportes para mostrar."),
  ).toBeTruthy();
  expect(client.request).toHaveBeenLastCalledWith(
    "/reportes/mis-reportes?limit=20&offset=0",
  );
});
test("ubicación denegada muestra mensaje y no inventa coordenadas", async () => {
  Location.requestForegroundPermissionsAsync.mockResolvedValue({
    granted: false,
  });
  await render(
    <CreateScreen
      client={{ request: jest.fn(async () => ({ categorias: [] })) }}
    />,
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Usar ubicación del teléfono" }),
  );
  expect(await screen.findByText(/Permiso de ubicación denegado/)).toBeTruthy();
  expect(Location.getCurrentPositionAsync).not.toHaveBeenCalled();
});
test("cámara denegada no captura ni envía evidencia", async () => {
  ImagePicker.requestCameraPermissionsAsync.mockResolvedValue({
    granted: false,
  });
  await render(
    <CreateScreen
      client={{ request: jest.fn(async () => ({ categorias: [] })) }}
    />,
  );
  await fireEvent.press(screen.getByRole("button", { name: "Tomar foto" }));
  expect(await screen.findByText(/Permiso de cámara denegado/)).toBeTruthy();
  expect(ImagePicker.launchCameraAsync).not.toHaveBeenCalled();
});

test("galería envía un File serializable por expo/fetch en el campo files", async () => {
  const uri = "file:///prueba.png";
  // El FormData de Node usado por Jest exige un File real, igual que el transporte Expo exige bytes/Blob.
  const file = new globalThis.File([new Uint8Array([1])], "prueba.png", {
    type: "image/png",
  });
  File.mockImplementationOnce(() => file);
  ImagePicker.launchImageLibraryAsync.mockResolvedValue({
    canceled: false,
    assets: [{ uri, mimeType: "image/png", fileSize: 1, fileName: file.name }],
  });
  const client = {
    request: jest.fn(async (path) =>
      path === "/categorias"
        ? { categorias: [{ codigo: "agua", nombre: "Agua" }] }
        : { reporte: { id_reporte: 8 } },
    ),
  };
  await render(<CreateScreen client={client} />);
  await screen.findByRole("button", { name: "Agua" });
  await fireEvent.changeText(
    screen.getByLabelText("Título"),
    "Prueba de imagen",
  );
  await fireEvent.changeText(
    screen.getByLabelText("Dirección"),
    "Laboratorio sintético",
  );
  await fireEvent.press(screen.getByRole("button", { name: "Agua" }));
  await fireEvent.press(screen.getByRole("button", { name: "Elegir imagen" }));
  await screen.findByLabelText("Evidencia 1");
  await fireEvent.press(screen.getByRole("button", { name: "Enviar reporte" }));
  await screen.findByText("Reporte enviado");
  expect(File).toHaveBeenCalledWith(uri);
  const body = client.request.mock.calls.find(
    ([path]) => path === "/reportes",
  )[1].body;
  expect(body.getAll("files")[0]).toBe(file);
});

test("detalle informa fallo de imagen y permite reintentar hasta cargar", async () => {
  const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
  try {
    await render(
      <DetailScreen
        id={4}
        client={{
          request: async () => ({
            reporte: {
              titulo: "Reporte sintético",
              tipo_contaminacion: "agua",
              estado: "pendiente",
            },
            evidencias: [
              {
                id_evidencia: 1,
                tipo_archivo: "imagen",
                nombre_original: "Imagen de prueba",
                url_archivo: "https://example.test/prueba.jpg",
              },
            ],
          }),
        }}
      />,
    );
    const image = await screen.findByLabelText("Imagen de prueba");
    await fireEvent(image, "error", {
      nativeEvent: { error: "Fallo de red simulado" },
    });
    expect(await screen.findByText(/No se pudo cargar la imagen/)).toBeTruthy();
    await fireEvent.press(
      screen.getByRole("button", { name: "Reintentar imagen" }),
    );
    expect(screen.queryByText(/No se pudo cargar la imagen/)).toBeNull();
    await fireEvent(screen.getByLabelText("Imagen de prueba"), "load");
    expect(
      screen.queryByRole("button", { name: "Reintentar imagen" }),
    ).toBeNull();
    // Los errores nativos pueden incluir URL y metadatos del usuario: solo se muestra el aviso neutro.
    expect(warn).not.toHaveBeenCalled();
    expect(screen.queryByText("Fallo de red simulado")).toBeNull();
  } finally {
    warn.mockRestore();
  }
});

test("una imagen que no responde deja de cargar y permite reintentar", async () => {
  jest.useFakeTimers();
  try {
    await render(
      <DetailScreen
        id={5}
        client={{
          request: async () => ({
            reporte: { titulo: "Reporte sintético", estado: "pendiente" },
            evidencias: [
              {
                id_evidencia: 2,
                tipo_archivo: "imagen",
                nombre_original: "Imagen sin respuesta",
                url_archivo: "https://example.test/lenta.png",
              },
            ],
          }),
        }}
      />,
    );
    expect(screen.getByLabelText("Imagen sin respuesta")).toBeTruthy();
    await act(async () => {
      jest.advanceTimersByTime(45000);
    });
    expect(screen.queryByLabelText("Imagen sin respuesta")).toBeNull();
    expect(screen.getByText(/No se pudo cargar la imagen/)).toBeTruthy();
    await fireEvent.press(
      screen.getByRole("button", { name: "Reintentar imagen" }),
    );
    expect(screen.getByLabelText("Imagen sin respuesta")).toBeTruthy();
    await fireEvent(screen.getByLabelText("Imagen sin respuesta"), "load");
    await act(async () => {
      jest.advanceTimersByTime(45000);
    });
    expect(screen.queryByText(/No se pudo cargar la imagen/)).toBeNull();
    await screen.unmount();
  } finally {
    jest.useRealTimers();
  }
});

test("alta válida envía multipart y muestra confirmación del servidor", async () => {
  const client = {
    request: jest
      .fn()
      .mockResolvedValueOnce({
        categorias: [{ codigo: "agua", nombre: "Agua" }],
      })
      .mockResolvedValueOnce({ reporte: { id_reporte: 7 } }),
  };
  const onCreated = jest.fn();
  await render(<CreateScreen client={client} onCreated={onCreated} />);
  await screen.findByRole("button", { name: "Agua" });
  await fireEvent.changeText(
    screen.getByLabelText("Título"),
    "Río contaminado",
  );
  await fireEvent.changeText(screen.getByLabelText("Dirección"), "Calle 10");
  await fireEvent.press(screen.getByRole("button", { name: "Agua" }));
  await fireEvent.press(screen.getByRole("button", { name: "Enviar reporte" }));
  expect(await screen.findByText("Reporte enviado")).toBeTruthy();
  expect(client.request).toHaveBeenLastCalledWith(
    "/reportes",
    expect.objectContaining({
      method: "POST",
      multipart: true,
      timeoutMs: 60000,
    }),
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Consultar mis reportes" }),
  );
  expect(onCreated).toHaveBeenCalledTimes(1);
});

test("cancelar cámara conserva el texto y muestra un estado explícito", async () => {
  ImagePicker.requestCameraPermissionsAsync.mockResolvedValue({
    granted: true,
  });
  ImagePicker.launchCameraAsync.mockResolvedValue({
    canceled: true,
    assets: null,
  });
  await render(
    <CreateScreen client={{ request: async () => ({ categorias: [] }) }} />,
  );
  await fireEvent.changeText(
    screen.getByLabelText("Título"),
    "Borrador conservado",
  );
  await fireEvent.press(screen.getByRole("button", { name: "Tomar foto" }));
  expect(await screen.findByText(/Captura cancelada/)).toBeTruthy();
  expect(screen.getByLabelText("Título")).toHaveProp(
    "value",
    "Borrador conservado",
  );
});
test("recupera borrador e imagen pendiente tras recrear la actividad Android", async () => {
  const asset = {
    uri: "file:///recuperada.png",
    mimeType: "image/png",
    fileSize: 100,
  };
  ImagePicker.getPendingResultAsync.mockResolvedValueOnce({
    canceled: false,
    assets: [asset],
  });
  const drafts = {
    readCapture: async () => ({
      scope: "servidor|19",
      kind: "report",
      id: "propia",
      expiresAt: Date.now() + 600000,
    }),
    finishCapture: jest.fn(async () => {}),
    read: jest.fn(async () => ({ form: { titulo: "Anterior" }, files: [] })),
    save: jest.fn(async () => {}),
    clear: jest.fn(),
  };
  await render(
    <CreateScreen
      drafts={drafts}
      client={{
        draftScope: () => "servidor|19",
        request: async () => ({ categorias: [] }),
      }}
    />,
  );
  expect(await screen.findByLabelText("Evidencia 1")).toBeTruthy();
  expect(screen.getByLabelText("Título")).toHaveProp("value", "Anterior");
  expect(drafts.save).toHaveBeenCalledWith(
    "servidor|19",
    expect.objectContaining({ titulo: "Anterior" }),
    expect.arrayContaining([expect.objectContaining({ sourceUri: asset.uri })]),
  );
});
test("resultado de captura sin assets informa error y conserva el formulario", async () => {
  ImagePicker.requestCameraPermissionsAsync.mockResolvedValue({
    granted: true,
  });
  ImagePicker.launchCameraAsync.mockResolvedValue({
    canceled: false,
    assets: [],
  });
  await render(
    <CreateScreen client={{ request: async () => ({ categorias: [] }) }} />,
  );
  await fireEvent.changeText(screen.getByLabelText("Título"), "No perder");
  await fireEvent.press(screen.getByRole("button", { name: "Tomar foto" }));
  expect(await screen.findByText(/no devolvió una imagen/)).toBeTruthy();
  expect(screen.getByLabelText("Título")).toHaveProp("value", "No perder");
});

test("respuesta perdida conserva clave de operación al reenviar y no repite automáticamente", async () => {
  const drafts = {
    read: async () => null,
    save: jest.fn(async () => {}),
    clear: jest.fn(async () => {}),
  };
  let posts = 0;
  const client = {
    draftScope: () => "https://example.test|42",
    request: jest.fn(async (path) => {
      if (path === "/categorias")
        return { categorias: [{ codigo: "agua", nombre: "Agua" }] };
      posts++;
      if (posts === 1) throw Error("Conexión interrumpida.");
      return { reporte: { id_reporte: 42 } };
    }),
  };
  await render(<CreateScreen client={client} drafts={drafts} />);
  await screen.findByRole("button", { name: "Agua" });
  await fireEvent.changeText(
    screen.getByLabelText("Título"),
    "Reporte sintético",
  );
  await fireEvent.changeText(
    screen.getByLabelText("Dirección"),
    "Lugar de prueba",
  );
  await fireEvent.press(screen.getByRole("button", { name: "Agua" }));
  await fireEvent.press(screen.getByRole("button", { name: "Enviar reporte" }));
  await screen.findByText(/Conservamos el identificador/);
  expect(posts).toBe(1);
  await fireEvent.press(screen.getByRole("button", { name: "Enviar reporte" }));
  await screen.findByText("Reporte enviado");
  const requests = client.request.mock.calls.filter(
    ([path]) => path === "/reportes",
  );
  expect(requests).toHaveLength(2);
  expect(requests[0][1].headers["Idempotency-Key"]).toMatch(/^[a-f0-9-]{36}$/);
  expect(requests[0][1].headers).toEqual(requests[1][1].headers);
  expect(drafts.save).toHaveBeenCalledWith(
    "https://example.test|42",
    expect.objectContaining({
      operationKey: requests[0][1].headers["Idempotency-Key"],
    }),
    [],
  );
});

test("captura pendiente de otra cuenta no se adjunta al borrador actual", async () => {
  ImagePicker.getPendingResultAsync.mockResolvedValueOnce({
    canceled: false,
    assets: [
      {
        uri: "file:///privada-anterior.png",
        mimeType: "image/png",
        fileSize: 100,
      },
    ],
  });
  const drafts = {
    read: async () => null,
    readCapture: async () => ({
      scope: "servidor|A",
      kind: "report",
      id: "anterior",
      expiresAt: Date.now() + 600000,
    }),
    finishCapture: jest.fn(async () => {}),
    save: jest.fn(async () => {}),
    clear: jest.fn(),
  };
  await render(
    <CreateScreen
      drafts={drafts}
      client={{
        draftScope: () => "servidor|B",
        request: async () => ({ categorias: [] }),
      }}
    />,
  );
  expect(
    await screen.findByText(
      "Se descartó una captura que no pertenece a este borrador.",
    ),
  ).toBeTruthy();
  expect(screen.queryByLabelText("Evidencia 1")).toBeNull();
  expect(drafts.save).not.toHaveBeenCalledWith(
    "servidor|B",
    expect.anything(),
    expect.arrayContaining([
      expect.objectContaining({ uri: "file:///privada-anterior.png" }),
    ]),
  );
});

test.each([
  null,
  {
    scope: "servidor|B",
    kind: "avatar",
    id: "avatar",
    expiresAt: Date.now() + 600000,
  },
])("no recupera una selección sin vínculo de reporte: %p", async (marker) => {
  ImagePicker.getPendingResultAsync.mockResolvedValueOnce({
    canceled: false,
    assets: [
      {
        uri: "file:///seleccion-no-asociada.png",
        mimeType: "image/png",
        fileSize: 100,
      },
    ],
  });
  const drafts = {
    read: async () => null,
    readCapture: async () => marker,
    finishCapture: jest.fn(async () => {}),
    save: jest.fn(async () => {}),
    clear: jest.fn(),
  };
  await render(
    <CreateScreen
      drafts={drafts}
      client={{
        draftScope: () => "servidor|B",
        request: async () => ({ categorias: [] }),
      }}
    />,
  );
  await screen.findByText(
    "Se descartó una captura que no pertenece a este borrador.",
  );
  expect(screen.queryByLabelText("Evidencia 1")).toBeNull();
});
