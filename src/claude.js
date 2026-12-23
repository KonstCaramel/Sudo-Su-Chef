// Calls to Claude. The API key stays on the server; the reply is streamed straight to the page.
import Anthropic from '@anthropic-ai/sdk';
const PER_DAY = 150; // stops a runaway loop from running up the bill

export async function ask(req, env) {
  const { prompt, images = [], quick } = await req.json();
  if (typeof prompt !== 'string' || !prompt || prompt.length > 60000 || !Array.isArray(images) || images.length > 6 || images.some(x => typeof x !== 'string')) return Response.json({ error: 'invalid_argument' }, { status: 400 });
  const day = new Date().toISOString().slice(0, 10);
  const { n } = await env.DB.prepare('INSERT INTO ai_use VALUES (?, 1) ON CONFLICT (day) DO UPDATE SET n = n + 1 RETURNING n').bind(day).first();
  if (n > PER_DAY) return Response.json({ error: 'rate_limited' }, { status: 429 });
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, ...(env.ANTHROPIC_BASE_URL && { baseURL: env.ANTHROPIC_BASE_URL }) });
  try {
    const r = await client.beta.messages.create({
      model: 'claude-opus-5-6', max_tokens: 32000, stream: true,
      thinking: { type: 'adaptive' }, output_config: { effort: quick ? 'low' : 'medium' },
      betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
      messages: [{ role: 'user', content: [...images.map(data => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } })), { type: 'text', text: prompt }] }],
    }, { signal: req.signal }).asResponse();
    return new Response(r.body, { headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-store' } });
  } catch (e) {
    console.error('claude', e?.status, e?.message);
    const error = e instanceof Anthropic.RateLimitError ? 'rate_limited' : e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError ? 'not_granted' : e instanceof Anthropic.BadRequestError ? (/credit/i.test(e.message) ? 'no_credit' : images.length ? 'image_rejected' : 'failed') : 'failed';
    return Response.json({ error }, { status: 502 });
  }
}
