import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Dialog } from "../md3/Dialog";
import { Button } from "../md3/Button";
import { useSettingsStore } from "../../stores/settingsStore";
import {
  antigravityChatError, configureAntigravityChat, MAX_ANTIGRAVITY_CHAT_INPUT_BYTES,
  rememberAntigravityChatChoices, restoreAntigravityChatChoices, sendAntigravityChat,
  startAntigravityChat, stopAntigravityChat, type AntigravityChatState,
} from "../../lib/ai/antigravityChat";

const field = "min-h-11 w-full min-w-0 rounded-md border border-border bg-background px-2 text-sm";

export function AntigravityChatDialog({ onClose }: { onClose: () => void }) {
  const strict = useSettingsStore(s => s.settings.ai.strictLocalOnly);
  const [session, setSession] = useState<AntigravityChatState>();
  const [hasSent, setHasSent] = useState(false);
  const [messages, setMessages] = useState<{ role: "user" | "assistant"; text: string }[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState<"starting" | "configuring" | "answering">();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const sessionId = useRef<string | undefined>(undefined);
  const generation = useRef(0);
  const transcript = useRef<HTMLDivElement>(null);
  const modelId = useId(), effortId = useId(), inputId = useId();

  useEffect(() => {
    if (strict) {
      setSession(undefined);
      setBusy(undefined);
      setError("Strict Local-Only AI is on. No messages will be sent.");
      return;
    }
    let active = true;
    const run = ++generation.current;
    setBusy("starting");
    setError("");
    setSession(undefined);
    setMessages([]);
    setHasSent(false);
    void (async () => {
      try {
        const started = await startAntigravityChat();
        if (!active) { void stopAntigravityChat(started.id).catch(() => {}); return; }
        sessionId.current = started.id;
        const restored = await restoreAntigravityChatChoices(started, () => active);
        if (active) setSession(restored);
      } catch (cause) {
        if (active) setError(antigravityChatError(cause));
      } finally {
        if (active && generation.current === run) setBusy(undefined);
      }
    })();
    return () => {
      active = false;
      generation.current++;
      if (sessionId.current) {
        const id = sessionId.current;
        sessionId.current = undefined;
        void stopAntigravityChat(id).catch(() => {});
      }
    };
  }, [attempt, strict]);

  useEffect(() => {
    if (messages.length && transcript.current) transcript.current.scrollTop = transcript.current.scrollHeight;
  }, [messages.length]);

  async function choose(option: "model" | "thought_level", value: string) {
    if (!session || busy || strict || hasSent) return;
    const current = generation.current;
    setBusy("configuring");
    setError("");
    try {
      const result = await configureAntigravityChat(session.id, option, value);
      if (generation.current !== current) return;
      setSession(result);
      rememberAntigravityChatChoices(result);
    } catch (cause) {
      if (generation.current === current) setError(antigravityChatError(cause));
    } finally {
      if (generation.current === current) setBusy(undefined);
    }
  }

  const tooLarge = new TextEncoder().encode(draft.trim()).length > MAX_ANTIGRAVITY_CHAT_INPUT_BYTES;
  async function send(event: FormEvent) {
    event.preventDefault();
    const text = draft.trim();
    if (!session || !text || tooLarge || strict || busy) return;
    const current = generation.current;
    setHasSent(true);
    setBusy("answering");
    setError("");
    setDraft("");
    setMessages(previous => [...previous, { role: "user", text }]);
    try {
      const result = await sendAntigravityChat(session.id, text);
      if (generation.current === current) setMessages(previous => [...previous, { role: "assistant", text: result.answer }]);
    } catch (cause) {
      if (generation.current === current) {
        setError(antigravityChatError(cause));
        setDraft(text);
        setMessages(previous => previous.slice(0, -1));
        setSession(undefined);
        const id = sessionId.current;
        sessionId.current = undefined;
        if (id) void stopAntigravityChat(id).catch(() => {});
      }
    } finally {
      if (generation.current === current) setBusy(undefined);
    }
  }

  function endSession() {
    const id = sessionId.current;
    sessionId.current = undefined;
    generation.current++;
    if (id) void stopAntigravityChat(id).catch(() => {});
    setSession(undefined);
    setBusy(undefined);
    setError("Session ended. Start a new one when you’re ready.");
  }

  return <Dialog open onClose={onClose} title="Antigravity chat" className="max-w-2xl"
    description="A separate session with Google Antigravity. Only messages you type here are sent; Plethora does not attach your library or other chats.">
    <div className="min-w-0 space-y-3">
      {session && <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        <div className="min-w-0 space-y-1">
          <label htmlFor={modelId} className="block text-sm font-medium">Model</label>
          <select id={modelId} className={field} value={session.model}
            disabled={Boolean(busy) || strict || hasSent} onChange={e => void choose("model", e.target.value)}>
            {session.models.map(({value, label}) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
        {session.efforts.length > 0 && <div className="min-w-0 space-y-1">
          <label htmlFor={effortId} className="block text-sm font-medium">Thinking level</label>
          <select id={effortId} className={field} value={session.effort ?? ""}
            disabled={Boolean(busy) || strict || hasSent} onChange={e => void choose("thought_level", e.target.value)}>
            {!session.effort && <option value="" disabled>Choose a level</option>}
            {session.efforts.map(({value, label}) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>}
      </div>}
      <p className="text-sm text-muted-foreground">Thinking doesn’t count toward Plethora’s visible reply limit. Google still counts it toward your plan usage.</p>
      {session && hasSent && <p className="text-sm text-muted-foreground">Start a new chat to change its model or thinking level.</p>}
      {messages.length > 0 && <div ref={transcript} role="log" aria-live="polite" className="max-h-72 min-w-0 space-y-3 overflow-y-auto">
        {messages.map(({role, text}, index) => <div key={index} className="min-w-0 border-b border-border pb-2">
          <p className="text-sm font-medium">{role === "user" ? "You" : "Antigravity"}</p>
          <p className="whitespace-pre-wrap break-words text-sm">{text}</p>
        </div>)}
      </div>}
      {busy && <p role="status" className="text-sm">{busy === "starting" ? "Opening Antigravity…" : busy === "configuring" ? "Updating choices…" : "Waiting for Antigravity…"}</p>}
      {error && <p role="alert" className="text-sm">{error}</p>}
      {session ? <form className="min-w-0 space-y-2" onSubmit={send}>
        <label htmlFor={inputId} className="block text-sm font-medium">Message</label>
        <textarea id={inputId} value={draft} rows={2} disabled={Boolean(busy) || strict}
          className={field + " block py-2"} onChange={e => setDraft(e.target.value)} />
        {tooLarge && <p className="text-sm">This message is too long. Shorten it before sending.</p>}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={!draft.trim() || tooLarge || Boolean(busy) || strict}>Send</Button>
          {busy === "answering" ? <Button type="button" variant="text" onClick={endSession}>Stop session</Button>
            : hasSent && <Button type="button" variant="text" disabled={Boolean(busy) || strict}
                onClick={() => { setDraft(""); setAttempt(value => value + 1); }}>New chat</Button>}
        </div>
      </form> : !busy && !strict && <Button onClick={() => setAttempt(value => value + 1)}>Start a new session</Button>}
    </div>
  </Dialog>;
}
