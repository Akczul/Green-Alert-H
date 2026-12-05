import crypto from 'node:crypto';
import fs from 'node:fs/promises';
const isTestEnv = () => process.env.NODE_ENV === 'test';

const readFileBuffer = async (file) => {
  if (Buffer.isBuffer(file?.buffer)) return file.buffer;
  if (file?.path) return fs.readFile(file.path);
  return Buffer.alloc(0);
};

const hashBuffer = (buffer) => crypto
  .createHash('sha256')
  .update(buffer)
  .digest('hex');

const readExif = async (file, buffer) => {
  if (isTestEnv() && !process.env.ENABLE_EXIF_IN_TESTS) {
    return null;
  }

  try {
    const { default: exifr } = await import('exifr');
    return await exifr.parse(file?.path || buffer, {
      tiff: true,
      ifd0: true,
      exif: true,
      gps: true,
      xmp: true,
      icc: false,
    });
  } catch {
    return null;
  }
};

export const descripcionArchivos={async describir(file){const buffer=await readFileBuffer(file);return {hash_sha256:hashBuffer(buffer),exif:await readExif(file,buffer),bytesLength:buffer.length};}};
