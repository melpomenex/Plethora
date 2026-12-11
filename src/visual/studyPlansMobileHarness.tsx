import { recordLessonPractice, PRACTICE_DAY } from '../lib/study-plans/delayedPractice';
import { VisualLessonSample } from './visualLessonLayoutFixture';
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createRoot } from "react-dom/client";
import "../index.css";
import "../styles/mobile.css";
import "../components/assistant/mobile/mobile-assistant.css";
import { ThemeProvider } from "../contexts/ThemeContext";
import { PresentationProvider } from "../contexts/PresentationContext";
import { BottomControlsGeometryProvider, usePublishBottomControls } from "../components/mobile/BottomControlsGeometry";
import { readAssistantViewport } from "../components/assistant/mobile/viewport";
import { useVisualViewport } from "../hooks/useVisualViewport";
import { AssistantResponseContent } from "../components/common/AssistantResponseContent";
import { StudyPlansTab, type StudyPlansView } from "../components/study-plans/StudyPlansTab";
import { StudyPlansScrollContainer } from "../components/study-plans/StudyPlansScrollContainer";
import { BlueprintQuotaControls } from "../components/study-plans/assessments/BlueprintQuotaControls";
import { QuestionEditor } from "../components/study-plans/assessments/QuestionEditor";
import { ConfidenceSelector } from "../components/study-plans/attempts/ConfidenceSelector";
import { useLLMProvidersStore } from "../stores/llmProvidersStore";
import { useSettingsStore } from "../stores/settingsStore";
import { useLearningPathsStore } from "../stores/learningPathsStore";
import type { StudyPlanDetail } from "../types/learningPaths";
import type { AttemptDetail, AttemptSummary } from "../types/assessmentSessions";
import type { AssessmentConfigV1, AssessmentQuestion, AssessmentQuestionRevision, BlueprintDetail } from "../types/assessmentQuestions";

const adaptiveLibrary = new URLSearchParams(location.search).has("adaptive-library");
const adaptiveExcerpt="On a smooth incline, the normal force balances the component of gravity perpendicular to the surface.";
const adaptiveRef={schemaVersion:1 as const,id:"forces-ref",documentId:"forces-doc",excerpt:adaptiveExcerpt,revision:"forces-r1",revisionKind:"content-hash" as const,
  excerptSha256:"sha256:fixture",documentTitle:"Principles of Mechanics",sourceType:"pdf",capturedAt:"2026-12-10T00:00:00Z"};
const adaptiveBridgeFixture = new URLSearchParams(location.search).has("adaptive-bridge");
const adaptiveGraphFixture = new URLSearchParams(location.search).has("adaptive-graph");
const adaptiveFixture = new URLSearchParams(location.search).has("adaptive-study");
const now = "2026-11-13T00:00:00.000Z";
const planDetail = {
  plan: {
    id: "sp_mobile_fixture",
    title: "Mobile Study Plan for Deep Cryptography and Secure Systems Design",
    goal: "Build a detailed understanding of applied cryptography and the systems that use it.",
    depth: "foundational",
    status: "active",
    currentVersionId: "spv_mobile_fixture",
    draftVersionId: "spv_mobile_fixture",
    currentVersion: 1,
    revision: 1,
    createdAt: now,
    updatedAt: now,
  },
  version: {
    id: "spv_mobile_fixture",
    planId: "sp_mobile_fixture",
    version: 1,
    state: "draft",
    baseVersionId: null,
    sourceScope: null,
    knowledgeAuthority: { kind: "manual" },
    nodes: Array.from({ length: 32 }, (_, index) => ({
      nodeId: `node_${index + 1}`,
      position: index,
      title: `Cryptographic Foundations ${index + 1}: Long Form Topic for Mobile Reading`,
      summary: "A long summary that tests how detailed curriculum notes wrap in a narrow phone viewport without requiring page-level horizontal scrolling.",
      conceptId: null,
      conceptLabel: `Cryptographic Foundations ${index + 1}`,
      learningObjectives: ["Explain the core principle", "Apply the concept to a realistic secure-systems scenario"],
      included: true,
      locked: false,
      userAdded: false,
      userModified: false,
      materialSupport: "unverified",
      whyHere: null,
      sourceRefIds: [],
    })),
    prerequisites: [],
    changeSummary: null,
    createdBy: "user",
    createdAt: now,
    publishedAt: null,
  },
  activityByNodeId: {},
  sourceRefs: {},
} as unknown as StudyPlanDetail;
if (new URLSearchParams(location.search).has("published")) {
  planDetail.version.state = "published";
  planDetail.version.publishedAt = now;
  planDetail.plan.draftVersionId = null;
}


