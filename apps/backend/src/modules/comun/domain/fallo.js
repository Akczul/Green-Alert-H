// Fallos del caso de uso; la traducción a HTTP pertenece al adaptador de entrada.
export class FalloCaso extends Error {
  constructor(kind, message) { super(message); this.name = 'FalloCaso'; this.kind = kind; }
}
