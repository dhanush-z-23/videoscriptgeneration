import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { generateId } from '@/lib/utils';
import { generateScriptBriefs } from '@/lib/openai';
import { ProductImage } from '@/types';

export async function POST(req: NextRequest) {
  const { product_id } = await req.json();

  if (!product_id) {
    return NextResponse.json({ error: 'product_id is required' }, { status: 400 });
  }

  const db = await getDb();
  const product = await db.prepare('SELECT * FROM products WHERE id = ?').get(product_id) as {
    id: string; name: string; product_url: string | null; context: string | null;
  } | undefined;

  if (!product) {
    return NextResponse.json({ error: 'Product not found' }, { status: 404 });
  }

  const images = await db.prepare('SELECT * FROM product_images WHERE product_id = ?').all(product_id) as ProductImage[];
  const imagePaths = images.map(img => img.file_path);

  try {
    // Delete existing unselected scripts
    await db.prepare('DELETE FROM scripts WHERE product_id = ? AND is_selected = 0').run(product_id);

    // Generate lightweight briefs only
    const briefs = await generateScriptBriefs(
      product.name,
      product.product_url,
      product.context,
      imagePaths
    );

    const savedScripts = [];

    for (const brief of briefs) {
      const id = generateId();

      await db.prepare(
        `INSERT INTO scripts (id, product_id, title, summary, tone, hook, style, duration, full_script_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id, product_id, brief.title, brief.summary, brief.tone, brief.hook,
        brief.style, brief.duration, JSON.stringify(brief)
      );

      savedScripts.push({ id, ...brief });
    }

    // Save assistant message
    const msgId = generateId();
    await db.prepare(
      'INSERT INTO chat_messages (id, product_id, role, content_type, content, data_json) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(msgId, product_id, 'assistant', 'scripts',
      'Here are 3 script concepts. Pick one and I\'ll generate the full scene-by-scene breakdown with prompts:',
      JSON.stringify(savedScripts));

    return NextResponse.json({ scripts: savedScripts });
  } catch (error) {
    console.error('Script generation error:', error);
    return NextResponse.json(
      { error: 'Failed to generate scripts. Please check your API key and try again.' },
      { status: 500 }
    );
  }
}
