import { useEffect, useRef, useState } from "react";

const STARTING = { state: "reading", step: "loading", progress: 0 };

// Reads the picked photo's text on the phone. onText gets it, and answers with
// an error code if it was no use. status is null when no photo is in play, and
// else "reading", "failed" or "done". Neither photo nor text is kept anywhere.
export const usePhotoRead = (photo, onText) => {
  const [status, setStatus] = useState(photo ? STARTING : null);
  const [url, setUrl] = useState(null);
  const controllerRef = useRef();
  const onTextRef = useRef();
  onTextRef.current = onText;

  useEffect(() => {
    if (!photo) return undefined;
    const link = URL.createObjectURL(photo.file);
    setUrl(link);
    return () => URL.revokeObjectURL(link);
  }, [photo]);

  useEffect(() => {
    if (!photo) return undefined;
    const controller = new AbortController();
    const { signal } = controller;
    controllerRef.current = controller;
    // Whatever arrives after a cancel or a newer photo is dropped
    const show = (next) => {
      if (!signal.aborted) setStatus(next);
    };
    const fail = (error) => show({ state: "failed", error });

    const read = async () => {
      let readPhoto;
      try {
        ({ readPhoto } = await import("../../utils/readPhoto"));
      } catch {
        fail("load-failed");
        return;
      }
      if (signal.aborted) return;
      try {
        const text = await readPhoto(photo.file, {
          signal,
          onProgress: ({ step, progress }) =>
            show({ state: "reading", step, progress }),
        });
        if (signal.aborted) return;
        const error = onTextRef.current(text);
        if (error) fail(error);
        else show({ state: "done" });
      } catch (error) {
        fail(error?.code);
      }
    };

    show(STARTING);
    read();
    return () => controller.abort();
  }, [photo]);

  return {
    status,
    url,
    stop: () => controllerRef.current?.abort(),
    forget: () => setStatus(null),
  };
};
