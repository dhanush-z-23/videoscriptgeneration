import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { generateId } from '@/lib/utils';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { product_id, message } = body;

    if (!product_id || !message) {
      return NextResponse.json({ error: 'product_id and message are required' }, { status: 400 });
    }

    const db = await getDb();
    const msgId = generateId();
    await db.prepare(
      'INSERT INTO chat_messages (id, product_id, role, content_type, content) VALUES (?, ?, ?, ?, ?)'
    ).run(msgId, product_id, 'user', 'text', message);

    return NextResponse.json({ message: { id: msgId, role: 'user', content: message } });
  } catch (error) {
    console.error('Chat error:', error);
    return NextResponse.json({ error: 'Failed to save message' }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  try {
    const productId = req.nextUrl.searchParams.get('product_id');
    if (!productId) {
      return NextResponse.json({ error: 'product_id is required' }, { status: 400 });
    }

    const db = await getDb();
    const messages = await db.prepare(
      'SELECT * FROM chat_messages WHERE product_id = ? ORDER BY created_at'
    ).all(productId);

    return NextResponse.json({ messages });
  } catch (error) {
    console.error('Chat fetch error:', error);
    return NextResponse.json({ error: 'Failed to fetch messages' }, { status: 500 });
  }
}
