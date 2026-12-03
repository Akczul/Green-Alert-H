// Cola volátil y acotada: la respuesta pública nunca depende de SMTP ni de que exista el correo.
export function createBoundedMailQueue({ capacity = 20, reportFailure = () => {} } = {}) {
  const pending = [];
  let active = false;
  const idle = new Set();
  async function drain() {
    if (active) return;
    active = true;
    try {
      while (pending.length) {
        try { await pending.shift()(); } catch { reportFailure(); }
      }
    } finally {
      active = false;
      for (const resolve of idle) resolve();
      idle.clear();
    }
  }
  return {
    enqueue(work) {
      if (pending.length + Number(active) >= capacity) return false;
      pending.push(work);
      queueMicrotask(drain);
      return true;
    },
    async settled() { if (active || pending.length) await new Promise(resolve => idle.add(resolve)); },
  };
}
