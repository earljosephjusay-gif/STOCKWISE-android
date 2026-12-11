"use client";

import { useEffect, useRef, useState } from "react";

type LocalResult<T> = {
  data: T | null;
  error: string | null;
  loading: boolean;
};

/**
 * Load data from the local device database.
 * The loader is refreshed on each render, but only re-run when its key changes.
 */
export function useLocalData<T>(loader: () => Promise<T>, key: string): LocalResult<T> {
  const loaderRef = useRef(loader);
  const [result, setResult] = useState<LocalResult<T>>({
    data: null,
    error: null,
    loading: true,
  });

  loaderRef.current = loader;

  useEffect(() => {
    let active = true;
    setResult({ data: null, error: null, loading: true });

    loaderRef.current().then((data) => {
      if (active) setResult({ data, error: null, loading: false });
    }).catch((error: unknown) => {
      if (active) {
        setResult({
          data: null,
          error: error instanceof Error ? error.message : "Could not load saved data.",
          loading: false,
        });
      }
    });

    return () => { active = false; };
  }, [key]);

  return result;
}
