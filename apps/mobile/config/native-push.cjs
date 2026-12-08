const fs = require("node:fs");
function validateAndroidFirebase(value) {
  const text = JSON.stringify(value);
  if (
    /private_key|client_secret|refresh_token|BEGIN [A-Z ]*PRIVATE KEY/i.test(
      text,
    ) ||
    value?.type
  )
    throw Error(
      "Se requiere configuración pública Android; no se admiten credenciales administrativas.",
    );
  if (
    value?.project_info?.project_id !== "greenalert-448a1" ||
    !value?.client?.some(
      (c) =>
        c.client_info?.android_client_info?.package_name ===
        "co.greenalert.mobile",
    )
  )
    throw Error(
      "google-services.json debe corresponder al proyecto Firebase vigente y al paquete co.greenalert.mobile.",
    );
  return true;
}
function configured(filename) {
  if (!fs.existsSync(filename)) return false;
  let data;
  try {
    data = JSON.parse(fs.readFileSync(filename, "utf8"));
  } catch {
    throw Error("Configuración pública Firebase Android no válida.");
  }
  return validateAndroidFirebase(data);
}
module.exports = { validateAndroidFirebase, configured };
