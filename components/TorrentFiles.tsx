/* eslint-disable react-hooks/exhaustive-deps */
import { Accordion, Alert, Card, Flex, Skeleton } from "@mantine/core";
import { useTimeout } from "@mantine/hooks";
import { IconAlertCircle } from "@tabler/icons";
import { useEffect, useMemo, useState } from "react";
import { trpc } from "../utils/trpc";
import useClientInfo from "../utils/useClientInfo";
import ContentDropDown from "./ContentDropDown";
import Directory from "./Directory";
import File from "./File";

const TorrentFiles = ({ id }: { id: string }) => {
  const [enabled, setEnabled] = useState(0);
  const { start, clear } = useTimeout(() => setEnabled(0), 5000);

  const files = trpc.torrent.files.useQuery(
    { id: id },
    {
      refetchInterval: enabled,
    }
  );

  useEffect(() => {
    files.refetch();
  }, []);

  const setPriority = trpc.torrent.setFilePriorities.useMutation({
    onSuccess(data, variable) {
      setEnabled(1000);
      start();
    },
  });

  const clientInfo = useClientInfo();
  const priorities = clientInfo.data?.capabilities.filePriorities ?? [];

  /** `data` holds only the changed files: file index -> priority */
  const updateFilePriority = (data: Record<number, number>) => {
    setPriority.mutate({ id: id, priorities: data });
  };

  const getFiles = useMemo(() => {
    return Object.entries(files.data?.contents || {})
      .sort()
      .map(([name, c]) => {
        return c.type === "dir" ? (
          <Accordion.Item value={name} key={name}>
            <Directory name={name} onChange={updateFilePriority} content={c} />
            <Accordion.Panel>
              <ContentDropDown setPriority={updateFilePriority} content={c} />
            </Accordion.Panel>
          </Accordion.Item>
        ) : (
          <Accordion.Item value={name} key={name}>
            <Accordion.Control>Root Files</Accordion.Control>
            <Accordion.Panel>
              <File name={name} onChange={updateFilePriority} content={c} />
            </Accordion.Panel>
          </Accordion.Item>
        );
      });
  }, [files.data?.contents]);

  if (!files.data) {
    return (
      <Card withBorder m={"sm"}>
        <Card.Section>
          <Flex m={"sm"} gap={"md"} align={"center"}>
            <Skeleton height={30} width={45} />
            <Skeleton ml={"md"} height={15} />
            <Skeleton ml={"md"} height={25} width={25} />
          </Flex>
        </Card.Section>
      </Card>
    );
  }

  return (
    <>
      <Alert
        m={"sm"}
        mt={0}
        icon={<IconAlertCircle size={16} />}
        title="Set priority using Dropdown menu"
        variant="light"
      >
        {priorities.map((p) => (
          <span key={p.value} style={{ marginRight: 16, whiteSpace: "nowrap" }}>
            {p.value} - {p.label}
          </span>
        ))}
      </Alert>
      <Accordion mt={0} m={"sm"} radius={0} variant="contained">
        {getFiles}
      </Accordion>
    </>
  );
};

export default TorrentFiles;
