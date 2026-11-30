import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "../index.css";
import { builtInThemes } from "../themes/builtin";
import { LAYERED_SCENES } from "../components/common/ambient/renderer/layered";
import { drawLayeredSceneFrame } from "../components/common/ambient/renderer/layered/layeredSceneTypes";
import { StudioPreviewStage } from "../components/settings/studio/StudioPreviewStage";

declare global {
  interface Window {
    setVisualTheme?: (themeId: string) => void;
  }
}

function Themes29Harness() {
  const [themeId, setThemeId] = useState("dark-academia");
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const theme = builtInThemes.find((t) => t.id === themeId) ?? builtInThemes[0];

  useEffect(() => {
    window.setVisualTheme = setThemeId;
  }, []);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    const animId = theme.effects?.backgroundAnimation;
    const scene = animId ? LAYERED_SCENES[animId] : undefined;
    if (scene) {
      drawLayeredSceneFrame(scene, ctx, cv.width, cv.height, 4.0, 1, true, theme.id);
    } else {
      ctx.fillStyle = theme.colors.background;
      ctx.fillRect(0, 0, cv.width, cv.height);
    }
  }, [theme]);

  return (
    <div
      data-testid="themes-29-harness"
      data-theme-id={theme.id}
      className="relative w-screen h-screen overflow-hidden flex items-center justify-center p-6"
      style={{ backgroundColor: theme.colors.background, color: theme.colors.onBackground }}
    >
      <canvas
        ref={canvasRef}
        width={1280}
        height={720}
        className="absolute inset-0 w-full h-full object-cover pointer-events-none"
      />
      <div className="relative z-10 w-full max-w-4xl space-y-4">
        <div
          className="px-4 py-2 rounded-lg border flex items-center justify-between text-sm"
          style={{
            backgroundColor: theme.colors.toolbar,
            borderColor: theme.colors.border,
          }}
        >
          <span className="font-semibold">{theme.name}</span>
          <span style={{ color: theme.colors.textSecondary }}>
            {theme.category ?? "built-in"} · {theme.variant}
          </span>
        </div>
        <StudioPreviewStage theme={theme} surface="dashboard" />
        <StudioPreviewStage theme={theme} surface="epub" />
      </div>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<Themes29Harness />);
