import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "../../../test/utils";

vi.mock("../../../lib/tauri", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../../lib/tauri")>();
  return {
    ...actual,
    isTauri: () => false,
  };
});

vi.mock("../../../lib/learning-runtime/sessionSurfaces", async importOriginal => {
  const actual = await importOriginal<typeof import("../../../lib/learning-runtime/sessionSurfaces")>();
  return { ...actual, openSessionSurface: vi.fn() };
});

import { guidedSessionController } from "../../../lib/learning-runtime/guidedSessionController";
import { openSessionSurface } from "../../../lib/learning-runtime/sessionSurfaces";
import { createCanonicalTab } from "../../tabs/TabRegistry";
import { resetBrowserLearningGoalsState } from "../../../api/learning-goals";
import { buildScrollModeTabData } from "../../../lib/learning-runtime/scrollSessionLauncher";
import { useLearningGoalsStore } from "../../../stores/learningGoalsStore";
import { useLearningSessionStore } from "../../../stores/learningSessionStore";
import { useTabsStore } from "../../../stores/tabsStore";
import { StartLearningHero } from "../StartLearningHero";
import { UnifiedSessionRunnerBar } from "../UnifiedSessionRunnerBar";
import { LearningGoalWizardModal } from "../LearningGoalWizardModal";
import { LearningGoalsSection } from "../LearningGoalsSection";

