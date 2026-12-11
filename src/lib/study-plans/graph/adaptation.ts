import type { PlanPrerequisite, StudyPlanDetail, StudyPlanVersionNode } from '../../../types/learningPaths';
import { continuityKey } from '../lessonContinuity';

export const MAX_GRAPH_CANDIDATES = 16;
export const MAX_LOCAL_GRAPH_LINKS = 48;

export interface AdaptiveGraphLink {
  prerequisiteNodeId: string;
  dependentNodeId: string;
  rationale: string;
  sourceId: string | null;
  quote: string;
}

const storageKey = (detail: StudyPlanDetail) => 'plethora.adaptive-graph.v1:' + continuityKey(detail);
const compact = (s: string) => s.replace(/\s+/gu, ' ').trim();

export function graphQuoteMatches(quote: string, excerpt: string) {
  const exact = compact(quote);
  return exact.length >= 16 && exact.length <= 260 && compact(excerpt).includes(exact);
}

function fingerprint(detail: StudyPlanDetail, node: StudyPlanVersionNode) {
  return JSON.stringify([node.nodeId, node.title, node.learningObjectives, node.conceptId,
    detail.version.knowledgeAuthority, node.sourceRefIds.map(id => {
      const source = detail.sourceRefs[id];
      return [id, source?.status, source?.ref.revision, source?.ref.excerptSha256];
    })]);
}

// Return authored edges unchanged. Local overlays can never replace or delete them.
export function canKeepAdaptiveLink(detail: StudyPlanDetail, link: AdaptiveGraphLink, kept: AdaptiveGraphLink[]) {
  if (kept.length >= MAX_LOCAL_GRAPH_LINKS || !link.rationale.trim() || link.rationale.length > 280 ||
      link.dependentNodeId === link.prerequisiteNodeId) return false;
  const nodes = new Set(detail.version.nodes.filter(node => node.included).map(node => node.nodeId));
  if (!nodes.has(link.dependentNodeId) || !nodes.has(link.prerequisiteNodeId)) return false;
  if (detail.version.knowledgeAuthority.kind === 'library') {
    const target = detail.version.nodes.find(node => node.nodeId === link.dependentNodeId)!;
    const source = link.sourceId && target.sourceRefIds.includes(link.sourceId) && detail.sourceRefs[link.sourceId];
    if (!source || source.status !== 'current' || !graphQuoteMatches(link.quote, source.ref.excerpt)) return false;
  } else if (detail.version.knowledgeAuthority.kind !== 'model-only' || link.sourceId !== null || link.quote !== '') {
    return false;
  }
  const outgoing = new Map<string, string[]>();
  for (const edge of [...detail.version.prerequisites, ...kept]) {
    if (!nodes.has(edge.prerequisiteNodeId) || !nodes.has(edge.dependentNodeId)) continue;
    if (edge.prerequisiteNodeId === link.prerequisiteNodeId && edge.dependentNodeId === link.dependentNodeId) return false;
    // Unsupported legacy edges are still checked for potential cycles. They might be confirmed later.
    const targets = outgoing.get(edge.prerequisiteNodeId) ?? [];
    targets.push(edge.dependentNodeId);
    outgoing.set(edge.prerequisiteNodeId, targets);
  }
  const seen = new Set<string>();
  const queue = [link.dependentNodeId];
  while (queue.length > 0) {
    const node = queue.pop()!;
    if (node === link.prerequisiteNodeId) return false;
    if (seen.has(node)) continue;
    seen.add(node);
    for (const next of outgoing.get(node) ?? []) queue.push(next);
  }
  return true;
}

export function loadAdaptiveLinks(detail: StudyPlanDetail): AdaptiveGraphLink[] {
  const result: AdaptiveGraphLink[] = [];
  try {
    const data: unknown = JSON.parse(localStorage.getItem(storageKey(detail)) ?? 'null');
    if (!Array.isArray(data)) return result;
    const nodes = new Map(detail.version.nodes.filter(node => node.included).map(node => [node.nodeId, node]));
    for (const row of data.slice(0, MAX_LOCAL_GRAPH_LINKS)) {
      if (!row || typeof row !== 'object') continue;
      const { prerequisiteNodeId, dependentNodeId, rationale, sourceId, quote } = row;
      if (typeof prerequisiteNodeId !== 'string' || typeof dependentNodeId !== 'string' ||
          typeof rationale !== 'string' || (sourceId !== null && typeof sourceId !== 'string') ||
          typeof quote !== 'string' || quote.length > 260) continue;
      const from = nodes.get(prerequisiteNodeId), to = nodes.get(dependentNodeId);
      if (!from || !to || row.from !== fingerprint(detail, from) || row.to !== fingerprint(detail, to)) continue;
      const link = { prerequisiteNodeId, dependentNodeId, rationale, sourceId, quote };
      if (canKeepAdaptiveLink(detail, link, result)) result.push(link);
    }
  } catch { /* Storage is optional; keep the authored graph. */ }
  return result;
}

export function changeAdaptiveLink(detail: StudyPlanDetail, link: AdaptiveGraphLink, keep: boolean) {
  const saved = loadAdaptiveLinks(detail);
  if (keep && !canKeepAdaptiveLink(detail, link, saved)) return false;
  const nodes = new Map(detail.version.nodes.map(node => [node.nodeId, node]));
  const next = keep ? [...saved, link] : saved.filter(row => row.prerequisiteNodeId !== link.prerequisiteNodeId ||
    row.dependentNodeId !== link.dependentNodeId);
  try {
    localStorage.setItem(storageKey(detail), JSON.stringify(next.map(row => ({
      ...row, from: fingerprint(detail, nodes.get(row.prerequisiteNodeId)!),
      to: fingerprint(detail, nodes.get(row.dependentNodeId)!),
    }))));
    return true;
  } catch { return false; }
}

export function adaptivePrerequisites(detail: StudyPlanDetail, links = loadAdaptiveLinks(detail)): PlanPrerequisite[] {
  return [...detail.version.prerequisites, ...links.map<PlanPrerequisite>(row => ({
    prerequisiteNodeId: row.prerequisiteNodeId, dependentNodeId: row.dependentNodeId,
    rationale: row.rationale, support: 'inferred', sourceRefIds: row.sourceId ? [row.sourceId] : [],
  }))];
}

export function discoveryCandidates(detail: StudyPlanDetail, target: StudyPlanVersionNode,
  allowedDocuments: ReadonlySet<string>, kept: AdaptiveGraphLink[]) {
  const modelOnly = detail.version.knowledgeAuthority.kind === 'model-only';
  const existing = new Set([...detail.version.prerequisites, ...kept]
    .filter(edge => edge.dependentNodeId === target.nodeId).map(edge => edge.prerequisiteNodeId));
  return detail.version.nodes.filter(node => node.included && node.nodeId !== target.nodeId && !existing.has(node.nodeId) &&
    (modelOnly || (node.sourceRefIds.length > 0 && node.sourceRefIds.every(id => {
      const source = detail.sourceRefs[id];
      return source?.status === 'current' && allowedDocuments.has(source.ref.documentId);
    }))))
    .sort((a,b) => Number(a.position > target.position) - Number(b.position > target.position) ||
      Math.abs(a.position - target.position) - Math.abs(b.position - target.position) ||
      a.position - b.position)
    .slice(0, MAX_GRAPH_CANDIDATES);
}
