// Memoria local acotada: ni la caché ni las claves de rate limit crecen sin límite.
export function createChatbotMemory({now=Date.now,capacity=256,rateCapacity=5000}={}) {
  const cache = new Map(), rate = new Map();
  if (![capacity,rateCapacity].every(n=>Number.isInteger(n)&&n>0)) throw Error('Capacidad inválida');
  return {
    cache:{
      get(key) {const e=cache.get(key);if(!e||e.expires<=now()){cache.delete(key);return null;}return e.value;},
      set(key,value){cache.delete(key);if(cache.size>=capacity)cache.delete(cache.keys().next().value);cache.set(key,{value,expires:now()+30000});},
      clear(){cache.clear();},size(){return cache.size;},
    },
    limiter:{
      take(key){const at=now();let e=rate.get(key);if(!e||e.resetAt<=at){
        for(const [k,v] of rate)if(v.resetAt<=at)rate.delete(k);
        if(rate.size>=rateCapacity)return false;
        rate.set(key,e={count:0,resetAt:at+60000});
      }return ++e.count<=20;},
      clear(){rate.clear();},size(){return rate.size;},
    },
  };
}
