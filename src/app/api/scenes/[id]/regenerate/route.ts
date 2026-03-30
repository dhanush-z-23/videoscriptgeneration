import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { generateId } from '@/lib/utils';
import { generateImage } from '@/lib/image-gen';
import { Scene, ProductImage } from '@/types';
import { refineImagePrompt } from '@/lib/openai';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await req.json();
    const { prompt_override, feedback } = body;

    const db = await getDb();
    const scene = await db.prepare('SELECT * FROM scenes WHERE id = ?').get(id) as Scene | undefined;

    if (!scene) {
      return NextResponse.json({ error: 'Scene not found' }, { status: 404 });
    }

    const product = await db.prepare('SELECT * FROM products WHERE id = ?').get(scene.product_id) as { id: string; name: string } | undefined;
    if (!product) {
      return NextResponse.json({ error: 'Product not found' }, { status: 404 });
    }

    const productImages = await db.prepare(
      'SELECT * FROM product_images WHERE product_id = ?'
    ).all(scene.product_id) as ProductImage[];
    const productImagePaths = productImages.map(img => img.file_path);

    let promptToUse = scene.image_prompt;
    if (prompt_override) {
      promptToUse = prompt_override;
    } else if (feedback) {
      promptToUse = await refineImagePrompt(scene.image_prompt, feedback, product.name);
    }

    const referenceImages = scene.uses_product_image ? productImagePaths : undefined;

    const { filePath } = await generateImage({
      prompt: promptToUse,
      referenceImagePaths: referenceImages,
      productName: product.name,
    });

    const lastVersion = await db.prepare(
      'SELECT MAX(version) as max_version FROM scene_images WHERE scene_id = ?'
    ).get(id) as { max_version: number | null };
    const nextVersion = (lastVersion?.max_version || 0) + 1;

    await db.prepare('UPDATE scene_images SET is_current = 0 WHERE scene_id = ?').run(id);

    const imageId = generateId();
    await db.prepare(
      'INSERT INTO scene_images (id, scene_id, version, file_path, prompt_used, is_current) VALUES (?, ?, ?, ?, ?, 1)'
    ).run(imageId, id, nextVersion, filePath, promptToUse);

    const allVersions = await db.prepare(
      'SELECT * FROM scene_images WHERE scene_id = ? ORDER BY version DESC'
    ).all(id);

    return NextResponse.json({
      image: { id: imageId, scene_id: id, version: nextVersion, file_path: filePath, prompt_used: promptToUse, is_current: 1 },
      all_versions: allVersions,
    });
  } catch (error) {
    console.error('Scene regeneration error:', error);
    return NextResponse.json({ error: 'Failed to regenerate scene image' }, { status: 500 });
  }
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const db = await getDb();
    const versions = await db.prepare(
      'SELECT * FROM scene_images WHERE scene_id = ? ORDER BY version DESC'
    ).all(id);
    return NextResponse.json({ versions });
  } catch (error) {
    console.error('Fetch versions error:', error);
    return NextResponse.json({ error: 'Failed to fetch versions' }, { status: 500 });
  }
}
