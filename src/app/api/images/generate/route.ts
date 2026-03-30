import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { generateId } from '@/lib/utils';
import { generateImage } from '@/lib/image-gen';
import { Scene, ProductImage } from '@/types';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { scene_ids, script_id } = body;

    const db = await getDb();
    let scenesToProcess: Scene[] = [];

    if (script_id) {
      scenesToProcess = await db.prepare(
        'SELECT * FROM scenes WHERE script_id = ? ORDER BY scene_number'
      ).all(script_id) as Scene[];
    } else if (scene_ids && scene_ids.length > 0) {
      const placeholders = scene_ids.map(() => '?').join(',');
      scenesToProcess = await db.prepare(
        `SELECT * FROM scenes WHERE id IN (${placeholders}) ORDER BY scene_number`
      ).all(...scene_ids) as Scene[];
    }

    if (scenesToProcess.length === 0) {
      return NextResponse.json({ error: 'No scenes found' }, { status: 404 });
    }

    const productId = scenesToProcess[0].product_id;
    const product = await db.prepare('SELECT name FROM products WHERE id = ?').get(productId) as { name: string } | undefined;
    if (!product) {
      return NextResponse.json({ error: 'Product not found' }, { status: 404 });
    }

    const productImages = await db.prepare(
      'SELECT * FROM product_images WHERE product_id = ?'
    ).all(productId) as ProductImage[];
    const productImagePaths = productImages.map(img => img.file_path);

    // Generate all images in parallel for speed
    const imagePromises = scenesToProcess.map(async (scene) => {
      try {
        const referenceImages = scene.uses_product_image ? productImagePaths : undefined;

        const { filePath } = await generateImage({
          prompt: scene.image_prompt,
          referenceImagePaths: referenceImages,
          productName: product.name,
        });

        return { scene, filePath, status: 'success' as const };
      } catch (error) {
        console.error(`Error generating image for scene ${scene.scene_number}:`, error);
        return { scene, filePath: null, status: 'error' as const, error: String(error) };
      }
    });

    const imageResults = await Promise.all(imagePromises);

    const results = [];
    for (const result of imageResults) {
      if (result.status === 'success' && result.filePath) {
        const lastVersion = await db.prepare(
          'SELECT MAX(version) as max_version FROM scene_images WHERE scene_id = ?'
        ).get(result.scene.id) as { max_version: number | null };
        const nextVersion = (lastVersion?.max_version || 0) + 1;

        await db.prepare('UPDATE scene_images SET is_current = 0 WHERE scene_id = ?').run(result.scene.id);

        const imageId = generateId();
        await db.prepare(
          'INSERT INTO scene_images (id, scene_id, version, file_path, prompt_used, is_current) VALUES (?, ?, ?, ?, ?, 1)'
        ).run(imageId, result.scene.id, nextVersion, result.filePath, result.scene.image_prompt);

        results.push({
          scene_id: result.scene.id, scene_number: result.scene.scene_number,
          image_id: imageId, version: nextVersion, file_path: result.filePath, status: 'success',
        });
      } else {
        results.push({
          scene_id: result.scene.id, scene_number: result.scene.scene_number,
          status: 'error', error: result.error,
        });
      }
    }

    return NextResponse.json({ results });
  } catch (error) {
    console.error('Image generation error:', error);
    return NextResponse.json({ error: 'Failed to generate images' }, { status: 500 });
  }
}
