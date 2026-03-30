export interface Product {
  id: string;
  name: string;
  description: string | null;
  product_url: string | null;
  context: string | null;
  thumbnail_path: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProductImage {
  id: string;
  product_id: string;
  file_path: string;
  original_name: string | null;
  mime_type: string | null;
  created_at: string;
}

export interface Script {
  id: string;
  product_id: string;
  title: string;
  summary: string | null;
  tone: string | null;
  hook: string | null;
  theme: string | null;
  emotion: string | null;
  mood: string | null;
  style: string | null;
  duration: string | null;
  aspect_ratio: string | null;
  full_script_json: string;
  full_voiceover: string | null;
  is_selected: number;
  created_at: string;
}

export interface Scene {
  id: string;
  script_id: string;
  product_id: string;
  scene_number: number;
  scene_name: string;
  time_range: string;
  visual_description: string;
  dialogue: string | null;
  image_prompt: string;
  video_prompt: string | null;
  voiceover_text: string;
  text_overlay: string | null;
  uses_product_image: number;
  created_at: string;
}

export interface SceneImage {
  id: string;
  scene_id: string;
  version: number;
  file_path: string;
  prompt_used: string | null;
  is_current: number;
  created_at: string;
}

export interface ChatMessage {
  id: string;
  product_id: string;
  role: 'user' | 'assistant' | 'system';
  content_type: string;
  content: string;
  data_json: string | null;
  created_at: string;
}

export type WorkflowStage = 'input' | 'scripts' | 'scenes' | 'generating' | 'moodboard';

export interface ScriptOption {
  title: string;
  summary: string;
  tone: string;
  hook: string;
  theme: string;
  emotion: string;
  mood: string;
  style: string;
  duration: string;
  aspect_ratio: string;
  full_voiceover: VoiceoverSegment[];
  scenes: SceneOption[];
}

export interface SceneOption {
  scene_number: number;
  scene_name: string;
  time_range: string;
  visual_description: string;
  dialogue: string;
  image_prompt: string;
  video_prompt: string;
  voiceover_text: string;
  text_overlay: string;
  uses_product_image: boolean;
}

export interface VoiceoverSegment {
  time_range: string;
  text: string;
}
