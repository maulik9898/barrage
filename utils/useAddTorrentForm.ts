import { useForm } from "@mantine/form";
import { useEffect } from "react";
import { AddTorrentOptions } from "../client/types";
import { trpc } from "./trpc";

export const addTorrentDefaults: AddTorrentOptions = {
  savePath: "",
  paused: false,
  downloadLimit: -1,
  uploadLimit: -1,
  maxConnections: -1,
  maxUploadSlots: -1,
  prioritizeFirstLast: false,
  moveCompleted: false,
  moveCompletedPath: "",
  compactAllocation: false,
  preAllocate: false,
  sequentialDownload: false,
  superSeeding: false,
};

/**
 * Form state for adding a torrent, pre-filled with the client's defaults
 * whenever `active` becomes true.
 */
export default function useAddTorrentForm(active: boolean) {
  const form = useForm<AddTorrentOptions>({ initialValues: addTorrentDefaults });
  const defaults = trpc.torrent.addDefaults.useQuery(undefined, {
    enabled: false,
  });

  useEffect(() => {
    if (active) defaults.refetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  useEffect(() => {
    if (defaults.data) {
      form.setValues({ ...addTorrentDefaults, ...defaults.data });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defaults.data]);

  return form;
}

export type AddTorrentForm = ReturnType<typeof useAddTorrentForm>;
