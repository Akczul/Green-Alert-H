export function createFrontendCallbackUrl({frontend,callbacks}) {
 return payload=>{
  const code=callbacks.create(payload),url=new URL('/auth/callback',frontend()||'http://localhost:5173');
  url.hash=`oauth_code=${encodeURIComponent(code)}`;
  return url.toString();
 };
}
