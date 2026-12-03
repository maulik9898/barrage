import { TextInput, Checkbox, Grid, NumberInput, Radio } from "@mantine/core";
import React from "react";
import { AddTorrentOptions } from "../client/types";
import { AddTorrentForm } from "../utils/useAddTorrentForm";
import useClientInfo from "../utils/useClientInfo";

const NUMBER_FIELDS: Array<[keyof AddTorrentOptions, string]> = [
  ["maxConnections", "Max Connection"],
  ["maxUploadSlots", "Max Upload Slots"],
  ["downloadLimit", "Max DL Speed (KiB/s)"],
  ["uploadLimit", "Max UP Speed (KiB/s)"],
];

const CHECKBOX_FIELDS: Array<[keyof AddTorrentOptions, string]> = [
  ["sequentialDownload", "Sequential Download"],
  ["paused", "Add In Paused State"],
  ["preAllocate", "Preallocate Disk Space"],
  ["superSeeding", "Super Seed"],
  ["prioritizeFirstLast", "Prioritize First/Last Pieces"],
];

/** Add-torrent options; shows only what the connected client supports. */
const TorrentOptionForm = ({ form }: { form: AddTorrentForm }) => {
  const clientInfo = useClientInfo();
  const supported = new Set(clientInfo.data?.capabilities.addOptions ?? []);
  const numbers = NUMBER_FIELDS.filter(([key]) => supported.has(key));
  const checkboxes = CHECKBOX_FIELDS.filter(([key]) => supported.has(key));

  return (
    <>
      {supported.has("savePath") && (
        <TextInput label="Download Location" {...form.getInputProps("savePath")} />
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
      {numbers.length > 0 && (
        <Grid grow mt={"xs"} gutter={"sm"} columns={2}>
          {numbers.map(([key, label]) => (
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
      {supported.has("compactAllocation") && (
        <Radio.Group
          mt={"xs"}
          label="Allocation"
          value={form.values.compactAllocation ? "true" : "false"}
          onChange={(value) => {
            form.setFieldValue("compactAllocation", value === "true");
          }}
        >
          <Radio value={"false"} label="Full" />
          <Radio value={"true"} label="Compact" />
        </Radio.Group>
      )}
      <Grid grow columns={2} align={"center"} justify={"left"} gutter={"sm"}>
        {checkboxes.map(([key, label]) => (
          <Grid.Col span={1} key={key}>
            <Checkbox
              mt={"xs"}
              label={label}
              {...form.getInputProps(key, { type: "checkbox" })}
            />
          </Grid.Col>
        ))}
      </Grid>
    </>
  );
};

/** Only the options the client supports, so unsupported defaults are never sent. */
export function supportedAddOptions(
  values: AddTorrentOptions,
  supported: Array<keyof AddTorrentOptions> | undefined
): Partial<AddTorrentOptions> {
  if (!supported) return {};
  return Object.fromEntries(
    supported.map((key) => [key, values[key]])
  ) as Partial<AddTorrentOptions>;
}

export default TorrentOptionForm;
