import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  live: vi.fn(),
  preflight: vi.fn(),
}));
vi.mock('../documentPrivacy', () => ({ getDocumentPrivacy: mocks.live }));
vi.mock('./generation/preflight', () => ({ performStudyAiPreflight: mocks.preflight }));
vi.mock('./lessonHelp', () => ({ prepareLessonHelp: vi.fn() }));

import { prepareReaderVisual } from './visualLessonSource';
import {
  forgetPassageReasoningApproval, passagePracticeApprovalFingerprint, savePassagePracticeApproval,
} from './passagePracticeApproval';

describe('reader reasoning authorization', () => {
  let endpointHash = 'pinned-a';
  const prepare = prepareReaderVisual('example-document', 'Source passage.').prepareReasoning!;

  beforeEach(() => {
    localStorage.clear();
    endpointHash = 'pinned-a';
    mocks.live.mockReset();
    mocks.live.mockResolvedValue({ isAiExcluded: false, isLocalOnly: false, privacyVersion: 1 });
    mocks.preflight.mockReset();
    mocks.preflight.mockImplementation(async params => {
      if (params.documents[0].isAiExcluded || params.documents[0].isLocalOnly) throw new Error('Live privacy restricted');
      return {
        route: params.routeOverride ?? { task: params.primaryTask, provider: { id: 'cloud' } },
        preflight: {
          providerId: 'cloud',
          model: { configId: 'same-config', id: 'model', provider: 'Test', endpointHash },
          generationDestination: { providerClass: 'cloud', locality: 'remote', requiresDisclosure: true, requiresCostConsent: true },
          billable: true, sourceExcerptCount: 1, sendsSourceOffDevice: true, sendsAnswersOffDevice: false,
          maximumModelCalls: 2, featureAllowed: !!(params.cloudDisclosureAccepted && params.costConsentAccepted),
        },
      };
    });
  });

  const approval = (disclosed: Awaited<ReturnType<typeof prepare>>, remember = false) => ({
    disclosed, transfer: true, cost: true, remember, signal: new AbortController().signal,
  });

  it('does not use an excerpt-only receipt and rejects a newly changed endpoint before sending', async () => {
    const disclosed = await prepare();
    savePassagePracticeApproval(passagePracticeApprovalFingerprint({ ...disclosed, preflight: { ...disclosed.preflight, sendsAnswersOffDevice: false } })!);
    expect((await prepare()).preflight.featureAllowed).toBe(false);
    endpointHash = 'pinned-b';
    expect((await prepare(approval(disclosed))).preflight.featureAllowed).toBe(false);
    expect(mocks.preflight.mock.calls.every(([params]) => params.inspectOnly === true)).toBe(true);
  });

  it('pins the authorized route and continues to check live restrictions with a remembered approval', async () => {
    const disclosed = await prepare();
    expect((await prepare(approval(disclosed, true))).preflight.featureAllowed).toBe(true);
    const authorized = mocks.preflight.mock.lastCall?.[0];
    expect(authorized.routeOverride.provider.id).toBe('cloud');
    expect(authorized.cloudDisclosureAccepted && authorized.costConsentAccepted).toBe(true);
    expect((await prepare()).preflight.featureAllowed).toBe(true);
    mocks.live.mockResolvedValueOnce({ isAiExcluded: true, privacyVersion: 2 });
    await expect(prepare()).rejects.toThrow('Live privacy restricted');
    expect(forgetPassageReasoningApproval()).toBe(true);
    expect((await prepare()).preflight.featureAllowed).toBe(false);
  });
});
