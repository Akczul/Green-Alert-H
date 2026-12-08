import {createHash,randomBytes,timingSafeEqual} from 'node:crypto';
export function createMobileTransactions() {const map=new Map();return {entries:()=>map.entries(),get:id=>map.get(id),set:(id,value)=>map.set(id,value),remove:id=>map.delete(id)};}
export const mobileProofs={challenge:value=>createHash('sha256').update(value).digest('base64url'),digest:value=>createHash('sha256').update(value).digest('hex'),equal:(a,b)=>typeof a==='string'&&typeof b==='string'&&Buffer.byteLength(a)===Buffer.byteLength(b)&&timingSafeEqual(Buffer.from(a),Buffer.from(b))};
export const mobileIds={next:()=>randomBytes(32).toString('base64url')};
