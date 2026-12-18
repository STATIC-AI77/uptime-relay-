# UptimeRelay — Frontend Phase 1

Next.js + Tailwind console with mock-first REST/WSS client and in-browser event simulator.

## Run
```bash
npm install
npm run dev
```

Live public demo: https://junction-omega.vercel.app

Mock mode is on by default. Set `NEXT_PUBLIC_USE_MOCK=false` (see `.env.example`) to use
`NEXT_PUBLIC_API_BASE_URL` and `NEXT_PUBLIC_WS_URL`.

## Routes
- `/crisis` — incident/unit board
- `/storekeeper/:unitId` — unit inventory and pings
- `/ingest` — event trigger panel
- `/rgp/:token` — relief goods pass
- `/immunity` — resilience tiers
- `/rgp/verify/:token` — gate security verification
- `/deck` — pitch deck visuals

## Simulator
Open `/ingest` (or `/`) in two tabs and click "Send ping". Mock events fan out via
`BroadcastChannel("uptime-relay:events")` and follow the `contract/events.ts` envelope.

## Checks
```bash
npm run lint
npm run typecheck
npm run build
```
