import { Directory, File, Paths } from "expo-file-system";

const limit = 10 * 1024 * 1024;
export function imageKind(bytes) {
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255)
    return { mime: "image/jpeg", extension: "jpg" };
  if ([137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => bytes[i] === v))
    return { mime: "image/png", extension: "png" };
  if (
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
  )
    return { mime: "image/webp", extension: "webp" };
  return null;
}
export function pickerAssets(result) {
  if (result?.canceled === true) return [];
  if (result?.code)
    throw new Error(
      "Android no pudo recuperar la imagen. Abre la cámara o galería e inténtalo otra vez.",
    );
  if (!Array.isArray(result?.assets) || !result.assets.length)
    throw new Error(
      "La captura no devolvió una imagen. Confirma la foto en la cámara o elige otra imagen.",
    );
  return result.assets;
}
// Se comprueba el archivo real, no únicamente la extensión o los metadatos del selector.
export async function inspectImage(
  asset,
  fileFactory = (uri) => new File(uri),
) {
  if (
    !asset ||
    typeof asset.uri !== "string" ||
    !/^(file|content):\/\//.test(asset.uri)
  )
    throw new Error(
      "La imagen no tiene un archivo local válido. Vuelve a seleccionarla.",
    );
  const file = fileFactory(asset.uri);
  if (file.exists === false)
    throw new Error(
      "La imagen temporal ya no está disponible. Vuelve a seleccionarla.",
    );
  const size = file.size;
  if (!Number.isFinite(size) || size <= 0 || size > limit)
    throw new Error("Cada imagen debe pesar entre 1 byte y 10 MB.");
  const handle = file.open("r");
  let bytes;
  try {
    bytes = await handle.readBytes(16);
  } finally {
    handle.close();
  }
  const kind = imageKind(bytes);
  const declared =
    asset.mimeType === "image/jpg" ? "image/jpeg" : asset.mimeType;
  if (!kind || (declared && declared !== kind.mime))
    throw new Error(
      "El contenido debe ser una imagen JPEG, PNG o WebP válida y coincidir con su tipo.",
    );
  return {
    uri: asset.uri,
    sourceUri: asset.sourceUri || asset.uri,
    fileSize: size,
    mimeType: kind.mime,
    fileName: `evidencia.${kind.extension}`,
  };
}
let serial = 0;
const folder = () => new Directory(Paths.document, "greenalert-evidencias");
export async function retainImage(asset) {
  const image = await inspectImage(asset);
  const dir = folder();
  dir.create({ intermediates: true, idempotent: true });
  const target = new File(
    dir,
    `${Date.now()}-${++serial}.${image.fileName.split(".").at(-1)}`,
  );
  new File(image.uri).copy(target);
  return { ...image, uri: target.uri };
}
export function removeRetainedImage(image) {
  const dir = folder();
  if (
    typeof image?.uri === "string" &&
    image.uri.startsWith(dir.uri.replace(/\/+$/, "") + "/") &&
    /\/\d+-\d+\.(jpg|png|webp)$/.test(image.uri)
  ) {
    const file = new File(image.uri);
    if (file.exists) file.delete();
  }
}
export function retainedImageExists(image) {
  try {
    return new File(image.uri).exists === true;
  } catch {
    return false;
  }
}
export function pruneRetainedImages(now = Date.now()) {
  try {
    const dir = folder();
    if (!dir.exists) return;
    for (const item of dir.list()) {
      const match = item.uri.match(/\/(\d+)-\d+\.(jpg|png|webp)$/);
      if (match && Number(match[1]) < now - 24 * 60 * 60 * 1000)
        removeRetainedImage({ uri: item.uri });
    }
  } catch {
    /* Limpieza acotada; un fallo no elimina el borrador ni bloquea la captura. */
  }
}
