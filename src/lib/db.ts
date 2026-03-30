import { createClient, Client, InValue } from '@libsql/client';

let client: Client | null = null;

function getClient(): Client {
  if (!client) {
    const tursoUrl = process.env.TURSO_DATABASE_URL;
    if (tursoUrl) {
      // Production with Turso hosted DB
      client = createClient({
        url: tursoUrl,
        authToken: process.env.TURSO_AUTH_TOKEN,
      });
    } else {
      // Local dev or Vercel without Turso — use file-based SQLite
      const path = require('path');
      const fs = require('fs');
      const isVercel = !!process.env.VERCEL;
      const dbDir = isVercel ? '/tmp' : path.join(process.cwd(), 'data');
      if (!fs.existsSync(dbDir)) fs.mkdirSync(dbDir, { recursive: true });
      const dbPath = path.join(dbDir, 'app.db');
      client = createClient({ url: `file:${dbPath}` });
    }
  }
  return client;
}

let initialized = false;

async function initSchema() {
  if (initialized) return;
  const c = getClient();
  await c.executeMultiple(`
    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT,
      product_url TEXT,
      context TEXT,
      thumbnail_path TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS product_images (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      file_path TEXT NOT NULL,
      original_name TEXT,
      mime_type TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS scripts (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      summary TEXT,
      tone TEXT,
      hook TEXT,
      theme TEXT,
      emotion TEXT,
      mood TEXT,
      style TEXT,
      duration TEXT,
      aspect_ratio TEXT,
      full_script_json TEXT,
      full_voiceover TEXT,
      is_selected INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS scenes (
      id TEXT PRIMARY KEY,
      script_id TEXT NOT NULL REFERENCES scripts(id) ON DELETE CASCADE,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      scene_number INTEGER NOT NULL,
      scene_name TEXT NOT NULL DEFAULT '',
      time_range TEXT NOT NULL DEFAULT '',
      visual_description TEXT NOT NULL,
      dialogue TEXT,
      image_prompt TEXT NOT NULL,
      video_prompt TEXT,
      voiceover_text TEXT NOT NULL,
      text_overlay TEXT,
      uses_product_image INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS scene_images (
      id TEXT PRIMARY KEY,
      scene_id TEXT NOT NULL REFERENCES scenes(id) ON DELETE CASCADE,
      version INTEGER NOT NULL,
      file_path TEXT NOT NULL,
      prompt_used TEXT,
      is_current INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(scene_id, version)
    );

    CREATE TABLE IF NOT EXISTS chat_messages (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK(role IN ('user', 'assistant', 'system')),
      content_type TEXT NOT NULL DEFAULT 'text',
      content TEXT NOT NULL,
      data_json TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
  initialized = true;
}

function rowToObj(row: Record<string, unknown>): Record<string, unknown> {
  const obj: Record<string, unknown> = {};
  for (const key of Object.keys(row)) {
    if (isNaN(Number(key))) obj[key] = row[key];
  }
  return obj;
}

export class DbWrapper {
  private client: Client;

  constructor(client: Client) {
    this.client = client;
  }

  prepare(sql: string) {
    const c = this.client;
    return {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async get(...params: any[]): Promise<any> {
        const args = params as InValue[];
        const result = await c.execute({ sql, args });
        if (!result.rows[0]) return undefined;
        return rowToObj(result.rows[0] as unknown as Record<string, unknown>);
      },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async all(...params: any[]): Promise<any[]> {
        const args = params as InValue[];
        const result = await c.execute({ sql, args });
        return result.rows.map(r => rowToObj(r as unknown as Record<string, unknown>));
      },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async run(...params: any[]) {
        const args = params as InValue[];
        return await c.execute({ sql, args });
      },
    };
  }
}

export async function getDb(): Promise<DbWrapper> {
  await initSchema();
  return new DbWrapper(getClient());
}