function makeQuestion(index: number): AssessmentQuestionRevision {
  const id = `question_${index + 1}`;
  return {
    id,
    questionId: id,
    blueprintRevisionId: "blueprint_revision_mobile_fixture",
    revision: 1,
    slotKey: `slot_${index + 1}`,
    fingerprint: `fingerprint_${index + 1}`,
    question: {
      schemaVersion: 1,
      kind: "single-select",
      prompt: `Question ${index + 1}: Which design choice best protects a long cryptographic explanation from losing readability on a small mobile screen? Select the response that preserves the complete statement and the learner's selected answer.`,
      learningObjectives: [],
      explanation: "The complete prompt should remain readable at narrow viewport widths.",
      sourceRefIds: [],
      applicationLevel: "apply",
      hints: [],
      options: [
        { id: "opt_wrap", text: "Allow the full prompt and answer to wrap within the viewport." },
        { id: "opt_clip", text: "Clip the content to the visible region." },
      ],
      correctOptionId: "opt_wrap",
      maxPoints: 1,
      difficulty: 2,
    },
    validation: "valid",
    committedAt: now,
    provider: null,
    createdAt: now,
  } as unknown as AssessmentQuestionRevision;
}

const questions = Array.from({ length: 20 }, (_, index) => makeQuestion(index));
const assessmentConfig: AssessmentConfigV1 = {
  schemaVersion: 1,
  mode: "exam",
  requestedCount: 10,
  typeWeights: { "single-select": 4, "multi-select": 2, cloze: 2, "short-answer": 1, essay: 1 },
  difficultyWeights: { 1: 1, 2: 3, 3: 4, 4: 2, 5: 1 },
  topicTargets: [],
  timeLimitSeconds: 1800,
  knowledgePolicy: "model-only",
  excludedQuestionFingerprints: [],
  pointsByKind: { "single-select": 1, "multi-select": 1, cloze: 1, "short-answer": 2, essay: 8 },
};
const emptySourceScope = {
  schemaVersion: 1,
  selected: { documentIds: [], extractIds: [], collectionIds: [], tagIds: [] },
  resolvedDocuments: [],
  frozenAt: now,
  indexCompleteness: "complete",
  limitations: [],
};
const createdBlueprint: BlueprintDetail = {
  blueprint: {
    id: "blueprint_mobile_created",
    planId: planDetail.plan.id,
    title: "Mobile Study Plan Examination",
    currentRevisionId: "blueprint_revision_mobile_created",
    lifecycle: "active",
    revision: 1,
    createdAt: now,
    updatedAt: now,
  },
  revision: {
    id: "blueprint_revision_mobile_created",
    blueprintId: "blueprint_mobile_created",
    revision: 1,
    state: "draft",
    planVersionId: planDetail.version.id,
    config: {
      ...assessmentConfig,
      topicTargets: planDetail.version.nodes.slice(0, 1).map((node) => ({
        nodeId: node.nodeId,
        conceptId: node.conceptId,
        weight: 1,
      })),
    },
    scoring: {} as never,
    sourceScope: emptySourceScope as never,
    quota: {} as never,
    generationJobId: null,
    sourceSnapshotHash: "sha256:mobile-fixture",
    createdAt: now,
    publishedAt: null,
  },
  questions: [],
};

