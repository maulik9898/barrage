import {
  ColumnFiltersState,
  functionalUpdate,
  OnChangeFn,
  SortingState,
  Updater,
} from "@tanstack/react-table";
import create from "zustand";
import { ClientStats, Label, TorrentState } from "../client/types";

interface TorrentStoreState {
  lables: Label[];
  states: Array<[TorrentState, number]>;
  stats: ClientStats;
  setStats: (stats: ClientStats) => void;
  setState: (states: Array<[TorrentState, number]>) => void;
  setLables: (labels: Label[]) => void;
}

const useTorrentStore = create<TorrentStoreState>((set) => ({
  lables: [],
  stats: {
    downloadRate: 0,
    uploadRate: 0,
    downloadLimit: -1,
    uploadLimit: -1,
    connections: 0,
    maxConnections: -1,
    freeSpace: 0,
  },
  states: [],
  setLables: (labels: Label[]) =>
    set(() => ({
      lables: labels,
    })),
  setState: (states) =>
    set(() => ({
      states: states,
    })),
  setStats: (stats) =>
    set(() => ({
      stats: stats,
    })),
}));

export default useTorrentStore;
