/**
 * Inspects actual file magic bytes to confirm uploaded images are genuine JPEG, PNG, or WebP.
 */
export function detectImageSignature(buffer: Buffer): "jpeg" | "png" | "webp" | null {
  if (buffer.length < 12) return null;

  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "jpeg";
  }

  const isPng =
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a;
  if (isPng) return "png";

  if (
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "webp";
  }

  return null;
}

type JpegStep = { nextOffset?: number; done?: boolean; slice: Buffer | null };

function readJpegSegment(buffer: Buffer, offset: number): JpegStep {
  const marker = buffer[offset + 1];
  if (marker === 0xd9) {
    return { slice: buffer.subarray(offset, offset + 2), done: true };
  }
  if (marker === 0x00 || (marker >= 0xd0 && marker <= 0xd8)) {
    return { slice: buffer.subarray(offset, offset + 2), nextOffset: offset + 2 };
  }
  if (marker === 0xda || offset + 4 > buffer.length) {
    return { slice: buffer.subarray(offset), done: true };
  }
  const segLength = buffer.readUInt16BE(offset + 2);
  const nextOffset = offset + 2 + segLength;
  if (segLength < 2 || nextOffset > buffer.length) {
    return { slice: buffer.subarray(offset), done: true };
  }
  const isMetadataMarker = (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe;
  return {
    slice: isMetadataMarker ? null : buffer.subarray(offset, nextOffset),
    nextOffset,
  };
}

function stripJpegMetadata(buffer: Buffer): Buffer {
  if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8) return buffer;
  const chunks: Buffer[] = [buffer.subarray(0, 2)];
  let offset = 2;

  while (offset + 1 < buffer.length && buffer[offset] === 0xff) {
    const step = readJpegSegment(buffer, offset);
    if (step.slice) chunks.push(step.slice);
    if (step.done || step.nextOffset === undefined) break;
    offset = step.nextOffset;
  }

  return chunks.length > 1 ? Buffer.concat(chunks) : buffer;
}

function stripPngMetadata(buffer: Buffer): Buffer {
  if (buffer.length < 24) return buffer;
  const stripChunks = new Set(["eXIf", "tEXt", "zTXt", "iTXt", "tIME"]);
  const chunks: Buffer[] = [buffer.subarray(0, 8)];
  let offset = 8;

  while (offset + 12 <= buffer.length) {
    const dataLen = buffer.readUInt32BE(offset);
    const chunkTotal = 12 + dataLen;
    if (offset + chunkTotal > buffer.length) return buffer;
    const chunkType = buffer.subarray(offset + 4, offset + 8).toString("ascii");
    if (!stripChunks.has(chunkType)) {
      chunks.push(buffer.subarray(offset, offset + chunkTotal));
    }
    offset += chunkTotal;
    if (chunkType === "IEND") break;
  }

  return Buffer.concat(chunks);
}

function stripWebpMetadata(buffer: Buffer): Buffer {
  if (buffer.length < 16) return buffer;
  const stripWebp = new Set(["EXIF", "XMP "]);
  const keptSubchunks: Buffer[] = [];
  let offset = 12;

  while (offset + 8 <= buffer.length) {
    const fourcc = buffer.subarray(offset, offset + 4).toString("ascii");
    const size = buffer.readUInt32LE(offset + 4);
    const total = 8 + size + (size % 2);
    if (offset + total > buffer.length) return buffer;
    if (!stripWebp.has(fourcc)) {
      const slice = Buffer.from(buffer.subarray(offset, offset + total));
      if (fourcc === "VP8X" && slice.length >= 9) {
        slice[8] = slice[8] & ~0x0c;
      }
      keptSubchunks.push(slice);
    }
    offset += total;
  }

  const body = Buffer.concat(keptSubchunks);
  const out = Buffer.alloc(12 + body.length);
  out.write("RIFF", 0, "ascii");
  out.writeUInt32LE(4 + body.length, 4);
  out.write("WEBP", 8, "ascii");
  body.copy(out, 12);
  return out;
}

/**
 * Strips EXIF/GPS/XMP/IPTC metadata chunks from JPEG, PNG, and WebP buffers without external native dependencies.
 */
export function stripImageMetadata(buffer: Buffer, format: "jpeg" | "png" | "webp"): Buffer {
  if (format === "jpeg") return stripJpegMetadata(buffer);
  if (format === "png") return stripPngMetadata(buffer);
  return stripWebpMetadata(buffer);
}
