import {createVisionHttp} from '../modules/reportes-analitica/adapters/outbound/vision-http.js';
import {createClasificarImagen} from '../modules/reportes-analitica/application/clasificar-imagen.js';
export const {clasificarImagen,sugerirContenidoDesdeImagen}=createClasificarImagen({vision:createVisionHttp({key:()=>process.env.HF_API_KEY,model:process.env.HF_IMAGE_MODEL||'zai-org/GLM-4.5V',fetchImpl:(...args)=>fetch(...args)})});
