# OnlyCashbacks MCP Server

An MCP (Model Context Protocol) server that exposes the OnlyCashbacks card recommendation engine to AI assistants like Claude, Cursor, Antigravity, and more.

Ask your AI assistant questions like:
- *"Which card should I use for ₹3,000 on Swiggy?"*
- *"What's my best card for Amazon purchases?"*
- *"I'm paying ₹1,500 at Blinkit — best card?"*

## 🔧 Tools

| Tool | Description |
|------|-------------|
| `authenticate` | Sign in with your OnlyCashbacks Google account for personalized recommendations |
| `find_best_card` | Get the optimal card recommendation for any merchant + amount |
| `list_cards` | List all supported credit and debit cards |
| `get_card_details` | View detailed info about a specific card's benefits and exclusions |

## 🚀 Setup

### Local (stdio)

1. Install dependencies:
   ```bash
   cd mcp-server
   npm install
   ```

2. Set up Firebase credentials (for personalized recommendations):
   ```bash
   cp .env.example .env
   # Set GOOGLE_APPLICATION_CREDENTIALS to your service account JSON path
   ```

3. Add to your MCP client config (e.g., Claude Desktop `claude_desktop_config.json`):
   ```json
   {
     "mcpServers": {
       "onlycashbacks": {
         "command": "npx",
         "args": ["tsx", "src/index.ts"],
         "cwd": "/path/to/only-cashbacks/mcp-server"
       }
     }
   }
   ```

### Remote (Railway / Streamable HTTP)

1. Deploy to Railway:
   - Push to GitHub
   - Create a new Railway project → Deploy from GitHub
   - Build from the repository root with the root Dockerfile to include the wallet web app and MCP server. Building only `mcp-server/` omits the wallet web app.
   - Add environment variables:
     - `MCP_TRANSPORT=streamable-http` (the legacy value `sse` also serves both transports)
     - `FIREBASE_SERVICE_ACCOUNT_JSON=<your service account JSON>`

2. Connect your MCP client:
   ```json
   {
     "mcpServers": {
       "onlycashbacks": {
         "type": "streamable-http",
         "url": "https://only-cashbacks.up.railway.app/mcp"
       }
     }
   }
   ```

## 🔐 Authentication

Use the host's OAuth connection when available. Discovery is available at `/.well-known/oauth-authorization-server` and `/.well-known/oauth-protected-resource/mcp`. The server supports public-client registration, registered callback validation, S256 PKCE, single-use authorization codes and rotating refresh tokens.

Otherwise, call `authenticate` without arguments, open its Google sign-in link, then call `authenticate` with the returned pairing code in the same MCP connection. Pairing codes expire after 15 minutes and can only be claimed once by the requesting connection. Never paste Firebase tokens or credentials into chat.

Personalized tools load the current signed-in user's wallet from the configured named Firestore database on every call, including exhausted cards, offer usage, billing dates and the Kiwi rate. The app's displayed selection is the user's owned-card list. A saved `walletCards: []` is the web app's all-cards-selected setting; authenticated tools preserve that meaning and report `cardSelection.mode: all_supported_cards`. Authenticated `list_cards` displays only that user's selected cards. A missing selection or unavailable user document blocks recommendations. An unauthenticated `list_cards` response is explicitly the system catalogue; authenticated results include wallet settings and card IDs, excluding BYOK credentials. No account UID or wallet is fixed in the plugin package; each installation authorizes its own user through OAuth.

Keep `only-cashbacks.up.railway.app` in Firebase Authentication's authorized domains. OAuth metadata and account links are pinned to this origin; `PUBLIC_URL` does not override it. Server credentials must have access to the named database selected by `FIREBASE_DATABASE_ID`.

The standalone sign-in page also initializes App Check with reCAPTCHA Enterprise before making Auth requests. Configure `VITE_RECAPTCHA_SITE_KEY` with the same public key registered for the wallet app, and allow the Railway domain on that key. Missing or invalid App Check tokens can cause Google sign-in to surface `auth/internal-error` when Authentication enforcement is enabled.

OAuth access tokens expire after one hour. Refresh tokens rotate until the OAuth grant or Firebase identity is revoked. Clients must include the bearer token on every request to an OAuth-authenticated session. Attach a private Railway volume to the public MCP service to preserve connections across deploys. On other single-instance hosts, set `OAUTH_TOKEN_DIRECTORY` to a private persistent directory. Without persistent storage, restarting the server clears its OAuth connections.

Set a persistent, cryptographically random `OAUTH_CLIENT_SIGNING_KEY` (at least 32 bytes) in deployment variables. New client registrations contain signed callback hashes and remain valid across restarts. Preserve this key across deploys; rotating it invalidates existing signed registrations. For pre-upgrade opaque IDs, configure `OAUTH_REGISTERED_CLIENTS_JSON` as an object mapping each verified existing client ID to its exact registered callback URLs. Without a signing key, a temporary key is generated and registrations stop working after a restart.

Tokens, pairing codes and MCP sessions are in memory. Run one replica; after a restart users must sign in again, but configured client registrations remain usable. Multiple replicas still require a shared authorization and session store. The registration key does not grant wallet access: Firebase identity verification, exact callback matching, PKCE, single-use codes and token expiry remain required.

Abandoned Streamable HTTP sessions expire after 60 idle minutes by default. Configure a positive `MCP_SESSION_IDLE_TIMEOUT_MINUTES` to change this interval. One cleanup task checks once per minute (or once per timeout for shorter intervals); active requests and open event streams are protected. Expired session IDs return 404, so clients initialize a new connection and restore authorization. Explicit DELETE and application shutdown also close session resources and release associated pairing codes. This bounds idle retention; it is not a connection admission limit.

After deploying changes, reconnect the plugin, complete Google sign-in, and verify `authenticate` and `list_cards` in the same connection. Local regression tests mock identity and database calls; real sign-in is still required to validate production credentials and domain configuration.

## 🏗 Development

```bash
cd mcp-server
npm install
npm run dev     # Runs with tsx in stdio mode
npm run build   # Compiles TypeScript
npm start       # Runs compiled JS
```

## 📁 Structure

```
mcp-server/
├── src/
│   ├── index.ts          # MCP server entrypoint & tool definitions
│   ├── types.ts          # Type definitions (standalone)
│   ├── firebase.ts       # Firebase Admin SDK helper
│   ├── data/
│   │   └── cards.ts      # Card database (mirrors frontend)
│   └── lib/
│       └── recommendation.ts  # Recommendation engine (mirrors frontend)
├── Dockerfile            # Railway deployment
├── railway.json          # Railway config
├── package.json
└── tsconfig.json
```
