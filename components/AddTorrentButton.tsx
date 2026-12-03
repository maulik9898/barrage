import {
  Menu,
  Text,
  Tooltip,
  ActionIcon,
  Modal,
  Box,
  Loader,
  Space,
  TextInput,
  Button,
  Group,
} from "@mantine/core";
import { useDebouncedValue } from "@mantine/hooks";
import { openModal } from "@mantine/modals";
import { IconPlus, IconMagnet, IconLink, IconFile } from "@tabler/icons";
import React, { useEffect, useState } from "react";
import { AddSource } from "../client/types";
import { trpc } from "../utils/trpc";
import useAddTorrentForm from "../utils/useAddTorrentForm";
import useClientInfo from "../utils/useClientInfo";
import AddTorrentModal from "./AddTorrentModal";
import { supportedAddOptions } from "./TorrentOptionForm";

type Mode = "magnet" | "url" | "file" | null;

/** Shows the name of the torrent about to be added, or why it can't be. */
function usePreview(source: AddSource | null) {
  const preview = trpc.torrent.preview.useMutation();
  const key = source ? JSON.stringify(source) : "";
  useEffect(() => {
    preview.reset();
    if (source) preview.mutate({ source });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  // ignore results for an older input
  const current =
    preview.variables && JSON.stringify(preview.variables.source) === key;
  return {
    name: current ? preview.data?.name : undefined,
    error: current ? preview.error?.message ?? "" : "",
    loading: preview.isLoading,
    ok: current && preview.isSuccess,
  };
}

export function useAddTorrent() {
  const context = trpc.useContext();
  return trpc.torrent.add.useMutation({
    onSuccess() {
      context.torrent.list.invalidate();
    },
    onError(error) {
      openModal({
        centered: true,
        title: "Failed to add torrent",
        children: <Text size="sm">{error.message}</Text>,
      });
    },
  });
}

const AddTorrentButton = () => {
  const [mode, setMode] = useState<Mode>(null);
  const form = useAddTorrentForm(mode !== null);
  const clientInfo = useClientInfo();

  const [magnet, setMagnet] = useState("");
  const [url, setUrl] = useState("");
  const [file, setFile] = useState("");
  const [fileName, setFileName] = useState("");
  const [debouncedMagnet] = useDebouncedValue(magnet, 200);
  const [debouncedURL] = useDebouncedValue(url, 200);

  const source: AddSource | null =
    mode === "magnet" && debouncedMagnet
      ? { type: "magnet", magnet: debouncedMagnet }
      : mode === "url" && debouncedURL
      ? { type: "url", url: debouncedURL }
      : mode === "file" && file
      ? { type: "file", base64: file }
      : null;
  const preview = usePreview(source);
  const addTorrent = useAddTorrent();

  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const close = () => {
    setMode(null);
    setMagnet("");
    setUrl("");
    setFile("");
    setFileName("");
  };

  const submit = () => {
    if (!source) return;
    addTorrent.mutate({
      source,
      options: supportedAddOptions(
        form.values,
        clientInfo.data?.capabilities.addOptions
      ),
    });
    close();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    e.target.value = "";
    if (selected) {
      setFileName(selected.name);
      const reader = new FileReader();
      reader.onload = (readerEvent) => {
        const content = readerEvent.target?.result;
        if (typeof content === "string") {
          setFile(content.split(",")[1]);
          setMode("file");
        }
      };
      reader.readAsDataURL(selected);
    }
  };

  const addButton = (
    <Group position="right">
      <Button
        type="submit"
        onClick={submit}
        disabled={!source || !!preview.error || (mode !== "magnet" && !preview.ok)}
        variant="light"
        color={"blue"}
        sx={(theme) => ({
          borderWidth: 1,
          borderColor: theme.colors.blue,
        })}
      >
        Add
      </Button>
    </Group>
  );

  const previewName = preview.name && (
    <Text color={"dimmed"} weight="bold" size="xs">
      {preview.name}
    </Text>
  );

  return (
    <>
      <input
        type="file"
        ref={fileInputRef}
        style={{ display: "none" }}
        accept=".torrent"
        onChange={handleFileChange}
      />
      <Modal
        opened={mode === "file"}
        onClose={close}
        title="Add Torrent from File"
      >
        <Box mx={"auto"}>
          <Text weight="bold" size="sm" mb="xs">
            File: {fileName} {preview.loading && <Loader size={"xs"} />}
          </Text>
          {preview.error && (
            <Text color="red" size="xs">
              {preview.error}
            </Text>
          )}
          {previewName}
          <Space h={"md"} />
          <AddTorrentModal form={form} />
          <Space h={"md"} />
          {addButton}
        </Box>
      </Modal>
      <Modal opened={mode === "magnet"} onClose={close} title="Add Torrents">
        <Box mx={"auto"}>
          <TextInput
            placeholder="Magnet URL"
            label="Enter Magnet URL"
            error={preview.error}
            onInput={(e) => setMagnet(e.currentTarget.value)}
            value={magnet}
            withAsterisk
            required
            rightSection={preview.loading && <Loader size={"xs"} />}
          />
          <Space h={"xs"} />
          {previewName}
          <Space h={"md"} />
          <AddTorrentModal form={form} />
          <Space h={"md"} />
          {addButton}
        </Box>
      </Modal>
      <Modal opened={mode === "url"} onClose={close} title="Add Torrents">
        <Box mx={"auto"}>
          <TextInput
            placeholder="URL"
            label="Enter URL"
            error={preview.error}
            onInput={(e) => setUrl(e.currentTarget.value)}
            value={url}
            withAsterisk
            required
            rightSection={preview.loading && <Loader size={"xs"} />}
          />
          <Space h={"xs"} />
          {previewName}
          <Space h={"md"} />
          <AddTorrentModal form={form} />
          <Space h={"md"} />
          {addButton}
        </Box>
      </Modal>
      <Menu
        shadow="md"
        width={200}
        withinPortal
        closeOnClickOutside
        closeOnEscape
        withArrow
        position="bottom-start"
      >
        <Menu.Target>
          <Tooltip
            withinPortal
            label="Add"
            position="bottom"
            zIndex={300}
            withArrow
            color={"blue"}
          >
            <ActionIcon
              radius={"sm"}
              sx={(theme) => ({
                borderWidth: 1,
                borderColor: theme.colors.blue,
              })}
              mr={"md"}
              variant="light"
              color={"blue"}
              size={"xl"}
            >
              <IconPlus />
            </ActionIcon>
          </Tooltip>
        </Menu.Target>
        <Menu.Dropdown>
          <Menu.Label>Add Torrent</Menu.Label>
          <Menu.Item
            onClick={() => fileInputRef.current?.click()}
            icon={<IconFile size={14} />}
          >
            File
          </Menu.Item>
          <Menu.Item
            onClick={() => setMode("magnet")}
            icon={<IconMagnet size={14} />}
          >
            Magnet
          </Menu.Item>
          <Menu.Item onClick={() => setMode("url")} icon={<IconLink size={14} />}>
            Add from URL
          </Menu.Item>
        </Menu.Dropdown>
      </Menu>
    </>
  );
};

export default AddTorrentButton;
