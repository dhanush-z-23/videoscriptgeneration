import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { generateId } from '@/lib/utils';
import { generateFullScript, ScriptBrief } from '@/lib/openai';
import { ProductImage, ScriptOption } from '@/types';

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const db = await getDb();

  const script = await db.prepare('SELECT * FROM scripts WHERE id = ?').get(id) as {
    id: string; product_id: string; full_script_json: string;
    title: string; summary: string; tone: string; hook: string; style: string; duration: string;
  } | undefined;

  if (!script) {
    return NextResponse.json({ error: 'Script not found' }, { status: 404 });
  }

  // Deselect all scripts for this product
  await db.prepare('UPDATE scripts SET is_selected = 0 WHERE product_id = ?').run(script.product_id);
  await db.prepare('UPDATE scripts SET is_selected = 1 WHERE id = ?').run(id);

  // Delete existing scenes for other scripts
  await db.prepare('DELETE FROM scenes WHERE product_id = ? AND script_id != ?').run(script.product_id, id);

  // Check if full scenes already exist
  const existingScenes = await db.prepare('SELECT * FROM scenes WHERE script_id = ? ORDER BY scene_number').all(id);
  if (existingScenes.length > 0) {
    const updatedScript = await db.prepare('SELECT * FROM scripts WHERE id = ?').get(id);
    return NextResponse.json({ scenes: existingScenes, script: updatedScript });
  }

  // Get product info for full generation
  const product = await db.prepare('SELECT * FROM products WHERE id = ?').get(script.product_id) as {
    id: string; name: string; product_url: string | null; context: string | null;
  };
  const images = await db.prepare('SELECT * FROM product_images WHERE product_id = ?').all(script.product_id) as ProductImage[];
  const imagePaths = images.map(img => img.file_path);

  // Parse the stored brief
  const brief: ScriptBrief = JSON.parse(script.full_script_json);

  try {
    // Generate the FULL detailed script from the brief
    const fullScript: ScriptOption = await generateFullScript(
      product.name, product.product_url, product.context,
      imagePaths, brief
    );

    // Update the script record with full data
    const voiceoverJson = JSON.stringify(fullScript.full_voiceover || []);
    await db.prepare(`
      UPDATE scripts SET
        title = ?, summary = ?, tone = ?, hook = ?,
        theme = ?, emotion = ?, mood = ?, style = ?,
        duration = ?, aspect_ratio = ?,
        full_script_json = ?, full_voiceover = ?
      WHERE id = ?
    `).run(
      fullScript.title, fullScript.summary, fullScript.tone, fullScript.hook,
      fullScript.theme || null, fullScript.emotion || null, fullScript.mood || null,
      fullScript.style || null, fullScript.duration || null, fullScript.aspect_ratio || null,
      JSON.stringify(fullScript), voiceoverJson, id
    );

    // Create scenes
    const scenes = [];
    for (const scene of fullScript.scenes) {
      const sceneId = generateId();
      await db.prepare(`
        INSERT INTO scenes (id, script_id, product_id, scene_number, scene_name, time_range, visual_description, dialogue, image_prompt, video_prompt, voiceover_text, text_overlay, uses_product_image)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        sceneId, id, script.product_id, scene.scene_number,
        scene.scene_name || `Scene ${scene.scene_number}`,
        scene.time_range || '',
        scene.visual_description, scene.dialogue || null,
        scene.image_prompt, scene.video_prompt,
        scene.voiceover_text, scene.text_overlay || null,
        scene.uses_product_image ? 1 : 0
      );

      scenes.push({
        id: sceneId, script_id: id, product_id: script.product_id,
        scene_number: scene.scene_number,
        scene_name: scene.scene_name || `Scene ${scene.scene_number}`,
        time_range: scene.time_range || '',
        visual_description: scene.visual_description,
        dialogue: scene.dialogue || null,
        image_prompt: scene.image_prompt,
        video_prompt: scene.video_prompt,
        voiceover_text: scene.voiceover_text,
        text_overlay: scene.text_overlay || null,
        uses_product_image: scene.uses_product_image ? 1 : 0,
      });
    }

    // Chat message
    const msgId = generateId();
    await db.prepare(
      'INSERT INTO chat_messages (id, product_id, role, content_type, content) VALUES (?, ?, ?, ?, ?)'
    ).run(msgId, script.product_id, 'assistant', 'text',
      `Full script generated! "${fullScript.title}" — ${scenes.length} scenes with detailed image prompts, video prompts, and voiceover. Review the breakdown and generate your moodboard when ready.`);

    const updatedScript = await db.prepare('SELECT * FROM scripts WHERE id = ?').get(id);
    return NextResponse.json({ scenes, script: updatedScript });
  } catch (error) {
    const errMsg = error instanceof Error ? error.message : String(error);
    console.error('Full script generation error:', errMsg, error);
    return NextResponse.json(
      { error: `Failed to generate full script: ${errMsg}` },
      { status: 500 }
    );
  }
}
