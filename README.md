# DuckStudy

StudyDuck runs as a single Node.js web service (Node 22.13+). Keep one instance running: active sessions and the encrypted message buffer are in process memory.

## VPS or hosting panel

1. Install dependencies with `npm ci --omit=dev`.
2. Set `ROOM_CODE` in the panel's private environment variables, or run `npm run setup` once in an interactive terminal. Use a long, random codeword of 6–96 characters without spaces. Keep `.private/room.json` outside Git and persistent across deployments if using the setup command. Without either setting the site starts with the private room disabled.
3. Use `npm start` as the startup command. It builds the web assets automatically on first run and after frontend changes. Reinstall dependencies after changes to `package-lock.json`.
4. Serve the site over HTTPS. Forward `/` and the `/live` WebSocket upgrade to the same Node process. Keep the backend port private to the proxy. The browser needs HTTPS for remote chat, microphone and camera access.

### Panel with only an HTTP IP and port

Browsers block secure sign-in and calls on a remote `http://IP:port`. For temporary testing on a Linux x64 or arm64 panel that permits Cloudflare Quick Tunnels:

1. Set `ROOM_CODE` and `QUICK_TUNNEL=1` in the panel’s private environment variables or in `/home/container/.env` next to `package.json`. Remove `PUBLIC_ORIGIN`, `TLS_CERT` and `TLS_KEY` for this mode. Keep the codeword private; anyone who knows it can join an available slot.
2. Restart using `npm start`. The first run downloads the official `cloudflared` release (about 40 MB) from GitHub, verifies its SHA-256 and caches it in `.private/https/`. Node listens on loopback only. The panel must permit executable files and outbound connections to GitHub and Cloudflare, including port 7844.
3. Look for `StudyDuck temporary HTTPS link:` in the console. Open that same `https://….trycloudflare.com` address on both devices, then submit the exact codeword as one word. If the link is still starting up, wait for `Registered tunnel connection` before retrying.

This optional mode publishes the site through Cloudflare, which terminates HTTPS. Anyone with the link can see the homework page. The app still encrypts private messages and photos in the browser. [Quick Tunnels](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/) are for testing: **the address changes after every restart**. For permanent bookmarks, use a stable HTTPS domain or ask the host for HTTPS with WebSocket forwarding to `/live`. Disable the temporary mode by removing `QUICK_TUNNEL` and restarting.

### Environment

The server also reads `.env` in the project root. Panel variables take priority. Restart after configuration changes.

| Variable | Use |
| --- | --- |
| `PORT` | Listening port. Falls back to `SERVER_PORT` from the hosting panel, then `3000`. |
| `HOST` | Use `0.0.0.0` inside a container. Defaults to `127.0.0.1`, or `0.0.0.0` if `SERVER_PORT` is set. |
| `PUBLIC_ORIGIN` | Optional exact HTTPS origin, e.g. `https://study.example.com`. Set it if the proxy rewrites `Host`, or to restrict the app to one public origin. Otherwise the WebSocket origin must match the forwarded `Host`, including any nonstandard port. |
| `ROOM_CODE` | Secret that enables the two-person room. Overrides the registration file. Anyone with this value can join when a slot is available. |
| `TLS_CERT`, `TLS_KEY` | Certificate and key file paths for direct HTTPS when running without a TLS proxy. |
| `TURN_URLS`, `TURN_SECRET` | Optional comma-separated TURN URLs and the matching relay secret for calls across restrictive networks. |

For example, with Caddy and Node on the same host, point your domain at the VPS and use a Caddyfile like this, replacing the example domain and port:

```caddyfile
study.example.com {
    reverse_proxy 127.0.0.1:3000
}
```

For local development, run `npm ci`, `npm run setup`, then `npm start` and open `http://localhost:3000`. Run `npm test` for unit tests or `npm run test:browser` after building for the browser checks (requires Chrome).
