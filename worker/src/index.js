// Cloudflare Worker behind the live site. Holds the two keys so the page never sees them.
import Anthropic from '@anthropic-ai/sdk';
import { buildTimeline, TopicError } from './timeline.js';

const KEEP = 7 * 86400;

export default {
  async fetch(req, env) {
    const origin = req.headers.get('origin');
    const headers = { 'content-type': 'application/json', vary: 'origin', ...(origin === env.SITE ? { 'access-control-allow-origin': origin } : {}) };
    const reply = (status, body) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers });
    const url = new URL(req.url);
    if (req.method !== 'GET' || url.pathname !== '/timeline') return reply(404, { error: 'Not found' });
    if (origin !== env.SITE) return reply(403, { error: 'Not allowed' });
    const topic = (url.searchParams.get('q') || '').trim().replace(/\s+/g, ' ').slice(0, 100);
    if (topic.length < 3) return reply(400, { error: 'Type a topic first.' });

    const key = 'topic:' + topic.toLowerCase();
    const saved = await env.TIMELINES.get(key);
    if (saved) return reply(200, saved);

    const { success } = await env.PER_PERSON.limit({ key: req.headers.get('cf-connecting-ip') || 'unknown' });
    if (!success) return reply(429, { error: 'That’s a lot of timelines at once. Try again in a minute.' });
    // Approximate daily cap: keeps YouTube's 100 searches a day and the Claude bill in check.
    const day = 'day:' + new Date().toISOString().slice(0, 10);
    const count = +(await env.TIMELINES.get(day)) || 0;
    if (count >= +env.DAILY_LIMIT) return reply(429, { error: 'Today’s new timelines are used up. Try again tomorrow.' });
    await env.TIMELINES.put(day, String(count + 1), { expirationTtl: 2 * 86400 });

    try {
      const body = JSON.stringify(await buildTimeline(topic, { client: new Anthropic({ apiKey: env.ANTHROPIC_API_KEY }), youtubeKey: env.YOUTUBE_API_KEY }));
      await env.TIMELINES.put(key, body, { expirationTtl: KEEP });
      return reply(200, body);
    } catch (e) {
      if (e instanceof TopicError) return reply(422, { error: e.message });
      console.error(e);
      return reply(502, { error: 'Couldn’t build that timeline. Try again.' });
    }
  },
};