describe("Today Learning Workspace UI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(openSessionSurface).mockImplementation(async activity => {
      const tab = createCanonicalTab(activity.block?.kind === "review" ? "review" : "queue-scroll");
      const tabId = useTabsStore.getState().addTab({ ...tab, data: { queueScrollMode: "queue-list" } });
      return { status: "opened", surface: { tabId, stop: async () => {} } };
    });
    window.localStorage.clear();
    resetBrowserLearningGoalsState();
    useLearningGoalsStore.getState().reset();
    useLearningSessionStore.setState({
      activeSession: null,
      sessionHistory: [],
    });
  });

  afterEach(async () => {
    await act(async () => { await guidedSessionController.end("abandoned", true); });
  });

  it("renders a welcoming casual empty state with 0 goals, 0 due reviews, and 0 AI providers without forced onboarding", () => {
    render(<StartLearningHero dueCount={0} resumableDocs={[]} />);

    expect(screen.getByText(/ready for a calm, self-paced session/i)).toBeInTheDocument();
    expect(screen.getByText(/no goals, reviews, or ai setup required/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /start learning/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /continue previous session/i })).not.toBeInTheDocument();
  });

  it("customizes timing and uses a single launch, explanation, pause, resume and end-activity path", async () => {
    render(<><UnifiedSessionRunnerBar /><StartLearningHero dueCount={6}
      resumableDocs={[{ id: "doc-1", title: "Designing Data-Intensive Applications", progress: 40 }]} /></>);
    fireEvent.click(screen.getByRole("button", { name: /customize session/i }));
    fireEvent.click(screen.getByRole("radio", { name: /memory retention/i }));
    fireEvent.click(screen.getByRole("radio", { name: "30m" }));
    fireEvent.change(screen.getByLabelText("Timing policy"), { target: { value: "strict" } });
    fireEvent.click(screen.getByRole("button", { name: /start learning/i }));
    await screen.findByRole("button", { name: /^pause$/i });
    const session = useLearningSessionStore.getState().activeSession;
    expect(session).toMatchObject({ profileId: "memory_retention", timeBudgetMinutes: 30, timingPolicy: "strict" });
    expect(session?.activities.length).toBeGreaterThan(1);
    expect(screen.getByRole("region", { name: /active learning session/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^start learning$/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /why am i seeing this\?/i }));
    expect(screen.getByRole("region", { name: /recommendation explanation/i })).toBeInTheDocument();
    expect(screen.getByText(/deterministic local ranking/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^pause$/i }));
    await screen.findByText(/session paused/i);
    expect(useLearningSessionStore.getState().activeSession?.status).toBe("paused");
    fireEvent.click(screen.getByRole("button", { name: /^resume$/i }));
    await screen.findByRole("button", { name: /^pause$/i });
    expect(useLearningSessionStore.getState().activeSession?.id).toBe(session?.id);
    fireEvent.click(screen.getByRole("button", { name: /session options/i }));
    fireEvent.click(screen.getByRole("button", { name: /^end activity$/i }));
    await waitFor(() => expect(useLearningSessionStore.getState().activeSession?.activities[0].block?.outcome).toBe("finished"));
  });

  it("creates a casual exploration goal with only a title via LearningGoalWizardModal", async () => {
    const onClose = vi.fn();
    render(
      <div>
        <LearningGoalWizardModal isOpen onClose={onClose} />
        <LearningGoalsSection />
      </div>,
    );

    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveAttribute("aria-modal", "true");

    const titleInput = screen.getByLabelText(/topic or goal title/i);
    fireEvent.change(titleInput, { target: { value: "Quantum Computing Basics" } });

    fireEvent.click(screen.getByRole("button", { name: /save as casual goal/i }));

    await waitFor(() => {
      expect(useLearningGoalsStore.getState().goals).toHaveLength(1);
    });

    const created = useLearningGoalsStore.getState().goals[0];
    expect(created.title).toBe("Quantum Computing Basics");
    expect(created.kind).toBe("exploration");
    expect(created.targetDate).toBeNull();
    expect(onClose).toHaveBeenCalledTimes(1);

    // Goal renders in LearningGoalsSection with kind badge & pause/evolve/delete controls
    expect(screen.getByText("Quantum Computing Basics")).toBeInTheDocument();
    expect(screen.getByText("Exploration")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /evolve to structured/i })).toBeInTheDocument();

    // Deleting the goal removes it from the store and UI
    fireEvent.click(screen.getByRole("button", { name: /delete quantum computing basics/i }));
    await waitFor(() => {
      expect(useLearningGoalsStore.getState().goals).toHaveLength(0);
    });
  });

  it("creates a deadline goal with target date, daily minutes, and optional diagnostic via LearningGoalWizardModal", async () => {
    const onClose = vi.fn();
    render(<LearningGoalWizardModal isOpen onClose={onClose} />);

    // Step 1
    fireEvent.change(screen.getByLabelText(/topic or goal title/i), {
      target: { value: "Linear Algebra Midterm" },
    });
    fireEvent.click(screen.getByRole("button", { name: /next/i }));

    // Step 2
    fireEvent.click(screen.getByRole("radio", { name: /prepare for a deadline/i }));
    fireEvent.click(screen.getByRole("button", { name: /schedule & options/i }));

    // Step 3
    fireEvent.change(screen.getByLabelText(/target date/i), {
      target: { value: "2027-03-15" },
    });
    fireEvent.click(screen.getByRole("button", { name: "45m" }));
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: /create goal/i }));

    await waitFor(() => {
      expect(useLearningGoalsStore.getState().goals).toHaveLength(1);
    });

    const created = useLearningGoalsStore.getState().goals[0];
    expect(created.title).toBe("Linear Algebra Midterm");
    expect(created.kind).toBe("deadline");
    expect(created.targetDate).toBe("2027-03-15");
    expect(created.dailyMinutesBudget).toBe(45);
    expect(created.policy.optionalDiagnostic).toBe(true);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("hides LearningGoalsSection cleanly when disabled", async () => {
    await useLearningGoalsStore.getState().createGoal({
      title: "Hidden Goal",
      kind: "exploration",
    });

    const { container } = render(<LearningGoalsSection hidden />);
    expect(container.firstChild).toBeNull();
  });

  it("opens the planned due-card Review block first without completing it", async () => {
    render(<><UnifiedSessionRunnerBar /><StartLearningHero dueCount={67} /></>);
    fireEvent.click(screen.getByRole("button", { name: /start learning/i }));
    await screen.findByRole("button", { name: /^pause$/i });
    expect(openSessionSurface).toHaveBeenCalledTimes(1);
    expect(vi.mocked(openSessionSurface).mock.calls[0][0].activityType).toBe("flashcard_review");
    const session = useLearningSessionStore.getState().activeSession;
    expect(session?.status).toBe("active");
    expect(session?.activities[0].status).toBe("in_progress");
  });

  it("propagates the source document identity to the first activity", async () => {
    render(<><UnifiedSessionRunnerBar /><StartLearningHero
      resumableDocs={[{ id: "doc-42", title: "Structure and Interpretation", progress: 25 }]} /></>);
    fireEvent.click(screen.getByRole("button", { name: "Customize session" }));
    fireEvent.click(screen.getByRole("radio", { name: /balanced/i }));
    fireEvent.click(screen.getByRole("button", { name: /start learning/i }));
    await screen.findByRole("button", { name: /^pause$/i });
    expect(vi.mocked(openSessionSurface).mock.calls[0][0].sourceReferences[0]).toMatchObject({
      entityId: "doc-42", documentId: "doc-42",
    });
  });

  it("postpones Review, offers incremental work, and lets the learner revisit the postponed block", async () => {
    render(<><UnifiedSessionRunnerBar /><StartLearningHero dueCount={67} /></>);
    fireEvent.click(screen.getByRole("button", { name: /start learning/i }));
    await screen.findByRole("button", { name: /^pause$/i });
    fireEvent.click(screen.getByRole("button", { name: /session options/i }));
    fireEvent.click(screen.getByRole("button", { name: /^postpone$/i }));
    fireEvent.click(await screen.findByRole("button", { name: /^open reading$/i }));
    await screen.findByRole("button", { name: /^pause$/i });
    fireEvent.click(screen.getByRole("button", { name: /^end activity$/i }));
    fireEvent.click(await screen.findByRole("button", { name: /revisit postponed activity/i }));
    expect(await screen.findByRole("button", { name: /^start review$/i })).toBeInTheDocument();
    expect(useLearningSessionStore.getState().activeSession?.activities[0].status).toBe("pending");
  });

  it("launches Free Exploration into the user's priority queue in Scroll Mode", async () => {
    useTabsStore.setState({ tabs: [] });

    render(
      <div>
        <UnifiedSessionRunnerBar />
        <StartLearningHero dueCount={12} resumableDocs={[]} />
      </div>,
    );

    fireEvent.click(screen.getByRole("button", { name: /customize session/i }));
    fireEvent.click(screen.getByRole("radio", { name: /free exploration/i }));
    fireEvent.click(screen.getByRole("button", { name: /start learning/i }));

    await waitFor(() => {
      const scrollTab = useTabsStore.getState().tabs.find((t) => t.type === "queue-scroll");
      expect(scrollTab).toBeDefined();
      expect(scrollTab?.data?.queueScrollMode).toBe("queue-list");
    });
  });

  it("positions goal/interest-based Scroll Mode queue with matching items first", () => {
    const data = buildScrollModeTabData({
      profileId: "balanced",
      goals: [
        {
          id: "g-1",
          title: "Distributed Systems",
          description: "Consensus and replication",
          kind: "exploration",
          status: "active",
          targetDate: null,
          dailyMinutesBudget: 20,
          createdAt: "2026-01-01T00:00:00Z",
          updatedAt: "2026-01-01T00:00:00Z",
          policy: { optionalDiagnostic: false },
          progress: 0,
        } as never,
      ],
      queueItems: [
        {
          id: "q-1",
          documentId: "d-1",
          documentTitle: "Intro to Cooking",
          itemType: "document",
          priority: 90,
          estimatedTime: 10,
          tags: [],
          progress: 0,
        },
        {
          id: "q-2",
          documentId: "d-2",
          documentTitle: "Distributed Consensus in Raft",
          itemType: "document",
          priority: 50,
          estimatedTime: 10,
          tags: ["distributed"],
          progress: 0,
        },
      ],
    });

    expect(data.queueScrollMode).toBe("queue-list");
    expect(data.customQueueItems?.map((i) => i.id)).toEqual(["q-2", "q-1"]);
  });
});