function makeAttempt(id: string, status: "complete" | "in-progress"): AttemptDetail {
  const completed = status === "complete";
  return {
    attempt: {
      id,
      blueprintRevisionId: "blueprint_revision_mobile_fixture",
      blueprintTitle: "Mobile Assessment with Long Prompts and Full Answer Review",
      clientStartKey: `client_${id}`,
      mode: "exam",
      status,
      questionRevisionIds: questions.map((question) => question.id),
      revision: 1,
      startedAt: now,
      deadlineAt: null,
      submittedAt: completed ? now : null,
      completedAt: completed ? now : null,
      submissionReason: completed ? "user" : null,
      submissionKey: completed ? `submission_${id}` : null,
      awardedPoints: completed ? questions.length : null,
      maximumPoints: questions.length,
      createdAt: now,
      updatedAt: now,
    },
    responses: questions.map((question, index) => ({
      id: `response_${id}_${index + 1}`,
      attemptId: id,
      questionRevisionId: question.id,
      draft: { kind: "single-select", optionId: "opt_wrap" },
      mark: "answered",
      revision: 1,
      lastClientMutationId: `mutation_${id}_${index + 1}`,
      updatedAt: now,
    })),
    submissions: [],
    currentGrades: [],
    questions,
  } as unknown as AttemptDetail;
}

const completedAttempt = makeAttempt("attempt_complete_mobile", "complete");
const activeAttempt = makeAttempt("attempt_active_mobile", "in-progress");
const history: AttemptSummary[] = [
  ...Array.from({ length: 36 }, (_, index) => ({
    id: `attempt_history_${index + 1}`,
    blueprintRevisionId: "blueprint_revision_mobile_fixture",
    blueprintId: "blueprint_mobile_fixture",
    blueprintTitle: `Secure Systems Assessment ${index + 1} with a Detailed Mobile Review History`,
    mode: "exam" as const,
    status: "complete" as const,
    startedAt: now,
    deadlineAt: null,
    completedAt: now,
    awardedPoints: 16,
    maximumPoints: 20,
    questionCount: 20,
  })),
  {
    id: activeAttempt.attempt.id,
    blueprintRevisionId: activeAttempt.attempt.blueprintRevisionId,
    blueprintId: "blueprint_mobile_fixture",
    blueprintTitle: activeAttempt.attempt.blueprintTitle!,
    mode: "exam",
    status: "in-progress",
    startedAt: now,
    deadlineAt: null,
    completedAt: null,
    awardedPoints: null,
    maximumPoints: 20,
    questionCount: 20,
  },
];

const adaptiveLocal = new URLSearchParams(location.search).has("adaptive-local");
const adaptiveCallbacks = new Map<number,(evt:unknown)=>void>();
const adaptiveEvents = new Map<number,{event:string;handler:number}>();
let adaptiveEventId=0;
const emitAdaptive=(event:string,payload:Record<string,unknown>)=>{
  for (const [id,entry] of adaptiveEvents)
    if(entry.event===event) adaptiveCallbacks.get(entry.handler)?.({event,id,payload});
};
let adaptivePending: {id:string;finish:()=>void} | undefined;
if (adaptiveLocal) Object.defineProperty(window, "__TAURI_EVENT_PLUGIN_INTERNALS__", {
  value:{unregisterListener:(_event:string,id:number)=>adaptiveEvents.delete(id)},
});

