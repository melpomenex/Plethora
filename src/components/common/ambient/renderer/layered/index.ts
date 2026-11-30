import type { LayeredSceneDefinition } from "./layeredSceneTypes";
import { darkAcademiaScene } from "./scenes/darkAcademiaScene";
import { neuralTerminalScene } from "./scenes/neuralTerminalScene";
import { liquidGlassScene } from "./scenes/liquidGlassScene";
import { zenGardenScene } from "./scenes/zenGardenScene";
import { infiniteArchitectureScene } from "./scenes/infiniteArchitectureScene";
import { eventHorizonScene } from "./scenes/eventHorizonScene";
import { retroFuturismScene } from "./scenes/retroFuturismScene";
import { obsidianScene } from "./scenes/obsidianScene";
import { vaporwaveScene } from "./scenes/vaporwaveScene";
import { abyssScene } from "./scenes/abyssScene";
import { artNouveauScene } from "./scenes/artNouveauScene";
import { fractalConsciousnessScene } from "./scenes/fractalConsciousnessScene";
import { livingForestScene } from "./scenes/livingForestScene";
import { knowledgeUniverseScene } from "./scenes/knowledgeUniverseScene";

export const LAYERED_SCENES: Record<string, LayeredSceneDefinition> = {
  [darkAcademiaScene.id]: darkAcademiaScene,
  [neuralTerminalScene.id]: neuralTerminalScene,
  [liquidGlassScene.id]: liquidGlassScene,
  [zenGardenScene.id]: zenGardenScene,
  [infiniteArchitectureScene.id]: infiniteArchitectureScene,
  [eventHorizonScene.id]: eventHorizonScene,
  [retroFuturismScene.id]: retroFuturismScene,
  [obsidianScene.id]: obsidianScene,
  [vaporwaveScene.id]: vaporwaveScene,
  [abyssScene.id]: abyssScene,
  [artNouveauScene.id]: artNouveauScene,
  [fractalConsciousnessScene.id]: fractalConsciousnessScene,
  [livingForestScene.id]: livingForestScene,
  [knowledgeUniverseScene.id]: knowledgeUniverseScene,
};

export function registerLayeredScene(scene: LayeredSceneDefinition): void {
  LAYERED_SCENES[scene.id] = scene;
}
