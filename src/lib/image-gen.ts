import { generateId } from './utils';
import { saveFile } from './storage';

export async function generateImage(params: {
  prompt: string;
  referenceImagePaths?: string[];
  productName?: string;
}): Promise<{ filePath: string }> {
  const { prompt, referenceImagePaths, productName } = params;

  const apiKey = process.env.RUNWARE_API_KEY;
  if (!apiKey) {
    throw new Error('RUNWARE_API_KEY environment variable is not set');
  }

  // Build enhanced prompt
  let enhancedPrompt = prompt;
  if (referenceImagePaths && referenceImagePaths.length > 0 && productName) {
    enhancedPrompt = `Professional advertisement scene: ${prompt}. The "${productName}" product is featured prominently. Style: professional advertising photography, high production value, cinematic lighting, 8K quality.`;
  } else {
    enhancedPrompt = `Professional advertisement scene: ${prompt}. Style: professional advertising photography, high production value, cinematic lighting, 8K quality.`;
  }

  try {
    // Use Runware API with Nano Banana Pro model
    const response = await fetch('https://api.runware.ai/v1/images/generations', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify([{
        taskType: 'imageInference',
        taskUUID: generateId(),
        positivePrompt: enhancedPrompt,
        model: 'runware:101@1', // Nano Banana Pro
        numberResults: 1,
        outputFormat: 'WEBP',
        CFGScale: 7,
        scheduler: 'FlowMatchEulerDiscreteScheduler',
        width: 1024,
        height: 1024,
        steps: 28,
      }]),
    });

    if (!response.ok) {
      const errText = await response.text();
      console.error('Runware API error:', response.status, errText);
      throw new Error(`Runware API error: ${response.status}`);
    }

    const data = await response.json();

    if (data.data && data.data.length > 0 && data.data[0].imageURL) {
      // Download the image from the URL
      const imageUrl = data.data[0].imageURL;
      const imgResponse = await fetch(imageUrl);
      if (!imgResponse.ok) {
        throw new Error('Failed to download generated image');
      }

      const imageBuffer = Buffer.from(await imgResponse.arrayBuffer());
      const imageId = generateId();
      const fileName = `${imageId}.webp`;

      const filePath = await saveFile(imageBuffer, fileName, 'image/webp', 'generated');
      return { filePath };
    }

    throw new Error('No image returned from Runware API');
  } catch (error) {
    console.error('Image generation error:', error);
    // Fallback to placeholder
    return generatePlaceholder(prompt);
  }
}

async function generatePlaceholder(prompt: string): Promise<{ filePath: string }> {
  const imageId = generateId();
  const fileName = `${imageId}.svg`;

  const shortPrompt = prompt.length > 80 ? prompt.slice(0, 80) + '...' : prompt;
  const escaped = shortPrompt.replace(/[<>&"']/g, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <defs><linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" style="stop-color:#1a1a2e"/><stop offset="100%" style="stop-color:#16213e"/></linearGradient></defs>
  <rect width="1024" height="1024" fill="url(#bg)"/>
  <text x="512" y="480" font-family="system-ui" font-size="24" fill="#8b8b8b" text-anchor="middle">Image Generation Pending</text>
  <text x="512" y="520" font-family="system-ui" font-size="14" fill="#6b6b6b" text-anchor="middle">${escaped}</text>
</svg>`;

  const buffer = Buffer.from(svg);
  const filePath = await saveFile(buffer, fileName, 'image/svg+xml', 'generated');
  return { filePath };
}
