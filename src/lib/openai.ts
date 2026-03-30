import OpenAI from 'openai';
import { ScriptOption } from '@/types';
import fs from 'fs';
import path from 'path';

function getClient() {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error('OPENAI_API_KEY environment variable is not set');
  }
  return new OpenAI({ apiKey });
}

function imageToBase64DataUrl(filePath: string): string {
  const absolutePath = path.join(process.cwd(), 'public', filePath);
  const imageData = fs.readFileSync(absolutePath);
  const base64 = imageData.toString('base64');
  const ext = path.extname(filePath).toLowerCase();
  const mimeMap: Record<string, string> = {
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
  };
  const mime = mimeMap[ext] || 'image/jpeg';
  return `data:${mime};base64,${base64}`;
}

// ── STEP 1: Generate 3 brief script concepts (lightweight) ──
export interface ScriptBrief {
  title: string;
  summary: string;
  tone: string;
  hook: string;
  duration: string;
  style: string;
}

export async function generateScriptBriefs(
  productName: string,
  productUrl: string | null,
  context: string | null,
  productImagePaths: string[]
): Promise<ScriptBrief[]> {
  const client = getClient();

  const imageContent: OpenAI.Chat.Completions.ChatCompletionContentPart[] = [];
  for (const imgPath of productImagePaths) {
    try {
      const dataUrl = imageToBase64DataUrl(imgPath);
      imageContent.push({ type: 'image_url', image_url: { url: dataUrl, detail: 'low' } });
    } catch { /* skip missing images */ }
  }

  const prompt = `You are an expert cinematic advertising creative director. Generate 3 different ad script CONCEPTS (briefs only, not full scripts) for this product.

Product Name: ${productName}
${productUrl ? `Product URL: ${productUrl}` : ''}
${context ? `Additional Context: ${context}` : ''}
${productImagePaths.length > 0 ? 'Product images provided.' : ''}

LANGUAGE RULE: Generate ALL text content (title, summary, hook, voiceover) in English by default. ONLY generate in another language if the user explicitly requests it in the context (e.g., "in Hindi", "in Spanish", "en français").

For each concept provide ONLY:
- title: Catchy cinematic script title
- summary: 2-line concept summary describing the story and approach
- tone: Style keywords (e.g., "Emotional + lifestyle + transformation")
- hook: The opening hook line
- duration: Suggested duration (e.g., "25 sec")
- style: Visual production style (e.g., "Cinematic lifestyle + golden hour")

All 3 must be meaningfully different in concept, tone, and approach.

Return ONLY valid JSON:
{
  "briefs": [
    {
      "title": "Title",
      "summary": "2-line summary of the concept and story approach",
      "tone": "Tone keywords",
      "hook": "Opening hook line",
      "duration": "25 sec",
      "style": "Visual style"
    }
  ]
}`;

  const userContent: OpenAI.Chat.Completions.ChatCompletionContentPart[] = [
    ...imageContent,
    { type: 'text', text: prompt },
  ];

  const response = await client.chat.completions.create({
    model: 'gpt-4o',
    messages: [{ role: 'user', content: userContent }],
    response_format: { type: 'json_object' },
    max_tokens: 2000,
  });

  const text = response.choices[0]?.message?.content || '';
  const parsed = JSON.parse(text);
  return parsed.briefs as ScriptBrief[];
}

