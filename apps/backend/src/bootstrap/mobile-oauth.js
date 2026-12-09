import {createMobileFederation} from '../modules/identidad-federada/application/mobile-federation.js';
import {createMobileTransactions,mobileProofs,mobileIds} from '../modules/identidad-federada/adapters/outbound/mobile-transactions.js';
import {createMobileAuthHttp} from '../modules/identidad-federada/adapters/inbound/http-mobile-oauth.js';
export function composeMobileOAuth({sessions,users,google,microsoft,settings}) {
 let origin=null;
 try{const candidate=new URL(process.env.MOBILE_OAUTH_PUBLIC_ORIGIN||settings.frontend());if(candidate.protocol==='https:'&&!candidate.username&&!candidate.password&&!candidate.search&&!candidate.hash&&candidate.pathname==='/')origin=candidate.origin;}catch{/* Sin HTTPS público no se inicia el flujo móvil. */}
 const providers={
  available:id=>id==='google'?Boolean(process.env.GOOGLE_CLIENT_ID&&process.env.GOOGLE_CLIENT_SECRET):id==='microsoft'&&microsoft.disponibles().includes('microsoft'),
  async start(id,mobileTransactionId){if(id==='google'){const result=google({mobileTransactionId});if(!result.success||!result.isConfigured)throw Object.assign(new Error('Google móvil no configurado.'),{statusCode:503});return {url:result.authUrl};}return microsoft.iniciar(id,{mobileTransactionId});},
 };
 const mobile=createMobileFederation({transactions:createMobileTransactions(),providers,sessions,users,proofs:mobileProofs,ids:mobileIds,clock:{now:Date.now},origin,redirectUri:'co.greenalert.mobile://login',apiPrefix:settings.apiPrefix()});
 return {mobile,http:createMobileAuthHttp({mobile,origin,apiPrefix:settings.apiPrefix()})};
}
