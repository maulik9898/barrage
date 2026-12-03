/**
 * Client-agnostic types shared by the server (torrent client adapters, tRPC
 * router) and the frontend. Nothing in here may depend on a specific torrent
 * client; the frontend should import types from this file only.
 *
 * Units used across this boundary:
 * - speeds/rates: bytes per second
 * - speed *limits*: KiB/s, with -1 meaning unlimited
 * - sizes: bytes
 * - connection limits: -1 meaning unlimited
 */

export type ClientKind = "deluge" | "qbittorrent";

export enum TorrentState {
  downloading = "downloading",
  seeding = "seeding",
  paused = "paused",
  queued = "queued",
  checking = "checking",
  warning = "warning",
  error = "error",
  unknown = "unknown",
}

export interface Label {
  id: string;
  name: string;
  count: number;
}

export interface NormalizedTorrent {
  /** torrent hash id */
  id: string;
  name: string;
  /** progress between 0 and 1 */
  progress: number;
  isCompleted: boolean;
  /** 1:1 is 1, half seeded is 0.5 */
  ratio: number;
  /** date as iso string */
  dateAdded: string;
  /** date completed as iso string */
  dateCompleted: string | null;
  savePath: string;
  /** Deluge label / qBittorrent category. Empty string means no label. */
  label: string;
  tags: string[] | null;
  state: TorrentState;
  stateMessage: string;
  /** bytes per second */
  uploadSpeed: number;
  /** bytes per second */
  downloadSpeed: number;
  /** seconds until finish, 0 when unknown/finished */
  eta: number;
  queuePosition: number;
  connectedSeeds: number;
  connectedPeers: number;
  totalSeeds: number;
  totalPeers: number;
  /** size of files to download in bytes */
  totalSelected: number;
  /** total size of the torrent, in bytes */
  totalSize: number;
  /** total upload in bytes */
  totalUploaded: number;
  /** total download in bytes */
  totalDownloaded: number;
}

/** Extra fields shown on the torrent detail page. `null` = not supported. */
export interface TorrentDetails {
  tracker: string | null;
  availability: number | null;
  seedRank: number | null;
  pieces: number | null;
  /** bytes */
  pieceSize: number | null;
}

export type TorrentWithDetails = NormalizedTorrent & { details: TorrentDetails };

export enum ContentType {
  FILE = "file",
  DIR = "dir",
}

/** File tree node. Directories have `contents`, files have `index`. */
export interface Content {
  /** For directories: the shared priority of all children, or -1 if mixed. */
  priority: number;
  index?: number;
  /** progress between 0 and 1 */
  progress: number;
  path: string;
  type: ContentType;
  /** bytes */
  size: number;
  contents?: Record<string, Content>;
}

export interface ClientStats {
  /** bytes/s */
  downloadRate: number;
  /** bytes/s */
  uploadRate: number;
  /** KiB/s, -1 = unlimited */
  downloadLimit: number;
  /** KiB/s, -1 = unlimited */
  uploadLimit: number;
  connections: number;
  /** -1 = unlimited */
  maxConnections: number;
  /** bytes */
  freeSpace: number;
}

export interface TorrentList {
  torrents: NormalizedTorrent[];
  labels: Label[];
  stateCounts: Array<[TorrentState, number]>;
  stats: ClientStats;
}

/** Per-torrent options. Limits in KiB/s, -1 = unlimited. */
export interface TorrentOptions {
  downloadLimit: number;
  uploadLimit: number;
  maxConnections: number;
  maxUploadSlots: number;
  autoManaged: boolean;
  stopAtRatio: boolean;
  stopRatio: number;
  removeAtRatio: boolean;
  prioritizeFirstLast: boolean;
  moveCompleted: boolean;
  moveCompletedPath: string;
  superSeeding: boolean;
  sequentialDownload: boolean;
  forceStart: boolean;
}

/** Options used when adding a torrent. Limits in KiB/s, -1 = unlimited. */
export interface AddTorrentOptions {
  savePath: string;
  paused: boolean;
  downloadLimit: number;
  uploadLimit: number;
  maxConnections: number;
  maxUploadSlots: number;
  prioritizeFirstLast: boolean;
  moveCompleted: boolean;
  moveCompletedPath: string;
  compactAllocation: boolean;
  preAllocate: boolean;
  sequentialDownload: boolean;
  superSeeding: boolean;
}

export type AddSource =
  | { type: "magnet"; magnet: string }
  | { type: "url"; url: string }
  | { type: "file"; base64: string };

export interface TorrentPreview {
  name: string;
  hash?: string;
}

export interface FilePriorityOption {
  value: number;
  label: string;
}

export interface Capabilities {
  /** Per-torrent options this client supports, in display order. */
  torrentOptions: Array<keyof TorrentOptions>;
  /** Add-torrent options this client supports. */
  addOptions: Array<keyof AddTorrentOptions>;
  /** File priorities the client accepts (values are sent as-is). */
  filePriorities: FilePriorityOption[];
  /** Whether the queue up/down/top/bottom actions are available. */
  queue: boolean;
}

export interface ClientInfo {
  client: ClientKind;
  /** Display name, e.g. "Deluge" */
  name: string;
  version: string;
  /** URL of the client's own web UI, if configured */
  webUrl?: string;
  capabilities: Capabilities;
}

export interface GlobalLimits {
  /** KiB/s, -1 = unlimited */
  downloadLimit?: number;
  /** KiB/s, -1 = unlimited */
  uploadLimit?: number;
  /** -1 = unlimited */
  maxConnections?: number;
}

export type QueueDirection = "top" | "up" | "down" | "bottom";