Object.defineProperty(window, "__TAURI_INTERNALS__", {
  configurable: true,
  value: {
    transformCallback: (fn:(event:unknown)=>void)=>{adaptiveCallbacks.set(++adaptiveEventId,fn);return adaptiveEventId;},
    invoke: async (command: string, args?: Record<string, unknown>) => {
      if (adaptiveLocal && command==="plugin:event|listen") {
        adaptiveEvents.set(++adaptiveEventId,{event:String(args?.event),handler:Number(args?.handler)});
        return adaptiveEventId;
      }
      if (adaptiveLocal && command==="plugin:event|unlisten") return;
      if (adaptiveLocal && command==="llm_cancel_stream" && args?.requestId===adaptivePending?.id && adaptivePending) {
        const {id,finish}=adaptivePending;
        emitAdaptive("llm:stream:error",{requestId:id,error:"Cancelled",code:"cancelled"});
        document.body.dataset.adaptiveCancelled="true";
        adaptivePending=undefined;
        finish();
        return true;
      }
      if (command === "list_study_plans") return [];
      if (command === "get_study_trail_overview") return { segments: [], trailItems: [], objectiveLinks: [], documentTitles: {} };
      if (command === "recover_interrupted_study_jobs" || command === "list_study_generation_jobs") return [];
      if (command === "list_exam_attempts") return history;
      if (command === "get_exam_attempt") {
        return args?.attemptId === activeAttempt.attempt.id ? activeAttempt : completedAttempt;
      }
      if (command === "get_assessment_blueprint_revision") {
        return {
          blueprint: { id: "blueprint_mobile_fixture", planId: null },
          revision: { id: "blueprint_revision_mobile_fixture", planVersionId: null, config: { knowledgePolicy: "model-only" } },
          questions,
        };
      }
      if (command === "get_workload_data") return [];
      if (command === "create_assessment_blueprint") {
        if (!new URLSearchParams(location.search).has("model-only")) return createdBlueprint;
        const input = args?.input as {title: string; config: AssessmentConfigV1} | undefined;
        if (!input) return createdBlueprint;
        document.body.dataset.practiceTargets = input.config.topicTargets.map(target => target.nodeId).join(',');
        document.body.dataset.practiceMode = input.config.mode;
        return {
          ...createdBlueprint,
          blueprint: {...createdBlueprint.blueprint, title: input.title},
          revision: {...createdBlueprint.revision, config: input.config},
        };
      }
      if(adaptiveLibrary && command==="get_document") return {
        id:"forces-doc", title:"Principles of Mechanics", fileType:"pdf", contentHash:"forces-r1",
        isAiExcluded:document.body.dataset.sourcePrivacy==="excluded",isLocalOnly:document.body.dataset.sourcePrivacy==="local",
      };
      if(adaptiveLibrary && command==="resolve_study_source_refs") return ((args?.input ?? [{}]) as unknown[]).map(()=>({
        ref:adaptiveRef,status:document.body.dataset.sourcePrivacy==="stale"?"stale":"current",navigation:"unavailable",
      }));
      if (adaptiveFixture && (command === "llm_chat" || command === "llm_stream_chat")) {
        if (adaptiveLocal && command === "llm_chat") throw new Error("Expected cancellable local transport");
        const respond = (result:{content:string})=>{
          if (command === "llm_chat") return result;
          const id=String(args?.requestId);
          document.body.dataset.adaptivePolicy=JSON.stringify({policy:args?.policy,pinned:args?.pinEndpoint,
            json:args?.ollamaFigureJson,provider:args?.provider});
          return new Promise<void>(finish=>{
            adaptivePending={id,finish};
            window.addEventListener("fixture-adaptive-reply",()=>{
              if(adaptivePending?.id!==id)return;
              emitAdaptive("llm:stream:chunk",{requestId:id,content:result.content});
              emitAdaptive("llm:stream:done",{requestId:id,finishReason:"stop"});
              adaptivePending=undefined;
              finish();
            },{once:true});
          });
        };
        const prompt = JSON.stringify(args?.messages ?? []);
        document.body.dataset.adaptiveCalls=String(Number(document.body.dataset.adaptiveCalls??0)+1);
        if(prompt.includes("Answer the side question about this one study step")) {
          document.body.dataset.sideCalls=String(Number(document.body.dataset.sideCalls??0)+1);
          document.body.dataset.sideLeaks=String(prompt.includes('never send my unfinished main draft')||
            prompt.includes('Only the component parallel to the surface remains unbalanced.')||prompt.includes('Away from the surface'));
          return respond({content:JSON.stringify({reply:'Consider the component perpendicular to the slope first.',
            source:adaptiveLibrary?0:-1,quote:adaptiveLibrary?adaptiveExcerpt:''})});
        }
        if(prompt.includes("Select at most three genuine prerequisite topics")) {
          document.body.dataset.graphCalls=String(Number(document.body.dataset.graphCalls??0)+1);
          document.body.dataset.graphLeaks=String(prompt.includes('never share this answer') || prompt.includes('Private unrelated topic'));
          if(location.search.includes('graph-model-empty'))return respond({content:JSON.stringify({links:[]})});
          return respond({content:JSON.stringify({links:[{candidate:0,source:adaptiveLibrary?0:-1,
            quote:adaptiveLibrary?adaptiveExcerpt:"",rationale:"Learners need to distinguish a force from its components first."}]})});
        }
        if(prompt.includes("Write one brief, standalone, open-answer practice problem")) {
          const other=prompt.includes("Direction of gravity");
          const independentFixture=location.search.includes('independent-practice-fixture');
          const practiceVariation=independentFixture && document.body.dataset.practiceChecked==='true';
          if (independentFixture) document.body.dataset.practiceConfidenceSent=String(prompt.includes('learner confidence'));
          const cue=location.search.includes('recall-correction')&&!prompt.includes('previous response was rejected');
          document.body.dataset.recallHistorySent=String(prompt.includes('An earlier different exercise.'));
          return respond({content:JSON.stringify({
            prompt:practiceVariation?"A sled coasts onto a smooth tilted track. What happens to its speed, and why?":cue?"Use Normal force and force components to solve this.":other?"A ball is tossed upward. What makes its speed change before it reaches the top?":"A puck leaves your hand on a smooth icy bank. Which way does its velocity change, and why?",
            expected:other?"An acceleration downward reduces upward speed.":"The unbalanced component of weight points down the slope.",
            sourceIndex:adaptiveLibrary?0:-1,quote:adaptiveLibrary?adaptiveExcerpt:"",
          })});
        }
        if(location.search.includes('freeform-goal-fixture')&&prompt.includes('Build a teaching route from a specific goal')){
          const revision=prompt.includes('Use a hanging block');
          document.body.dataset.freeformCalls=String(Number(document.body.dataset.freeformCalls??0)+1);
          document.body.dataset.freeformDraftLeaked=String(prompt.includes('PRIVATE LOCAL WORK'));
          const quote='A force diagram shows which external forces act on the chosen object.';
          return respond({content:JSON.stringify({title:revision?'Force diagrams revised':'Force diagrams from scratch',
            steps:[
              {title:'Isolate an object',depends:[],quote,explanation:'Identify the system that experiences the forces.',
                prompt:'For a book resting on a table, what object belongs in the force diagram?',
                solution:'The book is the system. The table is not part of it.'},
              {title:revision?'Forces on a hanging block':'Draw the external forces',depends:[0],quote,
                explanation:'Show forces exerted by other objects, not the system itself.',
                prompt:revision?'Which forces act on the hanging block?':'Which external forces should appear on the book’s diagram?',
                solution:revision?'Weight and tension act on the hanging block.':'The diagram has gravity and contact force.'}
            ]})});
        }
        if(prompt.includes("Evaluate the submitted application of this idea")) {
          if (location.search.includes('independent-practice-fixture')) {
            document.body.dataset.practiceChecked='true';
            document.body.dataset.practiceConfidenceSent=String(prompt.includes('learner confidence'));
          }
          return respond({content:JSON.stringify({
            verdict:'supported',evidenceIndex:0,feedback:'You identified the unbalanced force.',
          })});
        }
        if(prompt.includes("Mode: check the assigned prerequisite")){
          if(adaptiveBridgeFixture)document.body.dataset.lessonGoalLeaked=String(prompt.includes('local goal marker'));
          const fresh=prompt.includes("This is a revisit");
          if (prompt.includes('Direction of gravity')) return respond({content:JSON.stringify({
            title:"Gravity",sourceIndex:-1,quote:"",
            question:{prompt:"Which way does gravity act on a resting book?",options:["Up","Straight down","Sideways"],correct:1,feedback:"Gravity pulls toward Earth."},
            transfer:{prompt:"Which direction does gravity act on a rising ball?",options:["Downward","Upward","Along its speed"],correct:0,feedback:"Its motion does not change the direction of gravity."},
          })});
          document.body.dataset.adaptiveFresh=String(fresh && /Variation number: [0-9]+/.test(prompt));
          document.body.dataset.adaptiveReasonLeaked=String(prompt.includes("gravity pulls straight down so nothing acts sideways") || prompt.includes("Which way does an object on the smooth ramp accelerate?"));
          return respond({content:JSON.stringify({
            title:"Forces from an incline", sourceIndex:adaptiveLibrary?0:-1,quote:adaptiveLibrary?adaptiveExcerpt:"",
            question:{prompt:fresh?"On a steeper left-rising ramp, which way does a released block accelerate?":"Which way does an object on the smooth ramp accelerate?",
              options:["Along the slope","Vertically down","Away from the surface"],correct:0,feedback:"The net force acts parallel to the surface."},
            transfer:{prompt:fresh?"A cart is released on a tilted smooth track. Which direction is its acceleration?":"A puck is released on an icy tilted board. Which direction is its acceleration?",
              options:["Down along the surface","Perpendicular to the surface","Straight down"],correct:0,feedback:"Only the component parallel to the surface remains unbalanced."},
            ...(adaptiveLocal ? {} : {visual:{kind:"incline",angle:30,forces:"none"}, hints:[{text:"Think about the force a surface exerts."}]}),
          })});
        }
        if(prompt.includes("Evaluate a learner on one assigned prerequisite")){
          const good=prompt.includes("the normal force cancels the perpendicular component");
          return respond({content:JSON.stringify(good?
            {verdict:"supported",reasoningQuote:"the normal force cancels the perpendicular component",feedback:"You used the normal force to resolve the direction of the net force."}:
            {verdict:"gap",reasoningQuote:"gravity pulls straight down so nothing acts sideways",feedback:"Gravity is vertical, but the normal force also matters. It cancels the perpendicular component, leaving a net force along the incline.",visual:{kind:"incline",angle:30,forces:"both"},
              ...(adaptiveBridgeFixture?{bridge:{concept:"Perpendicular contact force",quote:adaptiveExcerpt,
                explanation:"A surface pushes perpendicular to itself.",
                question:{prompt:"In which direction does a horizontal tabletop push on a book?",options:["Straight up","Straight down toward Earth","Toward its edge"],
                  correct:0,feedback:"The contact force points away from the tabletop."}}}:{})})});
        }
        throw new Error("Unexpected synthetic adaptive request");
      }
      if (command === "create_study_plan_lesson") {
        const input = args?.input as Record<string, unknown> | undefined;
        return {
          id: `lesson_mobile_fixture_${String(input?.nodeId)}_${String(input?.objectiveIndex ?? 0)}`,
          planId: input?.planId,
          planVersionId: input?.planVersionId,
          nodeId: input?.nodeId,
          objectiveIndex: input?.objectiveIndex ?? 0,
          style: "guided",
          knowledgeAuthorityJson: String(input?.knowledgeAuthorityJson ?? "{}"),
          sourceRevisionSnapshot: String(input?.sourceRevisionSnapshot ?? ""),
          promptText: String(input?.promptText ?? "Mobile lesson fixture"),
          answerDraft: "",
          hintCount: 0,
          turnCount: 0,
          turnStateJson: "{}",
          revision: 1,
          createdAt: now,
          updatedAt: now,
        };
      }
      return [];
    },
  },
});

