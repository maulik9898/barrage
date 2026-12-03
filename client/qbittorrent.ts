import { magnetDecode } from "@ctrl/magnet-link";
import { QBittorrent } from "@ctrl/qbittorrent";
import { hash as torrentHash, info as torrentInfo } from "@ctrl/torrent-file";
import got from "got";
import { ClientError, TorrentClient } from "./TorrentClient";
import { buildContentTree } from "./tree";
import {
  AddSource,
  AddTorrentOptions,
  Capabilities,
  ClientInfo,
  Content,
  GlobalLimits,
  Label,
  NormalizedTorrent,
  QueueDirection,
  TorrentList,
  TorrentOptions,
  TorrentPreview,
  TorrentState,
  TorrentWithDetails,
} from "./types";

const TORRENT_OPTIONS: Capabilities["torrentOptions"] = [
  "downloadLimit",
  "uploadLimit",
  "stopAtRatio",
  "stopRatio",
  "prioritizeFirstLast",
  "sequentialDownload",
  "superSeeding",
  "forceStart",
];

const ADD_OPTIONS: Capabilities["addOptions"] = [
  "savePath",
  "downloadLimit",
  "uploadLimit",
  "paused",
  "sequentialDownload",
  "prioritizeFirstLast",
];

/** States shown in the filter, in order (Deluge reports these itself). */
const FILTER_STATES: TorrentState[] = [
  TorrentState.downloading,
  TorrentState.seeding,
  TorrentState.paused,
  TorrentState.checking,
  TorrentState.queued,
  TorrentState.warning,
  TorrentState.error,
];

/** ratio_limit value meaning "use the global share limit" */
const USE_GLOBAL_LIMIT = -2;
const PREFERENCES_TTL_MS = 30_000;
const MAX_TORRENT_FILE_BYTES = 10 * 1024 * 1024;

/** qBittorrent rate limits are bytes/s with <= 0 = unlimited; the UI uses KiB/s with -1. */
const bytesToKib = (bytes: number | undefined) =>
  bytes && bytes > 0 ? Math.round(bytes / 1024) : -1;
const kibToBytes = (kib: number) => (kib > 0 ? Math.round(kib * 1024) : 0);

type ServerState = Record<string, number | string | boolean | undefined>;

export class QBittorrentAdapter implements TorrentClient {
  private client: QBittorrent;
  private version?: string;
  private prefs?: { value: Record<string, any>; at: number };

  // /sync/maindata is incremental: keep the merged server state + categories.
  private rid = 0;
  private serverState: ServerState = {};
  private categories = new Set<string>();

  constructor(
    private readonly config: {
      baseUrl?: string;
      username?: string;
      password?: string;
    }
  ) {
    this.client = new QBittorrent({
      baseUrl: config.baseUrl,
      username: config.username,
      password: config.password,
      timeout: 5000,
    });
  }

  private async preferences(fresh = false): Promise<Record<string, any>> {
    if (fresh || !this.prefs || Date.now() - this.prefs.at > PREFERENCES_TTL_MS) {
      this.prefs = {
        value: (await this.client.getPreferences()) as Record<string, any>,
        at: Date.now(),
      };
    }
    return this.prefs.value;
  }

  private async post(path: string, data: Record<string, string | number | boolean>) {
    const body = new URLSearchParams();
    for (const [k, v] of Object.entries(data)) body.set(k, String(v));
    return this.client.request(path, "POST", undefined, body, undefined, false);
  }

  private async rawTorrent(id: string): Promise<Record<string, any>> {
    const [torrent] = await this.client.listTorrents({ hashes: id });
    if (!torrent) throw new ClientError("Torrent not found", "NOT_FOUND");
    return torrent as unknown as Record<string, any>;
  }

  async info(): Promise<ClientInfo> {
    if (!this.version) {
      this.version = await this.client.getAppVersion();
    }
    const prefs = await this.preferences();
    return {
      client: "qbittorrent",
      name: "qBittorrent",
      version: this.version,
      webUrl: this.config.baseUrl,
      capabilities: {
        torrentOptions: TORRENT_OPTIONS,
        addOptions: ADD_OPTIONS,
        filePriorities: [
          { value: 0, label: "Do not download" },
          { value: 1, label: "Normal" },
          { value: 6, label: "High" },
          { value: 7, label: "Maximum" },
        ],
        queue: prefs.queueing_enabled !== false,
      },
    };
  }

