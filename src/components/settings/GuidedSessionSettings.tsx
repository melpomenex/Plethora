import type { SessionFocusProfile } from "../../lib/daqe/orchestrator";
import { useI18n } from "../../lib/i18n";
import { defaultTimingPolicy } from "../../lib/learning-runtime/sessionTiming";
import { useSettingsStore, type GuidedSessionPreferences } from "../../stores/settingsStore";
import { SESSION_TIMING_POLICIES, type SessionTimingPolicy } from "../../types/learningActivity";
import { SettingsSearchTarget } from "./search/SettingsSearchNavigation";

const selectClass = "md-focus-ring min-h-10 rounded-lg border border-border bg-background px-2";
const profileLabels: Record<SessionFocusProfile, string> = {
  balanced: "Balanced", free_exploration: "Free Exploration", memory_retention: "Memory Retention",
  exam_prep: "Exam Prep", deep_study: "Deep Study", custom: "Custom",
};

export function GuidedSessionSettings() {
  const { t } = useI18n();
  const preferences = useSettingsStore(state => state.settings.learning.guidedSession);
  const update = (patch: Partial<GuidedSessionPreferences>) => {
    const { settings, updateSettings } = useSettingsStore.getState();
    updateSettings({ learning: { ...settings.learning, guidedSession: { ...settings.learning.guidedSession, ...patch } } });
  };
  const policyLabel = (policy: SessionTimingPolicy) => t(`guidedSession.policy.${policy}`, policy);

  const policyControl = (profile: SessionFocusProfile) => (
    <label className="grid gap-1 text-sm">
      {t(`guidedSession.profile.${profile}`, profileLabels[profile])}
      <select className={selectClass} value={preferences?.profilePolicies?.[profile] ?? defaultTimingPolicy(profile)}
        onChange={event => update({ profilePolicies: { ...preferences?.profilePolicies, [profile]: event.target.value as SessionTimingPolicy } })}>
        {SESSION_TIMING_POLICIES.map(policy => <option value={policy} key={policy}>{policyLabel(policy)}</option>)}
      </select>
    </label>
  );

  return <section className="space-y-3" aria-label={t("guidedSession.settings", "Guided learning sessions")}>
    <SettingsSearchTarget id="learning.guidedSession" label={t("guidedSession.settings", "Guided learning sessions")}>
      <h3 className="text-lg font-semibold">{t("guidedSession.settings", "Guided learning sessions")}</h3>
    </SettingsSearchTarget>
    <p className="text-sm text-muted-foreground">{t("guidedSession.settingsHelp", "Defaults for Start Learning. You can override them for each session.")}</p>
    <div className="grid gap-3 sm:grid-cols-2">
      <SettingsSearchTarget id="learning.guidedSession.budget" label={t("guidedSession.defaultBudget", "Default session budget")}>
        <label className="grid gap-1 text-sm">
          {t("guidedSession.defaultBudget", "Default session budget")}
          <select className={selectClass} value={preferences?.budgetMinutes === null ? "unlimited" : preferences?.budgetMinutes ?? 15}
            onChange={event => update({ budgetMinutes: event.target.value === "unlimited" ? null : Number(event.target.value) })}>
            {[5, 15, 30, 60, 120].map(minutes => <option key={minutes} value={minutes}>{minutes} min</option>)}
            <option value="unlimited">{t("guidedSession.unlimited", "Unlimited session")}</option>
          </select>
        </label>
      </SettingsSearchTarget>
      <SettingsSearchTarget id="learning.guidedSession.inactivity" label={t("guidedSession.inactivity", "Reading and review idle after")}>
        <label className="grid gap-1 text-sm">
          {t("guidedSession.inactivity", "Reading and review idle after")}
          <select className={selectClass} value={preferences?.inactivitySeconds ?? 300}
            onChange={event => update({ inactivitySeconds: Number(event.target.value) })}>
            {[120, 300, 600, 1800].map(seconds => <option key={seconds} value={seconds}>{seconds / 60} min</option>)}
          </select>
        </label>
      </SettingsSearchTarget>
    </div>
    <div className="grid gap-3 sm:grid-cols-2">
      <SettingsSearchTarget id="learning.guidedSession.policy.balanced" label={t("guidedSession.profile.balanced", profileLabels.balanced)}>
        {policyControl("balanced")}
      </SettingsSearchTarget>
      <SettingsSearchTarget id="learning.guidedSession.policy.free_exploration" label={t("guidedSession.profile.free_exploration", profileLabels.free_exploration)}>
        {policyControl("free_exploration")}
      </SettingsSearchTarget>
      <SettingsSearchTarget id="learning.guidedSession.policy.memory_retention" label={t("guidedSession.profile.memory_retention", profileLabels.memory_retention)}>
        {policyControl("memory_retention")}
      </SettingsSearchTarget>
      <SettingsSearchTarget id="learning.guidedSession.policy.exam_prep" label={t("guidedSession.profile.exam_prep", profileLabels.exam_prep)}>
        {policyControl("exam_prep")}
      </SettingsSearchTarget>
      <SettingsSearchTarget id="learning.guidedSession.policy.deep_study" label={t("guidedSession.profile.deep_study", profileLabels.deep_study)}>
        {policyControl("deep_study")}
      </SettingsSearchTarget>
      <SettingsSearchTarget id="learning.guidedSession.policy.custom" label={t("guidedSession.profile.custom", profileLabels.custom)}>
        {policyControl("custom")}
      </SettingsSearchTarget>
    </div>
  </section>;
}