useLearningPathsStore.setState({
  plans: [],
  activePlanId: planDetail.plan.id,
  activePlanDetail: planDetail,
  isLoading: false,
  error: null,
  createStudyPlan: async () => planDetail,
  selectPlan: async () => {
    useLearningPathsStore.setState({ activePlanId: planDetail.plan.id, activePlanDetail: planDetail });
    return planDetail;
  },
});

const params = new URLSearchParams(location.search);
if (params.has("model-only")) planDetail.version.knowledgeAuthority = { kind: "model-only" };
if (adaptiveFixture) {
  planDetail.version.nodes[0].title="Motion on a ramp";
  planDetail.version.nodes[1].title="Normal force and force components";
  planDetail.version.prerequisites=[{prerequisiteNodeId:"node_2",dependentNodeId:"node_1",support:"user",rationale:null,sourceRefIds:[]}];
  if(params.has("adaptive-chain")) {
    planDetail.version.nodes[2].title="Direction of gravity";
    planDetail.version.prerequisites.push({prerequisiteNodeId:"node_3",dependentNodeId:"node_1",support:"user",rationale:null,sourceRefIds:[]});
  }
  if(adaptiveLibrary){
    planDetail.version.knowledgeAuthority={kind:"library"} as StudyPlanDetail['version']['knowledgeAuthority'];
    planDetail.version.nodes[1].sourceRefIds=[adaptiveRef.id];
    planDetail.sourceRefs[adaptiveRef.id]={ref:adaptiveRef,status:"current",navigation:"unavailable"};
    planDetail.version.sourceScope={schemaVersion:1,selected:{documentIds:[adaptiveRef.documentId],extractIds:[],collectionIds:[],tagIds:[]},
      resolvedDocuments:[{documentId:adaptiveRef.documentId,title:adaptiveRef.documentTitle,sourceType:"pdf",revision:"forces-r1",
        revisionKind:"content-hash",extractIds:[],isAiExcluded:false,isLocalOnly:false}],
      frozenAt:now,indexCompleteness:"unavailable",limitations:[]};
  }
  if(adaptiveGraphFixture){
    planDetail.version.nodes[2].title="Private unrelated topic";
    planDetail.version.prerequisites=[];
    if(adaptiveLibrary)planDetail.version.nodes[0].sourceRefIds=[adaptiveRef.id];
    if(params.has("graph-no-candidates"))planDetail.version.nodes[1].sourceRefIds=[];
  }
  if(params.has("mixed-review-fixture")) {
    for(const n of planDetail.version.nodes.slice(1, adaptiveLibrary?2:3)) {
      recordLessonPractice(planDetail,n,'gap',['An earlier different exercise.'],Date.now()-3*PRACTICE_DAY,true);
    }
  }
  useLLMProvidersStore.setState({providers:adaptiveLocal ? [{
    id:"adaptive-fixture",name:"Ollama",provider:"ollama",model:"lfm3-vl:latest",baseUrl:"http://127.0.0.1:11434",
    enabled:true,apiKey:"",temperature:0.7,maxTokens:8092,contextWindowTokens:131072,contextWindowPreset:"128k",
  }] : params.has("muse-fixture") ? [{id:"muse-fixture",name:"OpenRouter",provider:"openrouter",
    model:"meta/muse-ember-1.1:free",enabled:true,apiKey:"fixture-only",temperature:0.2,maxTokens:3000,
  }] : [{id:"adaptive-fixture",name:"OpenAI",provider:"openai",model:params.has("alternate-tutor-model")?"other-test-model":"gpt-4o",
    enabled:true,apiKey:"fixture-only",temperature:0.2,maxTokens:3000}]});
}

