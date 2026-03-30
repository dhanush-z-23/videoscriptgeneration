import fs from 'fs';
import path from 'path';
import { put } from '@vercel/blob';
import { generateId } from './utils';

const isVercel = !!process.env.VERCEL;
const hasBlobToken = !!process.env.BLOB_READ_WRITE_TOKEN;

export async function saveFile(
  buffer: Buffer,
  fileName: string,
  contentType: string,
  subDir: string = 'generated'
): Promise<string> {
  if (isVercel && hasBlobToken) {
    // Production with Vercel Blob
    const blob = await put(`${subDir}/${fileName}`, buffer, {
      access: 'public',
      contentType,
    });
    return blob.url;
  } else if (isVercel) {
    // Vercel without Blob — use /tmp (ephemeral but functional)
    const tmpPath = `/tmp/uploads/${subDir}/${fileName}`;
    const dir = path.dirname(tmpPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(tmpPath, buffer);
    // Serve via API route — return a data URL for images or a ref path
    const base64 = buffer.toString('base64');
    const dataUrl = `data:${contentType};base64,${base64}`;
    return dataUrl;
  } else {
    // Local dev: save to public/uploads/
    const relativePath = `/uploads/${subDir}/${fileName}`;
    const absolutePath = path.join(process.cwd(), 'public', relativePath);
    const dir = path.dirname(absolutePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(absolutePath, buffer);
    return relativePath;
  }
}

export async function saveUploadedFile(
  buffer: Buffer,
  originalName: string,
  contentType: string,
  productId: string
): Promise<string> {
  const ext = path.extname(originalName);
  const fileName = `${generateId()}${ext}`;
  return saveFile(buffer, fileName, contentType, `products/${productId}`);
}
