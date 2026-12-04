export function createResponder({context,offline,provider,cache}) {
  return async input => {
    const {mensaje,sessionId,user,lat,lng} = input;
    const key = JSON.stringify({mensaje:String(mensaje || '').trim().toLowerCase(),sessionId:sessionId || null,userId:user?.sub || null,role:user?.rol || null,version:user?.av ?? user?.auth_version ?? null,entity:user?.id_entidad ?? user?.entidad_id ?? null,lat:lat ?? null,lng:lng ?? null});
    const saved = cache.get(key);
    if (saved) return {...saved,cache:true};
    const contexto = await context({user,lat,lng});
    const base = offline({mensaje,contexto});
    const external = await provider({mensaje,contexto});
    const result = {...base,...(external ? {respuesta:external.respuesta,fuente:external.fuente}:{}),cache:false};
    cache.set(key,result);
    return result;
  };
}
