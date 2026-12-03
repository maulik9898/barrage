import React from "react";
import TorrentOption from "./TorrentOption";

/** Options modal content in the torrent menu; same form as the details page tab. */
const Options = ({ id }: { id: string }) => {
  return <TorrentOption id={id} embedded />;
};

export default Options;
