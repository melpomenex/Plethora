/**
 * Theme Customizer Dialog — delegates to the full Theme Studio.
 */
import { Theme, ThemeId } from "../../types/theme";
import { ThemeStudio } from "./ThemeStudio";

interface ThemeCustomizerProps {
  baseTheme?: ThemeId;
  onClose: () => void;
  onSave: (theme: Theme) => void;
}

export function ThemeCustomizer({ baseTheme, onClose, onSave }: ThemeCustomizerProps) {
  return <ThemeStudio baseTheme={baseTheme} onClose={onClose} onSave={onSave} />;
}
