# Arduino Virtual Lab — Hosted Compiler Service

Standalone Node.js HTTP service wrapping `arduino-cli` (`arduino:avr:uno`, ATmega328P @ 16 MHz) for browser-based sketch compilation without requiring students to install Arduino IDE or CLI locally.

## Endpoints

- `GET /api/compiler/health` — Verifies `arduino-cli` and `arduino:avr` core availability and reports queue metrics (`200` when ready, `503` when unavailable).
- `POST /api/compiler/compile` — Accepts JSON `{ "fileName": "BlinkSketch.ino", "code": "...", "fqbn": "arduino:avr:uno" }` (`Content-Type: application/json`, max 256 KB source) and returns compiled Intel HEX plus structured GCC diagnostics.

## Local Development

```bash
npm run compiler
```

Vite proxies `/api/compiler/*` to `COMPILER_SERVICE_URL` (default `http://127.0.0.1:4199`).

## Production Docker Deployment

Build from `server/compiler/`:

```bash
docker build -t arduino-vlab-compiler ./server/compiler
docker run -d \
  -p 4199:4199 \
  -e HOST=0.0.0.0 \
  -e PORT=4199 \
  -e ALLOWED_ORIGINS="https://your-frontend-domain.com" \
  arduino-vlab-compiler
```

## Cloud Hosting (Render, Railway, Fly.io, Cloud Run)

1. Deploy `server/compiler/` using the included `Dockerfile`.
2. Set environment variables:
   - `HOST=0.0.0.0`
   - `PORT` (provided by platform or `4199`)
   - `ALLOWED_ORIGINS=https://your-deployed-frontend.example.com`
3. Set `VITE_COMPILER_API_URL=https://your-deployed-compiler.example.com` when building the frontend.
4. Verify `GET https://your-deployed-compiler.example.com/api/compiler/health` returns `"ok": true`.
