import { ModalType, useModalStore } from "../../components/common/Modal";
import type { CloudAiDisclosureInfo } from "./cloudAiDisclosure";

const FEATURE_LABELS: Record<CloudAiDisclosureInfo["featureClass"], string> = {
  ai_actions: "AI actions (summaries, flashcards, tutoring)",
  embeddings: "semantic indexing",
  transcription: "audio transcription",
  tts: "neural text-to-speech",
};

export function messageForCloudAiDisclosure(info: CloudAiDisclosureInfo): string {
  const feature = info.purpose === info.featureClass ? FEATURE_LABELS[info.featureClass] : info.purpose;
  return [
    `To run ${feature}, Plethora will send ${info.categories.join(", ")} to ${info.provider} (${info.origin}).`,
    info.processors.length ? `Downstream processing may involve ${info.processors.join(", ")}.` : "",
    "This is a third-party service.",
    "Retention and training depend on the recipient’s policies and your agreement. Check them before sharing sensitive information.",
    info.featureClass === "ai_actions"
      ? "Allow once to remember this destination on this device, even after restarting. Plethora still sends only the content needed for each action. You can reset permission in Privacy Center."
      : "You can cancel and choose an on-device model or local voice where available. Reset permissions in Privacy Center.",
  ].filter(Boolean).join("\n\n");
}

export function defaultCloudAiDisclosurePresenter(info: CloudAiDisclosureInfo, signal?: AbortSignal): Promise<boolean> {
  return useModalStore.getState().showModal({
    type: ModalType.Confirm,
    title: "Send content to cloud AI?",
    message: messageForCloudAiDisclosure(info),
    confirmText: info.featureClass === "ai_actions" ? "Allow and remember" : "Continue",
    cancelText: "Cancel",
    variant: "warning",
    layer: "permission",
    signal,
  });
}
