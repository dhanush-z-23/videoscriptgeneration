import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { generateId } from '@/lib/utils';
import { saveUploadedFile } from '@/lib/storage';

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const productId = formData.get('product_id') as string;
    const files = formData.getAll('images') as File[];

    if (!productId) {
      return NextResponse.json({ error: 'product_id is required' }, { status: 400 });
    }

    if (files.length === 0) {
      return NextResponse.json({ error: 'No images provided' }, { status: 400 });
    }

    const db = await getDb();
    const product = await db.prepare('SELECT * FROM products WHERE id = ?').get(productId);
    if (!product) {
      return NextResponse.json({ error: 'Product not found' }, { status: 404 });
    }

    // Check existing image count BEFORE inserting
    const countResult = await db.prepare('SELECT COUNT(*) as count FROM product_images WHERE product_id = ?').get(productId) as { count: number };
    const existingCount = countResult?.count || 0;

    const uploadedImages = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const id = generateId();
      const buffer = Buffer.from(await file.arrayBuffer());

      const filePath = await saveUploadedFile(buffer, file.name, file.type, productId);

      await db.prepare(
        'INSERT INTO product_images (id, product_id, file_path, original_name, mime_type) VALUES (?, ?, ?, ?, ?)'
      ).run(id, productId, filePath, file.name, file.type);

      // Set as thumbnail if this is the first image ever for this product
      if (existingCount === 0 && i === 0) {
        await db.prepare("UPDATE products SET thumbnail_path = ?, updated_at = datetime('now') WHERE id = ?").run(filePath, productId);
      }

      uploadedImages.push({ id, file_path: filePath, original_name: file.name });
    }

    return NextResponse.json({ images: uploadedImages });
  } catch (error) {
    console.error('Image upload error:', error);
    return NextResponse.json({ error: 'Failed to upload images' }, { status: 500 });
  }
}
