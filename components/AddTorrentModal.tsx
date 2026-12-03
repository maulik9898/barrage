/* eslint-disable react-hooks/exhaustive-deps */
import {
  Accordion,
  Box,
  Button,
  Checkbox,
  Grid,
  Group,
  Loader,
  NumberInput,
  Radio,
  Space,
  Text,
  TextInput,
} from "@mantine/core";
import { IconSettings } from "@tabler/icons";
import { AddTorrentForm } from "../utils/useAddTorrentForm";
import TorrentOptionForm from "./TorrentOptionForm";

const AddTorrentModal = ({
  
  form,
}: {
  form: AddTorrentForm;
}) => {
  return (
    <Accordion variant="separated">
      <Accordion.Item value="Advanced options">
        <Accordion.Control icon={<IconSettings size={20} color="teal" />}>
          Advanced options
        </Accordion.Control>
        <Accordion.Panel>
          <form>
            <TorrentOptionForm form={form} />
          </form>
        </Accordion.Panel>
      </Accordion.Item>
    </Accordion>
  );
};

export default AddTorrentModal;
