import { Tooltip, ActionIcon } from "@mantine/core";
import { IconDroplet } from "@tabler/icons";
import React from "react";
import useClientInfo from "../utils/useClientInfo";
import IconQbittorrent from "./IconQbittorrent";

/** Opens the connected torrent client's own web UI in a new tab. */
const GoToClient = () => {
  const info = useClientInfo();
  const url = info.data?.webUrl;
  if (!url) return null;

  return (
    <Tooltip
      withinPortal
      label={`Go To ${info.data?.name}`}
      position="bottom"
      withArrow
      color={"blue"}
    >
      <ActionIcon
        radius={"sm"}
        ml={"md"}
        sx={(theme) => ({
          borderWidth: 1,
          borderColor: theme.colors.blue,
        })}
        variant="light"
        color={"blue"}
        size={"xl"}
        // noreferrer: qBittorrent's CSRF protection answers "Unauthorized"
        // when the Referer is another origin (i.e. this Barrage page).
        onClick={() => window.open(url, "_blank", "noopener,noreferrer")}
      >
        {info.data?.client === "qbittorrent" ? <IconQbittorrent /> : <IconDroplet />}
      </ActionIcon>
    </Tooltip>
  );
};

export default GoToClient;