// ── STEP 2: Generate full script for selected brief ──
export async function generateFullScript(
  productName: string,
  productUrl: string | null,
  context: string | null,
  productImagePaths: string[],
  selectedBrief: ScriptBrief
): Promise<ScriptOption> {
  const client = getClient();

  const imageContent: OpenAI.Chat.Completions.ChatCompletionContentPart[] = [];
  for (const imgPath of productImagePaths) {
    try {
      const dataUrl = imageToBase64DataUrl(imgPath);
      imageContent.push({ type: 'image_url', image_url: { url: dataUrl, detail: 'low' } });
    } catch { /* skip */ }
  }

  const prompt = `You are an expert cinematic advertising creative director. Generate a COMPLETE scene-by-scene cinematic ad script package based on the selected concept below.

Product Name: ${productName}
${productUrl ? `Product URL: ${productUrl}` : ''}
${context ? `Additional Context: ${context}` : ''}
${productImagePaths.length > 0 ? 'Product images provided. Reference the actual product appearance in prompts.' : ''}

SELECTED CONCEPT:
- Title: ${selectedBrief.title}
- Summary: ${selectedBrief.summary}
- Tone: ${selectedBrief.tone}
- Hook: ${selectedBrief.hook}
- Duration: ${selectedBrief.duration}
- Style: ${selectedBrief.style}

Now generate the FULL detailed script with this EXACT structure:

**SCRIPT HEADER:**
- title, summary, theme, emotion, mood, tone, style, duration, aspect_ratio, hook

**SCENE-BY-SCENE BREAKDOWN (5-8 scenes):**
Each scene MUST have:
- scene_number: Sequential number
- scene_name: Descriptive name (e.g., "Hook", "City Pressure", "Product Reveal", "Transformation", "Final CTA")
- time_range: Time range (e.g., "0-3s", "3-6s")
- visual_description: What the viewer sees (brief, clear)
- dialogue: Voice over / dialogue for this scene. Leave empty string if none.
- image_prompt: VERY DETAILED image generation prompt. MUST include: subject description, setting, clothing/appearance, lighting style (e.g., soft golden hour, cinematic morning light), camera lens (e.g., 50mm, 35mm), depth of field (shallow/deep), photography style, mood/tone. Example: "cinematic morning light, Indian man in his 40s sitting on sofa looking tired and worried, soft sunlight through window, realistic lifestyle, moody tone, shallow depth of field, 50mm lens"
- video_prompt: VERY DETAILED video prompt. MUST include: camera movement (dolly, tracking, push-in, slow-mo), speed, motion style. Example: "slow dolly-in shot, natural light, subtle breathing motion, emotional fatigue expression, cinematic color grading, 4K commercial style"
- voiceover_text: Narration text for this time segment
- text_overlay: On-screen text (empty string if none)
- uses_product_image: true if the actual product should appear in this scene

**VOICEOVER SCRIPT (SEPARATE):**
Complete voiceover broken by time segments matching scenes.

RULES:
1. Image prompts must be hyper-detailed cinematic — lens type, DOF, lighting, color grading
2. Video prompts must describe camera motion and style
3. For product scenes, image prompt must describe exact product placement
4. Scene names should be narrative beat names
5. Voiceover must be emotional and brand-appropriate
6. LANGUAGE: Generate all voiceover_text, dialogue, and text_overlay in English by default. ONLY use another language if the user explicitly requested it in the context (e.g., "in Hindi", "in Spanish"). Image prompts and video prompts should always be in English regardless of language choice.

Return ONLY valid JSON:
{
  "title": "Script Title",
  "summary": "Concept summary",
  "theme": "Story theme",
  "emotion": "Emotion keywords",
  "mood": "Visual mood",
  "tone": "Tone",
  "style": "Production style",
  "duration": "25 sec",
  "aspect_ratio": "9:16 (Reels / Ads)",
  "hook": "Opening hook",
  "scenes": [
    {
      "scene_number": 1,
      "scene_name": "Hook",
      "time_range": "0-3s",
      "visual_description": "...",
      "dialogue": "...",
      "image_prompt": "hyper-detailed cinematic prompt...",
      "video_prompt": "detailed video prompt...",
      "voiceover_text": "...",
      "text_overlay": "",
      "uses_product_image": false
    }
  ],
  "full_voiceover": [
    { "time_range": "0-3s", "text": "VO segment" }
  ]
}`;

  const userContent: OpenAI.Chat.Completions.ChatCompletionContentPart[] = [
    ...imageContent,
    { type: 'text', text: prompt },
  ];

  const response = await client.chat.completions.create({
    model: 'gpt-4o',
    messages: [{ role: 'user', content: userContent }],
    response_format: { type: 'json_object' },
    max_tokens: 8000,
  });

  const text = response.choices[0]?.message?.content || '';
  if (!text) throw new Error('Empty response from OpenAI');
  return JSON.parse(text) as ScriptOption;
}

export async function refineImagePrompt(
  originalPrompt: string,
  userFeedback: string,
  productName: string
): Promise<string> {
  const client = getClient();

  const response = await client.chat.completions.create({
    model: 'gpt-4o-mini',
    messages: [{
      role: 'user',
      content: `You are an expert at writing cinematic image generation prompts. Refine the following image prompt based on user feedback. Keep the same hyper-detailed cinematic style with lens type, lighting, depth of field, and photography style details.

Original prompt: ${originalPrompt}
Product: ${productName}
User feedback: ${userFeedback}

Return ONLY the refined image prompt text, nothing else.`,
    }],
    max_tokens: 500,
  });

  return response.choices[0]?.message?.content?.trim() || originalPrompt;
}
