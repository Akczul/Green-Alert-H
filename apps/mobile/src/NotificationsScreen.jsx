import React, { useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { Button, Loading, Notice, Page, styles, useAction } from "./ui";
export function NotificationsScreen({ client, onReport, onReports }) {
  const [items, setItems] = useState([]),
    [total, setTotal] = useState(0),
    [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  const action = useAction(),
    alive = useRef(true),
    lock = useRef(false);
  const load = async (append = false) => {
    if (lock.current) return;
    lock.current = true;
    await Promise.resolve();
    if (!alive.current) {
      lock.current = false;
      return;
    }
    setLoading(true);
    setError("");
    try {
      const data = await client.request(
        `/notificaciones?limit=20&offset=${append ? items.length : 0}`,
      );
      if (alive.current) {
        setItems((old) => (append ? [...old, ...data.items] : data.items));
        setTotal(data.meta.total);
      }
    } catch (e) {
      if (alive.current) setError(e.message);
    } finally {
      lock.current = false;
      if (alive.current) setLoading(false);
    }
  };
  useEffect(() => {
    alive.current = true;
    lock.current = true;
    client
      .request("/notificaciones?limit=20&offset=0")
      .then((data) => {
        if (alive.current) {
          setItems(data.items);
          setTotal(data.meta.total);
        }
      })
      .catch((e) => {
        if (alive.current) setError(e.message);
      })
      .finally(() => {
        lock.current = false;
        if (alive.current) setLoading(false);
      });
    return () => {
      alive.current = false;
    };
  }, [client]);
  return (
    <Page>
      <Text style={styles.title}>Alertas</Text>
      <Notice error text={error || action.error} />
      <Button
        title="Actualizar alertas"
        secondary
        disabled={loading || action.busy}
        onPress={() => load()}
      />
      {!loading && !items.length && !error && (
        <Notice text="Aún no tienes notificaciones." />
      )}
      {items.map((item) => (
        <View style={styles.card} key={item.uuid}>
          <Text style={styles.heading}>{item.titulo}</Text>
          <Text style={styles.text}>{item.mensaje}</Text>
          <Text style={styles.muted}>{item.leida ? "Leída" : "Sin leer"}</Text>
          {!item.leida && (
            <Button
              secondary
              title="Marcar como leída"
              disabled={action.busy}
              onPress={() =>
                action.run(async () => {
                  await client.request(
                    `/notificaciones/${encodeURIComponent(item.uuid)}/leida`,
                    { method: "PATCH" },
                  );
                  await load();
                })
              }
            />
          )}
          {item.referencia_tipo === "reporte" && (
            <Button
              secondary
              title={
                item.id_reporte
                  ? "Ver reporte relacionado"
                  : "Consultar reportes"
              }
              disabled={action.busy}
              onPress={() =>
                item.id_reporte ? onReport(item.id_reporte) : onReports()
              }
            />
          )}
        </View>
      ))}
      {loading && <Loading />}
      {!loading && items.length < total && (
        <Button title="Más alertas" onPress={() => load(true)} />
      )}
    </Page>
  );
}
