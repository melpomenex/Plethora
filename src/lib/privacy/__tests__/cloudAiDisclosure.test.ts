import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ensureCloudAiDisclosure,
  getAcknowledgedProviderClass,
  isCloudAiDisclosed,
  resetCloudAiDisclosure,
  resolveCloudAiProviderClass,
  setCloudAiDisclosurePresenter,
  setNativeRevocationHandler,
  type CloudAiDisclosureInfo,
} from '../cloudAiDisclosure';

function presenterStub(accept: boolean) {
  return vi.fn(async () => accept);
}

beforeEach(() => {
  localStorage.clear();
  resetCloudAiDisclosure();
  setCloudAiDisclosurePresenter(null);
});

describe('cloud-AI first-use disclosure gate (v2 recipient-aware)', () => {
  it('local providers never trigger the disclosure', async () => {
    const presenter = presenterStub(true);
    setCloudAiDisclosurePresenter(presenter);
    await expect(
      ensureCloudAiDisclosure({ featureClass: 'tts', provider: 'system', isLocal: true })
    ).resolves.toBe(true);
    expect(presenter).not.toHaveBeenCalled();
    expect(getAcknowledgedProviderClass()).toBeNull();
  });

  it('remembers a single AI agreement across generation and review, and keeps other destinations separate', async () => {
    const presenter = presenterStub(true);
    setCloudAiDisclosurePresenter(presenter);

    // First grant: openai ai_actions
    await expect(
      ensureCloudAiDisclosure({ featureClass: 'ai_actions', provider: 'openai' })
    ).resolves.toBe(true);
    expect(presenter).toHaveBeenCalledTimes(1);
    expect(getAcknowledgedProviderClass()).toBe('byo-key');

    // Equivalent request to same recipient & scope: does NOT re-prompt
    await expect(
      ensureCloudAiDisclosure({ featureClass: 'ai_actions', provider: 'openai' })
    ).resolves.toBe(true);
    expect(presenter).toHaveBeenCalledTimes(1);

    // Different recipient (cohere): MUST re-prompt
    await expect(
      ensureCloudAiDisclosure({ featureClass: 'embeddings', provider: 'cohere' })
    ).resolves.toBe(true);
    expect(presenter).toHaveBeenCalledTimes(2);

    // Same recipient (openai) but gateway/origin changed: MUST re-prompt
    await expect(
      ensureCloudAiDisclosure({
        featureClass: 'ai_actions',
        provider: 'openai',
        baseUrl: 'https://gateway.example.com/v1',
      })
    ).resolves.toBe(true);
    expect(presenter).toHaveBeenCalledTimes(3);

    // The upfront AI agreement already disclosed images and diagram review.
    await expect(
      ensureCloudAiDisclosure({
        featureClass: 'ai_actions',
        provider: 'openai',
        categories: ['images'], purpose: 'Scientific diagram review', model: 'different-model',
      })
    ).resolves.toBe(true);
    expect(presenter).toHaveBeenCalledTimes(3);
  });

  it('re-prompts when changing the external destination', async () => {
    const presenter = presenterStub(true);
    setCloudAiDisclosurePresenter(presenter);

    await ensureCloudAiDisclosure({ featureClass: 'tts', provider: 'openai' });
    expect(getAcknowledgedProviderClass()).toBe('byo-key');

    await expect(
      ensureCloudAiDisclosure({ featureClass: 'embeddings', provider: 'cohere' })
    ).resolves.toBe(true);
    expect(presenter).toHaveBeenCalledTimes(2);
    expect(getAcknowledgedProviderClass()).toBe('byo-key');
  });

  it('a denial does not persist; no presenter proceeds without persisting', async () => {
    const deny = presenterStub(false);
    setCloudAiDisclosurePresenter(deny);

    await expect(
      ensureCloudAiDisclosure({ featureClass: 'ai_actions', provider: 'openai' })
    ).resolves.toBe(false);
    expect(isCloudAiDisclosed({ featureClass: 'ai_actions', provider: 'openai' })).toBe(false);

    // Without a presenter, fail closed.
    setCloudAiDisclosurePresenter(null);
    await expect(
      ensureCloudAiDisclosure({ featureClass: 'ai_actions', provider: 'openai' })
    ).resolves.toBe(false);
  });

  it('degrades to asking every session when persistence fails', async () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('QuotaExceededError');
    });
    const presenter = presenterStub(true);
    setCloudAiDisclosurePresenter(presenter);

    try {
      await expect(
        ensureCloudAiDisclosure({ featureClass: 'ai_actions', provider: 'openai' })
      ).resolves.toBe(true);
      await expect(
        ensureCloudAiDisclosure({ featureClass: 'ai_actions', provider: 'openai' })
      ).resolves.toBe(true);
      expect(presenter).toHaveBeenCalledTimes(2);
    } finally {
      spy.mockRestore();
    }
  });

  it('corrupt or legacy v1 persisted records are ignored', () => {
    localStorage.setItem('plethora.privacy.cloudAiDisclosure.v1', '["byo-key"]');
    localStorage.setItem('plethora.privacy.cloudAiDisclosure.v2', '{not-json');
    expect(isCloudAiDisclosed({ featureClass: 'ai_actions', provider: 'openai' })).toBe(false);
    expect(getAcknowledgedProviderClass()).toBeNull();
  });

  it('classifies user-selected providers consistently', () => {
    expect(resolveCloudAiProviderClass('openai')).toBe('byo-key');
    expect(resolveCloudAiProviderClass('ollama')).toBe('byo-key');
  });

  it('blocks cloud disclosure in strictLocalOnly mode and revokes on reset', async () => {
    const revokeNative = vi.fn();
    setNativeRevocationHandler(revokeNative);

    let strictLocalOnly = false;
    const presenter = presenterStub(true);
    setCloudAiDisclosurePresenter(presenter, () => ({ profile: 'local', strictLocalOnly }));

    await expect(
      ensureCloudAiDisclosure({ featureClass: 'ai_actions', provider: 'openai' })
    ).resolves.toBe(true);

    strictLocalOnly = true;
    expect(isCloudAiDisclosed({ featureClass: 'ai_actions', provider: 'openai' })).toBe(false);
    await expect(
      ensureCloudAiDisclosure({ featureClass: 'ai_actions', provider: 'openai' })
    ).resolves.toBe(false);

    strictLocalOnly = false;
    resetCloudAiDisclosure();
    expect(revokeNative).toHaveBeenCalledTimes(1);
    expect(isCloudAiDisclosed({ featureClass: 'ai_actions', provider: 'openai' })).toBe(false);
  });

  it('deduplicates concurrent first-use requests and invalidates on revocation mid-dialog', async () => {
    let resolveDialog!: (v: boolean) => void;
    const presenter = vi.fn(
      () => new Promise<boolean>((resolve) => { resolveDialog = resolve; })
    );
    setCloudAiDisclosurePresenter(presenter, () => ({ profile: 'local', strictLocalOnly: false }));

    const p1 = ensureCloudAiDisclosure({ featureClass: 'ai_actions', provider: 'openai' });
    const p2 = ensureCloudAiDisclosure({ featureClass: 'ai_actions', provider: 'openai' });
    await Promise.resolve();
    expect(presenter).toHaveBeenCalledTimes(1);

    resetCloudAiDisclosure();
    resolveDialog(true);
    await expect(p1).resolves.toBe(false);
    await expect(p2).resolves.toBe(false);
  });
  it('cancels a waiting request without cancelling another waiter for the same agreement', async () => {
    let approve!: (choice: boolean) => void;
    const presenter = vi.fn((_info: CloudAiDisclosureInfo, _signal?: AbortSignal) => new Promise<boolean>(resolve => { approve = resolve; }));
    setCloudAiDisclosurePresenter(presenter);
    const abort = new AbortController();
    const opts = { featureClass: 'ai_actions', provider: 'openrouter' } as const;
    const one = ensureCloudAiDisclosure({ ...opts, signal: abort.signal });
    const two = ensureCloudAiDisclosure({ ...opts, model: 'openrouter/free', purpose: 'review' });
    await Promise.resolve();
    abort.abort();
    await expect(one).resolves.toBe(false);
    expect(presenter.mock.calls[0][1]?.aborted).toBe(false);
    approve(true);
    await expect(two).resolves.toBe(true);
    expect(presenter).toHaveBeenCalledTimes(1);
    expect(isCloudAiDisclosed(opts)).toBe(true);
  });

  it('closes abandoned prompts without persisting permission or blocking the next request', async () => {
    const presenter = vi.fn((_info: CloudAiDisclosureInfo, _signal?: AbortSignal) => new Promise<boolean>(() => {}));
    setCloudAiDisclosurePresenter(presenter);
    const abort = new AbortController();
    const opts = { featureClass: 'ai_actions', provider: 'openrouter' } as const;
    const pending = ensureCloudAiDisclosure({ ...opts, signal: abort.signal });
    await Promise.resolve();
    abort.abort();
    await expect(pending).resolves.toBe(false);
    expect(presenter.mock.calls[0][1]?.aborted).toBe(true);
    expect(isCloudAiDisclosed(opts)).toBe(false);
    const next = presenterStub(true);
    setCloudAiDisclosurePresenter(next);
    await expect(ensureCloudAiDisclosure(opts)).resolves.toBe(true);
    expect(next).toHaveBeenCalledTimes(1);
  });

});
