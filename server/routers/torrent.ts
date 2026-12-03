import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { ClientError } from "../../client/TorrentClient";
import torrentClient from "../client";
import { protectedProcedure, router } from "../trpc";

/** Turn client errors into tRPC errors the UI can show. */
async function run<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    if (error instanceof TRPCError) throw error;
    if (error instanceof ClientError) {
      throw new TRPCError({ code: error.code, message: error.message });
    }
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: (error as Error)?.message ?? "Torrent client request failed",
      cause: error,
    });
  }
}

const id = z.object({ id: z.string().min(1) });

const limit = z.number().min(-1);

const torrentOptionsSchema = z
  .object({
    downloadLimit: limit,
    uploadLimit: limit,
    maxConnections: limit,
    maxUploadSlots: limit,
    autoManaged: z.boolean(),
    stopAtRatio: z.boolean(),
    stopRatio: z.number().min(0),
    removeAtRatio: z.boolean(),
    prioritizeFirstLast: z.boolean(),
    moveCompleted: z.boolean(),
    moveCompletedPath: z.string(),
    superSeeding: z.boolean(),
    sequentialDownload: z.boolean(),
    forceStart: z.boolean(),
  })
  .partial();

const addOptionsSchema = z
  .object({
    savePath: z.string(),
    paused: z.boolean(),
    downloadLimit: limit,
    uploadLimit: limit,
    maxConnections: limit,
    maxUploadSlots: limit,
    prioritizeFirstLast: z.boolean(),
    moveCompleted: z.boolean(),
    moveCompletedPath: z.string(),
    compactAllocation: z.boolean(),
    preAllocate: z.boolean(),
    sequentialDownload: z.boolean(),
    superSeeding: z.boolean(),
  })
  .partial();

const addSourceSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("magnet"), magnet: z.string().min(1) }),
  z.object({ type: z.literal("url"), url: z.string().min(1) }),
  z.object({ type: z.literal("file"), base64: z.string().min(1) }),
]);

export const torrent = router({
  clientInfo: protectedProcedure.query(() => run(() => torrentClient.info())),

  list: protectedProcedure.query(() => run(() => torrentClient.list())),

  get: protectedProcedure
    .input(id)
    .query(({ input }) => run(() => torrentClient.get(input.id))),

  files: protectedProcedure
    .input(id)
    .query(({ input }) => run(() => torrentClient.files(input.id))),

  setFilePriorities: protectedProcedure
    .input(
      id.extend({
        /** file index -> priority, only the files that changed */
        priorities: z.record(z.number().int().min(0).max(7)),
      })
    )
    .mutation(({ input }) =>
      run(() =>
        torrentClient.setFilePriorities(
          input.id,
          Object.fromEntries(
            Object.entries(input.priorities).map(([k, v]) => [Number(k), v])
          )
        )
      )
    ),

  pause: protectedProcedure
    .input(id)
    .mutation(({ input }) => run(() => torrentClient.pause(input.id))),

  resume: protectedProcedure
    .input(id)
    .mutation(({ input }) => run(() => torrentClient.resume(input.id))),

  remove: protectedProcedure
    .input(id.extend({ removeData: z.boolean() }))
    .mutation(({ input }) =>
      run(() => torrentClient.remove(input.id, input.removeData))
    ),

  recheck: protectedProcedure
    .input(id)
    .mutation(({ input }) => run(() => torrentClient.recheck(input.id))),

  move: protectedProcedure
    .input(id.extend({ location: z.string().min(1) }))
    .mutation(({ input }) =>
      run(() => torrentClient.move(input.id, input.location))
    ),

  queue: protectedProcedure
    .input(id.extend({ direction: z.enum(["top", "up", "down", "bottom"]) }))
    .mutation(({ input }) =>
      run(() => torrentClient.queue(input.id, input.direction))
    ),

  setLabel: protectedProcedure
    .input(id.extend({ label: z.string() }))
    .mutation(({ input }) =>
      run(() => torrentClient.setLabel(input.id, input.label))
    ),

  createLabel: protectedProcedure
    .input(z.object({ label: z.string().min(1) }))
    .mutation(({ input }) => run(() => torrentClient.createLabel(input.label))),

  getOptions: protectedProcedure
    .input(id)
    .query(({ input }) => run(() => torrentClient.getOptions(input.id))),

  setOptions: protectedProcedure
    .input(id.extend({ options: torrentOptionsSchema }))
    .mutation(({ input }) =>
      run(() => torrentClient.setOptions(input.id, input.options))
    ),

  addDefaults: protectedProcedure.query(() =>
    run(() => torrentClient.getAddDefaults())
  ),

  preview: protectedProcedure
    .input(z.object({ source: addSourceSchema }))
    .mutation(({ input }) => run(() => torrentClient.preview(input.source))),

  add: protectedProcedure
    .input(z.object({ source: addSourceSchema, options: addOptionsSchema }))
    .mutation(({ input }) =>
      run(() => torrentClient.add(input.source, input.options))
    ),

  setGlobalLimits: protectedProcedure
    .input(
      z.object({
        downloadLimit: limit.optional(),
        uploadLimit: limit.optional(),
        maxConnections: limit.optional(),
      })
    )
    .mutation(({ input }) => run(() => torrentClient.setGlobalLimits(input))),
});
