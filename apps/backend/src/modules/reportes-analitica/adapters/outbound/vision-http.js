// Adaptador existente extraído, con el mismo payload, proveedor y manejo de respuesta.
export function createVisionHttp({key,model,fetchImpl}) {
const HF_MODEL=model,HF_URL='https://router.huggingface.co/v1/chat/completions';
const getFileBuffer = async (file) => {
  if (file?.buffer) return file.buffer;
  return null;
};
const toDataUri = (buffer, mimeType = 'image/jpeg') => (
  `data:${mimeType};base64,${buffer.toString('base64')}`
);
const extraerJson = (texto) => {
  if (!texto) return null;
  const limpio = texto
    .replace(/```json\s*/gi, '')
    .replace(/```/g, '')
    .trim();

  try {
    return JSON.parse(limpio);
  } catch {
    const start = limpio.indexOf('{');
    const end = limpio.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(limpio.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
};
const callVisionModel = async ({ file, systemPrompt, userText, maxTokens = 1200, temperature = 0.2 }) => {
  if (!key()) return null;

  const buffer = await getFileBuffer(file);
  if (!buffer) return null;

  const payload = {
    model: HF_MODEL,
    messages: [
      { role: 'system', content: systemPrompt },
      {
        role: 'user',
        content: [
          { type: 'text', text: userText },
          { type: 'image_url', image_url: { url: toDataUri(buffer, file?.mimetype || 'image/jpeg') } },
        ],
      },
    ],
    temperature,
    max_tokens: maxTokens,
    response_format: { type: 'json_object' },
  };

  const res = await fetchImpl(HF_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key()}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`HF API ${res.status}: ${text || res.statusText}`);
  }

  const data = await res.json();
  return extraerJson(data?.choices?.[0]?.message?.content);
};
return {consultar:callVisionModel};
}
