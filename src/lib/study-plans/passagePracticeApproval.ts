import { sha256 } from './generation/requestHash';
import type { StudyPreflightResult } from './generation/preflight';

import { PASSAGE_REASONING_LIMIT } from '../ai/tasks/definitions/passageReasoningTask';

const REASONING_STORAGE_KEY = 'plethora:passage-reasoning-approval:v1';
const STORAGE_KEY = 'plethora:passage-practice-approval:v1';
export const PASSAGE_PRACTICE_EXCERPT_LIMIT = 4000;
const validHash = /^[0-9a-f]{64}$/;
const disabled = new Set<string>();

/** Stable fingerprint of the approved route and request envelope, never its contents. */
export function passagePracticeApprovalFingerprint({preflight, route}: StudyPreflightResult, reasoning = false): string | null {
  const {model, generationDestination} = preflight;
  if (!model?.configId || !model.id || !model.endpointHash ||
      typeof generationDestination !== 'object' || !generationDestination ||
      preflight.embeddingDestination || (!reasoning && preflight.sendsAnswersOffDevice)) return null;
  const policy = route.provider.getRequestPolicy?.();
  return sha256(JSON.stringify([
    reasoning ? ['selected-passage-reasoning-v1', PASSAGE_REASONING_LIMIT] : 'selected-passage-practice-v1',
    preflight.providerId, model.configId, model.provider, model.id, model.endpointHash,
    generationDestination.providerClass, generationDestination.locality,
    generationDestination.requiresDisclosure, generationDestination.requiresCostConsent,
    preflight.sendsSourceOffDevice, preflight.billable,
    preflight.maximumModelCalls, preflight.sourceExcerptCount, PASSAGE_PRACTICE_EXCERPT_LIMIT,
    route.task.id, route.task.maxOutputTokens, preflight.modelClass, preflight.reasoningFallback,
    model.reasoningMetadata, policy?.configuredContextTokens, policy?.maxOutputTokens,
  ]));
}

function read(key = STORAGE_KEY): string | null {
  if (disabled.has(key)) return null;
  try {
    const receipt = globalThis.localStorage.getItem(key);
    return receipt && validHash.test(receipt) ? receipt : null;
  } catch {
    return null;
  }
}

export const hasSavedPassagePracticeApproval = (): boolean => read() !== null;

export function matchesPassagePracticeApproval(fingerprint: string): boolean {
  return read() === fingerprint;
}

function save(fingerprint: string, key: string): void {
  if (!validHash.test(fingerprint)) return;
  try {
    globalThis.localStorage.setItem(key, fingerprint);
    disabled.delete(key);
  } catch {
    // This explicit request can continue, but do not enable any repeat use.
  }
}

function forget(key: string): boolean {
  // Fail closed for the current runtime, even if the storage backend rejects deletion.
  disabled.add(key);
  try {
    globalThis.localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

export const savePassagePracticeApproval = (fingerprint: string): void => save(fingerprint, STORAGE_KEY);
export const forgetPassagePracticeApproval = (): boolean => forget(STORAGE_KEY);

export const hasSavedPassageReasoningApproval = (): boolean => read(REASONING_STORAGE_KEY) !== null;
export const matchesPassageReasoningApproval = (fingerprint: string): boolean => read(REASONING_STORAGE_KEY) === fingerprint;
export const savePassageReasoningApproval = (fingerprint: string): void => save(fingerprint, REASONING_STORAGE_KEY);
export const forgetPassageReasoningApproval = (): boolean => forget(REASONING_STORAGE_KEY);
