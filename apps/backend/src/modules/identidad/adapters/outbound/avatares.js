export function createAvatarStorage({configuration,upload,remove,now}) {
 return {
  subir(userId,file){const config=configuration({requireCredentials:true});return upload({buffer:file.buffer,originalname:file.originalname,mimetype:file.mimetype,size:file.size,folder:config.avatarFolder,publicId:`usuario-${userId}-${now()}`});},
  eliminar(result){return remove(result.public_id,{resourceType:result.resource_type||'image'});},
 };
}