if (params.has("new-revision")) planDetail.plan.revision++;
if (params.has("language")) {
  useSettingsStore.setState(({ settings }) => ({ settings: {
    ...settings,
    languageLearning: { enabled: true, suggestionsEnabled: true, showUnavailableProviders: true },
  }}));
}
if (params.has("linked-language")) planDetail.plan.languageProfileId = "spanish";
const startView: StudyPlansView = params.get("view") === "history"
  ? { name: "assessment-history" }
  : params.get("view") === "runner"
    ? { name: "attempt-runner", attemptId: activeAttempt.attempt.id, fromHistory: true }
    : params.get("view") === "plan-home"
      ? { name: "plan-home", planId: planDetail.plan.id }
      : params.get("view") === "editor"
        ? { name: "plan", planId: planDetail.plan.id }
        : { name: "home" };

function StudyPlanSurface() {
  const surface = params.get("view");
  if (surface === "visual-layout") return <VisualLessonSample onBack={()=>location.assign(location.pathname)}/>;
  if (surface === "inline-visual") {
    const mode = params.get("kind");
    const visual = mode && ["molecule", "caffeine", "water", "benzene"].includes(mode) ? {kind:"molecule",molecule: mode === "molecule" ? "ethanol" : mode} :
      mode === "incline" ? {kind:"incline",angle:30,forces:"both"} :
      mode === "reported" ? {kind:"graph",labels:["Machine Language","Virtual Computer","OS & Language Implementation","User Program"],edges:[[0,1],[1,2],[2,3]]} :
      {kind:"quadratic",a:1,b:0,c:0};
    const ticks = String.fromCharCode(96).repeat(3);
    return <StudyPlansScrollContainer className="p-4" data-study-plans-scroll="inline">
      <div style={{maxWidth:620}}><AssistantResponseContent content={["The drawing:",...(mode==="reported"?[ticks,"plethora-visual"]:[ticks+"plethora-visual"]),JSON.stringify(visual),ticks,"It stays in the chat."].join("\n")}/></div>
    </StudyPlansScrollContainer>;
  }

  if (surface === "question-editor") {
    return (
      <>
        <StudyPlansScrollContainer data-study-plans-scroll="question-editor-background">
          <div className="p-4" />
        </StudyPlansScrollContainer>
        <QuestionEditor
          initialQuestion={questions[0].question as AssessmentQuestion}
          availableSourceRefs={[]}
          onSave={async () => undefined}
          onClose={() => undefined}
        />
      </>
    );
  }

  if (surface === "assessment-controls") {
    return (
      <StudyPlansScrollContainer className="p-4 sm:p-6 space-y-6" data-study-plans-scroll="assessment-controls">
        <BlueprintQuotaControls config={assessmentConfig} onChange={() => undefined} />
        <ConfidenceSelector value={undefined} onChange={() => undefined} />
      </StudyPlansScrollContainer>
    );
  }

  return <StudyPlansTab initialView={startView} />;
}

