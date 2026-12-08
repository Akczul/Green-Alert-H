import {FalloCaso} from '../../comun/domain/fallo.js';
// Handoff nativo separado del canje web. Solo conserva identidad y pruebas; nunca tokens en URLs.
export function createMobileFederation({transactions,providers,sessions,users,proofs,clock,ids,origin,redirectUri,apiPrefix='/api'}) {
 const fail=(message,kind='validation')=>new FalloCaso(kind,message);
 const text=(value,min,max)=>typeof value==='string'&&value.length>=min&&value.length<=max&&/^[A-Za-z0-9_.~-]+$/.test(value);
 const prune=()=>{for(const [id,tx]of transactions.entries())if(tx.expiresAt<=clock.now())transactions.remove(id);};
 const find=id=>{prune();const tx=transactions.get(id);if(!tx)throw fail('Intento móvil inválido o expirado. Inicia de nuevo.');return tx;};
 const proof=(tx,input)=>{
  if(tx.provider!==input.provider||!proofs.equal(tx.clientState,input.state)||!text(input.codeVerifier,43,128)||!proofs.equal(tx.challenge,proofs.challenge(input.codeVerifier)))throw fail('Prueba del intento móvil no válida.');
 };
 const returnUrl=(tx,fields)=>{const url=new URL(redirectUri);url.hash=new URLSearchParams({transactionId:tx.id,provider:tx.provider,state:tx.clientState,...fields}).toString();return url.toString();};
 return {
  start(input={}) {
   prune();if(!origin)throw fail('El acceso federado móvil requiere un origen HTTPS configurado.','unavailable');
   if(!providers.available(input.provider))throw fail('Proveedor móvil no configurado.','unavailable');
   if(!text(input.state,32,128)||typeof input.codeChallenge!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(input.codeChallenge)||input.codeChallengeMethod!=='S256')throw fail('Se requiere PKCE S256 y estado móvil válido.');
   if([...transactions.entries()].length>=256)throw fail('Capacidad de acceso móvil ocupada. Reintenta más tarde.','saturated');
   const tx={id:ids.next(),provider:input.provider,clientState:input.state,challenge:input.codeChallenge,expiresAt:clock.now()+300000,status:'created',failures:0};transactions.set(tx.id,tx);
   const url=new URL(apiPrefix+'/auth/mobile/oauth/authorize',origin);url.searchParams.set('transactionId',tx.id);
   return {transactionId:tx.id,authorizationUrl:url.toString(),expiresInSeconds:300,redirectUri};
  },
  async authorize(id) {
   const tx=find(id);if(tx.status!=='created')throw fail('Este intento ya se abrió. Inicia otro acceso.');tx.status='opening';
   try {
    const result=await providers.start(tx.provider,tx.id);find(id);
    const url=new URL(result.url),callback=new URL(url.searchParams.get('redirect_uri'));
    if(callback.origin!==origin||callback.pathname!==apiPrefix+'/auth/'+tx.provider+'/callback'||callback.search||callback.hash||callback.username||callback.password)throw fail('El callback del proveedor no coincide con el origen HTTPS móvil.','unavailable');
    const state=url.searchParams.get('state');if(!text(state,32,128))throw fail('Estado del proveedor no válido.','unavailable');
    tx.providerState=state;tx.status='started';return {url:result.url,state,provider:tx.provider};
   }catch(error){transactions.remove(id);throw error;}
  },
  transactionFor(provider,state) {
   prune();for(const [,tx]of transactions.entries())if(tx.status==='started'&&tx.provider===provider&&proofs.equal(tx.providerState,state))return tx.id;return null;
  },
  validateCallback(id,provider,providerState) {
   const tx=find(id);if(tx.provider!==provider||tx.status!=='started'||!proofs.equal(tx.providerState,providerState))throw fail('Respuesta móvil no asociada al proveedor.');return true;
  },
  complete(id,provider,userId,providerState) {
   const tx=find(id);if(tx.provider!==provider||tx.status!=='started'||!proofs.equal(tx.providerState,providerState))throw fail('Respuesta móvil no asociada al proveedor.');
   const code=ids.next();tx.codeHash=proofs.digest(code);tx.userId=userId;tx.codeExpiresAt=clock.now()+120000;tx.status='ready';
   return returnUrl(tx,{code});
  },
  error(id,reason='provider_error') {
   const tx=find(id);transactions.remove(id);
   const allowed=['cancelled','provider_error','provider_unavailable','account_conflict','account_disabled'];
   return returnUrl(tx,{error:allowed.includes(reason)?reason:'provider_error'});
  },
  async exchange(input={},context={}) {
   const tx=find(input.transactionId);proof(tx,input);
   if(tx.status!=='ready'||tx.codeExpiresAt<=clock.now()||!text(input.code,32,128)||!proofs.equal(tx.codeHash,proofs.digest(input.code)))throw fail('Código móvil inválido, expirado o ya utilizado.');
   if(tx.processing)throw fail('Este código móvil ya se está comprobando.');tx.processing=true;
   try {
    const user=await users.find(tx.userId);
    if(!user||Number(user.activo)!==1||user.deleted_at){transactions.remove(tx.id);throw fail('Cuenta desactivada. Contacta al administrador.','forbidden');}
    return await sessions.emitir(user,{...context,totp:input.totp},()=>{
     const current=find(tx.id);if(current!==tx||tx.codeExpiresAt<=clock.now())throw fail('Código móvil expirado. Inicia de nuevo.');transactions.remove(tx.id);
    });
   }catch(error){
    if(error.statusCode===403||error.kind==='forbidden'){tx.failures++;if(tx.failures>=5)transactions.remove(tx.id);}
    throw error;
   }finally{tx.processing=false;}
  },
  cancel(input={}) {const tx=find(input.transactionId);proof(tx,input);transactions.remove(tx.id);return null;},
 };
}
