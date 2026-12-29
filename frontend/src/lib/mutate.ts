"use client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

/** Runs a write, shows the result, and refreshes everything on screen (balances, stock and lists depend on each other). */
export function useAction<TInput = void, TResult = unknown>(run: (input: TInput) => Promise<TResult>, options: { success?: string; onDone?: (result: TResult) => void; quiet?: boolean } = {}) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSuccess: async (result) => {
      if (options.success) toast.success(options.success);
      await client.invalidateQueries();
      options.onDone?.(result);
    },
    onError: (error: Error) => {
      if (!options.quiet) toast.error(error.message);
    },
  });
}
