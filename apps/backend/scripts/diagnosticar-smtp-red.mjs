// Diagnóstico sin autenticación ni envío; DNS dinámico, certificados verificados en ambas familias.
import net from 'node:net';
import tls from 'node:tls';
import dns from 'node:dns';
import fs from 'node:fs/promises';
const host = 'smtp.gmail.com';
function lines(socket) {
  let buffer = '', pending;
  const queued = [];
  socket.on('data', data => { buffer += data.toString(); let end;
    while ((end = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, end).trim(); buffer = buffer.slice(end + 1);
      if (/^\d{3} /.test(line)) { if (pending) { const done = pending; pending = null; done(line); } else queued.push(line); }
    }
  });
  return () => queued.length ? Promise.resolve(queued.shift()) : new Promise(resolve => { pending = resolve; });
}
async function probe(family, port) {
  const started = Date.now(); let socket, stage = 'tcp';
  try {
    const result = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Object.assign(new Error(), { code: 'TIMEOUT' })), 8000);
      (async () => {
        if (port === 465) {
          socket = tls.connect({ host, port, family, servername: host, rejectUnauthorized: true, minVersion: 'TLSv1.2' });
          stage = 'tls_implicito';
          await new Promise((ok, fail) => { socket.once('secureConnect', ok); socket.once('error', fail); });
        } else {
          socket = net.createConnection({ host, port, family });
          const read = lines(socket);
          await new Promise((ok, fail) => { socket.once('connect', ok); socket.once('error', fail); });
          stage = 'saludo';
          if (!(await read()).startsWith('220 ')) throw Object.assign(new Error(), { code: 'BAD_GREETING' });
          socket.write('EHLO greenalert.local\r\n');
          if (!(await read()).startsWith('250 ')) throw Object.assign(new Error(), { code: 'BAD_EHLO' });
          stage = 'starttls'; socket.write('STARTTLS\r\n');
          if (!(await read()).startsWith('220 ')) throw Object.assign(new Error(), { code: 'STARTTLS_REJECTED' });
          socket.removeAllListeners('data');
          socket = tls.connect({ socket, servername: host, rejectUnauthorized: true, minVersion: 'TLSv1.2' });
          await new Promise((ok, fail) => { socket.once('secureConnect', ok); socket.once('error', fail); });
        }
        return { family, port, tcp: true, tls: socket.authorized, protocol: socket.getProtocol(), ms: Date.now() - started };
      })().then(resolve, reject).finally(() => clearTimeout(timer));
    });
    return result;
  } catch (error) { return { family, port, stage, success: false, code: error.code || error.name, ms: Date.now() - started }; }
  finally { socket?.destroy(); }
}
const answers = await dns.promises.lookup(host, { all: true }).catch(() => []);
const result = { surface: process.argv[2] || 'unspecified', node: process.version, dnsOrder: dns.getDefaultResultOrder(),
  lookupFamilies: answers.map(a => a.family),
  proxyEnvironmentPresent: ['HTTP_PROXY','HTTPS_PROXY','ALL_PROXY'].some(key => Boolean(process.env[key])),
  probes: await Promise.all([probe(4,587),probe(6,587),probe(4,465),probe(6,465)]) };
if (process.platform === 'linux') {
  const routes = await fs.readFile('/proc/net/ipv6_route','utf8').catch(() => '');
  result.nonLoopbackIpv6Route = routes.split('\n').some(line => line.trim() && !line.trim().endsWith(' lo'));
}
console.log(JSON.stringify(result));
