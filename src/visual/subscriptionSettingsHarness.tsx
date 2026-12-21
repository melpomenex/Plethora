import { createRoot } from "react-dom/client";
import "../index.css";

const transcript: string[] = [];
const params = new URLSearchParams(window.location.search);
let chatgptConnected = params.has("connected") || sessionStorage.getItem("fixture-chatgpt-connected") === "1";
const copilotConnected = params.has("connected");
const chatgptStatus = () => ({
  available: true, connected: chatgptConnected, planUsageEnabled: chatgptConnected,
  accountLabel: chatgptConnected ? "learner@example.test" : undefined,
});
Object.assign(window, {
  __TAURI_INTERNALS__: {
    async invoke(command: string) {
      transcript.push(command);
      if (command === "chatgpt_plan_status") return chatgptStatus();
      if (command === "copilot_plan_status") return { available: true, connected: copilotConnected };
      if (command === "minimax_plan_status") return { available: true, connected: false };
      if (command === "chatgpt_plan_sign_in") { chatgptConnected = true; sessionStorage.setItem("fixture-chatgpt-connected", "1"); return chatgptStatus(); }
      if (command === "chatgpt_plan_models") {
        if (params.has("slow")) await new Promise(resolve => setTimeout(resolve, 850));
        transcript.push("chatgpt_plan_models:returned");
        // Fixture display names only; production uses the account catalog.
        return [{ id: "chat-model", name: "Luna" }, { id: "diagram-model", name: "Astra" },
          { id: "sol", name: "Sol" }, { id: "terra", name: "Terra" }];
      }
      if (command === "copilot_plan_models") return [{ id: "copilot-model", name: "Copilot catalog model" }];
      if (command === "chatgpt_plan_disconnect") { chatgptConnected = false; sessionStorage.removeItem("fixture-chatgpt-connected"); return { remoteRevoked: false }; }
      if (command === "antigravity_diagram_models") return {
        weeklyRemaining: 75, shortWindowRemaining: 90, defaultModel: "gemini-4-hydrogen-medium",
        models: [{ id: "gemini-4-hydrogen-medium", label: "Gemini 4 Hydrogen (Medium)" },
          { id: "gemini-4-hydrogen-high", label: "Gemini 4 Hydrogen (High)" },
          { id: "gemini-4-carbon-low", label: "Gemini 4 Carbon (Low)" }],
      };
      if (command === "antigravity_chat_start" || command === "antigravity_chat_configure") return {
        id: "fixture-session", models: [{ value: "gemini-test", label: "Gemini Test" }], model: "gemini-test",
        efforts: [{ value: "medium", label: "Medium" }, { value: "high", label: "High" }],
        effort: command === "antigravity_chat_configure" ? "high" : "medium",
      };
      if (command === "antigravity_chat_send") return { answer: "Light refracts when it changes speed." };
      if (command === "get_memory_content") return "";
      return null;
    },
    transformCallback: () => 1,
  },
  __subscriptionSettingsTranscript: transcript,
});
void import("../components/settings/AIProviderSettings").then(({ AISettings }) => {
  createRoot(document.getElementById("root")!).render(
    <main className="mx-auto max-w-4xl px-4 py-6">
      <AISettings onChange={() => {}} />
    </main>,
  );
});