  private async syncServerState(): Promise<ServerState> {
    let data;
    try {
      data = await this.client.getSyncMainData(this.rid);
    } catch (error) {
      this.rid = 0;
      throw error;
    }
    if (data.full_update) {
      this.serverState = {};
      this.categories.clear();
    }
    this.rid = data.rid;
    Object.assign(this.serverState, data.server_state ?? {});
    for (const name of Object.keys(data.categories ?? {})) this.categories.add(name);
    for (const name of data.categories_removed ?? []) this.categories.delete(name);
    return this.serverState;
  }

  async list(): Promise<TorrentList> {
    const [data, state, prefs] = await Promise.all([
      this.client.getAllData(),
      this.syncServerState(),
      this.preferences(),
    ]);
    const torrents = data.torrents.map(toNeutral);

    const stateCounts = new Map<TorrentState, number>(
      FILTER_STATES.map((s) => [s, 0])
    );
    const labelCounts = new Map<string, number>(
      Array.from(this.categories, (c) => [c, 0])
    );
    for (const t of torrents) {
      stateCounts.set(t.state, (stateCounts.get(t.state) ?? 0) + 1);
      labelCounts.set(t.label, (labelCounts.get(t.label) ?? 0) + 1);
    }

    // Same shape Deluge's label filter returns: "All" first, "" = no label.
    const labels: Label[] = [
      { id: "All", name: "All", count: torrents.length },
      ...Array.from(labelCounts, ([name, count]) => ({ id: name, name, count }))
        .filter((l) => l.name !== "" || l.count > 0)
        .sort((a, b) => a.name.localeCompare(b.name)),
    ];

    return {
      torrents,
      labels,
      stateCounts: Array.from(stateCounts).filter(
        ([s]) => s !== TorrentState.unknown
      ),
      stats: {
        downloadRate: Number(state.dl_info_speed ?? 0),
        uploadRate: Number(state.up_info_speed ?? 0),
        downloadLimit: bytesToKib(Number(state.dl_rate_limit ?? 0)),
        uploadLimit: bytesToKib(Number(state.up_rate_limit ?? 0)),
        connections: Number(state.total_peer_connections ?? 0),
        maxConnections:
          typeof prefs.max_connec === "number" && prefs.max_connec > 0
            ? prefs.max_connec
            : -1,
        freeSpace: Number(state.free_space_on_disk ?? 0),
      },
    };
  }

  async get(id: string): Promise<TorrentWithDetails> {
    const [torrent, props] = await Promise.all([
      this.client.getTorrent(id),
      this.client.torrentProperties(id),
    ]);
    const raw = torrent.raw as Record<string, any>;
    return {
      ...toNeutral(torrent),
      details: {
        tracker: raw.tracker ? hostOf(raw.tracker) : null,
        availability:
          typeof raw.availability === "number" && raw.availability >= 0
            ? raw.availability
            : null,
        seedRank: null,
        pieces: props.pieces_num ?? null,
        pieceSize: props.piece_size ?? null,
      },
    };
  }

  async files(id: string): Promise<Content> {
    const files = await this.client.torrentFiles(id);
    return buildContentTree(
      files.map((f: any, i: number) => ({
        index: typeof f.index === "number" ? f.index : i,
        path: f.name,
        size: f.size,
        progress: f.progress,
        priority: f.priority,
      }))
    );
  }

  async setFilePriorities(
    id: string,
    priorities: Record<number, number>
  ): Promise<void> {
    // qBittorrent sets one priority for a set of file ids per call.
    const byPriority = new Map<number, string[]>();
    for (const [index, priority] of Object.entries(priorities)) {
      byPriority.set(priority, [...(byPriority.get(priority) ?? []), index]);
    }
    for (const [priority, ids] of byPriority) {
      await this.client.setFilePriority(id, ids, priority);
    }
  }

  async pause(id: string): Promise<void> {
    await this.client.pauseTorrent(id);
  }

  async resume(id: string): Promise<void> {
    await this.client.resumeTorrent(id);
  }

  async remove(id: string, removeData: boolean): Promise<void> {
    await this.client.removeTorrent(id, removeData);
  }

  async recheck(id: string): Promise<void> {
    await this.client.recheckTorrent(id);
  }

  async move(id: string, location: string): Promise<void> {
    await this.client.setTorrentLocation(id, location);
  }

