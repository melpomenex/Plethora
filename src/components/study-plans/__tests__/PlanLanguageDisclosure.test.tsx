import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import { getLanguageProfiles } from '../../../api/languageProfiles';
import { useSettingsStore } from '../../../stores/settingsStore';
import type { LanguageProfile } from '../../../types/languageProfile';
import {
  EMPTY_LANGUAGE_LINKAGE, LanguageProfileSection, PlanLanguageDisclosure,
  type StudyPlanLanguageLinkage,
} from '../LanguageProfileSection';

vi.mock('../../../api/languageProfiles', () => ({ getLanguageProfiles: vi.fn() }));
const spanish = { id: 'spanish', name: 'My Spanish', targetLanguage: 'es', lifecycle: 'active' } as LanguageProfile;
const linkage: StudyPlanLanguageLinkage = {
  languageProfileId: spanish.id, targetProficiency: 'beginner', languageFocus: { freeText: 'Conversation' },
};

function enabled(value: boolean) {
  useSettingsStore.setState((state) => ({
    settings: { ...state.settings, languageLearning: { ...state.settings.languageLearning,
      enabled: value, suggestionsEnabled: true, showUnavailableProviders: true } },
  }));
}
function Example({ start = EMPTY_LANGUAGE_LINKAGE, onChange }: {
  start?: StudyPlanLanguageLinkage; onChange?: (value: StudyPlanLanguageLinkage) => void;
}) {
  const [value, setValue] = useState(start);
  return <PlanLanguageDisclosure profileId={start.languageProfileId}>
    <LanguageProfileSection value={value} onChange={(next) => { setValue(next); onChange?.(next); }} />
  </PlanLanguageDisclosure>;
}

function toggle(details: HTMLElement, open: boolean) {
  details.toggleAttribute('open', open);
  fireEvent(details, new Event('toggle'));
}

describe('plan language disclosure', () => {
  beforeEach(() => {
    enabled(false);
    vi.mocked(getLanguageProfiles).mockReset().mockResolvedValue([spanish]);
  });

  it('hides both linked and unlinked controls and does not load profiles when off', () => {
    const changed = vi.fn();
    render(<><Example/><Example start={linkage} onChange={changed}/></>);
    expect(screen.queryByText('Link a language profile')).not.toBeInTheDocument();
    expect(screen.queryByText(/Language profile: Linked/)).not.toBeInTheDocument();
    expect(getLanguageProfiles).not.toHaveBeenCalled();
    expect(changed).not.toHaveBeenCalled();
  });

  it('starts collapsed and only loads profiles after expansion', async () => {
    enabled(true);
    render(<Example/>);
    const summary = screen.getByText('Link a language profile');
    const details = summary.closest('details')!;
    expect(details).not.toHaveAttribute('open');
    expect(getLanguageProfiles).not.toHaveBeenCalled();
    toggle(details, true);
    expect(await screen.findByRole('option',{name:'My Spanish (es)'})).toBeInTheDocument();
    toggle(details, false);
    expect(screen.queryByRole('combobox',{name:'Profile'})).not.toBeInTheDocument();
  });

  it('clears all plan language fields when selecting None without touching the profile', async () => {
    enabled(true);
    const changed = vi.fn();
    render(<Example start={linkage} onChange={changed}/>);
    const details = screen.getByText(/Language profile: Linked/).closest('details')!;
    expect(details).not.toHaveAttribute('open');
    toggle(details, true);
    await screen.findByRole('option',{name:'My Spanish (es)'});
    fireEvent.change(screen.getByRole('combobox',{name:'Profile'}),{target:{value:''}});
    expect(changed).toHaveBeenCalledWith(EMPTY_LANGUAGE_LINKAGE);
    expect(screen.getByRole('textbox',{name:'Language focus'})).toHaveValue('');
    act(() => enabled(false));
    expect(screen.queryByRole('combobox',{name:'Profile'})).not.toBeInTheDocument();
    act(() => enabled(true));
    expect(screen.getByText(/Language profile: Linked/).closest('details')).not.toHaveAttribute('open');
  });
});
