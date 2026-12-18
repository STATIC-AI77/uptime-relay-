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
    <div className="panel mx-auto max-w-lg p-7 sm:p-8">
      <p className="label text-danger">Relay error</p>
      <h1 className="mt-2 text-xl font-bold text-forest-deep">This screen could not load</h1>
      <p className="mt-2 text-xs text-ink-soft">
        The relay client could not fetch this view. Check the API/WSS connection and retry.
      </p>
      <button
        type="button"
        onClick={retry}
        className="primary-button mt-6 px-5 py-2.5 text-[11px] tracking-[0.12em]"
      >
        Try again
      </button>
    </div>
  );
}
