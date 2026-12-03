import { Content, ContentType } from "./types";

export interface FlatFile {
  index: number;
  /** path relative to the torrent root, "/"-separated */
  path: string;
  size: number;
  /** 0..1 */
  progress: number;
  priority: number;
}

/**
 * Build the nested file tree the UI renders from a flat file list
 * (qBittorrent returns files flat with "/"-separated names).
 * Directory size/progress/priority are aggregated from their children.
 */
export function buildContentTree(files: FlatFile[]): Content {
  const root: Content = {
    type: ContentType.DIR,
    path: "",
    priority: 0,
    progress: 0,
    size: 0,
    contents: {},
  };

  for (const file of files) {
    const parts = file.path.split(/[\\/]/).filter(Boolean);
    let dir = root;
    for (let i = 0; i < parts.length - 1; i++) {
      const name = parts[i];
      if (!dir.contents![name]) {
        dir.contents![name] = {
          type: ContentType.DIR,
          path: parts.slice(0, i + 1).join("/"),
          priority: 0,
          progress: 0,
          size: 0,
          contents: {},
        };
      }
      dir = dir.contents![name];
    }
    dir.contents![parts[parts.length - 1]] = {
      type: ContentType.FILE,
      index: file.index,
      path: parts.join("/"),
      priority: file.priority,
      progress: file.progress,
      size: file.size,
    };
  }

  aggregate(root);
  return root;
}

function aggregate(node: Content): void {
  if (node.type !== ContentType.DIR) return;
  let size = 0;
  let done = 0;
  let priority: number | undefined;
  for (const child of Object.values(node.contents ?? {})) {
    aggregate(child);
    size += child.size;
    done += child.size * child.progress;
    if (priority === undefined) priority = child.priority;
    else if (priority !== child.priority) priority = -1;
  }
  node.size = size;
  node.progress = size ? done / size : 0;
  node.priority = priority ?? 0;
}

/** All file indexes under a node, mapped to `priority` (or their own priority). */
export function getFileMap(
  contents: Record<string, Content>,
  priority?: number
): Record<number, number> {
  const fileMap: Record<number, number> = {};
  const stack: Array<Record<string, Content>> = [contents];
  while (stack.length) {
    const data = stack.pop()!;
    for (const c of Object.values(data)) {
      if (c.type === ContentType.FILE) {
        fileMap[c.index!] = priority === undefined ? c.priority : priority;
      } else if (c.contents) {
        stack.push(c.contents);
      }
    }
  }
  return fileMap;
}
