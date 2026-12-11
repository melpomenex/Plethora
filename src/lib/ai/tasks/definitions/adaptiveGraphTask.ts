import { graphQuoteMatches } from '../../../study-plans/graph/adaptation';
import { wrapUntrustedBlock, UNTRUSTED_CONTAINMENT_CLAUSE } from '../containment';
import { runTask } from '../runTask';
import type { AITaskDefinition, AITaskRunOptions } from '../types';

export interface AdaptiveGraphInput {
  title: string;
  objective: string;
  candidates: string[];
  excerpts: string[];
  modelOnly: boolean;
}

export interface AdaptiveGraphProposal {
  candidate: number;
  source: number;
  quote: string;
  rationale: string;
}

const schema = { name: 'AdaptiveGraph', json: '{"links":[{"candidate":0,"source":0,"quote":"exact excerpt substring","rationale":"why this topic is required first"}]}' };

export function parseAdaptiveGraph(raw: unknown, input: AdaptiveGraphInput): AdaptiveGraphProposal[] | null {
  if (!raw || typeof raw !== 'object') return null;
  const links = (raw as Record<string, unknown>).links;
  if (!Array.isArray(links) || links.length > 3) return null;
  const seen = new Set<number>();
  const valid: AdaptiveGraphProposal[] = [];
  for (const row of links) {
    if (!row || typeof row !== 'object') continue;
    const { candidate, source, quote, rationale } = row;
    if (!Number.isInteger(candidate) || candidate < 0 || candidate >= input.candidates.length || seen.has(candidate) ||
        !Number.isInteger(source) || typeof quote !== 'string' || quote.length > 260 || typeof rationale !== 'string' ||
        !rationale.trim() || rationale.length > 280 || /[<>]/u.test(rationale)) continue;
    if (input.modelOnly ? source !== -1 || quote !== '' : source < 0 || source >= input.excerpts.length ||
        !graphQuoteMatches(quote, input.excerpts[source])) continue;
    seen.add(candidate);
    valid.push({ candidate, source, quote, rationale: rationale.trim() });
  }
  return valid.length || links.length === 0 ? valid : null;
}

export const adaptiveGraphTask: AITaskDefinition<AdaptiveGraphInput, AdaptiveGraphProposal[]> = {
  id: 'study-adaptive-graph', taskType: 'prompt', requirement: 'prompt', modelClass: 'full', outputKind: 'structured',
  schema, streaming: false, fixedRepairBudget: true, maxOutputTokens: 750, timeoutMs: 60_000,
  systemInstruction: [UNTRUSTED_CONTAINMENT_CLAUSE,
    'Select at most three genuine prerequisite topics the learner must know to do the selected objective. Related topics, later applications, and alternate names are not prerequisites.',
    'Choose only numbered candidates and use zero-based indices. For library authority, copy an exact quote of 16–260 characters from a numbered passage that supports this dependency; a passing mention alone is not enough. For model-only authority use source:-1 and quote:"".',
    'If no candidate is clearly justified return {"links":[]}. Never invent a passage or propose a new topic. Return JSON only.'].join('\n'),
  buildInput: (input) => ({ text: [
    input.modelOnly ? 'Authority: model-only; unverified.' : 'Authority: source-backed; cite the supporting passage.',
    wrapUntrustedBlock('selected topic and objective', JSON.stringify([input.title,input.objective])),
    wrapUntrustedBlock('numbered candidate topics', JSON.stringify(input.candidates.map((title, index) => ({ index, title })))),
    wrapUntrustedBlock('numbered passages', JSON.stringify(input.excerpts.map((excerpt, index) => ({ index, excerpt })))),
    schema.json,
  ].join('\n') }),
  validate: (raw,input) => {
    const links = parseAdaptiveGraph(raw,input);
    return links ? { ok:true,value:links } : { ok:false,errors:['Invalid or unsupported prerequisite links'] };
  },
};

export function runAdaptiveGraph(input: AdaptiveGraphInput, options: AITaskRunOptions) {
  return runTask(adaptiveGraphTask,input,options);
}