function ShellControls() {
  const navRef = useRef<HTMLElement>(null);
  const audioRef = useRef<HTMLElement>(null);
  const assistantRef = useRef<HTMLButtonElement>(null);
  const [viewport, setViewport] = useState(readAssistantViewport);
  useEffect(() => {
    const update = () => setViewport(readAssistantViewport());
    const rootObserver = new MutationObserver(update);
    rootObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["style", "class"] });
    window.addEventListener("resize", update);
    window.visualViewport?.addEventListener("resize", update);
    return () => {
      rootObserver.disconnect();
      window.removeEventListener("resize", update);
      window.visualViewport?.removeEventListener("resize", update);
    };
  }, []);
  const audioVisible = params.has("audio");
  usePublishBottomControls({
    viewport,
    navRef,
    audioRef,
    audioVisible,
    pillRef: assistantRef,
    pillVisible: true,
    blocked: false,
    fullscreen: false,
  });

  return (
    <>
      {audioVisible && <aside ref={audioRef} aria-label="Audio dock" style={{ position: "fixed", right: 0, bottom: 56, left: 0, height: 64, zIndex: 999 }}>Audio dock</aside>}
      <div className="mobile-assistant-layer" style={{ top: 0, height: "100dvh" }}>
        <div className="mobile-assistant-pill-position" style={{ bottom: 64 }}>
          <button ref={assistantRef} type="button" className="mobile-assistant-pill">Assistant</button>
        </div>
      </div>
      <nav ref={navRef} className="mobile-bottom-nav" aria-label="Main navigation" style={{ height: 56 }}>
        <button type="button" className="mobile-nav-item">Study Plans</button>
      </nav>
    </>
  );
}

function Harness() {
  useVisualViewport();
  return (
    <ThemeProvider>
      <PresentationProvider>
        <BottomControlsGeometryProvider>
          <div className="adaptive-shell-root" style={{ "--shell-mobile-nav-height": "56px" } as CSSProperties}>
            <main className="mobile-main-content">
              <StudyPlanSurface />
            </main>
            <ShellControls />
          </div>
        </BottomControlsGeometryProvider>
      </PresentationProvider>
    </ThemeProvider>
  );
}

createRoot(document.getElementById("root")!).render(<Harness />);
