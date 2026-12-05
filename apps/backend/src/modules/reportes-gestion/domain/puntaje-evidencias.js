const clampScore = (value) => Math.max(0, Math.min(100, Math.round(value)));

const parseExifDate = (value) => {
  if (!value) return null;
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value;

  const normalized = String(value)
    .replace(/^(\d{4}):(\d{2}):(\d{2})/, '$1-$2-$3')
    .replace(' ', 'T');
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date;
};

const detectGeneratedImageHints = ({ file, exif }) => {
  const source = [
    file?.originalname,
    exif?.Software,
    exif?.CreatorTool,
    exif?.ProcessingSoftware,
    exif?.ImageDescription,
    exif?.Make,
    exif?.Model,
  ].filter(Boolean).join(' ').toLowerCase();

  return [
    'midjourney',
    'stable diffusion',
    'dall-e',
    'dalle',
    'firefly',
    'generative',
    'ai generated',
    'chatgpt',
  ].some((keyword) => source.includes(keyword));
};

const scoreFile = ({ file, now, knownHashes, hash_sha256, exif, bytesLength }, MAX_EXIF_AGE_HOURS) => {
  let score = 55;
  const reasons = [];

  if (file?.mimetype?.startsWith('image/')) {
    score += 10;
  } else if (file?.mimetype?.startsWith('video/')) {
    score += 5;
  }

  if (bytesLength > 0) {
    score += 8;
  } else {
    score -= 20;
    reasons.push('archivo_sin_contenido');
  }

  if (knownHashes.has(hash_sha256)) {
    score -= 25;
    reasons.push('hash_duplicado_en_lote');
  }
  knownHashes.add(hash_sha256);

  if (exif) {
    score += 12;
    reasons.push('exif_presente');

    const exifDate = parseExifDate(exif.DateTimeOriginal || exif.CreateDate || exif.ModifyDate);
    if (exifDate) {
      const ageHours = Math.abs(now.getTime() - exifDate.getTime()) / 36e5;
      if (ageHours <= MAX_EXIF_AGE_HOURS) {
        score += 8;
        reasons.push('exif_reciente');
      }
    }
  } else if (file?.mimetype?.startsWith('image/')) {
    score -= 8;
    reasons.push('exif_ausente');
  }

  if (detectGeneratedImageHints({ file, exif })) {
    score -= 30;
    reasons.push('posible_imagen_generada');
  }

  return {
    hash_sha256,
    score: clampScore(score),
    metadata: {
      mimetype: file?.mimetype ?? null,
      size: file?.size ?? bytesLength,
      exif_presente: Boolean(exif),
      reasons,
    },
  };
};

export {clampScore,scoreFile};
