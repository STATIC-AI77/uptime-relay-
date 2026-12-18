"use client";

import { useEffect } from "react";

export default function Error({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    void error;
  }, [error]);

  return (
    <div className="panel mx-auto max-w-lg p-6">
      <p className="label text-danger">Relay error</p>
      <h1 className="mt-2 text-xl font-bold text-white">This screen could not load</h1>
      <p className="mt-2 text-xs text-white/50">
        The relay client could not fetch this view. Check the API/WSS connection and retry.
      </p>
      <button
        type="button"
        onClick={retry}
        className="mt-5 border border-accent bg-accent px-4 py-2 text-[11px] font-bold uppercase tracking-[0.12em] text-black"
      >
        Try again
      </button>
    </div>
  );
}
