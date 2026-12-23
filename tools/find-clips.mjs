// node tools/find-clips.mjs events.json out.json
// One YouTube search per event (YouTube allows about 100 searches a day). Needs YOUTUBE_API_KEY. Writes candidates to review by hand.
import fs from 'fs';
const [, , input, output] = process.argv;
const key = process.env.YOUTUBE_API_KEY;
const api = async (path, params) => {
  const r = await fetch(`https://www.googleapis.com/youtube/v3/${path}?${new URLSearchParams(params)}`, { headers: { 'X-goog-api-key': key } });
  const j = await r.json();
  if (!r.ok) throw new Error(`${path}: ${j.error?.message}`);
  return j;
};
const done = fs.existsSync(output) ? JSON.parse(fs.readFileSync(output)) : {};
const queue = JSON.parse(fs.readFileSync(input)).filter(e => !done[e.q]);
const find = async e => {
  const p = { part: 'snippet', type: 'video', videoEmbeddable: 'true', maxResults: 12, q: e.q };
  if (e.after) p.publishedAfter = e.after + 'T00:00:00Z';
  if (e.before) p.publishedBefore = e.before + 'T00:00:00Z';
  const ids = (await api('search', p)).items.map(i => i.id.videoId);
  const v = ids.length ? (await api('videos', { part: 'snippet,contentDetails,statistics,status', id: ids.join() })).items : [];
  done[e.q] = v.map(x => ({ id: x.id, t: x.snippet.title, c: x.snippet.channelTitle, p: x.snippet.publishedAt.slice(0, 10), d: x.contentDetails.duration.slice(2), v: +x.statistics.viewCount || 0, hd: x.contentDetails.definition, region: !!x.contentDetails.regionRestriction, age: !!x.contentDetails.contentRating?.ytRating }));
  fs.writeFileSync(output, JSON.stringify(done));
};
// Six at a time: quick, without hammering YouTube.
await Promise.all(Array.from({ length: 6 }, async () => { while (queue.length) await find(queue.shift()); }));
for (const [q, c] of Object.entries(done)) {
  console.log('\n# ' + q);
  for (const x of c) console.log(`${x.id} ${x.d.padEnd(9)} ${String(Math.round(x.v / 1000)).padStart(6)}k ${x.p} ${x.hd}${x.region ? ' REGION' : ''}${x.age ? ' AGE' : ''} [${x.c}] ${x.t}`);
}