  async queue(id: string, direction: QueueDirection): Promise<void> {
    const actions = {
      top: () => this.client.topPriority(id),
      up: () => this.client.queueUp(id),
      down: () => this.client.queueDown(id),
      bottom: () => this.client.bottomPriority(id),
    };
    try {
      await actions[direction]();
    } catch (error) {
      if (statusOf(error) === 409) {
        throw new ClientError(
          "Torrent queueing is disabled in qBittorrent",
          "CONFLICT"
        );
      }
      throw error;
    }
  }

  async setLabel(id: string, label: string): Promise<void> {
    try {
      if (label) {
        await this.client.setTorrentCategory(id, label);
      } else {
        await this.client.resetTorrentCategory(id);
      }
    } catch (error) {
      if (statusOf(error) === 409) {
        throw new ClientError(`Category "${label}" does not exist`, "NOT_FOUND");
      }
      throw error;
    }
  }

  async createLabel(label: string): Promise<void> {
    try {
      await this.client.createCategory(label);
    } catch (error) {
      if (statusOf(error) === 409) {
        throw new ClientError(`Invalid or existing category "${label}"`, "CONFLICT");
      }
      throw error;
    }
  }

  async getOptions(id: string): Promise<Partial<TorrentOptions>> {
    const t = await this.rawTorrent(id);
    const ratioLimit = Number(t.ratio_limit ?? USE_GLOBAL_LIMIT);
    return {
      downloadLimit: bytesToKib(t.dl_limit),
      uploadLimit: bytesToKib(t.up_limit),
      stopAtRatio: ratioLimit >= 0,
      stopRatio: ratioLimit >= 0 ? ratioLimit : 1,
      prioritizeFirstLast: Boolean(t.f_l_piece_prio),
      sequentialDownload: Boolean(t.seq_dl),
      superSeeding: Boolean(t.super_seeding),
      forceStart: Boolean(t.force_start),
    };
  }

  async setOptions(id: string, o: Partial<TorrentOptions>): Promise<void> {
    const current = await this.rawTorrent(id);

    if (o.downloadLimit !== undefined) {
      await this.client.setTorrentDownloadLimit(id, kibToBytes(o.downloadLimit));
    }
    if (o.uploadLimit !== undefined) {
      await this.client.setTorrentUploadLimit(id, kibToBytes(o.uploadLimit));
    }

    if (o.stopAtRatio !== undefined || o.stopRatio !== undefined) {
      const currentRatio = Number(current.ratio_limit ?? USE_GLOBAL_LIMIT);
      const stopAtRatio = o.stopAtRatio ?? currentRatio >= 0;
      const ratio = o.stopRatio ?? (currentRatio >= 0 ? currentRatio : 1);
      await this.post("/torrents/setShareLimits", {
        hashes: id,
        ratioLimit: stopAtRatio ? Math.max(0, ratio) : USE_GLOBAL_LIMIT,
        seedingTimeLimit: current.seeding_time_limit ?? USE_GLOBAL_LIMIT,
        inactiveSeedingTimeLimit:
          current.inactive_seeding_time_limit ?? USE_GLOBAL_LIMIT,
      });
    }

    // These two endpoints toggle, so only call them when the value changes.
    if (
      o.prioritizeFirstLast !== undefined &&
      o.prioritizeFirstLast !== Boolean(current.f_l_piece_prio)
    ) {
      await this.post("/torrents/toggleFirstLastPiecePrio", { hashes: id });
    }
    if (
      o.sequentialDownload !== undefined &&
      o.sequentialDownload !== Boolean(current.seq_dl)
    ) {
      await this.post("/torrents/toggleSequentialDownload", { hashes: id });
    }

    if (o.superSeeding !== undefined) {
      await this.post("/torrents/setSuperSeeding", {
        hashes: id,
        value: o.superSeeding,
      });
    }
    if (o.forceStart !== undefined) {
      await this.post("/torrents/setForceStart", {
        hashes: id,
        value: o.forceStart,
      });
    }
  }

  async getAddDefaults(): Promise<Partial<AddTorrentOptions>> {
    const prefs = await this.preferences(true);
    return {
      savePath: prefs.save_path ?? "",
      paused: Boolean(prefs.add_stopped_enabled ?? prefs.start_paused_enabled),
      downloadLimit: -1,
      uploadLimit: -1,
      sequentialDownload: false,
      prioritizeFirstLast: false,
    };
  }

  async preview(source: AddSource): Promise<TorrentPreview> {
    if (source.type === "magnet") {
      let magnet;
      try {
        magnet = magnetDecode(source.magnet);
      } catch {
        magnet = undefined;
      }
      if (!magnet?.infoHash) throw new ClientError("Invalid Magnet URL");
      const name = magnet.name as string | string[] | undefined;
      return {
        name: (Array.isArray(name) ? name[0] : name) || magnet.infoHash,
        hash: magnet.infoHash,
      };
    }
    return parseTorrent(await this.torrentBytes(source));
  }

