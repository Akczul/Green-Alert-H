// Máximo cuatro peticiones a proveedores y cuatro segundos por intento. Saturación/fallo: respuesta offline.
export function createChatProviders({limit=4,fetchImpl=fetch}={}) {
if (!Number.isInteger(limit) || limit < 1 || limit > 4) throw Error('Concurrencia de chatbot inválida');
let active=0;
const fetchJson = async (url, options) => {
  const response = await fetchImpl(url, {
    ...options,
    signal: AbortSignal.timeout(4000),
  });

  if (!response.ok) return null;
  return response.json();
};

const tryGroq = async ({ mensaje, contexto }) => {
  if (!process.env.GROQ_API_KEY) return null;

  const json = await fetchJson('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: process.env.GROQ_MODEL || 'llama-3.1-8b-instant',
      messages: [
        { role: 'system', content: 'Responde como asistente ambiental de Green Alert. Mantén formato breve y accionable.' },
        { role: 'user', content: JSON.stringify({ mensaje, contexto }) },
      ],
      temperature: 0.2,
    }),
  }).catch(() => null);

  const respuesta = json?.choices?.[0]?.message?.content?.trim();
  return respuesta ? { respuesta, fuente: 'groq' } : null;
};

const tryGemini = async ({ mensaje, contexto }) => {
  if (!process.env.GEMINI_API_KEY) return null;

  const model = process.env.GEMINI_MODEL || 'gemini-1.5-flash';
  const json = await fetchJson(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${process.env.GEMINI_API_KEY}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{
          parts: [{ text: JSON.stringify({ mensaje, contexto }) }],
        }],
      }),
    }
  ).catch(() => null);

  const respuesta = json?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
  return respuesta ? { respuesta, fuente: 'gemini' } : null;
};


return async input => { if(active>=limit)return null;active++;try{return await tryGroq(input)||await tryGemini(input);}finally{active--;} };
}
