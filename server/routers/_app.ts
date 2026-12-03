import { router } from "../trpc";
import { auth } from "./auth";
import { torrent } from "./torrent";

export const appRouter = router({
  auth: auth,
  torrent: torrent,
});

// export type definition of API
export type AppRouter = typeof appRouter;