  async add(
    source: AddSource,
    options: Partial<AddTorrentOptions>
  ): Promise<void> {
    const fields: Record<string, string | number> = {};
    if (options.savePath) fields.savepath = options.savePath;
    if (options.paused !== undefined) {
      // v4 uses "paused", v5 renamed it to "stopped"; each ignores the other.
      fields.paused = String(options.paused);
      fields.stopped = String(options.paused);
    }
    if (options.downloadLimit && options.downloadLimit > 0) {
      fields.dlLimit = kibToBytes(options.downloadLimit);
    }
    if (options.uploadLimit && options.uploadLimit > 0) {
      fields.upLimit = kibToBytes(options.uploadLimit);
    }
    if (options.sequentialDownload !== undefined) {
      fields.sequentialDownload = String(options.sequentialDownload);
    }
    if (options.prioritizeFirstLast !== undefined) {
      fields.firstLastPiecePrio = String(options.prioritizeFirstLast);
    }

    let ok: boolean;
    if (source.type === "magnet") {
      if (!source.magnet.toLowerCase().startsWith("magnet:")) {
        throw new ClientError("Invalid Magnet URL");
      }
      ok = await this.client.addMagnet(source.magnet, fields as any);
    } else {
      const bytes = await this.torrentBytes(source);
      parseTorrent(bytes); // reject non-torrents before sending them on
      ok = await this.client.addTorrent(bytes as any, fields as any);
    }
    if (ok === false) {
      throw new ClientError("qBittorrent rejected the torrent");
    }
  }

  async setGlobalLimits(limits: GlobalLimits): Promise<void> {
    if (limits.downloadLimit !== undefined) {
      await this.post("/transfer/setDownloadLimit", {
        limit: kibToBytes(limits.downloadLimit),
      });
    }
    if (limits.uploadLimit !== undefined) {
      await this.post("/transfer/setUploadLimit", {
        limit: kibToBytes(limits.uploadLimit),
      });
    }
    if (limits.maxConnections !== undefined) {
      await this.client.setPreferences({
        max_connec: limits.maxConnections > 0 ? limits.maxConnections : -1,
      } as any);
      this.prefs = undefined;
    }
  }

  /** .torrent bytes for a url/file source. URLs are fetched by Barrage itself. */
  private async torrentBytes(
    source: Exclude<AddSource, { type: "magnet" }>
  ): Promise<Uint8Array> {
    if (source.type === "file") {
      return new Uint8Array(Buffer.from(source.base64, "base64"));
    }
    let url: URL;
    try {
      url = new URL(source.url);
    } catch {
      throw new ClientError("Invalid URL");
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      throw new ClientError("Only http(s) URLs are supported");
    }
    try {
      const request = got(url, {
        responseType: "buffer",
        timeout: { request: 15_000 },
        retry: { limit: 0 },
        headers: { "user-agent": "barrage" },
      });
      request.on("downloadProgress", (p) => {
        if (p.transferred > MAX_TORRENT_FILE_BYTES) request.cancel();
      });
      const res = await request;
      return new Uint8Array(res.body);
    } catch {
      throw new ClientError("Invalid URL");
    }
  }
}

function parseTorrent(bytes: Uint8Array): TorrentPreview {
  try {
    return { name: torrentInfo(bytes).name, hash: torrentHash(bytes) };
  } catch {
    throw new ClientError("Not a valid .torrent file");
  }
}

function toNeutral(t: {
  raw?: unknown;
  label?: string | null;
  state: string;
  eta: number;
  progress: number;
  [key: string]: any;
}): NormalizedTorrent {
  const { raw, ...rest } = t;
  // qBittorrent reports 8640000 (100 days) when the ETA is unknown.
  const eta = t.eta >= 8640000 || t.eta < 0 ? 0 : t.eta;
  return {
    ...(rest as NormalizedTorrent),
    label: t.label ?? "",
    state: Object.values(TorrentState).includes(t.state as TorrentState)
      ? (t.state as TorrentState)
      : TorrentState.unknown,
    eta,
  };
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

function statusOf(error: unknown): number | undefined {
  const e = error as { status?: number; statusCode?: number; response?: { status?: number } };
  return e?.status ?? e?.statusCode ?? e?.response?.status;
}
