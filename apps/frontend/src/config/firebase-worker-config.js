const fields = {
  apiKey: 'VITE_FIREBASE_API_KEY',
  authDomain: 'VITE_FIREBASE_AUTH_DOMAIN',
  projectId: 'VITE_FIREBASE_PROJECT_ID',
  storageBucket: 'VITE_FIREBASE_STORAGE_BUCKET',
  messagingSenderId: 'VITE_FIREBASE_MESSAGING_SENDER_ID',
  appId: 'VITE_FIREBASE_APP_ID',
};

// Lista explícita: ninguna credencial privada del servidor llega al service worker.
export function firebaseWorkerScript(env, sdkVersion) {
  const config = Object.fromEntries(Object.entries(fields).map(([key, variable]) => [key, env[variable] || '']));
  const configured = ['apiKey', 'projectId', 'messagingSenderId', 'appId'].every(key => Boolean(config[key]));
  return `self.GREENALERT_FIREBASE = ${JSON.stringify({ config: configured ? config : null, sdkVersion })};\n`;
}
