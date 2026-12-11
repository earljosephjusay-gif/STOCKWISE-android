"use client";

import { useEffect, useState } from "react";

type LocalResult<T> = {
  key: string;
  data: T | null;
  error: string | null;
  loading: boolean;
};

/**
 * Load data from the local device database.
 * The caller supplies a key that changes whenever loader inputs change.
 */
export function useLocalData<T>(loader: () => Promise<T>, key: string) {
  const [result, setResult] = useState<LocalResult<T>>({
    key,
    data: null,
    error: null,
    loading: true,
  });

  useEffect(() => {
    let active = true;
    loader().then((data) => {
      if (active) setResult({ key, data, error: null, loading: false });
    }).catch((error: unknown) => {
      if (active) {
        setResult({
          key,
          data: null,
          error: error instanceof Error ? error.message : "Could not load saved data.",
          loading: false,
        });
      }
    });

    return () => { active = false; };
    // The key is the explicit dependency for this loader; callers include every input in it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (result.key !== key) {
    return { data: null, error: null, loading: true };
  }
  return result;
}
