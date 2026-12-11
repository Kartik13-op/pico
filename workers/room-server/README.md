# Pico room server

This Worker hosts one Durable Object per room. It handles lobby updates, game
actions, Wordy, and Draw & Tell over WebSockets.

Deploy it from the repository root with Wrangler:

```sh
npx wrangler deploy --config workers/room-server/wrangler.jsonc
```

The Cloudflare account must already have the `Room` Durable Object migration
from `v1`. Set `ALLOWED_ORIGIN` in the Wrangler config to the exact origin of
the Pico site before deploying if the site hostname changes.
