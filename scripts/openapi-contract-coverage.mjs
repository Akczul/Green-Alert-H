// Comprobación estructural adicional a la validación oficial OpenAPI. No certifica semántica del negocio.
export function contractIssues(spec) {
  const errors=[];
  const resolve=node=>node?.$ref?.startsWith('#/') ? node.$ref.slice(2).split('/').reduce((o,k)=>o?.[k],spec) : node;
  const typed=node=>Boolean(node && (node.type || node.$ref || node.oneOf?.length || node.anyOf?.length || node.allOf?.length));
  for(const[path,item]of Object.entries(spec.paths||{}))for(const[method,op]of Object.entries(item))if(op.responses){
    const at=method.toUpperCase()+' '+path;
    if(!Array.isArray(op.security ?? spec.security))errors.push(at+': falta seguridad explícita (incluido [] para público)');
    for(const name of [...path.matchAll(/\{([^}]+)\}/g)].map(x=>x[1])){
      const p=[...(item.parameters||[]),...(op.parameters||[])].map(resolve).find(p=>p?.in==='path'&&p.name===name);
      if(!p?.required || !typed(p.schema))errors.push(at+': parámetro de ruta sin contrato: '+name);
    }
    if(op.requestBody){
      const body=resolve(op.requestBody);
      if(!Object.keys(body?.content||{}).length)errors.push(at+': cuerpo sin media type');
      for(const media of Object.values(body?.content||{}))if(!typed(media.schema))errors.push(at+': cuerpo sin esquema');
    }
    for(const[status,original]of Object.entries(op.responses)){
      const response=resolve(original);
      if(!response?.description)errors.push(at+': respuesta '+status+' sin descripción');
      if(Number(status)>=200 && Number(status)<300 && status!=='204' && !Object.keys(response?.content||{}).length)
        errors.push(at+': éxito '+status+' sin representación');
      for(const[type,media]of Object.entries(response?.content||{})){
        if(!typed(media.schema)){errors.push(at+': respuesta '+status+' '+type+' sin esquema');continue;}
        const schema=resolve(media.schema);
        const payload=schema?.properties?.data;
        if(payload && !typed(payload))errors.push(at+': data sin tipo en '+status);
      }
    }
  }
  return errors;
}
