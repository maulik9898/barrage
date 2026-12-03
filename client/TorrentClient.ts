import type {
  AddSource,
  AddTorrentOptions,
  ClientInfo,
  Content,
  GlobalLimits,
  QueueDirection,
  TorrentList,
  TorrentOptions,
  TorrentPreview,
  TorrentWithDetails,
} from "./types";

/**
 * The server-side contract every torrent client adapter implements.
 * All inputs/outputs use the client-agnostic types in ./types.
 */
export interface TorrentClient {
  info(): Promise<ClientInfo>;

  list(): Promise<TorrentList>;
  get(id: string): Promise<TorrentWithDetails>;

  /** Root directory node of the torrent's file tree. */
  files(id: string): Promise<Content>;
  /** Only the changed files: file index -> priority. */
  setFilePriorities(id: string, priorities: Record<number, number>): Promise<void>;

  pause(id: string): Promise<void>;
  resume(id: string): Promise<void>;
  remove(id: string, removeData: boolean): Promise<void>;
  recheck(id: string): Promise<void>;
  move(id: string, location: string): Promise<void>;
  queue(id: string, direction: QueueDirection): Promise<void>;

  setLabel(id: string, label: string): Promise<void>;
  createLabel(label: string): Promise<void>;

  getOptions(id: string): Promise<Partial<TorrentOptions>>;
  setOptions(id: string, options: Partial<TorrentOptions>): Promise<void>;

  getAddDefaults(): Promise<Partial<AddTorrentOptions>>;
  preview(source: AddSource): Promise<TorrentPreview>;
  add(source: AddSource, options: Partial<AddTorrentOptions>): Promise<void>;

  setGlobalLimits(limits: GlobalLimits): Promise<void>;
}

/** Error with a message that is safe and useful to show in the UI. */
export class ClientError extends Error {
  constructor(message: string, readonly code: "BAD_REQUEST" | "NOT_FOUND" | "CONFLICT" = "BAD_REQUEST") {
    super(message);
  }
}
