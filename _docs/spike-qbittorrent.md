# Spike: qBittorrent support in Barrage

_Date: 2026-12-03 · Status: implemented on branch `feat/qbittorrent-support`_

## TL;DR

This is feasible, and most of the work is in the frontend, not in talking to qBittorrent.

- `deluge/` is a vendored, modified copy of [`@ctrl/deluge`](https://github.com/scttcper/deluge). Its sibling [`@ctrl/qbittorrent`](https://github.com/scttcper/qbittorrent) (MIT) returns the **same `NormalizedTorrent` shape**. It already handles the qBit 4 → 5 renames (`pause`/`resume` → `stop`/`start`, `pausedDL` → `stoppedDL`).
- The tRPC router and about 10 components use Deluge-only shapes directly: `raw.result.stats`, `raw["seed_rank"]`, the `Content` file tree, `ConfigValues`, Deluge option field names, the `isv2` flag, and KiB/s units. Fixing that (a "client seam") is the main cost, and it is needed whatever qBit client we use.
- **Recommended approach:** add a server-side `TorrentClient` interface that returns neutral DTOs. Pick the implementation with a `TORRENT_CLIENT=deluge|qbittorrent` env var (one client per deployment). Use `@ctrl/qbittorrent@9.14.0`, the newest version that runs on Node ≥18 and supports qBit 5. Bump the Docker base image from `node:16-alpine` to `node:22-alpine` (its `@ctrl/torrent-file` dependency needs Node >20).
- **Rough size:** about 5–8 dev-days for parity on the core features, in 5 phases. Phase 0 (the seam, Deluge only) can ship by itself with no change in behavior.

## What was verified

| Check | Result |
|---|---|
| `@ctrl/qbittorrent` latest (10.1.1) | `engines.node >=24`, ESM-only. Too new for the current Docker image (`node:16-alpine`). |
| Newest version on Node ≥18 | **9.14.0** (9.16.x needs Node ≥22, 10.x needs Node ≥24). |
| qBit 5 support | Present from **9.3.0** (`/torrents/stop`/`start`, `stopped*` states). 9.0–9.1 do not have it. |
| ESM-only package inside Next 13.0.1 API route | **Works.** In a scratch copy I added `@ctrl/qbittorrent@9.14.0` and a test API route. `next build` passed. At runtime the route called `/api/v2/auth/login` and returned a clean "fetch failed" error, because no server was running. |
| Not verified | Running against a live qBittorrent instance, and behavior on Node 16 (which has no global `fetch`). Assume a Node bump is required. |

### Library choice

| Option | Pros | Cons |
|---|---|---|
| **`@ctrl/qbittorrent@9.14.0` (recommended)** | Same author and normalized shape as the existing Deluge code. Handles v4/v5, login/SID cookies and state mapping. | Needs Node ≥18 (Docker bump). Some endpoints are missing (see below). `request()` is private, so the missing calls need a small helper. |
| Vendor a `got`-based client, as `deluge/` does | Matches the repo's current pattern, no Node bump. | You own the v4/v5 differences, auth and state mapping. WebAPI v2 is simple form-POST REST, but this is still roughly 1–2 extra days. |
| Latest 10.x | Newest API coverage (`fetchTorrentMetadata`, etc.) | Node 24 plus an ESM-only toolchain, far ahead of the rest of the stack. |

The library does not cover these endpoints, so they need a small raw helper (`POST /api/v2/torrents/<x>` with the SID cookie):
`setShareLimits`, `toggleSequentialDownload`, `toggleFirstLastPiecePrio` (these are toggles, so read the current state first), `setSuperSeeding`, `setAutoManagement`, `setForceStart`.

## Router audit: all 25 `trpc.deluge.*` procedures

### Bucket A: map almost 1:1 onto `@ctrl/qbittorrent`

| Procedure | qBit equivalent |
|---|---|
| `allData` (torrent list) | `getAllData()` → same `NormalizedTorrent[]` |
| `getInfo` | `getTorrent(hash)` (plus `torrentProperties` for detail fields) |
| `pause` / `resume` | `pauseTorrent` / `resumeTorrent` (version-aware) |
| `delete` | `removeTorrent(hash, deleteFiles)` |
| `forceRecheck` | `recheckTorrent` |
| `queueTop/Bottom/Up/Down` | `topPriority` / `bottomPriority` / `queueUp` / `queueDown`. **Returns 409 if queueing is off in qBit prefs**, so turn that into a friendly error. |
| `moveStorage` | `setTorrentLocation` |
| `setLabel` / `addLabel` | `setTorrentCategory` / `createCategory`. Deluge "labels" ≈ qBit categories. qBit also has tags, which can wait. |
| `getHostInfo` | `getAppVersion()` → `"v5.0.2"`. **Do not reuse as-is** (see `isv2` below). |
| `getDelugeURL` | Rename to `getClientUrl`. |

### Bucket B: Deluge-specific shapes reach the frontend and need neutral DTOs

| Leak | Where | qBit source |
|---|---|---|
| `data.raw.result.stats` (`max_download`, `max_upload`, `max_num_connections`, `num_connections`, rates, `free_space`) | `TorrentList.tsx:138` → `useTorrentStore` → `GlobalUp/Down/Connection`, `Statusbar` | `/sync/maindata` `server_state` (`dl_rate_limit`, `up_rate_limit`, `free_space_on_disk`, `dl_info_speed`, …) plus `max_connec` from preferences |
| `raw["tracker_host"|"distributed_copies"|"seed_rank"|"num_pieces"|"piece_length"]` | `TorrentDetail.tsx:51-72` | `tracker`, `availability`, `torrentProperties.pieces_num` / `piece_size`. qBit has no seed rank, so hide it. |
| `Content` tree (`{contents: {name: {type, index, priority, progress, contents}}}`) | `getFiles`, `magnetInfo`, `getTorrentInfo` → `File`, `Directory`, `ContentDropDown`, `utils/helper.ts` | `torrentFiles()` returns a **flat list** with `/`-separated names, so we need a `buildContentTree()` helper |
| `ConfigValues` add-torrent defaults | `configValue` → `AddTorrentButton`, `NavBar`, `AddTorrentModal`, `TorrentOptionForm` | `getPreferences()` (`save_path`, `start_paused_enabled`/`add_stopped_enabled`, `dl_limit`, …) |
| `getTorrentInfoMin(options: string[])`: the frontend sends Deluge field names | `TorrentOption.tsx:35-50,100` | Replace with a typed `getTorrentOptions(id)` → DTO |
| `setTorrentOption(torrentOptionsSchema)` | `Options.tsx`, `TorrentOption.tsx` | Split across `setTorrentDownloadLimit`, `setTorrentUploadLimit`, `setShareLimits`, the toggles, `setSuperSeeding`, `setAutoManagement` |
| `setGlobalConfig(delugeSettingsSchema)` | `GlobalUp/Down/Connection` | `setPreferences({ dl_limit, up_limit, max_connec })` |
| Types imported from `../deluge` | ~14 components and stores | Move shared types to `client/types.ts` |

### Bucket C: the add-torrent flow works differently

- **Deluge:** for a URL, the server downloads it to a temp path, then we call `get_torrent_info(path)` to preview and `add_torrent_file(path)` to add. For a file, we upload base64 to `/upload`, get a path back, then preview and add. For a magnet, we call `get_magnet_info` to preview.
- **qBit:** `/torrents/add` accepts `urls` (magnets or http) or a multipart `torrents` file directly, so there is no temp-path step. Ways to preview:
  - Magnet: parse locally with `magnetDecode` (already a dependency). This gives the name and hash, but no file list.
  - File: parse the .torrent server-side (`@ctrl/torrent-file` is a dependency of the qBit package) to get the name and full file tree.
  - URL: download it in our Node server, then parse as a file. `fetchTorrentMetadata` only exists in qBit WebAPI ≥2.11.9 / lib 10.x.
- Recommended neutral API: `previewTorrent({magnet|url|fileBase64}) → {name, hash, files?}` and `addTorrent({magnet|url|fileBase64, options})`. The Deluge implementation keeps its temp-path dance internally.

## Correctness traps

1. **Speed units.** Deluge per-torrent and global limits are **KiB/s, with -1 = unlimited**, and the UI says "KiB/s". qBit uses **bytes/s, with 0 = unlimited** (per-torrent reads return -1 for unlimited). Without conversion in the adapter, every limit will be silently wrong by 1024×.
2. **File priorities.** Deluge uses 0 (skip) / 1 (low) / 4 (normal) / 7 (high), and the help text says "7 – Highest". qBit uses 0 / 1 (normal) / 6 (high) / 7 (max). Also, `TorrentFiles.updateFilePriority` sends a **full per-file array**, but qBit's `filePrio` takes `(id=0|3|5, priority)`. The adapter must group indices by priority and make one call per group. Map priority values in the DTO, and drive the dropdown options from client capabilities.
3. **`isv2`.** `NavBar.tsx:102` and `pages/home/[id].tsx` set `isv2 = version[0] === "2"`. A qBit version is `"v5.x"`, so this evaluates to false and the UI would show Deluge v1 fields. Replace it with `clientInfo → { client: "deluge"|"qbittorrent", version, capabilities }` and gate UI on capabilities, not version strings.
4. **Feature mismatch in per-torrent options.**
   - Deluge-only (hide for qBit): `max_connections`, `max_upload_slots`, `move_completed`/`move_completed_path` (qBit only has a global temp path), `remove_at_ratio` (global `max_ratio_act` in qBit), `compact_allocation`, `pre_allocate_storage`.
   - qBit-only (optional extras): sequential download, force start, auto torrent management, seeding-time limit, content layout, tags.
5. **Filter counts.** Deluge's `update_ui` returns state and label counts from the server (`filters.state`, `filters.label`). qBit does not, so compute them from the normalized list in the adapter.
6. **ETA.** qBit uses `8640000` for "infinite". Check that `NormalizedTorrent.eta` stays reasonable in the list and sort.
7. **Auth and CSRF.** qBit needs **username and password** (Deluge only needs a password). qBit also checks `Referer`/`Origin` and has host-header validation, which can catch reverse-proxy setups. The library sends the right headers. Document the `WebUI\HostHeaderValidation` option for Docker users. Default config bans the IP after 5 failed logins.
8. **Polling cost.** `allData` polls every 1.5 s. `getAllData()` calls `/torrents/info` plus categories each time. That's fine to start; `/sync/maindata?rid=` (incremental) is a later optimization.
9. **Logging.** The router currently `console.log`s add configs. Make sure the qBit adapter never logs credentials or cookies.

## Proposed design

```
client/
  types.ts            // NormalizedTorrent, Label, Content, ClientStats, TorrentOptionsDTO, AddOptionsDTO, Capabilities
  TorrentClient.ts    // interface
  deluge/             // existing deluge/ moved here + DelugeAdapter implements TorrentClient
  qbittorrent/        // QBitAdapter implements TorrentClient (wraps @ctrl/qbittorrent + raw helper)
  index.ts            // getClient(): picks by process.env.TORRENT_CLIENT
server/routers/torrent.ts   // was deluge.ts; client-agnostic, zod schemas for the DTOs
```

```ts
interface TorrentClient {
  info(): Promise<{ client: "deluge" | "qbittorrent"; version: string; webUrl?: string; capabilities: Capabilities }>;
  list(): Promise<{ torrents: NormalizedTorrent[]; labels: Label[]; stateCounts: [TorrentState, number][]; stats: ClientStats }>;
  get(id: string): Promise<NormalizedTorrent & { details: TorrentDetailDTO }>;
  files(id: string): Promise<Content>;                 // tree
  setFilePriorities(id: string, byIndex: Record<number, Priority>): Promise<void>;
  pause(id); resume(id); remove(id, deleteData); recheck(id); move(id, path);
  queue(id, "top" | "bottom" | "up" | "down");
  setLabel(id, label); createLabel(label);
  getOptions(id): Promise<TorrentOptionsDTO>; setOptions(id, partial: TorrentOptionsDTO);
  getAddDefaults(): Promise<AddOptionsDTO>;
  preview(src: AddSource): Promise<{ name: string; hash?: string; files?: Content }>;
  add(src: AddSource, opts: AddOptionsDTO): Promise<void>;
  setGlobalLimits(p: { downKiB?: number; upKiB?: number; maxConnections?: number }): Promise<void>;
}
```

New env vars: `TORRENT_CLIENT` (default `deluge`, for backward compatibility), `QBITTORRENT_URL`, `QBITTORRENT_USERNAME`, `QBITTORRENT_PASSWORD`. Keep `DELUGE_*` as is.

## Phased plan

| Phase | Scope | Size |
|---|---|---|
| **0. Seam (Deluge only)** | Add the `TorrentClient` interface and DTOs. Wrap the existing Deluge code in `DelugeAdapter`. Rename the router (`trpc.deluge` → `trpc.torrent`). Remove every `raw[...]`, `isv2` and `../deluge` import from components. Replace `getTorrentInfoMin` with a typed options DTO. No behavior change. | **M–L (2–3 days)**, the bulk of the frontend churn |
| **1. qBit read path** | Docker bump to Node 22, add `@ctrl/qbittorrent@9.14.0` and `QBitAdapter`: list, detail, files tree, status-bar stats, client info/link. Read-only qBit works. | **S–M (1 day)** |
| **2. qBit actions** | Pause/resume/delete/recheck/move/queue/labels (categories), file priorities (with grouping and value mapping). | **S (0.5–1 day)** |
| **3. qBit add flows** | Neutral `preview`/`add`, local magnet and .torrent parsing, URL download on the server, add options. | **M (1–1.5 days)** |
| **4. Options and global parity** | Per-torrent options (the raw helper for toggles, share limits), global limits with unit conversion, capability-gated UI, README/env docs. | **M (1–1.5 days)** |

Open questions for later: do we need both clients at once (a runtime switcher)? It is excluded for now; one client per deployment keeps auth and env simple. Do we expose qBit tags as well as categories?
