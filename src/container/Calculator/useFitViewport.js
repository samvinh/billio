import { useCallback, useEffect, useState } from "react";

// iOS lays its keyboard over fixed boxes. This keeps the dialog to the part of
// the screen still showing, so its buttons stay in reach. Returns the ref.
export const useFitViewport = () => {
  const [node, setNode] = useState(null);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!node || !viewport) return undefined;

    const fit = () => {
      const zoomed = viewport.scale > 1.01; // left alone while pinched in
      const { style } = node;
      style.top = zoomed ? "" : `${viewport.offsetTop}px`;
      style.height = zoomed ? "" : `${viewport.height}px`;
      style.bottom = zoomed ? "" : "auto";
      node.classList.toggle(
        "has-keyboard",
        !zoomed && window.innerHeight - viewport.height > 120
      );
    };
    const resize = () => {
      fit();
      const focused = document.activeElement;
      if (node.contains(focused) && focused.matches("input, textarea")) {
        focused.scrollIntoView?.({ block: "nearest" });
      }
    };
    fit();
    viewport.addEventListener("resize", resize);
    viewport.addEventListener("scroll", fit);
    return () => {
      viewport.removeEventListener("resize", resize);
      viewport.removeEventListener("scroll", fit);
    };
  }, [node]);

  return useCallback((element) => setNode(element), []);
};
