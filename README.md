# Chatla Box — anonymous text chat MVP

A responsive anonymous **text-only** chat website based on the six reference screenshots supplied by the owner. It includes:

- Dark dotted background and centered landing card
- No-signup entry flow and 18+ rules acknowledgement
- Worldwide and Bangladesh preference options
- Optional interest matching (choose 3–6 interests)
- Random one-to-one text chat using Socket.IO
- Next stranger, end chat, report and block for the current session
- Online count from currently connected sockets
- Light/dark theme and mobile layout

## Run locally

Requirements: Node.js 18 or newer.

```bash
npm install
npm start
```

Open http://localhost:3000 in two separate browser windows/devices to test matching.

## Free deployment (provider limits apply)

Use a free Node.js web-service tier that supports persistent WebSocket connections. Example deployment settings:

- Build command: `npm install`
- Start command: `npm start`
- Health check: `/health`

Free tiers can sleep, restart, limit bandwidth/connections, or change availability. The app's queue, pairs, temporary blocks and reports are stored in server memory and reset on restart. A single server instance is required for this in-memory MVP; multiple instances need a shared adapter/store.

## Important truth-in-advertising and safety notes

- **Text chat only.** Video/voice calling is not included.
- No account or signup is required.
- “Bangladesh only” currently matches users who selected that preference; it does **not** verify the user's actual country. Reliable country enforcement needs a trusted IP-geolocation service or verified location flow.
- The 18+ checkbox is an acknowledgement, not age verification. Do not claim the site verifies age.
- Online count is live connected socket count, not a unique-human count.
- Interest matching prefers shared interests and expands after 12 seconds if a suitable match is not found.
- Messages are relayed live and not saved as chat history. Reports are held only in server memory and disappear on restart; no admin moderation dashboard or evidence-retention workflow is included.
- Blocking is temporary for the current socket session. It is not a permanent account-level ban.
- This is a starter MVP, not a production-ready public anonymous chat service. Before public launch, add persistent moderation workflows, report evidence handling with clear privacy disclosures, spam/abuse controls, rate limits, robust country detection if needed, legal review, and a published Terms/Privacy policy. Do not rely on a checkbox as age verification.
- The visual design is inspired by the reference screenshots. Use your own brand assets and wording; it is not a pixel-perfect copy of another service.

## Project structure

```text
chatla-box/
  server.js
  package.json
  public/
    index.html
    app.js
    style.css
```

## Blogger full-screen embed
Deploy this Node.js app first, then copy `BLOGGER-EMBED.html` into a Blogger Page using HTML view. Replace `YOUR-RENDER-SERVICE` with the deployed service hostname. The iframe loads the same app and Socket.IO backend, preserving the full-screen Chatla Box interface. See `README-BLOGGER-BN.md` for Bengali step-by-step instructions.
