import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ensureCloudAiDisclosure,
  getAcknowledgedProviderClass,
  isCloudAiDisclosed,
  resetCloudAiDisclosure,
  resolveCloudAiProviderClass,
  setCloudAiDisclosurePresenter,
  setNativeRevocationHandler,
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

  it('re-prompts when recipient, featureClass, origin, or data scope changes, and caches identical scope', async () => {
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

    // Same recipient & origin, expanded categories: MUST re-prompt
    await expect(
      ensureCloudAiDisclosure({
        featureClass: 'ai_actions',
        provider: 'openai',
        categories: ['images'],
      })
    ).resolves.toBe(true);
    expect(presenter).toHaveBeenCalledTimes(4);
  });

  it('re-prompts when switching to Plethora-hosted class', async () => {
    const presenter = presenterStub(true);
    setCloudAiDisclosurePresenter(presenter);

    await ensureCloudAiDisclosure({ featureClass: 'tts', provider: 'openai' });
    expect(getAcknowledgedProviderClass()).toBe('byo-key');

    await expect(
      ensureCloudAiDisclosure({ featureClass: 'embeddings', provider: 'plethora' })
    ).resolves.toBe(true);
    expect(presenter).toHaveBeenCalledTimes(2);
    expect(getAcknowledgedProviderClass()).toBe('plethora-hosted');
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

  it('classifies only the Plethora-hosted destination as its own class', () => {
    expect(resolveCloudAiProviderClass('plethora')).toBe('plethora-hosted');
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
});
