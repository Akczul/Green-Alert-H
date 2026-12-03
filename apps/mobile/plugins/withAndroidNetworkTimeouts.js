const { withMainApplication } = require("expo/config-plugins");
const { mergeContents } = require("@expo/config-plugins/build/utils/generateCode");

// React Native deja estos plazos en cero. Una ruta IPv6 sin respuesta puede
// bloquear las imágenes indefinidamente antes de intentar la siguiente IP.
module.exports = function withAndroidNetworkTimeouts(config) {
  return withMainApplication(config, (result) => {
    if (result.modResults.language !== "kt") {
      throw new Error("La configuración de red de GreenAlert requiere MainApplication.kt.");
    }
    result.modResults.contents = mergeContents({
      src: result.modResults.contents,
      tag: "greenalert-network-timeouts",
      anchor: /^\s*super\.onCreate\(\)\s*$/m,
      offset: 1,
      comment: "//",
      newSrc: `    com.facebook.react.modules.network.OkHttpClientProvider.setOkHttpClientFactory {
      com.facebook.react.modules.network.OkHttpClientProvider.createClientBuilder()
        .connectTimeout(5, java.util.concurrent.TimeUnit.SECONDS)
        .readTimeout(30, java.util.concurrent.TimeUnit.SECONDS)
        .writeTimeout(60, java.util.concurrent.TimeUnit.SECONDS)
        .callTimeout(75, java.util.concurrent.TimeUnit.SECONDS)
        .build()
    }`,
    }).contents;
    return result;
  });
};
