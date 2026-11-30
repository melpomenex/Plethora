export interface UniverseDocumentInput {
  id: string;
  title: string;
  collectionId?: string;
  tags?: string[];
  recentActivityScore?: number; // 0..1 optional real activity illumination, never mastery
}

export interface UniverseCollectionInput {
  id: string;
  name: string;
}

export interface UniverseStudyPlanInput {
  id: string;
  title: string;
  completed?: boolean;
  documentIds?: string[];
}

export interface UniverseRelationshipInput {
  fromId: string;
  toId: string;
}

export interface UniverseDataInput {
  collections: UniverseCollectionInput[];
  documents: UniverseDocumentInput[];
  studyPlans: UniverseStudyPlanInput[];
  relationships: UniverseRelationshipInput[];
}

export interface UniverseNode {
  id: string;
  kind: "galaxy" | "star" | "planet" | "cluster";
  label: string;
  x: number; // normalized [0..1]
  y: number; // normalized [0..1]
  radius: number;
  illumination: number; // 0.35..1.0 (non-punitive base >= 0.35)
  color: string;
  targetType?: "document" | "study-plan" | "collection";
  targetId?: string;
}

export interface UniverseEdge {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  isConstellation: boolean;
}

export interface UniverseModel {
  nodes: UniverseNode[];
  edges: UniverseEdge[];
  totalEntities: number;
  clusteredCount: number;
}

export const MAX_FOREGROUND_NODES = 180;

function fnv1a(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function hashUnit(seed: string, salt: number): number {
  return (fnv1a(`${seed}:${salt}`) % 10000) / 10000;
}

const GALAXY_COLORS = ["#7AA2F7", "#BB9AF7", "#7DCFFF", "#F7C67E", "#73DACA"];

/**
 * Deterministically map real local Plethora learning entities into a bounded
 * astronomical UniverseModel with LOD clustering for large libraries.
 */
export function buildUniverseModel(input: UniverseDataInput): UniverseModel {
  const nodes: UniverseNode[] = [];
  const nodePos = new Map<string, { x: number; y: number }>();

  // 1. Collections -> Galaxies / Star Systems
  const collections = input.collections.slice(0, 24);
  collections.forEach((col, idx) => {
    const angle = (idx / Math.max(1, collections.length)) * Math.PI * 2 + hashUnit(col.id, 1) * 0.4;
    const dist = 0.16 + hashUnit(col.id, 2) * 0.24;
    const x = 0.5 + Math.cos(angle) * dist;
    const y = 0.5 + Math.sin(angle) * dist;
    nodePos.set(col.id, { x, y });
    nodes.push({
      id: `galaxy:${col.id}`,
      kind: "galaxy",
      label: col.name,
      x,
      y,
      radius: 10,
      illumination: 0.72,
      color: GALAXY_COLORS[idx % GALAXY_COLORS.length],
      targetType: "collection",
      targetId: col.id,
    });
  });

  // 2. Documents -> Stars / Planets (bounded by MAX_FOREGROUND_NODES)
  const docBudget = Math.max(0, MAX_FOREGROUND_NODES - nodes.length);
  const docs = input.documents.slice(0, docBudget);
  const clusteredCount = Math.max(0, input.documents.length - docs.length);

  for (const doc of docs) {
    const parent = doc.collectionId ? nodePos.get(doc.collectionId) : undefined;
    const baseX = parent ? parent.x : 0.12 + hashUnit(doc.id, 3) * 0.76;
    const baseY = parent ? parent.y : 0.12 + hashUnit(doc.id, 4) * 0.76;
    const spread = parent ? 0.1 : 0.04;
    const a = hashUnit(doc.id, 5) * Math.PI * 2;
    const r = (0.2 + hashUnit(doc.id, 6) * 0.8) * spread;
    const x = Math.min(0.95, Math.max(0.05, baseX + Math.cos(a) * r));
    const y = Math.min(0.95, Math.max(0.05, baseY + Math.sin(a) * r));
    nodePos.set(doc.id, { x, y });

    const activity = Math.max(0, Math.min(1, doc.recentActivityScore ?? 0));
    nodes.push({
      id: `doc:${doc.id}`,
      kind: parent ? "planet" : "star",
      label: doc.title,
      x,
      y,
      radius: 2.4 + activity * 2.2,
      // Non-punitive baseline: inactive items remain clearly visible (>= 0.45)
      illumination: 0.45 + activity * 0.55,
      color: GALAXY_COLORS[fnv1a(doc.id) % GALAXY_COLORS.length],
      targetType: "document",
      targetId: doc.id,
    });
  }

  // 3. Relationships & Completed Study Plans -> Constellation lines
  const edges: UniverseEdge[] = [];
  for (const rel of input.relationships.slice(0, 120)) {
    const a = nodePos.get(rel.fromId);
    const b = nodePos.get(rel.toId);
    if (a && b) {
      edges.push({ fromX: a.x, fromY: a.y, toX: b.x, toY: b.y, isConstellation: false });
    }
  }

  for (const plan of input.studyPlans) {
    if (!plan.completed || !plan.documentIds || plan.documentIds.length < 2) continue;
    for (let i = 0; i < plan.documentIds.length - 1; i++) {
      const a = nodePos.get(plan.documentIds[i]);
      const b = nodePos.get(plan.documentIds[i + 1]);
      if (a && b) {
        edges.push({ fromX: a.x, fromY: a.y, toX: b.x, toY: b.y, isConstellation: true });
      }
    }
  }

  return {
    nodes,
    edges,
    totalEntities: input.collections.length + input.documents.length + input.studyPlans.length,
    clusteredCount,
  };
}

/** Viewport culling helper for interactive/panning universe views. */
export function cullUniverseNodes(
  nodes: UniverseNode[],
  viewport: { minX: number; maxX: number; minY: number; maxY: number }
): UniverseNode[] {
  return nodes.filter(
    (n) =>
      n.x >= viewport.minX &&
      n.x <= viewport.maxX &&
      n.y >= viewport.minY &&
      n.y <= viewport.maxY
  );
}
