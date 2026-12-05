import { FalloCaso } from '../../comun/domain/fallo.js';

export function createGestionAvatar({ usuarios, archivos }) {
  return async ({actor,file}) => {
    const id=actor?.sub;
    if(!id)throw new FalloCaso('unauthenticated','No autorizado.');
    if(!file)throw new FalloCaso('validation','Imagen de avatar requerida.');
    const uploaded=await archivos.subir(id,file);
    let updated;
    try {updated=await usuarios.actualizarAvatar(id,uploaded.secure_url);}
    catch(error){await archivos.eliminar(uploaded).catch(()=>{});throw error;}
    if(!updated){await archivos.eliminar(uploaded).catch(()=>{});throw new FalloCaso('missing','Usuario no encontrado.');}
    return {data:{user:updated},message:'Avatar actualizado correctamente.'};
  };
}
