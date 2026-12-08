import React, { useCallback, useEffect, useRef, useState } from "react";
import { Alert, FlatList, Image, Linking, Text, View } from "react-native";
import { Button, Field, Loading, Notice, Page, styles, useAction } from "./ui";

function EvidenceImage({ evidence }) {
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState("loading");
  useEffect(() => {
    if (status !== "loading") return;
    const timer = setTimeout(() => setStatus("error"), 45000);
    return () => clearTimeout(timer);
  }, [status, attempt]);
  return (
    <>
      {status !== "error" && <Image
        key={attempt}
        source={{ uri: evidence.url_archivo }}
        accessibilityLabel={evidence.nombre_original || "Evidencia del reporte"}
        style={{ height: 220, width: "100%", resizeMode: "contain" }}
        onLoadStart={() => setStatus("loading")}
        onLoad={() => setStatus("ready")}
        onError={() => {
          setStatus("error");
        }}
      />}
      {status === "loading" && <Loading />}
      {status === "error" && (
        <>
          <Notice error text="No se pudo cargar la imagen. Comprueba tu conexión e intenta de nuevo." />
          <Button secondary title="Reintentar imagen" onPress={() => {
            setStatus("loading");
            setAttempt((previous) => previous + 1);
          }} />
        </>
      )}
    </>
  );
}
export function ReportsScreen({ client, own, entity, onDetail }) {
  const [state, setState] = useState({
    items: [],
    total: 0,
    loading: true,
    error: "",
  });
  const lock = useRef(false);
  const alive = useRef(true);
  const items = useRef([]);
  const load = useCallback(
    async (append = false) => {
      if (lock.current) return;
      lock.current = true;
      try {
        const offset = append ? items.current.length : 0;
        const data = await client.request(
          `${own ? "/reportes/mis-reportes" : "/reportes"}?limit=20&offset=${offset}`,
        );
        if (alive.current) {
          items.current = append
            ? [...items.current, ...data.reportes]
            : data.reportes;
          setState({
            items: items.current,
            total: Number(data.total),
            loading: false,
            error: "",
          });
        }
      } catch (e) {
        if (alive.current)
          setState((s) => ({ ...s, loading: false, error: e.message }));
      } finally {
        lock.current = false;
      }
    },
    [client, own],
  );
  const reload = (append = false) => {
    if (lock.current) return;
    setState((s) => ({ ...s, loading: true, error: "" }));
    return load(append);
  };
  useEffect(() => {
    alive.current = true;
    load();
    return () => {
      alive.current = false;
    };
  }, [load]);
  return (
    <View style={styles.page}>
      <FlatList
        contentContainerStyle={styles.content}
        data={state.items}
        keyExtractor={(r) => String(r.id_reporte)}
        refreshing={state.loading}
        onRefresh={() => reload()}
        ListHeaderComponent={
          <>
            <Text style={styles.title}>
              {own
                ? "Mis reportes"
                : entity
                  ? "Reportes asignados"
                  : "Reportes ambientales"}
            </Text>
            <Text style={styles.muted}>
              {state.total} reportes · Desliza para actualizar
            </Text>
            <Notice error text={state.error} />
            {state.error ? (
              <Button
                title="Reintentar"
                onPress={() => reload()}
                disabled={state.loading}
              />
            ) : null}
          </>
        }
        ListEmptyComponent={
          !state.loading && !state.error ? (
            <Text style={styles.text}>Aún no hay reportes para mostrar.</Text>
          ) : null
        }
        ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <Text style={styles.heading}>{item.titulo}</Text>
            <Text style={styles.muted}>
              {item.tipo_contaminacion} ·{" "}
              {String(item.estado).replace(/_/g, " ")}
            </Text>
            <Text style={styles.text}>{item.direccion}</Text>
            <Button
              secondary
              title={`Ver reporte ${item.id_reporte}`}
              onPress={() => onDetail(item.id_reporte)}
            />
          </View>
        )}
        ListFooterComponent={
          state.loading ? (
            <Loading />
          ) : state.items.length < state.total ? (
            <Button title="Cargar más" onPress={() => reload(true)} />
          ) : null
        }
      />
    </View>
  );
}
export function DetailScreen({ client, id, onBack, user }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [editing,setEditing]=useState(false),[form,setForm]=useState({}),[history,setHistory]=useState(null);
  const action=useAction();
  useEffect(() => {
    let alive = true;
    client
      .request(`/reportes/${id}`)
      .then((d) => {
        if (alive) setData(d);
      })
      .catch((e) => {
        if (alive) setError(e.message);
      });
    return () => {
      alive = false;
    };
  }, [id, attempt, client]);
  const ownPending=Boolean(user?.id_usuario && Number(data?.reporte.id_usuario)===Number(user.id_usuario) && data?.reporte.estado==='pendiente');
  if(editing)return <Page><Text style={styles.title}>Editar mi reporte</Text>
    {Object.entries({titulo:'Título',descripcion:'Descripción',direccion:'Dirección',municipio:'Municipio',departamento:'Departamento'}).map(([key,label])=><Field key={key} label={label} value={form[key]||''} onChangeText={value=>setForm(old=>({...old,[key]:value}))} editable={!action.busy} multiline={key==='descripcion'}/>)}
    <Notice error text={action.error}/>{action.busy&&<Loading/>}
    <Button title="Guardar cambios" disabled={action.busy} onPress={()=>action.run(async()=>{await client.request(`/reportes/${id}`,{method:'PATCH',body:form});setEditing(false);setData(null);setAttempt(n=>n+1);})}/>
    <Button secondary title="Cancelar edición" disabled={action.busy} onPress={()=>setEditing(false)}/>
  </Page>;
  return (
    <Page>
      <Button title="Volver a reportes" secondary onPress={onBack} />
      {!data && !error && <Loading />}
      <Notice error text={error} />
      <Notice error text={action.error} />
      {error && (
        <Button
          title="Reintentar"
          onPress={() => {
            setError("");
            setData(null);
            setAttempt((x) => x + 1);
          }}
        />
      )}
      {data && (
        <>
          <Text style={styles.title}>{data.reporte.titulo}</Text>
          <View style={styles.card}>
            <Text style={styles.text}>
              {data.reporte.tipo_contaminacion} · {data.reporte.nivel_severidad}
            </Text>
            <Text style={styles.text}>
              Estado: {String(data.reporte.estado).replace(/_/g, " ")}
            </Text>
            <Text style={styles.text}>
              {data.reporte.descripcion || "Sin descripción."}
            </Text>
            <Text style={styles.muted}>
              {[
                data.reporte.direccion,
                data.reporte.municipio,
                data.reporte.departamento,
              ]
                .filter(Boolean)
                .join(", ")}
            </Text>
          </View>
          <Text style={styles.heading}>Evidencias</Text>
          {ownPending&&<>
            <Button secondary title="Editar mi reporte" disabled={action.busy} onPress={()=>{setForm(Object.fromEntries(['titulo','descripcion','direccion','municipio','departamento'].map(key=>[key,data.reporte[key]||''])));setEditing(true);}}/>
            <Button secondary title="Eliminar mi reporte" disabled={action.busy} onPress={()=>Alert.alert('Eliminar reporte','Se eliminará tu reporte pendiente. Esta acción se confirma en el servidor.',[{text:'Cancelar',style:'cancel'},{text:'Eliminar',style:'destructive',onPress:()=>action.run(async()=>{await client.request(`/reportes/${id}`,{method:'DELETE'});onBack();})}])}/>
          </>}
          <Button secondary title="Consultar historial" disabled={action.busy} onPress={()=>action.run(async()=>{const result=await client.request(`/integracion/reportes/${id}/historial`);setHistory(Array.isArray(result)?result:result.events||result.items||[]);})}/>
          {action.busy&&<Loading/>}
          {history&&<View style={styles.card}><Text style={styles.heading}>Historial de eventos</Text>{!history.length&&<Notice text="No hay eventos en el periodo consultado."/>}{history.map((event,index)=><Text key={event.eventId||event.event_id||index} style={styles.text}>{event.type||event.eventType||event.event_type||'Evento'} · {event.occurredAt||event.occurred_at||event.created_at||''}</Text>)}</View>}
          {!data.evidencias?.length && (
            <Text style={styles.muted}>Este reporte no tiene evidencias.</Text>
          )}
          {data.evidencias?.map((e) =>
            /^https:\/\//i.test(e.url_archivo) ? (
              <View key={e.id_evidencia} style={styles.card}>
                {e.tipo_archivo === "imagen" ? (
                  <EvidenceImage evidence={e} />
                ) : (
                  <Button
                    secondary
                    title="Abrir video"
                    onPress={() =>
                      Linking.openURL(e.url_archivo).catch(() =>
                        setError("No se pudo abrir el video."),
                      )
                    }
                  />
                )}
              </View>
            ) : (
              <Text key={e.id_evidencia} style={styles.muted}>
                Evidencia no disponible mediante HTTPS.
              </Text>
            ),
          )}
        </>
      )}
    </Page>
  );
}
