import React, {
  useEffect,
  useState,
  useRef,
  useCallback,
  useLayoutEffect,
} from "react";
import { Alert, AppState, Image, Text, View } from "react-native";
import * as Crypto from "expo-crypto";
import * as Location from "expo-location";
import * as ImagePicker from "expo-image-picker";
import { File } from "expo-file-system";
import {
  Button,
  Choices,
  Field,
  Loading,
  Notice,
  Page,
  styles,
  useAction,
} from "./ui";
import { reportPayload, validateReport } from "./domain";
import { reportDrafts } from "./drafts";
import {
  pickerAssets,
  retainImage,
  removeRetainedImage,
  retainedImageExists,
  pruneRetainedImages,
} from "./media";
const empty = () => ({
  titulo: "",
  descripcion: "",
  direccion: "",
  municipio: "",
  departamento: "",
  tipo_contaminacion: "",
  nivel_severidad: "medio",
  location: null,
  operationKey: null,
});
export function CreateScreen({ client, onCreated, drafts = reportDrafts }) {
  const [form, setForm] = useState(empty);
  const [files, setFiles] = useState([]);
  const [categories, setCategories] = useState(null);
  const [categoryError, setCategoryError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const action = useAction();
  const [success, setSuccess] = useState(false);
  const [notice, setNotice] = useState("");
  const scope = client.draftScope?.() || null;
  const [draftReady, setDraftReady] = useState(!scope);
  const snapshot = useRef({ form, files });
  useLayoutEffect(() => {
    snapshot.current = { form, files };
  }, [form, files]);
  const alive = useRef(true),
    appendQueue = useRef(Promise.resolve());
  const acceptResult = useCallback(
    (result) => {
      appendQueue.current = appendQueue.current
        .catch(() => {})
        .then(async () => {
          if (!alive.current) return;
          if (result?.canceled) {
            if (alive.current)
              setNotice(
                "Captura cancelada. El formulario y las imágenes anteriores se conservan.",
              );
            return;
          }
          for (const asset of pickerAssets(result)) {
            if (snapshot.current.files.some((f) => f.sourceUri === asset.uri))
              continue;
            if (snapshot.current.files.length >= 10)
              throw new Error("Máximo 10 imágenes.");
            const image = await retainImage(asset);
            if (!alive.current) {
              removeRetainedImage(image);
              return;
            }
            const next = [...snapshot.current.files, image];
            try {
              await drafts.save(scope, snapshot.current.form, next);
            } catch {
              removeRetainedImage(image);
              throw new Error(
                "No se pudo conservar la imagen de forma segura. Reintenta la selección.",
              );
            }
            if (!alive.current) return;
            snapshot.current.files = next;
            setFiles(next);
            setNotice("Imagen adjunta y conservada en el borrador.");
          }
        });
      return appendQueue.current;
    },
    [drafts, scope],
  );
  useEffect(() => {
    alive.current = true;
    let mounted = true;
    const recover = async () => {
      if (!scope) return;
      try {
        const saved = await drafts.read(scope);
        if (!mounted || !saved) return;
        const available = saved.files.filter(retainedImageExists);
        setForm({ ...empty(), ...saved.form });
        setFiles(available);
        snapshot.current = {
          form: { ...empty(), ...saved.form },
          files: available,
        };
        setNotice(
          available.length === saved.files.length
            ? "Borrador recuperado."
            : "Borrador recuperado. Algunas imágenes ya no están disponibles; vuelve a adjuntarlas.",
        );
      } catch {
        if (mounted)
          setNotice(
            "No se pudo recuperar el borrador. Comprueba el almacenamiento seguro.",
          );
      }
    };
    const ready = recover();
    let recoveringPicker = null;
    const pending = async () => {
      if (!scope) return;
      if (recoveringPicker) return recoveringPicker;
      const task = (async () => {
        try {
          await ready;
          const capture = await drafts.readCapture?.();
          const result = await ImagePicker.getPendingResultAsync?.();
          if (result && mounted) {
            if (capture?.scope === scope && capture.kind === "report")
              await acceptResult(result);
            else
              setNotice(
                "Se descartó una captura que no pertenece a este borrador.",
              );
            await drafts.finishCapture?.(capture);
          }
        } catch (e) {
          if (mounted) action.setError(e.message);
        }
      })();
      recoveringPicker = task;
      try {
        await task;
      } finally {
        if (recoveringPicker === task) recoveringPicker = null;
      }
    };
    ready.then(async () => {
      if (mounted) {
        pruneRetainedImages();
        await pending();
        if (mounted) setDraftReady(true);
      }
    });
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active") void pending();
    });
    return () => {
      mounted = false;
      alive.current = false;
      listener.remove();
    };
    // setError es un setter estable; los puertos de borrador y la identidad delimitan la recuperación.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope, drafts, acceptResult]);
  useEffect(() => {
    if (!scope || !draftReady || success || action.busy) return;
    const timer = setTimeout(
      () =>
        drafts.save(scope, form, files).catch(() => {
          if (alive.current)
            setNotice(
              "No se pudo guardar el borrador. Conserva esta pantalla y reintenta antes de salir.",
            );
        }),
      250,
    );
    return () => clearTimeout(timer);
  }, [scope, drafts, form, files, draftReady, success, action.busy]);
  const set = (key) => (value) => setForm((old) => ({ ...old, [key]: value }));
  useEffect(() => {
    let alive = true;
    client
      .request("/categorias")
      .then((d) => {
        if (alive) setCategories(d.categorias);
      })
      .catch((e) => {
        if (alive) setCategoryError(e.message);
      });
    return () => {
      alive = false;
    };
  }, [attempt, client]);
  async function locate() {
    const permission = await Location.requestForegroundPermissionsAsync();
    if (!permission.granted)
      throw new Error(
        "Permiso de ubicación denegado. Puedes enviar el reporte con su dirección.",
      );
    if (!(await Location.hasServicesEnabledAsync()))
      throw new Error("Activa la ubicación del teléfono.");
    let timer;
    try {
      const result = await Promise.race([
        Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        }),
        new Promise((_, reject) => {
          timer = setTimeout(
            () =>
              reject(
                new Error("No se obtuvo ubicación. Reintenta al aire libre."),
              ),
            20000,
          );
        }),
      ]);
      set("location")(result.coords);
    } finally {
      clearTimeout(timer);
    }
  }
  async function pick(camera) {
    if (files.length >= 10) throw new Error("Máximo 10 imágenes.");
    if (camera && !(await ImagePicker.requestCameraPermissionsAsync()).granted)
      throw new Error(
        "Permiso de cámara denegado. Puedes elegir una foto de la galería.",
      );
    const options = {
      mediaTypes: ["images"],
      quality: 0.8,
      allowsEditing: false,
      exif: false,
    };
    // El selector del sistema concede acceso solo al archivo elegido; no pide acceso global a la galería.
    await drafts.save(scope, snapshot.current.form, snapshot.current.files);
    const capture = scope ? await drafts.beginCapture(scope, "report") : null;
    try {
      const result = camera
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);
      if (
        alive.current &&
        (!client.draftScope || client.draftScope() === scope)
      )
        await acceptResult(result);
    } finally {
      await drafts.finishCapture?.(capture);
    }
  }
  if (!draftReady)
    return (
      <Page>
        <Loading />
        <Text style={styles.text}>Recuperando borrador…</Text>
      </Page>
    );
  if (success)
    return (
      <Page>
        <Text style={styles.title}>Reporte enviado</Text>
        <Notice text="El servidor confirmó la creación del reporte." />
        <Button title="Consultar mis reportes" onPress={onCreated} />
        <Button
          secondary
          title="Crear otro reporte"
          onPress={() => {
            setSuccess(false);
            setForm(empty());
            setFiles([]);
          }}
        />
      </Page>
    );
  return (
    <Page>
      <Text style={styles.title}>Cuida tu entorno</Text>
      <Text style={styles.muted}>
        Describe el problema ambiental. Ubicación y fotos son opcionales.
      </Text>
      <Notice text={notice} />
      <Field
        label="Título"
        value={form.titulo}
        onChangeText={set("titulo")}
        editable={!action.busy}
        maxLength={200}
        error={
          form.titulo && form.titulo.trim().length < 5
            ? "Mínimo 5 caracteres."
            : ""
        }
      />
      <Field
        label="Descripción"
        value={form.descripcion}
        onChangeText={set("descripcion")}
        editable={!action.busy}
        multiline
      />
      <Field
        label="Dirección"
        value={form.direccion}
        onChangeText={set("direccion")}
        editable={!action.busy}
      />
      <Field
        label="Municipio (opcional)"
        value={form.municipio}
        onChangeText={set("municipio")}
        editable={!action.busy}
      />
      <Field
        label="Departamento (opcional)"
        value={form.departamento}
        onChangeText={set("departamento")}
        editable={!action.busy}
      />
      <Text style={styles.heading}>Categoría</Text>
      {!categories && !categoryError && <Loading />}
      <Notice error text={categoryError} />
      {categoryError && (
        <Button
          title="Reintentar categorías"
          disabled={action.busy}
          onPress={() => {
            setCategories(null);
            setCategoryError("");
            setAttempt((a) => a + 1);
          }}
        />
      )}
      {categories?.length === 0 && (
        <Notice text="No hay categorías disponibles. Intenta más tarde." />
      )}
      <Choices
        values={(categories || []).map((c) => ({
          label: c.nombre,
          value: c.codigo,
        }))}
        value={form.tipo_contaminacion}
        onChange={set("tipo_contaminacion")}
        disabled={action.busy}
      />
      <Text style={styles.heading}>Severidad</Text>
      <Choices
        values={["bajo", "medio", "alto", "critico"].map((v) => ({
          label: v,
          value: v,
        }))}
        value={form.nivel_severidad}
        onChange={set("nivel_severidad")}
        disabled={action.busy}
      />
      <Button
        title="Usar ubicación del teléfono"
        secondary
        disabled={action.busy}
        onPress={() => action.run(locate)}
      />
      {form.location && (
        <>
          <Text style={styles.muted}>
            Latitud {form.location.latitude.toFixed(5)}, longitud{" "}
            {form.location.longitude.toFixed(5)}
          </Text>
          <Button
            title="Quitar ubicación"
            secondary
            disabled={action.busy}
            onPress={() => set("location")(null)}
          />
        </>
      )}
      <Text style={styles.heading}>Evidencias · {files.length}/10</Text>
      <Text style={styles.muted}>
        Imágenes JPEG, PNG o WebP, máximo 10 MB cada una.
      </Text>
      <Button
        title="Tomar foto"
        secondary
        disabled={action.busy}
        onPress={() => action.run(() => pick(true))}
      />
      <Button
        title="Elegir imagen"
        secondary
        disabled={action.busy}
        onPress={() => action.run(() => pick(false))}
      />
      {files.map((f, i) => (
        <View key={`${f.uri}-${i}`} style={styles.card}>
          <Image
            source={{ uri: f.uri }}
            accessibilityLabel={`Evidencia ${i + 1}`}
            style={{ height: 150, width: "100%", resizeMode: "contain" }}
          />
          <Button
            title={`Quitar imagen ${i + 1}`}
            secondary
            disabled={action.busy}
            onPress={() =>
              action.run(async () => {
                const next = files.filter((_, index) => index !== i);
                await drafts.save(scope, form, next);
                setFiles(next);
                removeRetainedImage(f);
              })
            }
          />
        </View>
      ))}
      <Notice error text={action.error} />
      {action.busy && <Loading />}
      <Button
        title="Enviar reporte"
        disabled={action.busy || !categories?.length}
        onPress={() =>
          action.run(async () => {
            const error = validateReport(form, files);
            if (error) throw new Error(error);
            if (!categories.some((c) => c.codigo === form.tipo_contaminacion))
              throw new Error("Selecciona una categoría disponible.");
            const pending = {
              ...form,
              operationKey: form.operationKey || Crypto.randomUUID(),
            };
            if (
              typeof pending.operationKey !== "string" ||
              !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(
                pending.operationKey,
              )
            )
              throw Error(
                "No se pudo preparar un identificador seguro. Reinicia GreenAlert antes de enviar.",
              );
            await drafts.save(scope, pending, files);
            setForm(pending);
            try {
              await client.request("/reportes", {
                method: "POST",
                headers: { "Idempotency-Key": pending.operationKey },
                // Expo 58 serializa File/Blob; el descriptor URI heredado no es un archivo para expo/fetch.
                body: reportPayload(
                  form,
                  files,
                  undefined,
                  (file) => new File(file.uri),
                ),
                multipart: true,
                timeoutMs: 60000,
              });
            } catch (e) {
              if (!e.status)
                throw new Error(
                  `${e.message} Conservamos el identificador del envío. Revisa Mis reportes; reenviar los mismos datos no crea otro reporte.`,
                );
              if (e.status === 400)
                setForm((old) => ({ ...old, operationKey: null }));
              throw e;
            }
            setSuccess(true);
            await drafts
              .clear(scope)
              .then(() => files.forEach(removeRetainedImage))
              .catch(() => {
                setNotice(
                  "El reporte se envió, pero no se pudo eliminar el borrador local. No vuelvas a enviarlo.",
                );
              });
          })
        }
      />
      <Button
        secondary
        title="Descartar borrador"
        disabled={action.busy}
        onPress={() =>
          Alert.alert(
            "Descartar borrador",
            "Si hubo un envío sin confirmar, revisa primero Mis reportes. Descartar no elimina ningún reporte del servidor.",
            [
              { text: "Conservar", style: "cancel" },
              {
                text: "Descartar",
                style: "destructive",
                onPress: () =>
                  action.run(async () => {
                    await drafts.clear(scope);
                    files.forEach(removeRetainedImage);
                    setForm(empty());
                    setFiles([]);
                    setNotice("Borrador descartado.");
                  }),
              },
            ],
          )
        }
      />
    </Page>
  );
}
