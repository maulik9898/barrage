import {
  AddTorrentOptions as DelugeAddOptions,
  ConfigValues,
  Deluge,
  DelugeSettings,
  NormalizedTorrent as DelugeNormalizedTorrent,
  Torrent as DelugeTorrent,
  TorrentOptions as DelugeTorrentOptions,
} from "../deluge";
import { ClientError, TorrentClient } from "./TorrentClient";
import { getFileMap } from "./tree";
import {
  AddSource,
  AddTorrentOptions,
  Capabilities,
  ClientInfo,
  ClientStats,
  Content,
  ContentType,
  GlobalLimits,
  NormalizedTorrent,
  QueueDirection,
  TorrentList,
  TorrentOptions,
  TorrentPreview,
  TorrentState,
  TorrentWithDetails,
} from "./types";

const TORRENT_OPTIONS_V1: Capabilities["torrentOptions"] = [
  "maxConnections",
  "maxUploadSlots",
  "downloadLimit",
  "uploadLimit",
  "moveCompleted",
  "moveCompletedPath",
  "autoManaged",
  "stopAtRatio",
  "stopRatio",
  "removeAtRatio",
  "prioritizeFirstLast",
];
const TORRENT_OPTIONS_V2: Capabilities["torrentOptions"] = [
  ...TORRENT_OPTIONS_V1,
  "superSeeding",
];

const ADD_OPTIONS_COMMON: Capabilities["addOptions"] = [
  "savePath",
  "moveCompleted",
  "moveCompletedPath",
  "maxConnections",
  "maxUploadSlots",
  "downloadLimit",
  "uploadLimit",
  "paused",
  "prioritizeFirstLast",
];
const ADD_OPTIONS_V1: Capabilities["addOptions"] = [
  ...ADD_OPTIONS_COMMON,
  "compactAllocation",
];
const ADD_OPTIONS_V2: Capabilities["addOptions"] = [
  ...ADD_OPTIONS_COMMON,
  "sequentialDownload",
  "preAllocate",
  "superSeeding",
];

/** neutral option key -> deluge torrent status / set_torrent_options key */
const OPTION_FIELDS: Partial<Record<keyof TorrentOptions, string>> = {
  downloadLimit: "max_download_speed",
  uploadLimit: "max_upload_speed",
  maxConnections: "max_connections",
  maxUploadSlots: "max_upload_slots",
  autoManaged: "auto_managed",
  stopAtRatio: "stop_at_ratio",
  stopRatio: "stop_ratio",
  removeAtRatio: "remove_at_ratio",
  prioritizeFirstLast: "prioritize_first_last",
  moveCompleted: "move_completed",
  moveCompletedPath: "move_completed_path",
  superSeeding: "super_seeding",
};

export class DelugeAdapter implements TorrentClient {
  private client: Deluge;
  private version?: string;

  constructor(private readonly config: { baseUrl?: string; password?: string }) {
    this.client = new Deluge(config);
  }

  private async isV2(): Promise<boolean> {
    if (this.version === undefined) {
      const res = await this.client.getVersion();
      this.version = String(res.result ?? "");
    }
    return this.version.startsWith("2");
  }

  async info(): Promise<ClientInfo> {
    const v2 = await this.isV2();
    return {
      client: "deluge",
      name: "Deluge",
      version: this.version ?? "",
      webUrl: this.config.baseUrl,
      capabilities: {
        torrentOptions: v2 ? TORRENT_OPTIONS_V2 : TORRENT_OPTIONS_V1,
        addOptions: v2 ? ADD_OPTIONS_V2 : ADD_OPTIONS_V1,
        filePriorities: [
          { value: 0, label: "Do not download" },
          { value: 1, label: "Low" },
          { value: 4, label: "Normal" },
          { value: 5, label: "High" },
          { value: 7, label: "Highest" },
        ],
        queue: true,
      },
    };
  }

