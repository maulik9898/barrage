import { DelugeAdapter } from "./deluge";
import { QBittorrentAdapter } from "./qbittorrent";
import { TorrentClient } from "./TorrentClient";
import { ClientKind } from "./types";

export * from "./TorrentClient";

export function clientKind(): ClientKind {
  const kind = (process.env.TORRENT_CLIENT ?? "deluge").toLowerCase();
  if (kind === "deluge" || kind === "qbittorrent") return kind;
  throw new Error(
    `Unsupported TORRENT_CLIENT "${process.env.TORRENT_CLIENT}". Use "deluge" or "qbittorrent".`
  );
}

export function createTorrentClient(): TorrentClient {
  switch (clientKind()) {
    case "qbittorrent":
      return new QBittorrentAdapter({
        baseUrl: process.env.QBITTORRENT_URL,
        username: process.env.QBITTORRENT_USERNAME,
        password: process.env.QBITTORRENT_PASSWORD,
      });
    case "deluge":
      return new DelugeAdapter({
        baseUrl: process.env.DELUGE_URL,
        password: process.env.DELUGE_PASSWORD,
      });
  }
}
