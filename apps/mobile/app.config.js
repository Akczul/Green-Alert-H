const localHttp = process.env.EXPO_PUBLIC_ALLOW_HTTP === "true";
const localTlsTrust=process.env.GREENALERT_LOCAL_TLS_TRUST==='true';
const nativePushConfigured = require('./config/native-push.cjs').configured(require('node:path').join(__dirname,'google-services.json'));
module.exports = {
  expo: {
    scheme: ["greenalert", "co.greenalert.mobile"],
    name: "GreenAlert",
    slug: "greenalert-mobile",
    version: "1.0.0",
    orientation: "default",
    userInterfaceStyle: "dark",
    extra: {nativePushConfigured,localTlsTrust},
    icon: "./assets/logo.png",
    android: {
      package: "co.greenalert.mobile",
      versionCode: 1,
      allowBackup: false,
      ...(nativePushConfigured ? {googleServicesFile:'./google-services.json'} : {}),
      adaptiveIcon: {
        foregroundImage: "./assets/logo.png",
        backgroundColor: "#030712",
      },
      blockedPermissions: [
        "android.permission.RECORD_AUDIO",
        "android.permission.READ_MEDIA_IMAGES",
        "android.permission.READ_MEDIA_VIDEO",
        "android.permission.ACCESS_BACKGROUND_LOCATION",
        "android.permission.READ_EXTERNAL_STORAGE",
        "android.permission.WRITE_EXTERNAL_STORAGE",
        "android.permission.SYSTEM_ALERT_WINDOW",
      ],
    },
    plugins: [
      "./plugins/withAndroidNetworkTimeouts",
      ['./plugins/withLocalTls',{enabled:localTlsTrust,allowHttp:localHttp,apiUrl:process.env.EXPO_PUBLIC_API_URL}],
      "expo-asset",
      "expo-router",
      ["expo-secure-store", { configureAndroidBackup: true }],
      [
        "expo-location",
        {
          locationWhenInUsePermission:
            "GreenAlert usa tu ubicación solo cuando eliges adjuntarla a un reporte.",
        },
      ],
      [
        "expo-image-picker",
        {
          photosPermission: "Elige una evidencia del problema ambiental.",
          cameraPermission: "Toma una foto como evidencia de tu reporte.",
          microphonePermission: false,
        },
      ],
      "expo-font",
      ['expo-notifications',{defaultChannel:'reportes'}],
      [
        "expo-build-properties",
        { android: { usesCleartextTraffic: localHttp } },
      ],
    ],
  },
};