  async list(): Promise<TorrentList> {
    const data = await this.client.getAllData();
    const s = data.raw.result.stats;
    const stats: ClientStats = {
      downloadRate: s.download_rate,
      uploadRate: s.upload_rate,
      downloadLimit: s.max_download,
      uploadLimit: s.max_upload,
      connections: s.num_connections,
      maxConnections: s.max_num_connections,
      freeSpace: s.free_space,
    };
    return {
      torrents: data.torrents.map(toNeutral),
      labels: data.labels,
      stateCounts: data.state.map(([state, count]) => [
        state as string as TorrentState,
        count,
      ]),
      stats,
    };
  }

  async get(id: string): Promise<TorrentWithDetails> {
    const torrent = await this.client.getTorrent(id);
    const raw = torrent.raw as DelugeTorrent;
    return {
      ...toNeutral(torrent),
      details: {
        tracker: raw.tracker_host ?? null,
        availability: raw.distributed_copies ?? null,
        seedRank: raw.seed_rank ?? null,
        pieces: raw.num_pieces ?? null,
        pieceSize: raw.piece_length ?? null,
      },
    };
  }

  async files(id: string): Promise<Content> {
    const res = await this.client.getTorrentFiles(id);
    return {
      type: ContentType.DIR,
      path: "",
      priority: 0,
      progress: 0,
      size: 0,
      contents: (res.result?.contents ?? {}) as Record<string, Content>,
    };
  }

  async setFilePriorities(
    id: string,
    priorities: Record<number, number>
  ): Promise<void> {
    // Deluge takes the full priority list, ordered by file index.
    const root = await this.files(id);
    const merged = { ...getFileMap(root.contents ?? {}), ...priorities };
    const list = Object.entries(merged)
      .sort(([a], [b]) => Number(a) - Number(b))
      .map(([, p]) => p);
    // Sent twice on purpose: the previous UI did this because a single call
    // did not always stick on Deluge.
    await this.client.setFilePriority(id, list);
    await this.client.setFilePriority(id, list);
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
    await this.client.verifyTorrent(id);
  }

  async move(id: string, location: string): Promise<void> {
    await this.client.moveStorage(id, location);
  }

  async queue(id: string, direction: QueueDirection): Promise<void> {
    const actions = {
      top: () => this.client.queueTop(id),
      up: () => this.client.queueUp(id),
      down: () => this.client.queueDown(id),
      bottom: () => this.client.queueBottom(id),
    };
    await actions[direction]();
  }

  async setLabel(id: string, label: string): Promise<void> {
    try {
      await this.client.setTorrentLabel(id, label);
    } catch (error) {
      throw new ClientError((error as Error).message, "NOT_FOUND");
    }
  }

  async createLabel(label: string): Promise<void> {
    try {
      await this.client.addLabel(label);
    } catch (error) {
      throw new ClientError((error as Error).message, "NOT_FOUND");
    }
  }

  async getOptions(id: string): Promise<Partial<TorrentOptions>> {
    const v2 = await this.isV2();
    const fields = [
      ...Object.values(OPTION_FIELDS).filter(
        (f) => f !== "auto_managed" && (v2 || f !== "super_seeding")
      ),
      "is_auto_managed",
    ] as string[];
    const t = await this.client.getTorrentStatusMin(id, fields);
    const result: Partial<TorrentOptions> = {};
    for (const [key, field] of Object.entries(OPTION_FIELDS)) {
      const value = field === "auto_managed" ? t.is_auto_managed : t[field];
      if (value !== undefined) {
        (result as any)[key] = value;
      }
    }
    return result;
  }

