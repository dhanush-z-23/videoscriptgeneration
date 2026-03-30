import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { generateId } from '@/lib/utils';
import { Scene, VoiceoverSegment } from '@/types';
import { saveFile } from '@/lib/storage';

// ElevenLabs voice IDs
const VOICE_MAP: Record<string, string> = {
  'rachel': '21m00Tcm4TlvDq8ikWAM',    // Rachel - calm, warm
  'drew': '29vD33N1CtxCmqQRPOHJ',       // Drew - confident, professional
  'clyde': '2EiwWnXFnvU5JabPnv8n',      // Clyde - deep, authoritative
  'paul': '5Q0t7uMcjvnagumLfvZi',       // Paul - balanced, narration
  'domi': 'AZnzlk1XvdvUeBnXmlld',       // Domi - strong, expressive
  'bella': 'EXAVITQu4vr4xnSDxMaL',      // Bella - soft, warm
  'josh': 'TxGEqnHWrfWFTfGW9XjX',       // Josh - deep, narrative
  'arnold': 'VR6AewLTigWG4xSOukaG',     // Arnold - crisp, authoritative
  'adam': 'pNInz6obpgDQGcFmaJgB',       // Adam - deep, confident
  'sam': 'yoZ06aMxZJJ28mfd3POQ',        // Sam - dynamic, energetic
};

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { script_id, voice } = body;

    if (!script_id || !voice) {
      return NextResponse.json({ error: 'script_id and voice are required' }, { status: 400 });
    }

    const apiKey = process.env.ELEVENLABS_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ error: 'ElevenLabs API key not configured' }, { status: 500 });
    }

    const db = await getDb();
    const script = await db.prepare('SELECT * FROM scripts WHERE id = ?').get(script_id) as {
      id: string; product_id: string; full_voiceover: string | null; title: string;
    } | undefined;

    if (!script) {
      return NextResponse.json({ error: 'Script not found' }, { status: 404 });
    }

    // Build voiceover text
    let voiceoverText = '';

    if (script.full_voiceover) {
      try {
        const segments: VoiceoverSegment[] = JSON.parse(script.full_voiceover);
        voiceoverText = segments.map(s => s.text).join(' ');
      } catch {
        // fallback below
      }
    }

    if (!voiceoverText) {
      const scenes = await db.prepare(
        'SELECT * FROM scenes WHERE script_id = ? ORDER BY scene_number'
      ).all(script_id) as Scene[];
      voiceoverText = scenes.map(s => s.dialogue || s.voiceover_text).filter(Boolean).join(' ');
    }

    if (!voiceoverText.trim()) {
      return NextResponse.json({ error: 'No voiceover text available for this script' }, { status: 400 });
    }

    const voiceId = VOICE_MAP[voice];
    if (!voiceId) {
      return NextResponse.json({ error: `Unknown voice: ${voice}` }, { status: 400 });
    }

    // Call ElevenLabs TTS API (eleven_multilingual_v2 auto-detects language)
    const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'xi-api-key': apiKey,
      },
      body: JSON.stringify({
        text: voiceoverText,
        model_id: 'eleven_multilingual_v2',
        voice_settings: {
          stability: 0.5,
          similarity_boost: 0.75,
          style: 0.5,
          use_speaker_boost: true,
        },
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      console.error('ElevenLabs API error:', response.status, errText);
      return NextResponse.json({
        error: `Voice generation failed (${response.status}). Try a different voice or shorter script.`,
        voiceover_text: voiceoverText,
      }, { status: 502 });
    }

    // Save the audio file
    const audioBuffer = Buffer.from(await response.arrayBuffer());
    const audioId = generateId();
    const fileName = `voiceover_${audioId}.mp3`;

    const audioUrl = await saveFile(audioBuffer, fileName, 'audio/mpeg', 'generated');

    return NextResponse.json({ audio_url: audioUrl, voice, voiceover_text: voiceoverText });
  } catch (error) {
    console.error('Voiceover generation error:', error);
    return NextResponse.json({
      error: 'Failed to generate voiceover. Please try again.',
    }, { status: 500 });
  }
}
