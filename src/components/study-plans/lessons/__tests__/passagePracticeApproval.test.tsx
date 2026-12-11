import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { chatWithLLM } from '../../../../api/llm';
import { useLLMProvidersStore, type LLMProviderConfig } from '../../../../stores/llmProvidersStore';
import { useSettingsStore } from '../../../../stores/settingsStore';
import { getDocumentPrivacy } from '../../../../lib/documentPrivacy';
import { prepareReaderVisual } from '../../../../lib/study-plans/visualLessonSource';
import { forgetPassagePracticeApproval, hasSavedPassagePracticeApproval } from '../../../../lib/study-plans/passagePracticeApproval';
import { SourceVisualLesson } from '../SourceVisualLesson';

vi.mock('../../../../api/llm', async original => ({
  ...await original<typeof import('../../../../api/llm')>(),
  chatWithLLM: vi.fn(),
}));
vi.mock('../../../../lib/documentPrivacy', () => ({ getDocumentPrivacy: vi.fn() }));

const config: LLMProviderConfig = {
  id: 'language-fixture',
  name: 'Fixture provider',
  provider: 'openrouter',
  model: 'vendor/fixture',
  apiKey: 'fake-private-test-key',
  baseUrl: 'https://inference.example/v1',
  enabled: true,
  temperature: 0.2,
  maxTokens: 2400,
};
const title = 'Private fixture title';
const passage = 'A majority includes more than half of the votes.';
const flags = { isAiExcluded: false, isLocalOnly: false, privacyVersion: 1 };
const providers = useLLMProvidersStore.getState().providers;
const settings = useSettingsStore.getState().settings;
const offlineAnswer = {
  title: 'Counting votes',
  sourceIndex: 0,
  quote: passage,
  question: {prompt: 'Are two of five votes a majority?', options: ['Yes', 'No', 'Always in a tie'], correct: 1,
    feedback: 'Two is below half of five.', choiceFeedback: ['Compare two to half of five.', 'Correct.', 'Check the count instead of the type of vote.']},
  transfer: {prompt: 'What about four of seven votes?', options: ['Yes', 'No', 'Only in a tie'], correct: 0, feedback: 'Four is more than half of seven.'},
  hints: [{text: 'Start by doubling the number of votes cast in favor.'}],
};

beforeEach(() => {
  forgetPassagePracticeApproval();
  useLLMProvidersStore.setState({ providers: [config] });
  useSettingsStore.setState({ settings: {...settings, ai: {...settings.ai, strictLocalOnly: false} }});
  vi.mocked(getDocumentPrivacy).mockResolvedValue(flags);
  vi.mocked(chatWithLLM).mockResolvedValue({ content: JSON.stringify(offlineAnswer) });
});

afterEach(() => {
  forgetPassagePracticeApproval();
  useLLMProvidersStore.setState({ providers });
  useSettingsStore.setState({ settings });
  vi.resetAllMocks();
});

function open(documentId = 'fixture-one') {
  return render(<SourceVisualLesson topic={title} passagePractice prepare={prepareReaderVisual(documentId, passage)} onBack={() => {}} />);
}

async function generate() {
  fireEvent.click(screen.getByRole('button', { name: 'Generate practice' }));
}

async function readDisclosure() {
  const submit = await screen.findByRole('button', {name: 'Continue with this model'});
  expect(submit).toBeDisabled();
  return submit;
}

async function confirm(remember = true) {
  const submit = await readDisclosure();
  const disclosure = screen.getByRole('region', {name: /generation details/i});
  for (const checkbox of within(disclosure).getAllByRole('checkbox')) fireEvent.click(checkbox);
  if (!remember) fireEvent.click(screen.getByRole('checkbox', {name: /remember this approval/i}));
  expect(submit).toBeEnabled();
  fireEvent.click(submit);
  await screen.findByRole('heading', {name: offlineAnswer.question.prompt});
}

