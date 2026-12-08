import {imageKind,pickerAssets,inspectImage,removeRetainedImage} from '../src/media';
import {Directory,File} from 'expo-file-system';
jest.mock('expo-file-system',()=>({Directory:jest.fn(),File:jest.fn(),Paths:{document:'file:///privado/'}}));
const png=new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,0]);
const file=(size=100,bytes=png)=>({size,exists:true,open:jest.fn(()=>({readBytes:jest.fn(async()=>bytes),close:jest.fn()}))});
test('distingue cancelación, assets ausentes y error nativo recuperado',()=>{
 expect(pickerAssets({canceled:true,assets:null})).toEqual([]);
 expect(()=>pickerAssets({canceled:false,assets:[]})).toThrow(/no devolvió/);
 expect(()=>pickerAssets({code:'E_CAMERA',message:'ruta privada'})).toThrow(/no pudo recuperar/);
});
test('MIME y tamaño faltantes se obtienen del archivo real y se cierra el descriptor',async()=>{
 const f=file(),handle=f.open();f.open.mockReturnValue(handle);
 const a=await inspectImage({uri:'file:///foto',fileName:'sin-extension'},()=>f);
 expect(a).toMatchObject({mimeType:'image/png',fileSize:100,fileName:'evidencia.png'});
 expect(handle.close).toHaveBeenCalledTimes(1);
});
test.each([0,-1,Infinity,NaN,10485761])('rechaza tamaño real no permitido: %s',async size=>{
 const f=file(size);await expect(inspectImage({uri:'file:///foto'},()=>f)).rejects.toThrow(/10 MB/);expect(f.open).not.toHaveBeenCalled();
});
test('rechaza contenido arbitrario y MIME que contradice los bytes',async()=>{
 await expect(inspectImage({uri:'file:///foto',mimeType:'image/png'},()=>file(100,new Uint8Array([255,216,255])))).rejects.toThrow(/contenido/);
 await expect(inspectImage({uri:'file:///foto',mimeType:'image/jpeg'},()=>file(100,new Uint8Array([1,2,3])))).rejects.toThrow(/contenido/);
 expect(imageKind(new Uint8Array([1]))).toBeNull();
});
test('no descarga URLs remotas ni acepta un archivo temporal perdido',async()=>{
 const factory=jest.fn();await expect(inspectImage({uri:'https://example.test/a.png'},factory)).rejects.toThrow(/local/);expect(factory).not.toHaveBeenCalled();
 await expect(inspectImage({uri:'file:///foto'},()=>({...file(),exists:false}))).rejects.toThrow(/temporal/);
});
test('limpieza limitada a archivos propios, aunque el directorio termine en barra',()=>{
 Directory.mockImplementation(()=>({uri:'file:///privado/greenalert-evidencias/'}));const del=jest.fn();File.mockImplementation(()=>({exists:true,delete:del}));
 removeRetainedImage({uri:'file:///sdcard/Pictures/foto.jpg'});expect(File).not.toHaveBeenCalled();
 removeRetainedImage({uri:'file:///privado/greenalert-evidencias/123456-1.png'});expect(del).toHaveBeenCalledTimes(1);
});
