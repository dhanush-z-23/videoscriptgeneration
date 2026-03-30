'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Product, Script, Scene, SceneImage, ChatMessage, ProductImage, WorkflowStage, VoiceoverSegment } from '@/types';

interface SceneWithImage extends Scene {
  current_image?: SceneImage | null;
  all_versions?: SceneImage[];
}

// ElevenLabs voice options
const VOICE_OPTIONS = [
  { id: 'rachel', name: 'Rachel', desc: 'Calm & warm — great for lifestyle ads' },
  { id: 'drew', name: 'Drew', desc: 'Confident & professional — corporate/tech' },
  { id: 'clyde', name: 'Clyde', desc: 'Deep & authoritative — premium brands' },
  { id: 'paul', name: 'Paul', desc: 'Balanced narration — versatile' },
  { id: 'bella', name: 'Bella', desc: 'Soft & warm — beauty/wellness' },
  { id: 'josh', name: 'Josh', desc: 'Deep narrative — cinematic' },
  { id: 'adam', name: 'Adam', desc: 'Confident & deep — luxury/auto' },
  { id: 'sam', name: 'Sam', desc: 'Dynamic & energetic — sports/youth' },
];

export default function ProductPage() {
  const params = useParams();
  const router = useRouter();
  const productId = params.id as string;

  const [product, setProduct] = useState<Product | null>(null);
  const [productImages, setProductImages] = useState<ProductImage[]>([]);
  const [scripts, setScripts] = useState<Script[]>([]);
  const [scenes, setScenes] = useState<SceneWithImage[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [stage, setStage] = useState<WorkflowStage>('input');
  const [loading, setLoading] = useState(true);
  const [chatInput, setChatInput] = useState('');
  const [processing, setProcessing] = useState(false);
  const [generatingImages, setGeneratingImages] = useState(false);
  const [generatingFullScript, setGeneratingFullScript] = useState(false);
  const [regeneratingScene, setRegeneratingScene] = useState<string | null>(null);
  const [showMoodboard, setShowMoodboard] = useState(false);
  const [regeneratePrompt, setRegeneratePrompt] = useState<Record<string, string>>({});
  const [showRegenerateInput, setShowRegenerateInput] = useState<Record<string, boolean>>({});
  const [uploadingImages, setUploadingImages] = useState(false);
  const [selectedScript, setSelectedScript] = useState<Script | null>(null);
  // Voiceover state
  const [showVoiceover, setShowVoiceover] = useState(false);
  const [selectedVoice, setSelectedVoice] = useState<string | null>(null);
  const [generatingVoiceover, setGeneratingVoiceover] = useState(false);
  const [voiceoverAudioUrl, setVoiceoverAudioUrl] = useState<string | null>(null);

  const chatEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const fetchProduct = useCallback(async () => {
    try {
      const res = await fetch(`/api/products/${productId}`);
      const data = await res.json();
      setProduct(data.product);
      setProductImages(data.images || []);
      setScripts(data.scripts || []);
      setMessages(data.messages || []);

      const selected = (data.scripts || []).find((s: Script) => s.is_selected);
      if (selected) setSelectedScript(selected);

      if (data.scenes && data.scenes.length > 0) {
        setScenes(data.scenes);
        const hasImages = data.scenes.some((s: SceneWithImage) => s.current_image);
        setStage(hasImages ? 'moodboard' : 'scenes');
      } else if (data.scripts && data.scripts.length > 0) {
        setStage(selected && data.scenes?.length > 0 ? 'scenes' : 'scripts');
      } else {
        setStage('input');
      }
    } catch (error) { console.error('Failed to fetch product:', error); }
    finally { setLoading(false); }
  }, [productId]);

  useEffect(() => { fetchProduct(); }, [fetchProduct]);
  useEffect(() => { chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  // ── Chat ──
  async function handleSendMessage() {
    if (!chatInput.trim() || processing) return;
    const msg = chatInput.trim();
    setChatInput('');

    const userMsg: ChatMessage = {
      id: Date.now().toString(), product_id: productId, role: 'user',
      content_type: 'text', content: msg, data_json: null, created_at: new Date().toISOString(),
    };
    setMessages(prev => [...prev, userMsg]);

    await fetch('/api/chat', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ product_id: productId, message: msg }),
    });

    if (stage === 'input') {
      setProcessing(true);
      setMessages(prev => [...prev, {
        id: (Date.now() + 1).toString(), product_id: productId, role: 'assistant',
        content_type: 'text', content: 'Generating 3 script concepts for your product...',
        data_json: null, created_at: new Date().toISOString(),
      }]);

      try {
        const res = await fetch('/api/scripts/generate', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ product_id: productId }),
        });
        const data = await res.json();
        if (data.error) {
          setMessages(prev => [...prev, {
            id: (Date.now() + 2).toString(), product_id: productId, role: 'assistant',
            content_type: 'text', content: `Error: ${data.error}`, data_json: null, created_at: new Date().toISOString(),
          }]);
        } else {
          await fetchProduct();
          setStage('scripts');
        }
      } catch (error) { console.error(error); }
      finally { setProcessing(false); }
    }
  }

  // ── Select Script → triggers full generation ──
  async function handleSelectScript(scriptId: string) {
    setGeneratingFullScript(true);
    setMessages(prev => [...prev, {
      id: Date.now().toString(), product_id: productId, role: 'assistant',
      content_type: 'text', content: 'Great choice! Generating the full scene-by-scene breakdown with image prompts, video prompts, and voiceover...',
      data_json: null, created_at: new Date().toISOString(),
    }]);

    try {
      const res = await fetch(`/api/scripts/${scriptId}/select`, { method: 'POST' });
      const data = await res.json();
      if (data.error) {
        setMessages(prev => [...prev, {
          id: (Date.now() + 1).toString(), product_id: productId, role: 'assistant',
          content_type: 'text', content: `Error: ${data.error}`, data_json: null, created_at: new Date().toISOString(),
        }]);
      } else {
        setScenes(data.scenes || []);
        if (data.script) setSelectedScript(data.script);
        setStage('scenes');
        await fetchProduct();
      }
    } catch (error) { console.error(error); }
    finally { setGeneratingFullScript(false); }
  }

  // ── Image Generation ──
  async function handleGenerateAllImages() {
    const selected = scripts.find(s => s.is_selected);
    if (!selected) return;
    setGeneratingImages(true);
    setStage('generating');
    try {
      const res = await fetch('/api/images/generate', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ script_id: selected.id }),
      });
      const data = await res.json();
      if (data.results) { await fetchProduct(); setStage('moodboard'); }
    } catch (error) { console.error(error); }
    finally { setGeneratingImages(false); }
  }

  async function handleRegenerateScene(sceneId: string) {
    setRegeneratingScene(sceneId);
    try {
      const feedback = regeneratePrompt[sceneId]?.trim();
      const res = await fetch(`/api/scenes/${sceneId}/regenerate`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ feedback: feedback || undefined }),
      });
      const data = await res.json();
      if (data.image) {
        setScenes(prev => prev.map(s =>
          s.id === sceneId ? { ...s, current_image: data.image, all_versions: data.all_versions } : s
        ));
        setRegeneratePrompt(prev => ({ ...prev, [sceneId]: '' }));
        setShowRegenerateInput(prev => ({ ...prev, [sceneId]: false }));
      }
    } catch (error) { console.error(error); }
    finally { setRegeneratingScene(null); }
  }

  async function fetchVersions(sceneId: string) {
    const res = await fetch(`/api/scenes/${sceneId}/regenerate`);
    const data = await res.json();
    setScenes(prev => prev.map(s =>
      s.id === sceneId ? { ...s, all_versions: data.versions } : s
    ));
  }

  async function handleUploadImages(e: React.ChangeEvent<HTMLInputElement>) {
    if (!e.target.files || e.target.files.length === 0) return;
    setUploadingImages(true);
    const formData = new FormData();
    formData.append('product_id', productId);
    Array.from(e.target.files).forEach(file => formData.append('images', file));
    try {
      await fetch('/api/images/upload', { method: 'POST', body: formData });
      await fetchProduct();
    } catch (error) { console.error(error); }
    finally { setUploadingImages(false); }
  }

  // ── Voiceover ──
  async function handleGenerateVoiceover() {
    if (!selectedVoice || !selectedScript) return;
    setGeneratingVoiceover(true);
    try {
      const res = await fetch('/api/voiceover/generate', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ script_id: selectedScript.id, voice: selectedVoice }),
      });
      const data = await res.json();
      if (data.audio_url) {
        setVoiceoverAudioUrl(data.audio_url);
      } else if (data.error) {
        alert(data.error);
      }
    } catch (error) { console.error(error); }
    finally { setGeneratingVoiceover(false); }
  }

  function getVoiceover(): VoiceoverSegment[] {
    if (!selectedScript?.full_voiceover) return [];
    try { return JSON.parse(selectedScript.full_voiceover); } catch { return []; }
  }

  function getFullVoiceoverText(): string {
    const segments = getVoiceover();
    if (segments.length > 0) return segments.map(s => s.text).join(' ');
    // Fallback: combine scene voiceover texts
    return scenes.map(s => s.voiceover_text).filter(Boolean).join(' ');
  }

  function downloadTextFile(content: string, filename: string) {
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename; a.click();
    URL.revokeObjectURL(url);
  }

  function downloadScriptAsText() {
    if (!selectedScript) return;
    const vo = getVoiceover();
    let text = `${selectedScript.title}\n${'='.repeat(50)}\n\n`;
    if (selectedScript.theme) text += `Theme: ${selectedScript.theme}\n`;
    if (selectedScript.emotion) text += `Emotion: ${selectedScript.emotion}\n`;
    if (selectedScript.mood) text += `Mood: ${selectedScript.mood}\n`;
    if (selectedScript.style) text += `Style: ${selectedScript.style}\n`;
    if (selectedScript.duration) text += `Duration: ${selectedScript.duration}\n`;
    if (selectedScript.aspect_ratio) text += `Aspect Ratio: ${selectedScript.aspect_ratio}\n`;
    text += `\n${'─'.repeat(50)}\n\n`;

    for (const scene of scenes) {
      text += `SCENE ${scene.scene_number} — ${scene.scene_name} (${scene.time_range})\n\n`;
      text += `Visual: ${scene.visual_description}\n`;
      if (scene.dialogue) text += `Voice Over: "${scene.dialogue}"\n`;
      text += `Image Prompt: ${scene.image_prompt}\n`;
      if (scene.video_prompt) text += `Video Prompt: ${scene.video_prompt}\n`;
      if (scene.text_overlay) text += `Text Overlay: ${scene.text_overlay}\n`;
      text += `\n${'─'.repeat(50)}\n\n`;
    }

    if (vo.length > 0) {
      text += `\nVOICEOVER SCRIPT\n${'='.repeat(50)}\n\n`;
      for (const seg of vo) {
        text += `${seg.time_range}: "${seg.text}"\n`;
      }
    }

    downloadTextFile(text, `${selectedScript.title.replace(/[^a-zA-Z0-9]/g, '_')}_script.txt`);
  }

  if (loading) return <div className="min-h-screen flex items-center justify-center"><div className="animate-pulse-subtle text-[var(--text-secondary)]">Loading...</div></div>;
  if (!product) return <div className="min-h-screen flex items-center justify-center"><div className="text-center"><p className="text-[var(--text-secondary)] mb-4">Product not found</p><button onClick={() => router.push('/')} className="btn-primary px-4 py-2 rounded-xl">Go Home</button></div></div>;

  return (
    <div className="min-h-screen flex flex-col">
      {/* Header */}
      <header className="border-b border-[var(--border-color)] px-4 py-3 flex items-center gap-3 shrink-0">
        <button onClick={() => router.push('/')} className="btn-ghost p-2 rounded-lg">
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none"><path d="M12 14L6 9L12 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
        </button>
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-[var(--accent)] flex items-center justify-center shrink-0">
            <span className="text-[var(--bg-primary)] font-bold text-xs">A</span>
          </div>
          <h1 className="font-semibold truncate">{product.name}</h1>
          <div className="flex items-center gap-2 ml-auto shrink-0">
            {(['input', 'scripts', 'scenes', 'moodboard'] as const).map((s, i) => (
              <div key={s} className="flex items-center gap-1">
                <div className={`w-2 h-2 rounded-full ${
                  stage === s || (stage === 'generating' && s === 'scenes') ? 'bg-[var(--accent)]' :
                  (['input', 'scripts', 'scenes', 'generating', 'moodboard'].indexOf(stage) > i) ? 'bg-[var(--success)]' :
                  'bg-[var(--border-color)]'
                }`} />
                <span className="text-xs text-[var(--text-muted)] hidden sm:inline capitalize">{s}</span>
              </div>
            ))}
          </div>
        </div>
      </header>

      <div className="flex-1 flex overflow-hidden">
        {/* ── Chat Panel ── */}
        <div className="w-[380px] border-r border-[var(--border-color)] flex flex-col shrink-0">
          {productImages.length > 0 && (
            <div className="p-3 border-b border-[var(--border-color)]">
              <div className="flex items-center gap-2 mb-2">
                <span className="text-xs text-[var(--text-secondary)] font-medium">Product Images</span>
                <button onClick={() => fileInputRef.current?.click()} className="text-xs text-[var(--accent)] hover:underline">+ Add</button>
              </div>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {productImages.map(img => (
                  <img key={img.id} src={img.file_path} alt="Product" className="w-14 h-14 rounded-lg object-cover shrink-0 border border-[var(--border-color)]" />
                ))}
              </div>
            </div>
          )}

          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {messages.length === 0 && stage === 'input' && (
              <div className="text-center text-[var(--text-muted)] mt-8">
                <p className="text-sm">Describe your product and the ad you want.</p>
                <p className="text-xs mt-2">Example: &ldquo;25 sec cinematic ad, emotional lifestyle storytelling&rdquo;</p>
              </div>
            )}
            {messages.map(msg => (
              <div key={msg.id} className={`animate-slide-up ${msg.role === 'user' ? 'flex justify-end' : ''}`}>
                <div className={`max-w-[90%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                  msg.role === 'user' ? 'bg-[var(--accent)] text-[var(--bg-primary)] rounded-br-sm' : 'bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-bl-sm'
                }`}>
                  <p className="whitespace-pre-wrap">{msg.content}</p>
                </div>
              </div>
            ))}
            {(processing || generatingFullScript) && (
              <div className="animate-slide-up">
                <div className="bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-2xl rounded-bl-sm px-4 py-3 max-w-[85%]">
                  <div className="flex items-center gap-2">
                    <div className="flex gap-1">
                      {[0, 150, 300].map(d => <div key={d} className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-bounce" style={{ animationDelay: `${d}ms` }} />)}
                    </div>
                    <span className="text-xs text-[var(--text-muted)]">{generatingFullScript ? 'Generating full script...' : 'Generating concepts...'}</span>
                  </div>
                </div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          <div className="p-3 border-t border-[var(--border-color)]">
            <div className="flex items-center gap-2">
              <input ref={fileInputRef} type="file" multiple accept="image/*" onChange={handleUploadImages} className="hidden" />
              <button onClick={() => fileInputRef.current?.click()} className="btn-ghost p-2 rounded-lg shrink-0" disabled={uploadingImages}>
                {uploadingImages ? <div className="w-5 h-5 border-2 border-[var(--text-muted)] border-t-transparent rounded-full animate-spin" /> : <svg width="18" height="18" viewBox="0 0 18 18" fill="none"><path d="M9 3V15M3 9H15" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/></svg>}
              </button>
              <input type="text" value={chatInput} onChange={e => setChatInput(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSendMessage(); }}}
                placeholder={stage === 'input' ? 'Describe your product and ad requirements...' : 'Ask anything...'}
                className="flex-1 bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-xl px-4 py-2.5 text-sm chat-input placeholder:text-[var(--text-muted)]"
                disabled={processing || generatingFullScript} />
              <button onClick={handleSendMessage} disabled={!chatInput.trim() || processing || generatingFullScript} className="btn-primary p-2.5 rounded-xl shrink-0 disabled:opacity-30">
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M14 2L7 9M14 2L9.5 14L7 9M14 2L2 6.5L7 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
              </button>
            </div>
          </div>
        </div>

        {/* ── Canvas Panel ── */}
        <div className="flex-1 overflow-y-auto bg-[var(--bg-primary)]">

          {/* ====== SCRIPT BRIEFS (compact cards) ====== */}
          {stage === 'scripts' && scripts.length > 0 && (
            <div className="p-6 max-w-3xl mx-auto animate-fade-in">
              <h2 className="text-xl font-semibold mb-1">Choose a Script Concept</h2>
              <p className="text-sm text-[var(--text-secondary)] mb-6">Pick one and I&apos;ll generate the full scene-by-scene breakdown.</p>

              <div className="space-y-3">
                {scripts.filter(s => !s.is_selected).map((script, index) => (
                  <div
                    key={script.id}
                    onClick={() => !generatingFullScript && handleSelectScript(script.id)}
                    className={`bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-xl p-5 card-hover cursor-pointer group ${generatingFullScript ? 'opacity-50 pointer-events-none' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-2">
                          <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-[var(--accent-subtle)] text-[var(--accent)]">
                            {index + 1}
                          </span>
                          <h3 className="text-base font-semibold group-hover:text-[var(--accent)] transition-colors truncate">
                            {script.title}
                          </h3>
                        </div>
                        <p className="text-sm text-[var(--text-secondary)] leading-relaxed">{script.summary}</p>
                        <div className="flex items-center gap-3 mt-3 text-xs text-[var(--text-muted)]">
                          {script.tone && <span className="px-2 py-0.5 rounded-full bg-[var(--bg-tertiary)]">{script.tone}</span>}
                          {script.duration && <span>{script.duration}</span>}
                        </div>
                      </div>
                      <button className="btn-primary px-4 py-2 rounded-lg text-sm shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                        Select
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {generatingFullScript && (
                <div className="mt-6 flex items-center justify-center gap-3 p-6 bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-xl">
                  <div className="w-5 h-5 border-2 border-[var(--border-color)] border-t-[var(--accent)] rounded-full animate-spin" />
                  <span className="text-sm text-[var(--text-secondary)]">Generating full scene-by-scene script with prompts...</span>
                </div>
              )}
            </div>
          )}

          {/* ====== SCENE BREAKDOWN ====== */}
          {stage === 'scenes' && scenes.length > 0 && (
            <div className="p-6 max-w-4xl mx-auto animate-fade-in">
              {/* Script Header */}
              {selectedScript && (
                <div className="mb-8">
                  <div className="flex items-center justify-between mb-2">
                    <h2 className="text-xl font-bold">{selectedScript.title}</h2>
                    <button onClick={downloadScriptAsText} className="btn-ghost px-3 py-1.5 rounded-lg text-xs flex items-center gap-1.5">
                      <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M7 1V9M7 9L4 6M7 9L10 6M2 11H12" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/></svg>
                      Download Script
                    </button>
                  </div>

                  {/* Concept Block */}
                  <div className="bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-xl p-5 mb-4">
                    <h3 className="text-sm font-semibold mb-3">Story Concept</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {[
                        { label: 'Theme', value: selectedScript.theme },
                        { label: 'Emotion', value: selectedScript.emotion },
                        { label: 'Mood', value: selectedScript.mood },
                        { label: 'Style', value: selectedScript.style },
                      ].filter(m => m.value).map(m => (
                        <div key={m.label}>
                          <span className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">{m.label}</span>
                          <p className="text-sm mt-0.5">{m.value}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-4 text-sm text-[var(--text-secondary)]">
                    {selectedScript.duration && <span>Duration: <strong className="text-[var(--text-primary)]">{selectedScript.duration}</strong></span>}
                    {selectedScript.aspect_ratio && <span>Aspect Ratio: <strong className="text-[var(--text-primary)]">{selectedScript.aspect_ratio}</strong></span>}
                  </div>
                </div>
              )}

              {/* Actions bar */}
              <div className="flex items-center justify-between mb-6 pb-4 border-b border-[var(--border-color)]">
                <h3 className="text-lg font-semibold">Shot-by-Shot Script + AI Prompts</h3>
                <div className="flex items-center gap-2">
                  <button onClick={() => setShowVoiceover(true)} className="btn-secondary px-4 py-2 rounded-xl text-sm">
                    Generate Voiceover
                  </button>
                  <button onClick={handleGenerateAllImages} disabled={generatingImages} className="btn-primary px-5 py-2.5 rounded-xl text-sm font-medium">
                    {generatingImages ? 'Generating...' : 'Generate All Images'}
                  </button>
                </div>
              </div>

              {/* Scene Cards */}
              <div className="space-y-6">
                {scenes.map(scene => (
                  <div key={scene.id} className="border-b border-[var(--border-color)] pb-6 last:border-0">
                    <div className="flex items-center gap-2 mb-4">
                      <h4 className="text-base font-bold">
                        Scene {scene.scene_number} — {scene.scene_name} ({scene.time_range})
                      </h4>
                      {scene.uses_product_image === 1 && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-400 font-medium">PRODUCT SHOT</span>
                      )}
                    </div>

                    <div className="mb-3">
                      <h5 className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-wider mb-1">Visual:</h5>
                      <p className="text-sm text-[var(--text-primary)] pl-4">{scene.visual_description}</p>
                    </div>

                    {scene.dialogue && (
                      <div className="mb-3">
                        <h5 className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-wider mb-1">Voice Over:</h5>
                        <p className="text-sm text-[var(--text-primary)] pl-4 font-medium">&ldquo;{scene.dialogue}&rdquo;</p>
                      </div>
                    )}

                    <div className="mb-3">
                      <h5 className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-wider mb-1">Image Prompt:</h5>
                      <p className="text-sm text-[var(--text-secondary)] pl-4 bg-[var(--bg-secondary)] rounded-lg p-3 border border-[var(--border-color)]">{scene.image_prompt}</p>
                    </div>

                    {scene.video_prompt && (
                      <div className="mb-3">
                        <h5 className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-wider mb-1">Video Prompt:</h5>
                        <p className="text-sm text-[var(--text-secondary)] pl-4 bg-[var(--bg-secondary)] rounded-lg p-3 border border-[var(--border-color)]">{scene.video_prompt}</p>
                      </div>
                    )}

                    {scene.text_overlay && (
                      <div className="mb-3">
                        <h5 className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-wider mb-1">Text Overlay:</h5>
                        <p className="text-sm text-[var(--text-primary)] pl-4 font-medium">{scene.text_overlay}</p>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Voiceover Section */}
              {getVoiceover().length > 0 && (
                <div className="mt-8 pt-6 border-t border-[var(--border-color)]">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-lg font-semibold">Voiceover Script</h3>
                    <div className="flex items-center gap-2">
                      <button onClick={() => downloadTextFile(getFullVoiceoverText(), 'voiceover_script.txt')} className="btn-ghost px-3 py-1.5 rounded-lg text-xs flex items-center gap-1.5">
                        <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M7 1V9M7 9L4 6M7 9L10 6M2 11H12" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/></svg>
                        Download VO Script
                      </button>
                      <button onClick={() => setShowVoiceover(true)} className="btn-secondary px-3 py-1.5 rounded-lg text-xs">
                        Generate Audio
                      </button>
                    </div>
                  </div>
                  <div className="bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-xl p-5 space-y-3">
                    {getVoiceover().map((seg: VoiceoverSegment, i: number) => (
                      <div key={i} className="flex gap-3">
                        <span className="text-xs font-mono text-[var(--accent)] shrink-0 w-16 pt-0.5">{seg.time_range}</span>
                        <p className="text-sm text-[var(--text-primary)]">&ldquo;{seg.text}&rdquo;</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ====== GENERATING IMAGES ====== */}
          {stage === 'generating' && (
            <div className="p-6 flex flex-col items-center justify-center min-h-[400px] animate-fade-in">
              <div className="w-16 h-16 border-4 border-[var(--border-color)] border-t-[var(--accent)] rounded-full animate-spin mb-4" />
              <h2 className="text-xl font-semibold mb-2">Generating Moodboard</h2>
              <p className="text-sm text-[var(--text-secondary)]">Creating visuals for {scenes.length} scenes...</p>
            </div>
          )}

          {/* ====== MOODBOARD ====== */}
          {stage === 'moodboard' && scenes.length > 0 && (
            <div className="p-6 max-w-5xl mx-auto animate-fade-in">
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h2 className="text-xl font-semibold mb-1">Moodboard</h2>
                  <p className="text-sm text-[var(--text-secondary)]">{selectedScript?.title} &middot; {scenes.length} scenes</p>
                </div>
                <div className="flex items-center gap-2">
                  <button onClick={() => setShowVoiceover(true)} className="btn-secondary px-4 py-2 rounded-xl text-sm">Voiceover</button>
                  <button onClick={() => setShowMoodboard(!showMoodboard)} className="btn-secondary px-4 py-2 rounded-xl text-sm">
                    {showMoodboard ? 'Detailed View' : 'Grid Preview'}
                  </button>
                  <button onClick={handleGenerateAllImages} disabled={generatingImages} className="btn-ghost px-4 py-2 rounded-xl text-sm">Regenerate All</button>
                </div>
              </div>

              {showMoodboard ? (
                <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
                  {scenes.map(scene => (
                    <div key={scene.id} className="group relative rounded-xl overflow-hidden bg-[var(--bg-secondary)] border border-[var(--border-color)]">
                      <div className="aspect-[4/3]">
                        {scene.current_image
                          ? <img src={scene.current_image.file_path} alt={`Scene ${scene.scene_number}`} className="w-full h-full object-cover" />
                          : <div className="w-full h-full flex items-center justify-center text-[var(--text-muted)] text-sm">No image</div>}
                      </div>
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity">
                        <div className="absolute bottom-0 left-0 right-0 p-3">
                          <div className="flex items-center justify-between">
                            <div>
                              <p className="text-xs font-semibold text-white">Scene {scene.scene_number} — {scene.scene_name}</p>
                              <p className="text-[10px] text-white/60">{scene.time_range}</p>
                            </div>
                            <button onClick={() => handleRegenerateScene(scene.id)} className="bg-white/20 hover:bg-white/30 text-white text-[10px] px-2 py-1 rounded-lg backdrop-blur-sm">Regen</button>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="space-y-6">
                  {scenes.map(scene => (
                    <div key={scene.id} className="bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-xl overflow-hidden">
                      <div className="flex flex-col lg:flex-row">
                        <div className="lg:w-[420px] shrink-0 relative">
                          <div className="aspect-[4/3] lg:aspect-auto lg:h-full bg-[var(--bg-tertiary)]">
                            {scene.current_image
                              ? <img src={scene.current_image.file_path} alt={`Scene ${scene.scene_number}`} className="w-full h-full object-cover" />
                              : <div className="w-full h-full min-h-[280px] flex items-center justify-center text-[var(--text-muted)]">No image</div>}
                            {regeneratingScene === scene.id && (
                              <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
                                <div className="w-10 h-10 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="flex-1 p-5">
                          <div className="flex items-center gap-2 mb-3">
                            <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-[var(--accent-subtle)] text-[var(--accent)]">Scene {scene.scene_number}</span>
                            <span className="text-sm font-semibold">{scene.scene_name}</span>
                            <span className="text-xs text-[var(--text-muted)]">({scene.time_range})</span>
                            {scene.uses_product_image === 1 && <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-400">PRODUCT</span>}
                            {scene.current_image && <span className="text-[10px] text-[var(--text-muted)] ml-auto">v{scene.current_image.version}</span>}
                          </div>

                          <p className="text-sm text-[var(--text-secondary)] mb-2">{scene.visual_description}</p>
                          {scene.dialogue && <p className="text-sm mb-2"><span className="text-[var(--text-muted)] text-xs">VO: </span><span className="italic">&ldquo;{scene.dialogue}&rdquo;</span></p>}

                          {scene.all_versions && scene.all_versions.length > 1 && (
                            <div className="mb-3">
                              <span className="text-[10px] uppercase tracking-wider text-[var(--text-muted)] block mb-1.5">Versions</span>
                              <div className="flex gap-1.5 overflow-x-auto pb-1">
                                {scene.all_versions.map(v => (
                                  <button key={v.id} className={`w-12 h-12 rounded-lg overflow-hidden border-2 shrink-0 ${scene.current_image?.version === v.version ? 'border-[var(--accent)]' : 'border-[var(--border-color)]'}`}>
                                    <img src={v.file_path} alt={`v${v.version}`} className="w-full h-full object-cover" />
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}

                          <div className="flex items-center gap-2 flex-wrap mt-3 pt-3 border-t border-[var(--border-color)]">
                            <button onClick={() => handleRegenerateScene(scene.id)} disabled={regeneratingScene === scene.id} className="btn-secondary px-3 py-1.5 rounded-lg text-xs">
                              {regeneratingScene === scene.id ? 'Regenerating...' : 'Regenerate'}
                            </button>
                            <button onClick={() => setShowRegenerateInput(prev => ({ ...prev, [scene.id]: !prev[scene.id] }))} className="btn-ghost px-3 py-1.5 rounded-lg text-xs">With feedback</button>
                            {!scene.all_versions && <button onClick={() => fetchVersions(scene.id)} className="btn-ghost px-3 py-1.5 rounded-lg text-xs">Versions</button>}
                            {scene.current_image && (
                              <a href={scene.current_image.file_path} download={`scene_${scene.scene_number}.jpg`} className="btn-ghost px-3 py-1.5 rounded-lg text-xs ml-auto flex items-center gap-1">
                                <svg width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="M6 1V7.5M6 7.5L3.5 5M6 7.5L8.5 5M1.5 9.5H10.5" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round"/></svg>
                                Download
                              </a>
                            )}
                          </div>

                          {showRegenerateInput[scene.id] && (
                            <div className="mt-2 flex gap-2">
                              <input type="text" value={regeneratePrompt[scene.id] || ''} onChange={e => setRegeneratePrompt(prev => ({ ...prev, [scene.id]: e.target.value }))} placeholder="Describe what to change..." className="flex-1 bg-[var(--bg-tertiary)] border border-[var(--border-color)] rounded-lg px-3 py-2 text-xs chat-input placeholder:text-[var(--text-muted)]" onKeyDown={e => { if (e.key === 'Enter') handleRegenerateScene(scene.id); }} />
                              <button onClick={() => handleRegenerateScene(scene.id)} disabled={regeneratingScene === scene.id} className="btn-primary px-3 py-2 rounded-lg text-xs shrink-0">Go</button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ====== INPUT EMPTY STATE ====== */}
          {stage === 'input' && (
            <div className="flex-1 flex items-center justify-center p-6 min-h-[500px]">
              <div className="text-center max-w-lg">
                <div className="w-16 h-16 rounded-2xl bg-[var(--bg-secondary)] border border-[var(--border-color)] flex items-center justify-center mx-auto mb-4">
                  <span className="text-2xl">🎬</span>
                </div>
                <h3 className="text-lg font-semibold mb-2">Ready to Create</h3>
                <p className="text-sm text-[var(--text-secondary)] mb-4">Describe your product and ad vision in the chat.</p>
                <div className="bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-xl p-4 text-left text-xs text-[var(--text-muted)] space-y-1.5">
                  <p className="font-medium text-[var(--text-secondary)] mb-2">Example prompts:</p>
                  <p>&bull; &ldquo;Need a 25 sec cinematic ad, emotional + lifestyle storytelling&rdquo;</p>
                  <p>&bull; &ldquo;15 sec short video for Reels, fast cuts, energetic vibe&rdquo;</p>
                  <p>&bull; &ldquo;Beach theme with story concept, luxury fashion brand&rdquo;</p>
                </div>
                {productImages.length === 0 && (
                  <button onClick={() => fileInputRef.current?.click()} className="btn-secondary px-4 py-2 rounded-xl text-sm mt-4 inline-flex items-center gap-2">
                    <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M7 1V13M1 7H13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/></svg>
                    Upload product images
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ====== VOICEOVER MODAL ====== */}
      {showVoiceover && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4" onClick={() => setShowVoiceover(false)}>
          <div className="bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-2xl w-full max-w-lg max-h-[80vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <div className="p-6">
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-lg font-semibold">Generate Voiceover</h3>
                <button onClick={() => setShowVoiceover(false)} className="btn-ghost p-2 rounded-lg">
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M4 4L12 12M12 4L4 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/></svg>
                </button>
              </div>

              {/* VO Script Preview */}
              <div className="mb-6">
                <h4 className="text-sm font-medium text-[var(--text-secondary)] mb-2">Voiceover Script</h4>
                <div className="bg-[var(--bg-tertiary)] rounded-xl p-4 text-sm text-[var(--text-primary)] max-h-32 overflow-y-auto">
                  {getFullVoiceoverText() || scenes.map(s => s.dialogue || s.voiceover_text).filter(Boolean).join(' ')}
                </div>
                <button onClick={() => downloadTextFile(getFullVoiceoverText(), 'voiceover_script.txt')} className="btn-ghost px-3 py-1.5 rounded-lg text-xs mt-2 flex items-center gap-1.5">
                  <svg width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="M6 1V7.5M6 7.5L3.5 5M6 7.5L8.5 5M1.5 9.5H10.5" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round"/></svg>
                  Download Text
                </button>
              </div>

              {/* Voice Selection */}
              <div className="mb-6">
                <h4 className="text-sm font-medium text-[var(--text-secondary)] mb-3">Choose a Voice</h4>
                <div className="grid grid-cols-2 gap-2">
                  {VOICE_OPTIONS.map(voice => (
                    <button
                      key={voice.id}
                      onClick={() => setSelectedVoice(voice.id)}
                      className={`text-left p-3 rounded-xl border transition-all ${
                        selectedVoice === voice.id
                          ? 'border-[var(--accent)] bg-[var(--accent-subtle)]'
                          : 'border-[var(--border-color)] bg-[var(--bg-tertiary)] hover:border-[var(--border-hover)]'
                      }`}
                    >
                      <span className="text-sm font-medium block">{voice.name}</span>
                      <span className="text-xs text-[var(--text-muted)]">{voice.desc}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Generate Button */}
              <button
                onClick={handleGenerateVoiceover}
                disabled={!selectedVoice || generatingVoiceover}
                className="w-full btn-primary py-3 rounded-xl text-sm font-medium disabled:opacity-40"
              >
                {generatingVoiceover ? (
                  <span className="flex items-center justify-center gap-2">
                    <div className="w-4 h-4 border-2 border-[var(--bg-primary)]/30 border-t-[var(--bg-primary)] rounded-full animate-spin" />
                    Generating Audio...
                  </span>
                ) : 'Generate Voiceover Audio'}
              </button>

              {/* Audio Player & Download */}
              {voiceoverAudioUrl && (
                <div className="mt-4 p-4 bg-[var(--bg-tertiary)] rounded-xl">
                  <audio controls className="w-full mb-3" src={voiceoverAudioUrl}>
                    Your browser does not support audio.
                  </audio>
                  <a href={voiceoverAudioUrl} download="voiceover.mp3" className="btn-secondary px-4 py-2 rounded-lg text-xs inline-flex items-center gap-2 w-full justify-center">
                    <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M7 1V9M7 9L4 6M7 9L10 6M2 11H12" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/></svg>
                    Download Audio
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