describe('remembering passage practice approval', () => {
  it('does not send or save on open or cancel; explicit confirmation allows a second selected passage without prompting', async () => {
    const first = open();
    expect(chatWithLLM).not.toHaveBeenCalled();
    await generate();
    await readDisclosure();
    expect(screen.getByText(/The document title and selected passage/)).toBeVisible();
    fireEvent.click(screen.getByRole('button', {name: 'Cancel'}));
    expect(hasSavedPassagePracticeApproval()).toBe(false);
    expect(chatWithLLM).not.toHaveBeenCalled();
    await generate();
    await confirm();
    expect(chatWithLLM).toHaveBeenCalledTimes(1);
    expect(hasSavedPassagePracticeApproval()).toBe(true);
    const receipt = localStorage.getItem('plethora:passage-practice-approval:v1');
    expect(receipt).toMatch(/^[0-9a-f]{64}$/);
    for (const privateValue of [title, passage, config.baseUrl!, config.apiKey]) expect(receipt).not.toContain(privateValue);

    first.unmount();
    open('fixture-two');
    expect(chatWithLLM).toHaveBeenCalledTimes(1); // Opening is not authorization for a new call.
    await generate();
    await screen.findByRole('heading', {name: offlineAnswer.question.prompt});
    expect(chatWithLLM).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('button', {name: 'Continue with this model'})).not.toBeInTheDocument();
    expect(getDocumentPrivacy).toHaveBeenCalledWith('fixture-two');
  });

  it('can be one-time or revoked even after reopening', async () => {
    const first = open();
    await generate();
    await confirm(false);
    expect(hasSavedPassagePracticeApproval()).toBe(false);
    first.unmount();

    const second = open();
    await generate();
    await confirm();
    second.unmount();
    open();
    fireEvent.click(screen.getByRole('button', {name: 'Forget saved model approval'}));
    expect(hasSavedPassagePracticeApproval()).toBe(false);
    await generate();
    await readDisclosure();
    expect(chatWithLLM).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['model', { model: 'vendor/changed' }],
    ['configuration', { id: 'new-config' }],
    ['endpoint path', { baseUrl: 'https://inference.example/other' }],
    ['configured output budget', { maxTokens: 1200 }],
  ])('prompts again after a change to the %s', async (_name, patch) => {
    const first = open();
    await generate();
    await confirm();
    first.unmount();
    useLLMProvidersStore.setState({ providers: [{ ...config, ...patch }] });
    open();
    await generate();
    await readDisclosure();
    expect(chatWithLLM).toHaveBeenCalledTimes(1);
  });

  it.each(['excluded', 'local-only', 'strict local mode'] as const)('checks current %s privacy despite the saved approval', async restriction => {
    const first = open();
    await generate();
    await confirm();
    first.unmount();
    if (restriction === 'excluded') vi.mocked(getDocumentPrivacy).mockResolvedValue({...flags, isAiExcluded: true, privacyVersion: 2});
    if (restriction === 'local-only') vi.mocked(getDocumentPrivacy).mockResolvedValue({...flags, isLocalOnly: true, privacyVersion: 2});
    if (restriction === 'strict local mode') useSettingsStore.setState({ settings: {...settings, ai: {...settings.ai, strictLocalOnly: true} }});
    open();
    await generate();
    await screen.findByRole('alert');
    expect(chatWithLLM).toHaveBeenCalledTimes(1);
  });

  it('does not authorize a different endpoint if settings change while the disclosure is open', async () => {
    open();
    await generate();
    const submit = await readDisclosure();
    for (const checkbox of within(screen.getByRole('region', {name:/generation details/i})).getAllByRole('checkbox')) fireEvent.click(checkbox);
    useLLMProvidersStore.setState({ providers: [{...config, baseUrl: 'https://changed.example/v1'}] });
    fireEvent.click(submit);
    await waitFor(() => expect(submit).toBeDisabled());
    fireEvent.click(screen.getByText(/model, retrieval, and pricing details/i));
    expect(screen.getByText(/changed\.example/)).toBeVisible();
    expect(chatWithLLM).not.toHaveBeenCalled();
    expect(hasSavedPassagePracticeApproval()).toBe(false);
  });
});
