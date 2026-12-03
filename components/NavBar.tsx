import {
  Accordion,
  ActionIcon,
  Box,
  Button,
  Card,
  Group,
  Space,
  Text,
  TextInput,
  Tooltip,
  useMantineTheme,
} from "@mantine/core";
import { useDebouncedValue } from "@mantine/hooks";
import { IconFilter, IconSearch, IconMagnet, IconSortDescending, IconSettings } from "@tabler/icons";
import { Column, Table } from "@tanstack/react-table";
import { useRouter } from "next/router";
import React, { useEffect, useState } from "react";
import { useMemo } from "react";
import useTableStore from "../stores/useTableStore";
import { trpc } from "../utils/trpc";
import AddTorrentButton from "./AddTorrentButton";
import Filter from "./Filter";
import MemoizedSort from "./Sort";
import Sort from "./Sort";
import Statusbar from "./Statusbar";
import TorrentOptionForm from "./TorrentOptionForm";
import GoToClient from "./GoToClient";
import { useAddTorrent } from "./AddTorrentButton";
import { supportedAddOptions } from "./TorrentOptionForm";
import useAddTorrentForm from "../utils/useAddTorrentForm";
import useClientInfo from "../utils/useClientInfo";
import AddTorrentModal from "./AddTorrentModal";



const NavBar = () => {
  const router = useRouter();
  const theme = useMantineTheme();
  const setFilter = useTableStore((s) => s.setFilter);
  const filter = useTableStore((s) => s.filter);
  const [value, setValue] = useState<string>(
    (filter.find((s) => s.id === "name")?.value as string) || ""
  );
  const [debounced] = useDebouncedValue(value, 200);
  const [isMagnetMode, setIsMagnetMode] = useState<boolean>(false);
  const clientInfo = useClientInfo();
  const addTorrent = useAddTorrent();
  const form = useAddTorrentForm(isMagnetMode);
  const magnetinfo = trpc.torrent.preview.useMutation();

  useEffect(() => {
    if (isMagnetMode) {
      magnetinfo.mutate({ source: { type: "magnet", magnet: value } });
    } else {
      magnetinfo.reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isMagnetMode, value]);

  const startMagnetDownload = () => {
    addTorrent.mutate({
      source: { type: "magnet", magnet: value },
      options: supportedAddOptions(
        form.values,
        clientInfo.data?.capabilities.addOptions
      ),
    });
    setValue("");
  };

  const handleKeyPress = (event: { key: string }) => {
    if (event.key === "Enter" && isMagnetMode) {
      startMagnetDownload();
    }
  };

  useEffect(() => {
    setFilter((old) => [
      ...old.filter((s) => s.id != "name"),
      {
        id: "name",
        value: debounced,
      },
    ]);
  }, [debounced]);

  useEffect(() => {
      if (value.toLowerCase().startsWith("magnet:")) {
        setIsMagnetMode(true);
      }else{
        setIsMagnetMode(false);
      }
    }, [value]);
    

  return (
    <Card
      sx={{
        overflow: "unset",
      }}
      radius={0}
      shadow={"lg"}
      withBorder
    >
      <Card.Section>
        <Statusbar />
      </Card.Section>

      <Card.Section
  p="md"
  sx={{
    display: "flex",
    flexDirection: "column",
  }}
>
  <Box sx={{ display: "flex" }}>
    <AddTorrentButton />
    <TextInput
          size="md"
          value={value}
          sx={{
            flexGrow: 1,
            alignSelf: "center",
          }}
          onChange={(event) => setValue(event.currentTarget.value)}
          styles={{ input: { background: theme.colors.dark[8] } }}
          placeholder="Search Torrents or Paste Magnet URL"
          icon={isMagnetMode ? <IconMagnet /> : <IconSearch />}
          onKeyDown={handleKeyPress}
        />
    <Sort />
    <Filter />
    <GoToClient />
  </Box>

  {isMagnetMode && (
    <Box pt="md">
          <Space h={"xs"} />
          {magnetinfo.data && (
            <Text color={"dimmed"} weight="bold" size="xs">
              {magnetinfo.data?.name}
            </Text>
          )}
          {magnetinfo.error && (
            <Text color={"red"} size="xs">
              {magnetinfo.error.message}
            </Text>
          )}
          <Space h={"md"} />
          <AddTorrentModal form={form} />
          <Space h={"md"} />
          <Group position="right">
            <Button
              type="submit"
              onClick={startMagnetDownload}
              disabled={!value}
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
        </Box>
  )}
</Card.Section>
    </Card>
  );
};
export default NavBar;
