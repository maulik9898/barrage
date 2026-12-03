import { createTorrentClient, TorrentClient } from "../client";

// Reuse one client (and its login session) across requests and dev hot reloads.
const globalForClient = globalThis as unknown as { torrentClient?: TorrentClient };

const torrentClient = globalForClient.torrentClient ?? createTorrentClient();
if (process.env.NODE_ENV !== "production") {
  globalForClient.torrentClient = torrentClient;
}

export default torrentClient;
