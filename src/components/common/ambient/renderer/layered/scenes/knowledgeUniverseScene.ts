import { createSeededRng, type LayeredSceneDefinition } from "../layeredSceneTypes";
import {
  buildUniverseModel,
  type UniverseDataInput,
  type UniverseModel,
} from "../../../../../../themes/knowledgeUniverse/universeMapper";

let liveUniverseData: UniverseDataInput = {
  collections: [],
  documents: [],
  studyPlans: [],
  relationships: [],
};

let cachedModel: UniverseModel | null = null;

/** Push real local library/knowledge-graph data into the Knowledge Universe backdrop. */
export function setKnowledgeUniverseData(input: UniverseDataInput): void {
  liveUniverseData = input;
  cachedModel = buildUniverseModel(input);
}

export function getKnowledgeUniverseModel(): UniverseModel {
  if (!cachedModel) {
    cachedModel = buildUniverseModel(liveUniverseData);
  }
  return cachedModel;
}

export const knowledgeUniverseScene: LayeredSceneDefinition = {
  id: "knowledge-universe",
  staticTimeSec: 2.0,
  layers: [
    {
      id: "cosmos-bg",
      draw({ ctx, width, height }) {
        const g = ctx.createRadialGradient(
          width * 0.5,
          height * 0.5,
          12,
          width * 0.5,
          height * 0.5,
          Math.max(width, height) * 0.7
        );
        g.addColorStop(0, "#131936");
        g.addColorStop(0.55, "#090D1C");
        g.addColorStop(1, "#04060E");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, width, height);
      },
    },
    {
      id: "ambient-starfield",
      draw({ ctx, width, height, timeSec, density }) {
        const rng = createSeededRng(777);
        const count = Math.round(60 * density);
        for (let i = 0; i < count; i++) {
          const x = rng() * width;
          const y = rng() * height;
          const tw = 0.25 + 0.35 * Math.sin(timeSec * 0.9 + i);
          ctx.fillStyle = `rgba(210, 224, 255, ${tw.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(x, y, 0.8 + rng(), 0, Math.PI * 2);
          ctx.fill();
        }
      },
    },
    {
      id: "knowledge-constellations",
      draw({ ctx, width, height, timeSec }) {
        const model = getKnowledgeUniverseModel();
        for (const edge of model.edges) {
          ctx.strokeStyle = edge.isConstellation
            ? "rgba(247, 198, 126, 0.36)"
            : "rgba(122, 162, 247, 0.18)";
          ctx.lineWidth = edge.isConstellation ? 1.4 : 0.9;
          ctx.beginPath();
          ctx.moveTo(edge.fromX * width, edge.fromY * height);
          ctx.lineTo(edge.toX * width, edge.toY * height);
          ctx.stroke();
        }
        for (const node of model.nodes) {
          const nx = node.x * width;
          const ny = node.y * height;
          if (node.kind === "galaxy") {
            const neb = ctx.createRadialGradient(nx, ny, 2, nx, ny, node.radius * 4.5);
            neb.addColorStop(0, "rgba(187, 154, 247, 0.24)");
            neb.addColorStop(1, "rgba(9, 13, 28, 0)");
            ctx.fillStyle = neb;
            ctx.beginPath();
            ctx.arc(nx, ny, node.radius * 4.5, 0, Math.PI * 2);
            ctx.fill();
          }
          const pulse = 0.9 + 0.1 * Math.sin(timeSec * 1.1 + nx * 0.01);
          ctx.globalAlpha = node.illumination;
          ctx.fillStyle = node.color;
          ctx.beginPath();
          ctx.arc(nx, ny, node.radius * pulse, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        }
      },
    },
  ],
};
