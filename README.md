# Every

Pick something that keeps happening. Watch every time it did, in order.

Every Starship launch. Every Kobe 50-point game. Each timeline is a run of YouTube clips placed by the date the thing happened, not the date someone uploaded it. The bar at the bottom shows every event at its true spacing in time; drag it to travel.

**Live:** https://mralexgrin.github.io/every/

## What's here

- `index.html`, `css/`, `js/`: the app. No build step.
- `data/`: the ready-made timelines. Dates come from Wikipedia (Starship), StatMuse (Kobe) and Apple's events (iPhone). Every clip was chosen by hand.
- `worker/`: a Cloudflare Worker that builds a timeline for any topic. Claude suggests searches, YouTube answers them, and Claude dates and orders the results.
- `tools/find-clips.mjs`: finds candidate clips when making a new ready-made timeline.

Saved timelines stay in your browser.

## Run it

```bash
npm install --prefix worker
node serve.mjs
```

Open http://localhost:4230. Building new topics needs `YOUTUBE_API_KEY` and `ANTHROPIC_API_KEY` in your shell.

## Turn on new topics for the live site

From `worker/`, signed in to Cloudflare:

1. `npx wrangler deploy`
2. `npx wrangler secret put YOUTUBE_API_KEY`
3. `npx wrangler secret put ANTHROPIC_API_KEY`
4. Put the Worker's address in `LIVE_API` at the top of `js/app.js`.

YouTube allows about 100 searches a day and each new topic uses four, so the Worker stops at 20 new topics a day. Finished topics are kept for a week.
