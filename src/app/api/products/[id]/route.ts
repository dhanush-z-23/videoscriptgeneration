import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { Scene, SceneImage } from '@/types';

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const db = await getDb();
    const product = await db.prepare('SELECT * FROM products WHERE id = ?').get(id);

    if (!product) {
      return NextResponse.json({ error: 'Product not found' }, { status: 404 });
    }

    const images = await db.prepare('SELECT * FROM product_images WHERE product_id = ?').all(id);
    const scripts = await db.prepare('SELECT * FROM scripts WHERE product_id = ? ORDER BY created_at').all(id);
    const selectedScript = await db.prepare('SELECT * FROM scripts WHERE product_id = ? AND is_selected = 1').get(id) as { id: string } | undefined;

    let scenes: (Scene & { current_image: SceneImage | null })[] = [];
    if (selectedScript) {
      const rawScenes = await db.prepare(
        'SELECT * FROM scenes WHERE script_id = ? ORDER BY scene_number'
      ).all(selectedScript.id) as Scene[];

      scenes = [];
      for (const scene of rawScenes) {
        const currentImage = await db.prepare(
          'SELECT * FROM scene_images WHERE scene_id = ? AND is_current = 1'
        ).get(scene.id) as SceneImage | undefined;
        scenes.push({ ...scene, current_image: currentImage || null });
      }
    }

    const messages = await db.prepare(
      'SELECT * FROM chat_messages WHERE product_id = ? ORDER BY created_at'
    ).all(id);

    return NextResponse.json({ product, images, scripts, scenes, messages });
  } catch (error) {
    console.error('Failed to fetch product:', error);
    return NextResponse.json({ error: 'Failed to fetch product' }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const db = await getDb();
    await db.prepare('DELETE FROM products WHERE id = ?').run(id);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Failed to delete product:', error);
    return NextResponse.json({ error: 'Failed to delete product' }, { status: 500 });
  }
}