  async setOptions(id: string, options: Partial<TorrentOptions>): Promise<void> {
    const data: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(options)) {
      const field = OPTION_FIELDS[key as keyof TorrentOptions];
      if (field && value !== undefined) data[field] = value;
    }
    if (Object.keys(data).length) {
      await this.client.setTorrentOptions(
        id,
        data as Partial<DelugeTorrentOptions>
      );
    }
  }

  async getAddDefaults(): Promise<Partial<AddTorrentOptions>> {
    const v2 = await this.isV2();
    const c: Partial<ConfigValues> = await this.client.getConfigValues(v2);
    return stripUndefined({
      savePath: c.download_location,
      paused: c.add_paused,
      downloadLimit: c.max_download_speed_per_torrent,
      uploadLimit: c.max_upload_speed_per_torrent,
      maxConnections: c.max_connections_per_torrent,
      maxUploadSlots: c.max_upload_slots_per_torrent,
      prioritizeFirstLast: c.prioritize_first_last_pieces,
      moveCompleted: c.move_completed,
      moveCompletedPath: c.move_completed_path,
      compactAllocation: c.compact_allocation,
      preAllocate: c.pre_allocate_storage,
      sequentialDownload: c.sequential_download,
      superSeeding: c.super_seeding,
    });
  }

  async preview(source: AddSource): Promise<TorrentPreview> {
    switch (source.type) {
      case "magnet": {
        const info = await this.client.getMagnetInfo(source.magnet);
        if (!info) throw new ClientError("Invalid Magnet URL");
        return { name: info.name, hash: info.info_hash };
      }
      case "url": {
        const path = await this.downloadUrl(source.url);
        const info = await this.client.getTorrentInfo(path);
        if (!info.result) throw new ClientError("Invalid torrent");
        return { name: info.result.name, hash: info.result.info_hash };
      }
      case "file": {
        const upload = await this.client.upload(
          Buffer.from(source.base64, "base64")
        );
        if (!upload.success || !upload.files.length) {
          throw new ClientError("Failed to upload torrent");
        }
        const info = await this.client.getTorrentInfo(upload.files[0]);
        if (!info.result) throw new ClientError("Invalid torrent file");
        return { name: info.result.name, hash: info.result.info_hash };
      }
    }
  }

  async add(
    source: AddSource,
    options: Partial<AddTorrentOptions>
  ): Promise<void> {
    const config = stripUndefined<Partial<DelugeAddOptions>>({
      file_priorities: [],
      add_paused: options.paused,
      download_location: options.savePath,
      max_connections: options.maxConnections,
      max_upload_slots: options.maxUploadSlots,
      max_download_speed: options.downloadLimit,
      max_upload_speed: options.uploadLimit,
      move_completed: options.moveCompleted,
      move_completed_path: options.moveCompletedPath,
      prioritize_first_last_pieces: options.prioritizeFirstLast,
      compact_allocation: options.compactAllocation,
      pre_allocate_storage: options.preAllocate,
      sequential_download: options.sequentialDownload,
      super_seeding: options.superSeeding,
    });

    switch (source.type) {
      case "magnet":
        await this.client.addTorrentMagnet(source.magnet, config);
        return;
      case "url":
        // Deluge downloads to a temp path on its host; addTorrent accepts that path.
        await this.client.addTorrent(await this.downloadUrl(source.url), config);
        return;
      case "file":
        await this.client.addTorrent(
          Buffer.from(source.base64, "base64"),
          config
        );
        return;
    }
  }

  async setGlobalLimits(limits: GlobalLimits): Promise<void> {
    const config: Partial<DelugeSettings> = stripUndefined({
      max_download_speed: limits.downloadLimit,
      max_upload_speed: limits.uploadLimit,
      max_connections_global: limits.maxConnections,
    });
    await this.client.setConfig(config);
  }

  private async downloadUrl(url: string): Promise<string> {
    try {
      return await this.client.downloadFromUrl(url);
    } catch {
      throw new ClientError("Invalid URL");
    }
  }
}

function toNeutral(t: DelugeNormalizedTorrent): NormalizedTorrent {
  const { raw, ...rest } = t;
  return {
    ...rest,
    label: t.label ?? "",
    state: t.state as string as TorrentState,
  };
}

function stripUndefined<T extends object>(obj: T): T {
  return Object.fromEntries(
    Object.entries(obj).filter(([, v]) => v !== undefined && v !== null)
  ) as T;
}
