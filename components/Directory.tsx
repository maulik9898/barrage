import { Accordion, Box, Center, Select, Text } from "@mantine/core";
import { Content } from "../client/types";
import useClientInfo from "../utils/useClientInfo";
import { getFileMap } from "../client/tree";

const Directory = ({
  name,
  content,
  onChange,
}: {
  name: string;
  content: Content;
  onChange: (data: Record<number, number>) => void;
}) => {
  const clientInfo = useClientInfo();
  const priorityValues = (clientInfo.data?.capabilities.filePriorities ?? []).map(
    (p) => p.value.toString()
  );
  const setDirPriority = (priority: number) => {
    const fileMap = getFileMap(content.contents!, priority);
    onChange(fileMap);
  };
  return (
    <Box
      sx={(theme)=>({
        display: "flex",
        alignItems: "center",
        "&:hover": {
          backgroundColor: theme.colors.dark[6],
        },
      })}
    >
      <Select
        ml={"md"}
        withinPortal
        value={content.priority >= 0 ? content.priority.toString() : null}
        onChange={(e) => {
          if (e) {
            setDirPriority(parseInt(e));
          }
        }}
        size={"xs"}
        styles={(theme) => ({
          input: {
            width: "40px",
            padding: "4px",
            textAlign: "center",
          },
          rightSection: {
            display: "none",
          },
        })}
        data={priorityValues}
      />
      <Accordion.Control>
        <Center inline>
          <Text
            sx={{ wordBreak: "break-all" }}
            weight={"bold"}
            color={"teal"}
            ml={"md"}
            size={"sm"}
            lineClamp={1}
          >
            {name}
          </Text>
        </Center>
      </Accordion.Control>
    </Box>
  );
};

export default Directory;
