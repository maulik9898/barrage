import {
  Button,
  Card,
  Checkbox,
  Flex,
  Grid,
  Group,
  NumberInput,
  TextInput,
} from "@mantine/core";
import { useForm } from "@mantine/form";
import { useTimeout } from "@mantine/hooks";
import React, { useState } from "react";
import { TorrentOptions } from "../client/types";
import { trpc } from "../utils/trpc";
import useClientInfo from "../utils/useClientInfo";

const defaults: TorrentOptions = {
  downloadLimit: -1,
  uploadLimit: -1,
  maxConnections: -1,
  maxUploadSlots: -1,
  autoManaged: true,
  stopAtRatio: false,
  stopRatio: 0,
  removeAtRatio: false,
  prioritizeFirstLast: false,
  moveCompleted: false,
  moveCompletedPath: "",
  superSeeding: false,
  sequentialDownload: false,
  forceStart: false,
};

/** Only the supported options that changed. Dependent fields are skipped when disabled. */
const findDiff = (
  old: Partial<TorrentOptions>,
  current: TorrentOptions,
  supported: Set<keyof TorrentOptions>
) => {
  const diff: Partial<TorrentOptions> = {};
  for (const key of Object.keys(current) as Array<keyof TorrentOptions>) {
    if (!supported.has(key)) continue;
    if ((key === "stopRatio" || key === "removeAtRatio") && !current.stopAtRatio) {
      continue;
    }
    if (key === "moveCompletedPath" && !current.moveCompleted) continue;
    if (old[key] !== current[key]) {
      (diff as any)[key] = current[key];
    }
  }
  return diff;
};

const LIMIT_FIELDS: Array<[keyof TorrentOptions, string]> = [
  ["maxConnections", "Max Connection"],
  ["maxUploadSlots", "Max Upload Slots"],
  ["downloadLimit", "Max DL Speed (KiB/s)"],
  ["uploadLimit", "Max UP Speed (KiB/s)"],
];

const CHECKBOX_FIELDS: Array<[keyof TorrentOptions, string]> = [
  ["prioritizeFirstLast", "Prioritize First/Last Pieces"],
  ["sequentialDownload", "Sequential Download"],
  ["superSeeding", "Super Seed"],
  ["forceStart", "Force Start"],
];

const TorrentOption = ({
  id,
  embedded = false,
}: {
  id: string;
  /** render without the card wrapper, e.g. inside a modal */
  embedded?: boolean;
}) => {
  const clientInfo = useClientInfo();
  const supported = new Set(clientInfo.data?.capabilities.torrentOptions ?? []);
  const [loading, setLoading] = useState(false);
  const { start } = useTimeout(() => options.refetch(), 800);

  const form = useForm<TorrentOptions>({ initialValues: defaults });

  const options = trpc.torrent.getOptions.useQuery(
    { id },
    {
      onSuccess(data) {
        setLoading(false);
        form.setValues({ ...defaults, ...data });
      },
      onError() {
        setLoading(false);
      },
    }
  );

  const setOption = trpc.torrent.setOptions.useMutation({
    onSuccess() {
      start();
    },
    onError() {
      setLoading(false);
    },
  });

  const limits = LIMIT_FIELDS.filter(([key]) => supported.has(key));
  const checkboxes = CHECKBOX_FIELDS.filter(([key]) => supported.has(key));

  const content = (
    <Flex direction={"column"} gap={"sm"}>
      {limits.length > 0 && (
        <Grid grow mt={"xs"} gutter={"sm"} columns={2}>
          {limits.map(([key, label]) => (
            <Grid.Col span={1} key={key}>
              <NumberInput
                size="xs"
                min={-1}
                label={label}
                {...form.getInputProps(key)}
              />
            </Grid.Col>
          ))}
        </Grid>
      )}
      {supported.has("moveCompleted") && (
        <>
          <Checkbox
            mt={"md"}
            size={"sm"}
            {...form.getInputProps("moveCompleted", { type: "checkbox" })}
            label={"Move Completed"}
          />
          <TextInput
            disabled={!form.values.moveCompleted}
            label="Move Completed Location"
            {...form.getInputProps("moveCompletedPath")}
          />
        </>
      )}
      {supported.has("autoManaged") && (
        <Checkbox
          mt={"sm"}
          label="Auto Managed"
          {...form.getInputProps("autoManaged", { type: "checkbox" })}
        />
      )}
      {supported.has("stopAtRatio") && (
        <Group>
          <Checkbox
            mt={"xs"}
            label="Stop Seed at Ratio"
            {...form.getInputProps("stopAtRatio", { type: "checkbox" })}
          />
          <NumberInput
            disabled={!form.values.stopAtRatio}
            size="xs"
            w={"80px"}
            ml={"sm"}
            min={0}
            precision={2}
            step={0.1}
            {...form.getInputProps("stopRatio")}
          />
        </Group>
      )}
      {supported.has("removeAtRatio") && (
        <Checkbox
          mt={"xs"}
          disabled={!form.values.stopAtRatio}
          label="Remove at Ratio"
          {...form.getInputProps("removeAtRatio", { type: "checkbox" })}
        />
      )}
      {checkboxes.map(([key, label]) => (
        <Checkbox
          key={key}
          mt={"xs"}
          label={label}
          {...form.getInputProps(key, { type: "checkbox" })}
        />
      ))}
      <Button
        loading={loading}
        disabled={!options.data}
        onClick={() => {
          const data = findDiff(options.data!, form.values, supported);
          if (!Object.keys(data).length) return;
          setLoading(true);
          setOption.mutate({ id: id, options: data });
        }}
      >
        Apply
      </Button>
    </Flex>
  );

  if (embedded) return content;

  return (
    <Card shadow={"sm"} radius={"sm"} mt={0} m={"md"} withBorder bg={"dark.9"}>
      {content}
    </Card>
  );
};

export default TorrentOption;
