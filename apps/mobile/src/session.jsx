import React, {
  useCallback,
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { AppState, Text, Linking } from "react-native";
import NetInfo from "@react-native-community/netinfo";
import { useFonts } from "expo-font";
import { createClient } from "./api";
import { secureSession, serverPreference } from "./storage";
import { Button, Loading, Notice, Page, styles } from "./ui";
import { createFederatedAccess } from './federation';
import {createNativePush} from './nativePush';
import {router} from 'expo-router';
const Context = createContext(null);
export const useSession = () => useContext(Context);
export function SessionProvider({ children }) {
  const [fonts, fontError] = useFonts({
    Inter: require("@expo-google-fonts/inter/400Regular/Inter_400Regular.ttf"),
    InterBold: require("@expo-google-fonts/inter/700Bold/Inter_700Bold.ttf"),
  });
  const [user, setUser] = useState(null);
  const [booting, setBooting] = useState(true);
  const [bootError, setBootError] = useState("");
  const [notice, setNotice] = useState("");
  const [offline, setOffline] = useState(false);
  const [federatedStatus, setFederatedStatus] = useState(null);
  const client = useMemo(
    () =>
      createClient({
        baseUrl: process.env.EXPO_PUBLIC_API_URL || "",
        allowHttp: process.env.EXPO_PUBLIC_ALLOW_HTTP === "true",
        storage: secureSession,
        onExpired: () => {
          setUser(null);
          setNotice("Sesión cerrada. Inicia sesión para continuar.");
        },
      }),
    [],
  );
  const push=useMemo(()=>createNativePush({client,onNotice:setNotice,onOpen:()=>router.navigate('/notificaciones')}),[client]);
  useEffect(()=>push.listen(),[push]);
  useEffect(()=>{(user?push.sync(user):push.forget()).catch(()=>setNotice('No se pudo recuperar la configuración de notificaciones.'));},[push,user]);
  const recover = useCallback(
    () =>
      serverPreference
        .get()
        .then((saved) => {
          // Una preferencia corrupta no bloquea el arranque: se conserva la URL de compilación.
          try {
            if (saved) client.useServer(saved);
          } catch {
            /* URL guardada no válida */
          }
        })
        .catch(() => {})
        .then(() => client.restore())
        .then(next => { if (!next || client.isCurrentUser(next)) setUser(next); })
        .catch((e) => setBootError(e.message))
        .finally(() => setBooting(false)),
    [client],
  );
  const federation = useMemo(() => createFederatedAccess({
    client, onStatus: setFederatedStatus,
    onUser: next => { if (client.isCurrentUser(next)) { setUser(next); setNotice(''); } },
  }), [client]);
  useEffect(() => {
    if (booting) return;
    let mounted = true;
    const receive = url => { if (mounted && url) federation.receive(url).catch(e => { if (mounted) setNotice(e.message); }); };
    federation.resume().then(() => Linking.getInitialURL()).then(receive).catch(e => { if (mounted) setNotice(e.message); });
    const listener = Linking.addEventListener('url', event => receive(event.url));
    return () => { mounted = false; listener.remove(); };
  }, [booting, federation]);
  const restore = () => {
    setBooting(true);
    setBootError("");
    return recover();
  };
  useEffect(() => {
    recover();
    return NetInfo.addEventListener((state) =>
      setOffline(
        state.isConnected === false || state.isInternetReachable === false,
      ),
    );
  }, [recover]);
  const authenticated = Boolean(user);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active" && authenticated)
        client
          .profile()
          .then(next => { if (client.isCurrentUser(next)) setUser(next); })
          .catch((e) => setNotice(e.message));
    });
    return () => sub.remove();
  }, [client, authenticated]);
  const onUser = (next) => {
    if (next && !client.isCurrentUser(next)) return;
    setUser(next);
    setNotice("");
  };
  if ((!fonts && !fontError) || booting)
    return (
      <Page>
        <Loading />
        <Text style={styles.text}>Preparando GreenAlert…</Text>
      </Page>
    );
  if (bootError)
    return (
      <Page>
        <Text style={styles.title}>No se pudo recuperar la sesión</Text>
        <Notice error text={bootError} />
        <Button title="Reintentar conexión" onPress={restore} />
        <Button
          secondary
          title="Ir al inicio de sesión"
          onPress={() => client.logout().then(() => {
            setBootError(""); setUser(null);
          }).catch(e => setBootError(e.message))}
        />
      </Page>
    );
  return (
    <Context.Provider value={{ client, user, onUser, federation, federatedStatus, push }}>
      <Notice
        error={offline}
        text={
          offline
            ? "Sin conexión. Los cambios requieren acceso al servidor."
            : notice
        }
      />
      {children}
    </Context.Provider>
  );
}
