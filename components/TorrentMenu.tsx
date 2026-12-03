import { ActionIcon, Menu, Modal, Text } from "@mantine/core";
import { openContextModal, openModal } from "@mantine/modals";
import {
  IconChevronDown,
  IconChevronRight,
  IconChevronsDown,
  IconChevronsUp,
  IconChevronUp,
  IconDatabaseExport,
  IconDeviceSdCard,
  IconDotsVertical,
  IconFileArrowRight,
  IconListNumbers,
  IconPlayerPause,
  IconPlayerPlay,
  IconSettings,
  IconTag,
  IconTrash,
  IconZoomCheck,
} from "@tabler/icons";
import { memo, useEffect, useState } from "react";
import { trpc } from "../utils/trpc";
import useClientInfo from "../utils/useClientInfo";
import Label from "./Label";
import MoveStorage from "./MoveStorage";
import Options from "./Options";

const TorrentMenu = ({ id, refetch }: { id: string; refetch: () => void }) => {
  const [opened, setOpened] = useState(false);
  const [openedMove, setOpenedMove] = useState(false);
  const clientInfo = useClientInfo();
  const queue = trpc.torrent.queue.useMutation({
    onSuccess() {
      refetch();
    },
    onError(error) {
      openModal({ centered: true, title: "Queue", children: <Text size="sm">{error.message}</Text> });
    },
  });
  const pauseTorrent = trpc.torrent.pause.useMutation({
    onSuccess: () => {
      refetch();
    },
  });
  const resumeTorrent = trpc.torrent.resume.useMutation({
    onSuccess: () => {
      refetch();
    },
  });
  const deleteTorrent = trpc.torrent.remove.useMutation({
    onSuccess: () => {
      refetch();
    },
  });
  const forceRecheck = trpc.torrent.recheck.useMutation({
    onSuccess: () => {
      refetch();
    },
  });
  return (
    <>
      <Modal
        centered
        opened={opened}
        onClose={() => setOpened(false)}
        title="Set Options"
      >
        <Options id={id} />
      </Modal>
      <Modal
        centered
        opened={openedMove}
        onClose={() => setOpenedMove(false)}
        title="Move Storage"
      >
        <MoveStorage id={id} close={() => setOpenedMove(false)} />
      </Modal>
      <Menu withinPortal withArrow position="bottom-end" shadow="md">
        <Menu.Target>
          <ActionIcon size={"lg"} variant="default">
            <IconDotsVertical size={20} />
          </ActionIcon>
        </Menu.Target>

        <Menu.Dropdown>
          <Menu.Item
            onClick={() => pauseTorrent.mutate({ id })}
            icon={<IconPlayerPause size={14} />}
          >
            Pause
          </Menu.Item>
          <Menu.Item
            onClick={() => resumeTorrent.mutate({ id })}
            icon={<IconPlayerPlay size={14} />}
          >
            Resume
          </Menu.Item>
          <Menu.Divider />
          <Menu.Item
            onClick={() => {
              openContextModal({
                centered: true,
                modal: "labelModel",
                title: clientInfo.data?.client === "qbittorrent" ? "Set Category" : "Set Label",
                innerProps: {
                  id: id,
                  refetch: refetch,
                },
              });
            }}
            icon={<IconTag size={14} />}
          >
            {clientInfo.data?.client === "qbittorrent" ? "Category" : "Label"}
          </Menu.Item>
          <Menu.Divider />
          <Menu.Item
            onClick={() => {
              setOpened(true);
            }}
            icon={<IconSettings size={14} />}
          >
            Options
          </Menu.Item>
          <Menu.Divider />

          {clientInfo.data?.capabilities.queue !== false && (
          <Menu position="left-start" withinPortal withArrow>
            <Menu.Target>
              <Menu.Item
                closeMenuOnClick={false}
                rightSection={<IconChevronRight size={14} />}
                icon={<IconListNumbers size={14} />}
              >
                Queue
              </Menu.Item>
            </Menu.Target>
            <Menu.Dropdown>
              <Menu.Item
                onClick={() => {
                  queue.mutate({ id, direction: "top" });
                }}
                icon={<IconChevronsUp size={14} />}
              >
                Top
              </Menu.Item>
              <Menu.Item
                onClick={() => {
                  queue.mutate({ id, direction: "up" });
                }}
                icon={<IconChevronUp size={14} />}
              >
                Up
              </Menu.Item>
              <Menu.Item
                onClick={() => {
                  queue.mutate({ id, direction: "down" });
                }}
                icon={<IconChevronDown size={14} />}
              >
                Down
              </Menu.Item>
              <Menu.Item
                onClick={() => {
                  queue.mutate({ id, direction: "bottom" });
                }}
                icon={<IconChevronsDown size={14} />}
              >
                Bottom
              </Menu.Item>
            </Menu.Dropdown>
          </Menu>
          )}
          <Menu.Divider />
          <Menu.Item
            onClick={() => {
              forceRecheck.mutate({ id: id });
            }}
            icon={<IconZoomCheck size={14} />}
          >
            Force Recheck
          </Menu.Item>
          <Menu.Divider />
          <Menu.Item
            onClick={() => {
              setOpenedMove(true);
            }}
            icon={<IconFileArrowRight size={14} />}
          >
            Move Storage
          </Menu.Item>
          <Menu.Divider />
          <Menu.Label>Delete Torrent</Menu.Label>
          <Menu.Item
            onClick={() => {
              deleteTorrent.mutate({ id: id, removeData: false });
            }}
            icon={<IconTrash size={14} />}
          >
            Delete
          </Menu.Item>
          <Menu.Item
            onClick={() => {
              deleteTorrent.mutate({ id: id, removeData: true });
            }}
            color={"red"}
            icon={<IconDeviceSdCard size={14} />}
          >
            Delete with data
          </Menu.Item>
        </Menu.Dropdown>
      </Menu>
    </>
  );
};

const MemoizedTorrentMenu = memo(TorrentMenu);
export default MemoizedTorrentMenu;
