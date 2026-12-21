import { useEffect, useMemo, useState } from "react";
import { detectDocumentVisualTheme } from "../../lib/visuals/designTokens";
import { compileInteractiveFallbackSvg } from "../../lib/visuals/interactive/compiler";
import { sanitizeSvg } from "../../lib/visuals/svg/sanitizer";
import type { InteractiveVisualSpec } from "../../lib/visuals/types";

interface InteractiveVisualWidgetProps {
  spec: InteractiveVisualSpec;
  onSvgChange?: (sanitizedSvg: string) => void;
}

export function InteractiveVisualWidget({
  spec,
  onSvgChange,
}: InteractiveVisualWidgetProps) {
  const initialParams = useMemo(() => {
    const record: Record<string, number> = {};
    for (const param of spec.parameters ?? []) {
      record[param.name] = param.defaultValue;
    }
    return record;
  }, [spec.parameters]);

  const [params, setParams] = useState<Record<string, number>>(initialParams);
  const [stepIndex, setStepIndex] = useState(0);

  const compiled = useMemo(() => {
    const theme = detectDocumentVisualTheme();
    const raw = compileInteractiveFallbackSvg(spec, params, stepIndex, theme);
    const sanitized = sanitizeSvg(raw.svg);
    return sanitized;
  }, [spec, params, stepIndex]);
  useEffect(()=>{ onSvgChange?.(compiled.sanitizedSvg); },[compiled.sanitizedSvg,onSvgChange]);

  const steps = spec.steps ?? [];
  const activeStep = steps[stepIndex];

  return (
    <div>
      <div
        className="uv-svg-frame"
        role="img"
        aria-label={spec.title}
        dangerouslySetInnerHTML={{ __html: compiled.sanitizedSvg }}
      />

      {(spec.parameters?.length ?? 0) > 0 && (
        <div className="uv-interactive-controls">
          {spec.parameters!.map((param) => {
            const val = params[param.name] ?? param.defaultValue;
            return (
              <label key={param.name} className="uv-slider-row">
                <span className="uv-slider-label">
                  <span>{param.label}</span>
                  <span>
                    {val}
                    {param.unit ? ` ${param.unit}` : ""}
                  </span>
                </span>
                <input
                  type="range"
                  min={param.min}
                  max={param.max}
                  step={param.step}
                  value={val}
                  onChange={(e) =>
                    setParams((prev) => ({
                      ...prev,
                      [param.name]: Number(e.target.value),
                    }))
                  }
                />
              </label>
            );
          })}
        </div>
      )}

      {spec.kind === "step-walkthrough" && steps.length > 0 && (
        <div className="uv-interactive-controls">
          <div className="flex items-center justify-between gap-2 col-span-full">
            <button
              type="button"
              className="uv-btn"
              disabled={stepIndex <= 0}
              onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
            >
              Previous step
            </button>
            <span className="text-xs font-medium">
              Step {stepIndex + 1} of {steps.length}: {activeStep?.title}
            </span>
            <button
              type="button"
              className="uv-btn"
              disabled={stepIndex >= steps.length - 1}
              onClick={() => setStepIndex((i) => Math.min(steps.length - 1, i + 1))}
            >
              Next step
            </button>
          </div>
          {activeStep?.description && (
            <p className="text-xs text-muted-foreground col-span-full m-0">
              {activeStep.description}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
