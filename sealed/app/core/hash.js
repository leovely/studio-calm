// SEALED — SHA-256 helpers (delivery proof = file hash in the payment memo).
export async function sha256Bytes(input) {
  const buf = input instanceof ArrayBuffer ? input : await input.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', buf);
  return new Uint8Array(digest);
}

export function toHex(bytes) {
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function toBase64(bytes) {
  let bin = '';
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin);
}

export async function hashFile(file) {
  const bytes = await sha256Bytes(await file.arrayBuffer());
  return { bytes, hex: toHex(bytes), base64: toBase64(bytes), name: file.name, size: file.size };
}
