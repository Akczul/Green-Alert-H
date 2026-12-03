import { SDK_VERSION } from 'firebase/app';
import { firebaseWorkerScript } from '../src/config/firebase-worker-config.js';

export function firebaseWorkerPlugin(env) {
  const source = firebaseWorkerScript(env, SDK_VERSION);
  return {
    name: 'greenalert-firebase-worker-config',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if (request.url?.split('?')[0] !== '/firebase-config.js') return next();
        response.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        response.setHeader('Cache-Control', 'no-store');
        response.end(source);
      });
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'firebase-config.js', source });
    },
  };
}
