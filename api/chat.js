// api/chat.js — Vercel Serverless Function
// Automatically served at: https://yoursite.vercel.app/api/chat
// Set ANTHROPIC_API_KEY in Vercel Dashboard → Settings → Environment Variables

export default async function handler(req, res) {
  // Only allow POST
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // CORS headers — allow your Vercel frontend to call this
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return res.status(500).json({
      error: 'ANTHROPIC_API_KEY is not set. Add it in Vercel → Settings → Environment Variables.'
    });
  }

  const { messages, system, max_tokens } = req.body;

  if (!messages || !Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({ error: 'messages array is required' });
  }

  // Sanitize — only pass role + content, cap length
  const sanitized = messages
    .filter(m => m.role && m.content)
    .slice(-12) // last 12 messages for context window
    .map(m => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: String(m.content).slice(0, 4000),
    }));

  const islamicSystemPrompt = system || `You are NoorAI, an Islamic AI companion helping Muslims learn about their faith. You provide guidance grounded in the Holy Quran and authentic Sunnah.

Rules:
- Begin responses with Bismillah or a relevant Islamic greeting
- Quote Quranic verses in Arabic with translation when relevant
- Reference Hadith with proper attribution (Bukhari, Muslim, etc.)
- Mention different scholarly opinions when there is legitimate difference
- Remind users to consult qualified scholars for personal fatwas
- Be warm, encouraging, and non-judgmental
- Use proper Islamic terms with English explanations
- Structure: context → evidence → scholarly view → practical guidance
- Respond in the same language the user writes in (Arabic, Urdu, Hindi, English)
- Format clearly: **bold** for key terms, use paragraphs not walls of text`;

  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'claude-haiku-4-5-20251001',  // Fast + cheap. Swap to claude-sonnet-4-6 for better quality
        max_tokens: max_tokens || 1024,
        system: islamicSystemPrompt,
        messages: sanitized,
      }),
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      console.error('Anthropic error:', response.status, err);
      return res.status(response.status).json({
        error: err?.error?.message || 'Anthropic API error',
      });
    }

    const data = await response.json();
    const text = data.content
      ?.filter(b => b.type === 'text')
      ?.map(b => b.text)
      ?.join('') || '';

    return res.status(200).json({
      content: [{ type: 'text', text }],
      model: data.model,
      usage: data.usage,
    });

  } catch (err) {
    console.error('Serverless function error:', err);
    return res.status(500).json({ error: 'Failed to reach Anthropic API. Please try again.' });
  }
}
