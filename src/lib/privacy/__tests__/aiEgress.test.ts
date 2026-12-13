import { beforeEach, describe, expect, it, vi } from 'vitest';
import { authorizeChat, sendAudio } from '../aiEgress';
import { resetCloudAiDisclosure, setCloudAiDisclosurePresenter } from '../cloudAiDisclosure';

const mockGetDocument = vi.fn();
vi.mock('../../../api/documents', () => ({
  getDocument: (...args: unknown[]) => mockGetDocument(...args),
}));

beforeEach(() => {
  localStorage.clear();
  resetCloudAiDisclosure();
  setCloudAiDisclosurePresenter(null);
  mockGetDocument.mockReset();
  vi.restoreAllMocks();
});

describe('aiEgress no-send enforcement', () => {
  it('blocks authorizeChat for AI-excluded and local-only documents before cloud dispatch', async () => {
    const presenter = vi.fn(async () => true);
    setCloudAiDisclosurePresenter(presenter);

    mockGetDocument.mockResolvedValueOnce({ id: 'doc-1', isAiExcluded: true, isLocalOnly: false });
    await expect(
      authorizeChat({
        provider: 'openai',
        model: 'gpt-4o-mini',
        messages: [{ role: 'user', content: 'hi' }],
        context: { documentId: 'doc-1' },
      })
    ).rejects.toThrow(/Document privacy/);
    expect(presenter).not.toHaveBeenCalled();

    mockGetDocument.mockResolvedValueOnce({ id: 'doc-2', isAiExcluded: false, isLocalOnly: true });
    await expect(
      authorizeChat({
        provider: 'openai',
        model: 'gpt-4o-mini',
        messages: [{ role: 'user', content: 'hi' }],
        context: { documentId: 'doc-2' },
      })
    ).rejects.toThrow(/Document privacy/);
    expect(presenter).not.toHaveBeenCalled();
  });

  it('allows local-only document when using localhost endpoint', async () => {
    const presenter = vi.fn(async () => true);
    setCloudAiDisclosurePresenter(presenter);
    mockGetDocument.mockResolvedValue({ id: 'doc-local', isAiExcluded: false, isLocalOnly: true });

    await expect(
      authorizeChat({
        provider: 'ollama',
        model: 'llama3',
        baseUrl: 'http://127.0.0.1:11434/v1',
        messages: [{ role: 'user', content: 'hi' }],
        context: { documentId: 'doc-local' },
      })
    ).resolves.toBeDefined();
    expect(presenter).not.toHaveBeenCalled();
  });

  it('sendAudio never invokes fetch when disclosure is denied or document is private', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}'));
    setCloudAiDisclosurePresenter(async () => false);

    await expect(
      sendAudio('transcription', 'groq', 'https://api.groq.com/openai/v1/audio/transcriptions', {
        method: 'POST',
        body: new FormData(),
      })
    ).rejects.toThrow(/Cloud audio permission required/);
    expect(fetchSpy).not.toHaveBeenCalled();

    setCloudAiDisclosurePresenter(async () => true);
    mockGetDocument.mockResolvedValueOnce({ id: 'ep-1', isAiExcluded: false, isLocalOnly: true });
    await expect(
      sendAudio(
        'transcription',
        'groq',
        'https://api.groq.com/openai/v1/audio/transcriptions',
        { method: 'POST', body: new FormData() },
        { documentId: 'ep-1' }
      )
    ).rejects.toThrow(/Document privacy/);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('sendAudio enforces redirect:error and credentials:omit on approved transmission', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}'));
    setCloudAiDisclosurePresenter(async () => true);

    await sendAudio('transcription', 'groq', 'https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      body: 'audio-bytes',
    });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy.mock.calls[0][1]).toMatchObject({
      redirect: 'error',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    });
  });
});
