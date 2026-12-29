# DuckStudy

StudyDuck runs as a single Node.js web service (Node 22.13+). Keep one instance running: active sessions and the encrypted message buffer are in process memory.

## VPS or hosting panel

1. Install dependencies with `npm ci --omit=dev`.
2. Set `ROOM_CODE` in the panel's private environment variables, or run `npm run setup` once in an interactive terminal. Use a long, random codeword of 6–96 characters without spaces. Keep `.private/room.json` outside Git and persistent across deployments if using the setup command. Without either setting the site starts with the private room disabled.
3. Use `npm start` as the startup command. It builds the web assets automatically on first run and after frontend changes. Reinstall dependencies after changes to `package-lock.json`.
4. Serve the site over HTTPS. Forward `/` and the `/live` WebSocket upgrade to the same Node process. Keep the backend port private to the proxy. The browser needs HTTPS for remote chat, microphone and camera access.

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
