import { trpc } from "./trpc";

/** Which torrent client is connected and what it supports. Fetched once. */
export default function useClientInfo() {
  return trpc.torrent.clientInfo.useQuery(undefined, {
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });
}
