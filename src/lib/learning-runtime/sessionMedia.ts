import type { AudioPlaybackOwner } from "../../services/audio/audioPlaybackOwner";
import type { AudioSourceKey } from "../../types/audioEdition";
import { guidedSessionController } from "./guidedSessionController";

const sameSource = (left: AudioSourceKey | undefined, right: AudioSourceKey) =>
  left?.profileKey === right.profileKey && left.kind === right.kind && left.sourceId === right.sourceId;

/** Called only from the owned surface's explicit Play action. */
export function captureSessionAudio(tabId: string | undefined) {
  const scope = tabId && guidedSessionController.capturePlaybackScope(tabId);
  return (owner: AudioPlaybackOwner, key: AudioSourceKey) => {
    if (!scope || !tabId || !guidedSessionController.matchesPlaybackScope(tabId, scope)) return;
    const opened = owner.getSnapshot();
    if (!opened?.playIntent || !sameSource(opened.sourceKey, key)) return;
    const snapshot = () => {
      const state = owner.getSnapshot();
      return state?.generation === opened.generation && state.ownerEpoch === opened.ownerEpoch &&
        sameSource(state.sourceKey, key) ? state : null;
    };
    guidedSessionController.bindPlayback(tabId, {
      background: true,
      playing: () => snapshot()?.state === "playing",
      finished: () => snapshot()?.state === "ended",
      position: () => {
        const state = snapshot();
        return state ? { seconds: state.globalPositionSec ?? state.positionSec, rate: state.playbackRate } : null;
      },
      checkpoint: async () => {
        const state = snapshot();
        if (!state) return;
        if (state.playIntent) await owner.pause("user");
        if (snapshot()) await owner.flush(true);
      },
    });
  };
}
