# Netflix Together

## Run
1. cd server && npm install && npm start
2. Chrome -> chrome://extensions -> Developer mode -> Load unpacked -> select /extension
3. Open Netflix, click "Start Party" next to Play. Click "Copy link" in the chat panel and send it.
4. Your partner needs the extension too, and opens the link.

## For use across different networks
Deploy server/ (Render, Fly.io, Railway, any VPS) behind TLS and set SERVER in extension/content.js
to wss://your-domain. Browsers block plain ws:// from https pages (localhost is the only exception).
