const MAX_COMPANY_LOGO_BYTES = 2 * 1024 * 1024;

const IMAGE_TYPES = {
  png: {
    mimeType: 'image/png',
    signature: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  },
  jpeg: {
    mimeType: 'image/jpeg',
    signature: Buffer.from([0xff, 0xd8, 0xff]),
  },
  webp: {
    mimeType: 'image/webp',
    signature: null,
  },
};

export function decodeCompanyLogoDataUrl(dataUrl) {
  const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(String(dataUrl || ''));
  if (!match) {
    throw new Error('Upload a PNG, JPEG, or WebP company logo.');
  }

  const [, type, encoded] = match;
  const image = IMAGE_TYPES[type];
  const buffer = Buffer.from(encoded, 'base64');
  if (!buffer.length || buffer.length > MAX_COMPANY_LOGO_BYTES) {
    throw new Error('Company logo must be no larger than 2 MB.');
  }

  const isWebp = type === 'webp'
    && buffer.length >= 12
    && buffer.toString('ascii', 0, 4) === 'RIFF'
    && buffer.toString('ascii', 8, 12) === 'WEBP';
  const hasSignature = image.signature
    ? buffer.subarray(0, image.signature.length).equals(image.signature)
    : isWebp;
  if (!hasSignature) {
    throw new Error('The uploaded image data does not match its file type.');
  }

  return {
    buffer,
    extension: type === 'jpeg' ? 'jpg' : type,
    mimeType: image.mimeType,
  };
}
