/**
 * Main Study Plan Editor aggregate view.
 *
 * Implements specifications from:
 * - openspec/planning/study-plans-assessments-program/05-UX-SPECIFICATION.md §4.3
 * - openspec/changes/establish-persistent-study-plans/tasks.md (C1-T09)
 */

import React, { useState, useEffect, useRef, useId, useMemo } from 'react';
import {
  ArrowLeft,
  FloppyDisk,
  CheckCircle,
  ArrowSquareOut,
  Warning,
  Clock,
  GitDiff,
  ListNumbers,
  FileText,
  SpinnerGap,
  Trash,
  Sparkle,
  Link,
  GraduationCap,
  PencilSimple,
} from '@phosphor-icons/react';
import { useLearningPathsStore } from '../../stores/learningPathsStore';
import type {
  StudyPlanDetail,
  StudyPlanVersionNode,
  PlanPrerequisite,
  NodeActivity,
  SaveStudyPlanDraftInput,
} from '../../types/learningPaths';
import type { StudySourceResolution } from '../../types/studySource';
import type { StudyGenerationJob } from '../../lib/study-plans/generation/types';
import {
  cancelStudyGenerationJob,
  recoverInterruptedStudyJobs,
  listStudyGenerationJobs,
} from '../../api/study-generation';
import { updateStudyPlanLanguageLinkage } from '../../api/study-plans';
import {
  LanguageProfileSection,
  PlanLanguageDisclosure,
  type StudyPlanLanguageLinkage,
} from './LanguageProfileSection';
import { PlanOutline } from './PlanOutline';
import { LearnerEvidenceSection } from './LearnerEvidenceSection';
import { PlanNodeEditor } from './PlanNodeEditor';
import { PlanSourceList } from './PlanSourceList';
import { PlanVersionDiff } from './PlanVersionDiff';
import { PlanVersionHistory, type PlanVersionSummary } from './PlanVersionHistory';
import { CurriculumGenerator } from './CurriculumGenerator';
import { StudyJobRecoveryList } from './StudyJobRecoveryList';
import { StudyPlanProgress } from './evidence/StudyPlanProgress';
import type { StudyPlanProgressProps } from './evidence/StudyPlanProgress';
import { practiceScope } from '../../lib/study-plans/delayedPractice';
import { adaptivePrerequisites } from '../../lib/study-plans/graph/adaptation';
import { AdaptiveGraphPanel } from './graph/AdaptiveGraphPanel';
import { StudyPlanGraphView } from './graph/StudyPlanGraphView';
import {
  StudyPlanOutlineModeSwitch,
  type OutlineViewMode,
} from './graph/StudyPlanGraphToolbar';
import {
  loadStudyPlanGraphPrefs,
  saveStudyPlanGraphPrefs,
} from '../../lib/study-plans/graph/persistence';
import type { KnowledgeGapView } from '../../types/learningEvidence';
import { orderStudyPlan } from '../../lib/study-plans/topology';
import { openStudySource } from '../../lib/study-plans/openStudySource';
import { resolveAndVerifySources } from '../../lib/study-plans/addSourcesAndVerify';
import { SourceScopePicker } from './SourceScopePicker';
import { LessonView } from './lessons/LessonView';
import { DelayedPracticePanel, IndependentPracticeDialog } from './lessons/DelayedPracticePanel';
import { GoalLessonStart } from './lessons/GoalLessonStart';
import { LessonContinuityPanel } from './lessons/LessonContinuityPanel';
import {
  continuationTopic, continuityKey, loadContinuity, saveContinuity,
  type LessonContinuity, type TopicDisposition,
} from '../../lib/study-plans/lessonContinuity';
import type { SelectedSourceScope } from '../../types/studySource';
import { useTabId } from '../common/Tabs/TabContent';
import { Button } from '../md3/Button';
import { useDialogFocus } from '../md3/Dialog';
import { StudyPlansScrollContainer } from './StudyPlansScrollContainer';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { studyErrorMessage } from '../../lib/study-plans/studyErrorMessage';
import { AssessmentList } from './assessments/AssessmentList';
import { StudyReadingControls, useStudyReading } from './reading/StudyReadingControls';
import { StudyQueueView } from './queue/StudyQueueView';
import { startGuidedSegment } from '../../lib/study-plans/reading/trailController';
import { getAssessmentBlueprintRevision, listAssessmentBlueprints } from '../../api/assessment-blueprints';
import { WebResearchPanel } from './WebResearchPanel';
import type { AssessmentConfigV1 } from '../../types/assessmentQuestions';
import { t as translateRecentFeature, useI18n } from "../../lib/i18n";


export interface StudyPlanEditorProps {
  planDetail: StudyPlanDetail;
  initialNodeId?: string;
  openLessonInitially?: boolean;
  onBack: () => void;
  onOpenSource?: (sourceRefId: string, resolution?: StudySourceResolution) => void;
  onOpenPlanHome?: () => void;
  onOpenAssessmentBuilder?: (planId: string, versionId: string, blueprintRevisionId?: string, initialConfig?: AssessmentConfigV1, initialTitle?: string) => void;
  onPrepareAssessment?: StudyPlanProgressProps['onPrepareAssessment'];
  onProposeCards?: (gap: KnowledgeGapView) => void;
  /** C7-T03 diagnostic host slot rendered inside the generation preview. */
  diagnosticSlot?: React.ReactNode;
}

type EditorTab = 'outline' | 'sources' | 'assessments' | 'diff' | 'history' | 'progress';

export const StudyPlanEditor: React.FC<StudyPlanEditorProps> = ({
  planDetail,
  initialNodeId,
  openLessonInitially = false,
  onBack,
  onOpenSource,
  onOpenPlanHome,
  onOpenAssessmentBuilder,
  onPrepareAssessment,
  onProposeCards,
  diagnosticSlot,
}) => {
    useI18n();
    const originTabId = useTabId();
  const ignorePlanTitleBlurRef = useRef(false);
  const planTitleErrorId = useId();
  const selectPlan = useLearningPathsStore((state) => state.selectPlan);
  const renamePlanAction = useLearningPathsStore((state) => state.renamePlan);
  const saveDraftAction = useLearningPathsStore((s) => s.saveDraft);
  const publishVersionAction = useLearningPathsStore((s) => s.publishVersion);
  const discardDraftAction = useLearningPathsStore((s) => s.discardDraft);
  const setNodeActivityAction = useLearningPathsStore((s) => s.setNodeActivity);

  const [activeTab, setActiveTab] = useState<EditorTab>('outline');
  const [outlineMode, setOutlineMode] = useState<OutlineViewMode>(
    () => loadStudyPlanGraphPrefs(planDetail.plan.id).outlineMode
  );

  useEffect(() => {
    setOutlineMode(loadStudyPlanGraphPrefs(planDetail.plan.id).outlineMode);
  }, [planDetail.plan.id]);

  const handleOutlineModeChange = (nextMode: OutlineViewMode) => {
    setOutlineMode(nextMode);
    saveStudyPlanGraphPrefs(planDetail.plan.id, { outlineMode: nextMode });
  };

  // Draft editing state
  const isDraft = planDetail.version.state === 'draft';
  const [nodes, setNodes] = useState<StudyPlanVersionNode[]>(planDetail.version.nodes);
  const [prerequisites, setPrerequisites] = useState<PlanPrerequisite[]>(
    planDetail.version.prerequisites
  );
  const assessmentConfigForTopic = (nodeId: string): AssessmentConfigV1 => {
    const node = nodes.find((item) => item.nodeId === nodeId);
    return {
      schemaVersion: 1,
      mode: 'exam',
      requestedCount: 10,
      typeWeights: { 'single-select': 4, 'multi-select': 2, cloze: 2, 'short-answer': 2, essay: 1 },
      difficultyWeights: { 1: 1, 2: 3, 3: 4, 4: 2, 5: 1 },
      topicTargets: [{ nodeId, conceptId: node?.conceptId || null, weight: 1 }],
      timeLimitSeconds: 1800,
      knowledgePolicy: 'source-only',
      excludedQuestionFingerprints: [],
      pointsByKind: { 'single-select': 1, 'multi-select': 1, cloze: 1, 'short-answer': 2, essay: 8 },
    };
  };
  const orderedStudyNodes = orderStudyPlan(nodes, prerequisites);
  const learningOrder = orderedStudyNodes.ok
    ? orderedStudyNodes.value.orderedNodes
    : [...nodes].filter((node) => node.included).sort((a, b) => a.position - b.position);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    planDetail.version.nodes.find((node) => node.nodeId === initialNodeId)?.nodeId ??
    planDetail.version.nodes[0]?.nodeId ?? null
  );

  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [saveSuccessNotice, setSaveSuccessNotice] = useState<string | null>(null);
  const [isEditingPlanTitle, setIsEditingPlanTitle] = useState(false);
  const [planTitleDraft, setPlanTitleDraft] = useState(planDetail.plan.title);
  const [isRenamingPlanTitle, setIsRenamingPlanTitle] = useState(false);
  const [planTitleError, setPlanTitleError] = useState<string | null>(null);

  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);
  const [showPublishDiffModal, setShowPublishDiffModal] = useState(false);
  const [lockConflictsAcknowledged, setLockConflictsAcknowledged] = useState(false);

  // Optional language profile linkage (plan-level, independent of draft edits).
  const [languageLinkage, setLanguageLinkage] = useState<StudyPlanLanguageLinkage>({
    languageProfileId: planDetail.plan.languageProfileId ?? null,
    targetProficiency: planDetail.plan.targetProficiency ?? null,
    languageFocus: planDetail.plan.languageFocus ?? null,
  });
  const [isSavingLinkage, setIsSavingLinkage] = useState(false);

  // Curriculum generator & interrupted jobs state
  const [isGeneratorOpen, setIsGeneratorOpen] = useState(false);
  const [recoveryJob, setRecoveryJob] = useState<StudyGenerationJob>();
  const [isVerifyPanelOpen, setIsVerifyPanelOpen] = useState(false);
  const [verifyScope, setVerifyScope] = useState<SelectedSourceScope>({
    documentIds: [],
    extractIds: [],
    collectionIds: [],
    tagIds: [],
  });
  const [isVerifying, setIsVerifying] = useState(false);
  const [independentPractice, setIndependentPractice] = useState<{versionId:string; nodeId:string}|null>(null);
  const independentTopic = independentPractice?.versionId===planDetail.version.id && !isDirty
    ? planDetail.version.nodes.find(node => node.nodeId===independentPractice.nodeId && practiceScope(planDetail,node))
    : undefined;
  const [showLessonModal, setShowLessonModal] = useState(() =>
    openLessonInitially && planDetail.version.nodes.some((node) => node.nodeId === initialNodeId && node.included)
  );
  const lessonDialogRef = useDialogFocus(Boolean(showLessonModal && selectedNodeId),
    () => setShowLessonModal(false), undefined, { priority: 100 });
  const learningKey = continuityKey(planDetail);
  const [graphRevision, setGraphRevision] = useState(0);
  const personalPrerequisites = useMemo(() => adaptivePrerequisites(planDetail).slice(planDetail.version.prerequisites.length),
    [planDetail, graphRevision]);
  const [learningProgress, setLearningProgress] = useState(() => ({
    detail: planDetail, state: loadContinuity(planDetail), error: false,
  }));
  const diskContinuity = useMemo(() => loadContinuity(planDetail), [planDetail]);
  const continuity = learningProgress.detail === planDetail ? learningProgress.state : diskContinuity;
  const rememberContinuity = (state: LessonContinuity) => {
    setLearningProgress({ detail: planDetail, state, error: !saveContinuity(planDetail, state) });
  };
  const resumeTopic = continuationTopic(planDetail, learningOrder, continuity);
  const unfinishedNodes = learningOrder.filter((node) => {
    const activity = planDetail.activityByNodeId[node.nodeId] ?? 'not-started';
    return !Object.hasOwn(continuity.topics, node.nodeId) && activity !== 'completed' && activity !== 'skipped';
  });
  const nextStudyNode = unfinishedNodes.find(node => node.nodeId === continuity.last)
    ?? unfinishedNodes.find((node) => node.sourceRefIds.some((refId) => planDetail.sourceRefs[refId]?.status !== 'missing')
  ) ?? unfinishedNodes[0];
  const isContinuingTopic = nextStudyNode &&
    planDetail.activityByNodeId[nextStudyNode.nodeId] === 'in-progress';
  const nextStudySourceRefId = nextStudyNode?.sourceRefIds.find(
    (refId) => planDetail.sourceRefs[refId]?.status !== 'missing'
  );
  const nextStudySourceTitle = nextStudySourceRefId
    ? planDetail.sourceRefs[nextStudySourceRefId]?.ref?.documentTitle
    : undefined;

  useEffect(() => {
    if (!openLessonInitially || !initialNodeId
        || !planDetail.version.nodes.some(node => node.included && node.nodeId === initialNodeId)) return;
    const stored = loadContinuity(planDetail);
    if (stored.last === initialNodeId) return;
    const state = { ...stored, last: initialNodeId };
    setLearningProgress({ detail: planDetail, state, error: !saveContinuity(planDetail, state) });
  // The tab-entry ride-along is recorded once per explicit initial topic and plan revision.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [learningKey, openLessonInitially, initialNodeId]);
  const draftVersionId = planDetail.plan.draftVersionId;
  const [interruptedJobs, setInterruptedJobs] = useState<StudyGenerationJob[]>([]);

  useEffect(() => {
    let active = true;
    if (!draftVersionId || isGeneratorOpen) return;
    void recoverInterruptedStudyJobs()
      .then(() => listStudyGenerationJobs(draftVersionId))
      .then((jobs) => {
        if (active) setInterruptedJobs(jobs.filter((job) => job.kind === 'curriculum' &&
          (job.status === 'interrupted' || job.status === 'failed')));
      })
      .catch(() => {
        if (active) setInterruptedJobs([]);
      });
    return () => { active = false; };
  }, [draftVersionId, isGeneratorOpen]);

  useEffect(() => {
    if (initialNodeId && planDetail.version.nodes.some((node) => node.nodeId === initialNodeId)) {
      setSelectedNodeId(initialNodeId);
      setActiveTab('outline');
    }
  }, [initialNodeId, planDetail.version.nodes]);

  // Sync state if planDetail props change from store
  useEffect(() => {
    setNodes(planDetail.version.nodes);
    setPrerequisites(planDetail.version.prerequisites);
    setIsDirty(false);
  }, [planDetail.version.id, planDetail.version.state, planDetail.plan.revision]);

  useEffect(() => {
    setLanguageLinkage({
      languageProfileId: planDetail.plan.languageProfileId ?? null,
      targetProficiency: planDetail.plan.targetProficiency ?? null,
      languageFocus: planDetail.plan.languageFocus ?? null,
    });
  }, [
    planDetail.plan.id,
    planDetail.plan.revision,
    planDetail.plan.languageProfileId,
    planDetail.plan.targetProficiency,
    planDetail.plan.languageFocus,
  ]);

  useEffect(() => {
    if (!isEditingPlanTitle) setPlanTitleDraft(planDetail.plan.title);
  }, [isEditingPlanTitle, planDetail.plan.id, planDetail.plan.title]);

  useEffect(() => {
    if (!isEditingPlanTitle) ignorePlanTitleBlurRef.current = false;
  }, [isEditingPlanTitle]);

  const handleNodesChange = (updatedNodes: StudyPlanVersionNode[]) => {
    setNodes(updatedNodes);
    setIsDirty(true);
    setSaveSuccessNotice(null);
    setErrorBanner(null);
  };

  const handlePrerequisitesChange = (updatedPrereqs: PlanPrerequisite[]) => {
    setPrerequisites(updatedPrereqs);
    setIsDirty(true);
    setSaveSuccessNotice(null);
    setErrorBanner(null);
  };

  const handleRenamePlanTitle = async () => {
        if (isRenamingPlanTitle) return;
    const title = planTitleDraft.trim();
    if (!title) {
      setPlanTitleError('Enter a title for this plan.');
      return;
    }
    if (title === planDetail.plan.title) {
      setIsEditingPlanTitle(false);
      setPlanTitleError(null);
      return;
    }

    setIsRenamingPlanTitle(true);
    setPlanTitleError(null);
    setErrorBanner(null);
    try {
      await renamePlanAction({
        planId: planDetail.plan.id,
        title,
        expectedTitle: planDetail.plan.title,
        expectedPlanRevision: planDetail.plan.revision,
      });
      setPlanTitleDraft(title);
      setIsEditingPlanTitle(false);
      setSaveSuccessNotice('Plan title updated.');
    } catch (err: unknown) {
      setErrorBanner(studyErrorMessage(err, translateRecentFeature("studyPlans.ui.could-not-rename-the-plan-yo.abedee54")));
    } finally {
      setIsRenamingPlanTitle(false);
    }
  };

  const handleNodeUpdate = (updatedNode: StudyPlanVersionNode) => {
    const updated = nodes.map((n) => (n.nodeId === updatedNode.nodeId ? updatedNode : n));
    handleNodesChange(updated);
  };

  const handleStartLesson = (nodeId: string) => {
    if (!planDetail.version.nodes.some(node => node.included && node.nodeId === nodeId)) return;
    rememberContinuity({ ...continuity, last: nodeId });
    setSelectedNodeId(nodeId);
    setShowLessonModal(true);
  };

  const setLessonDisposition = (nodeId: string, disposition?: TopicDisposition) => {
    const topics = { ...continuity.topics };
    if (disposition) topics[nodeId] = disposition;
    else delete topics[nodeId];
    const state = { ...continuity, topics };
    if (disposition) {
      const currentPosition = learningOrder.findIndex(node => node.nodeId === nodeId);
      const next = continuationTopic(planDetail, learningOrder.slice(currentPosition + 1), state)
        ?? continuationTopic(planDetail, learningOrder, state);
      state.last = next?.nodeId ?? null;
    }
    rememberContinuity(state);
    if (disposition) setShowLessonModal(false);
  };

  const handleLessonPractice = (nodeId: string) => {
    const topic = nodes.find((node) => node.nodeId === nodeId);
    const authority = planDetail.version.knowledgeAuthority;
    setShowLessonModal(false);
    onOpenAssessmentBuilder?.(planDetail.plan.id, planDetail.version.id, undefined, {
      ...assessmentConfigForTopic(nodeId),
      mode: 'practice',
      timeLimitSeconds: null,
      knowledgePolicy: authority.kind === 'model-only' ? 'model-only' : 'source-only',
    }, translateRecentFeature('studyPlans.lesson.practiceTitle', { topic: topic?.title ?? planDetail.plan.title }));
  };

  const handleReadingCheck = async (nodeId: string) => {
    const { plan, version } = planDetail;
    const candidates = await listAssessmentBlueprints(plan.id).catch(() => []);
    const readyChecks = candidates.filter((row) => row.state === 'ready' && row.lifecycle === 'active' &&
      row.mode === 'practice' && row.questionCount <= 5 && row.currentRevisionId).slice(0, 6);
    const prepared = await Promise.all(readyChecks.map(({ currentRevisionId }) =>
      getAssessmentBlueprintRevision(currentRevisionId!).catch(() => null),
    ));
    const existing = prepared.find((entry) => entry?.revision.planVersionId === version.id &&
      entry.revision.config.knowledgePolicy === 'source-only' && entry.revision.config.topicTargets.length === 1 &&
      entry.revision.config.topicTargets[0].nodeId === nodeId);
    if (existing) {
      onOpenAssessmentBuilder?.(plan.id, version.id, existing.revision.id);
      return;
    }
    const topic = nodes.find((node) => node.nodeId === nodeId);
    onOpenAssessmentBuilder?.(plan.id, version.id, undefined, {
      ...assessmentConfigForTopic(nodeId),
      mode: 'practice', requestedCount: 3, timeLimitSeconds: null,
      typeWeights: { 'single-select': 2, 'multi-select': 0, cloze: 1, 'short-answer': 0, essay: 0 },
    }, translateRecentFeature('studyPlans.lesson.practiceTitle', { topic: topic?.title ?? plan.title }));
  };
  const reading = useStudyReading(planDetail, originTabId, onOpenAssessmentBuilder ? (id) => void handleReadingCheck(id) : undefined);
  const readingAssignmentFor = (topicId: string, documentId: string) =>
    reading.trail?.manifest.assignments.find((item) => item.topicId === topicId && item.documentId === documentId);

  const handleOpenSource = (refId: string, resolution = planDetail.sourceRefs[refId]) => {
    if (onOpenSource) {
      onOpenSource(refId, resolution);
      return;
    }
    if (!resolution) {
      setErrorBanner(translateRecentFeature("studyPlans.ui.the-saved-source-reference-i.5489a372"));
      return;
    }
    void openStudySource(resolution, {
      allowCoarseNavigationOnStale: true,
      returnContext: { originPlanId: planDetail.plan.id, originTabId: originTabId ?? undefined },
    }).then((result) => {
      if (result.success === false) setErrorBanner(result.message);
    }, () => setErrorBanner(translateRecentFeature("studyPlans.ui.could-not-open-the-source.764e3856")));
  };

  const handleVerifySources = async () => {
        if (isVerifying) return;
    setIsVerifying(true);
    setErrorBanner(null);
    try {
      const updated = await resolveAndVerifySources(
        planDetail.plan.id,
        planDetail.plan.revision,
        verifyScope
      );
      setIsVerifyPanelOpen(false);
      setSaveSuccessNotice('Sources added. The draft is now Library Only; ground each topic with verified references before publishing.');
      void selectPlan(updated.plan.id, updated.version.id)
        .catch(() => setErrorBanner(translateRecentFeature("studyPlans.ui.could-not-reload-the-saved-d.dc93c7ff")));
    } catch (err: unknown) {
      setErrorBanner(studyErrorMessage(err, translateRecentFeature("studyPlans.ui.could-not-verify-sources-che.11dc35cc")));
    } finally {
      setIsVerifying(false);
    }
  };

  const handleSaveLanguageLinkage = async () => {
    if (isSavingLinkage) return;
    setIsSavingLinkage(true);
    setErrorBanner(null);
    try {
      await updateStudyPlanLanguageLinkage(
        planDetail.plan.id,
        languageLinkage.languageProfileId,
        languageLinkage.targetProficiency,
        languageLinkage.languageFocus?.freeText?.trim()
          ? { freeText: languageLinkage.languageFocus.freeText.trim() }
          : null
      );
      setSaveSuccessNotice('Language profile settings saved.');
      void selectPlan(planDetail.plan.id, planDetail.version.id)
        .catch(() => setErrorBanner(translateRecentFeature("studyPlans.ui.could-not-reload-the-saved-d.dc93c7ff")));
    } catch (err: unknown) {
      setErrorBanner(studyErrorMessage(err, 'Could not save language profile settings.'));
    } finally {
      setIsSavingLinkage(false);
    }
  };

  const handleActivityChange = async (nodeId: string, activity: NodeActivity) => {
  try {
      await setNodeActivityAction(
        planDetail.plan.id,
        nodeId,
        activity,
        planDetail.plan.revision
      );
    } catch (err: any) {
      setErrorBanner(studyErrorMessage(err, translateRecentFeature("studyPlans.ui.could-not-update-topic-activ.c110d150")));
    }
  };

  const handleBeginLearning = async () => {
    if (!nextStudyNode) return;
    setSelectedNodeId(nextStudyNode.nodeId);
    if ((planDetail.activityByNodeId[nextStudyNode.nodeId] ?? 'not-started') !== 'in-progress') {
      await handleActivityChange(nextStudyNode.nodeId, 'in-progress');
    }
    if (nextStudySourceRefId) {
      handleOpenSource(nextStudySourceRefId);
    } else {
      setActiveTab('sources');
    }
  };

  const handleSaveDraft = async () => {
        if (!isDraft) return;

    // Validate DAG before saving
    const dagResult = orderStudyPlan(nodes, prerequisites);
    if (!dagResult.ok) {
      setErrorBanner(
        dagResult.error.code === 'dependency_cycle' ? 'Remove the circular prerequisite before saving.' : 'Check that the prerequisite links point to included topics.'
      );
      return;
    }

    setIsSaving(true);
    setErrorBanner(null);

    const input: SaveStudyPlanDraftInput = {
      planId: planDetail.plan.id,
      expectedDraftRevision: planDetail.plan.revision,
      nodes,
      prerequisites,
    };

    try {
      await saveDraftAction(input);
      setIsDirty(false);
      setSaveSuccessNotice('Draft saved successfully.');
    } catch (err: any) {
      setErrorBanner(studyErrorMessage(err, translateRecentFeature("studyPlans.ui.could-not-save-the-draft-you.01b4a43f")));
    } finally {
      setIsSaving(false);
    }
  };

  const handlePublishClick = () => {
    // Validate DAG first
    const dagResult = orderStudyPlan(nodes, prerequisites);
    if (!dagResult.ok) {
      setErrorBanner(
        dagResult.error.code === 'dependency_cycle' ? 'Remove the circular prerequisite before publishing.' : 'Check that the prerequisite links point to included topics.'
      );
      return;
    }

    setErrorBanner(null);
    setShowPublishDiffModal(true);
  };

  const handleConfirmPublish = async () => {
        setIsPublishing(true);
    setErrorBanner(null);

    try {
      const saved = isDirty
        ? await saveDraftAction({
          planId: planDetail.plan.id,
          expectedDraftRevision: planDetail.plan.revision,
          nodes,
          prerequisites,
        })
        : planDetail;

      await publishVersionAction(
        saved.plan.id,
        saved.version.id,
        saved.plan.revision
      );

      setShowPublishDiffModal(false);
      setIsDirty(false);
      setSaveSuccessNotice('Plan version published successfully.');
    } catch (err: any) {
      setErrorBanner(studyErrorMessage(err, translateRecentFeature("studyPlans.ui.could-not-publish-the-plan-y.2e3bab06")));
    } finally {
      setIsPublishing(false);
    }
  };

  const handleConfirmDiscard = async () => {
        setShowDiscardConfirm(false);
    setErrorBanner(null);
    try {
      await discardDraftAction(planDetail.plan.id, planDetail.plan.revision);
      setSaveSuccessNotice('Draft discarded.');
    } catch (err: any) {
      setErrorBanner(studyErrorMessage(err, translateRecentFeature("studyPlans.ui.could-not-discard-the-draft.fe68e3f9")));
    }
  };

  const selectedNode = nodes.find((n) => n.nodeId === selectedNodeId) || nodes[0] || null;

  // Build version summaries
  const versionHistoryList: PlanVersionSummary[] = [
    {
      id: planDetail.version.id,
      version: planDetail.version.version,
      state: planDetail.version.state,
      createdBy: planDetail.version.createdBy,
      createdAt: planDetail.version.createdAt,
      publishedAt: planDetail.version.publishedAt,
      nodeCount: planDetail.version.nodes.length,
    },
  ];

  return (
    <StudyPlansScrollContainer
      className={`${
        activeTab === 'outline' && outlineMode === 'graph' ? 'max-w-[1600px]' : 'max-w-6xl'
      } mx-auto p-4 sm:p-6 space-y-6`}
      data-study-plans-scroll="editor"
    >
      {/* Top Header Row */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-surface-200 dark:border-surface-700">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <Button
            variant="text"
            size="iconSm"
            onClick={onBack}
            aria-label={translateRecentFeature("studyPlans.ui.back-to-study-plans-list.f9fc181a")}
          >
            <ArrowLeft size={18} />
          </Button>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap mb-0.5">
              <span
                className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                  isDraft
                    ? 'border-amber-500/30 text-amber-600 dark:text-amber-400 bg-amber-500/10'
                    : 'border-emerald-500/30 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10'
                }`}
              >
                {isDraft ? 'Draft v' + planDetail.version.version : 'Published v' + planDetail.plan.currentVersion}
              </span>
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border border-surface-300 dark:border-surface-600 text-surface-600 dark:text-surface-400">
                {planDetail.plan.depth}
              </span>
              {isDirty && (
                <span className="text-[10px] font-bold text-amber-500 dark:text-amber-400">
                  {translateRecentFeature("studyPlans.ui.unsaved-changes.090ba1c3")}</span>
              )}
          </div>

            {isEditingPlanTitle ? (
              <>
                <h1 className="text-xl font-bold text-surface-900 dark:text-surface-100">
                  <input
                    autoFocus
                    type="text"
                    maxLength={120}
                    value={planTitleDraft}
                    aria-label={translateRecentFeature("studyPlans.ui.plan-title.a3e107c5")}
                    aria-invalid={Boolean(planTitleError)}
                    aria-describedby={planTitleError ? planTitleErrorId : undefined}
                    disabled={isRenamingPlanTitle}
                    onChange={(event) => {
                      setPlanTitleDraft(event.target.value);
                      setPlanTitleError(null);
                    }}
                    onBlur={() => {
                      if (ignorePlanTitleBlurRef.current) {
                        ignorePlanTitleBlurRef.current = false;
                        return;
                      }
                      void handleRenamePlanTitle();
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault();
                        event.currentTarget.blur();
                      } else if (event.key === 'Escape') {
                        event.preventDefault();
                        ignorePlanTitleBlurRef.current = true;
                        setPlanTitleDraft(planDetail.plan.title);
                        setPlanTitleError(null);
                        setIsEditingPlanTitle(false);
                      }
                    }}
                    className="w-full max-w-[32rem] rounded-md border border-primary/60 bg-surface-50 px-2 py-1 text-xl font-bold text-surface-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary dark:bg-surface-800 dark:text-surface-100"
                  />
                </h1>
                {planTitleError && (
                  <span id={planTitleErrorId} role="alert" className="mt-1 block text-xs font-normal text-error">
                    {planTitleError}
                  </span>
                )}
              </>
            ) : (
              <h1 className="text-xl font-bold text-surface-900 dark:text-surface-100">
                <button
                  type="button"
                  onClick={() => {
                    setPlanTitleDraft(planDetail.plan.title);
                    setPlanTitleError(null);
                    setIsEditingPlanTitle(true);
                  }}
                  aria-label={translateRecentFeature("studyPlans.ui.rename-plan-var0.5966dbac", {var0: planDetail.plan.title})}
                  title={translateRecentFeature("studyPlans.ui.click-to-edit-plan-title.50ee893e")}
                  className="group inline-flex max-w-full items-baseline gap-1.5 rounded-sm text-left hover:text-primary dark:hover:text-primary-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <span className="break-words">{planDetail.plan.title}</span>
                  <PencilSimple
                    size={14}
                    aria-hidden="true"
                    className="shrink-0 self-center text-surface-500 opacity-70 transition-opacity group-hover:opacity-100"
                  />
                </button>
              </h1>
            )}
            <p className="text-xs text-surface-500 line-clamp-1">{planDetail.plan.goal}</p>
        </div>
      </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2 flex-wrap self-end sm:self-center">
          {onOpenPlanHome && (
            <Button
              variant="outlined"
              size="sm"
              onClick={onOpenPlanHome}
              aria-label={translateRecentFeature("studyPlans.ui.open-plan-home.a934fae5")}
            >
              <ListNumbers size={16} />
              <span>{translateRecentFeature("studyPlans.ui.plan-home.de5b1d7a")}</span>
            </Button>
          )}
          {selectedNodeId && nodes.some((node) => node.nodeId === selectedNodeId && node.included) && (
                <Button
                  variant="outlined"
                  size="sm"
                  onClick={() => handleStartLesson(selectedNodeId)}
                  disabled={isVerifying}
                  aria-label={translateRecentFeature("studyPlans.ui.start-lesson-for-the-selecte.9618b7ab")}
                >
                  <Sparkle size={16} />
                  <span>{translateRecentFeature("studyPlans.ui.start-lesson.a198f27f")}</span>
                </Button>
              )}
          {isDraft && (
            <>
              {planDetail.version.knowledgeAuthority.kind !== 'library' && (
                <Button
                  variant="outlined"
                  size="sm"
                  onClick={() => setIsVerifyPanelOpen((open) => !open)}
                  disabled={isVerifying}
                  aria-label={isVerifyPanelOpen ? translateRecentFeature("studyPlans.ui.close-verification.6fc3d488") : translateRecentFeature("studyPlans.ui.add-sources-and-verify.448fd354")}
                >
                  <Link size={16} />
                  <span>{isVerifyPanelOpen ? translateRecentFeature("studyPlans.ui.close-verification.6fc3d488") : translateRecentFeature("studyPlans.ui.add-sources-and-verify.448fd354")}</span>
                </Button>
              )}
              {planDetail.plan.currentVersion > 0 && (
                <Button
                  variant="text"
                  size="sm"
                  onClick={() => setShowDiscardConfirm(true)}
                >
                  <Trash size={16} />
                  <span>{translateRecentFeature("studyPlans.ui.discard-draft.539f3389")}</span>
                </Button>
              )}

              <Button
                variant="outlined"
                size="sm"
                onClick={() => { setRecoveryJob(undefined); setIsGeneratorOpen(true); }}
                aria-label={translateRecentFeature("studyPlans.ui.regenerate-curriculum.61c71813")}
              >
                <Sparkle size={16} />
                <span>{translateRecentFeature("aiLearning.regenerate")}</span>
              </Button>

              <Button
                variant="tonal"
                size="sm"
                disabled={!isDirty || isSaving}
                onClick={handleSaveDraft}
              >
                {isSaving ? <SpinnerGap size={16} className="animate-spin" /> : <FloppyDisk size={16} />}
                <span>{isSaving ? translateRecentFeature("studyPlans.ui.saving.24ab8181") : translateRecentFeature("studyPlans.ui.save-draft.b400769b")}</span>
              </Button>

              <Button
                variant="filled"
                size="sm"
                onClick={handlePublishClick}
                disabled={isPublishing}
              >
                <CheckCircle size={16} />
                <span>{translateRecentFeature("studyPlans.ui.review-publish.6034871a")}</span>
              </Button>
            </>
          )}
          {onOpenAssessmentBuilder && (
            <Button
              variant="outlined"
              size="sm"
              onClick={() => setActiveTab('assessments')}
              aria-label={translateRecentFeature("studyPlans.ui.open-assessments-for-this-st.b05cf47e")}
            >
              <GraduationCap size={16} />
              <span>{translateRecentFeature("studyPlans.ui.assessments.72386a0c")}</span>
            </Button>
          )}
      </div>
    </div>

      {/* Optional Language Profile Linkage */}
      <PlanLanguageDisclosure key={planDetail.plan.id} profileId={planDetail.plan.languageProfileId ?? null}>
        <LanguageProfileSection
          value={languageLinkage}
          onChange={setLanguageLinkage}
          disabled={isSavingLinkage}
        />
        <div className="flex items-center justify-end gap-2">
          <Button
            variant="tonal"
            size="sm"
            disabled={isSavingLinkage}
            onClick={() => void handleSaveLanguageLinkage()}
          >
            {isSavingLinkage ? (
              <SpinnerGap size={16} className="animate-spin" />
            ) : (
              <CheckCircle size={16} />
            )}
            <span>
              {isSavingLinkage ? 'Saving…' : 'Save language settings'}
            </span>
          </Button>
        </div>
      </PlanLanguageDisclosure>

      {isVerifyPanelOpen && (
        <section aria-label={translateRecentFeature("studyPlans.ui.add-sources-and-verify.448fd354")} className="rounded-xl border border-surface-200 dark:border-surface-700 bg-surface-50 dark:bg-surface-800 p-4 space-y-3">
          <div className="text-xs text-surface-600 dark:text-surface-300">
            {translateRecentFeature("studyPlans.ui.select-library-material-to-g.b7a218f3")}<strong>{translateRecentFeature("studyPlans.ui.library-only.3ec89751")}</strong> {translateRecentFeature("studyPlans.ui.source-only-publishing-still.488e9938")}</div>
          <SourceScopePicker selectedScope={verifyScope} onChange={setVerifyScope} maxDocuments={24} />
          <div className="flex justify-end gap-2">
            <Button variant="text" size="sm" onClick={() => setIsVerifyPanelOpen(false)} disabled={isVerifying}>
              {translateRecentFeature("common.cancel")}</Button>
            <Button variant="filled" size="sm" onClick={handleVerifySources} disabled={isVerifying}>
              {isVerifying ? <SpinnerGap size={16} className="animate-spin" /> : <CheckCircle size={16} />}
              <span>{isVerifying ? translateRecentFeature("studyPlans.ui.verifying.e4b76586") : translateRecentFeature("studyPlans.ui.switch-to-library-only.18d98d8b")}</span>
            </Button>
          </div>
        </section>
      )}

      {showLessonModal && selectedNodeId && (
        <div
          className="adaptive-dialog-layer bg-black/50 backdrop-blur-sm"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget) setShowLessonModal(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            ref={lessonDialogRef}
            tabIndex={-1}
            aria-label={planDetail.version.nodes.find((node) => node.nodeId === selectedNodeId)?.title ?? translateRecentFeature("i18nAudit.ui.lesson.e576e3fa")}
            className="adaptive-dialog-panel adaptive-dialog-centered study-plans-dialog-wide study-plans-visual-dialog w-full max-w-[1500px] overflow-y-auto rounded-3xl"
          >
            <LessonView
              key={JSON.stringify([learningKey, selectedNodeId])}
              planDetail={planDetail}
              nodeId={selectedNodeId}
              onClose={() => setShowLessonModal(false)}
              onHandoff={onOpenAssessmentBuilder ? () => handleLessonPractice(selectedNodeId) : undefined}
              onStartingPointChoice={(choice) => setLessonDisposition(selectedNodeId, choice)}
            />
          </div>
        </div>
      )}

      {independentTopic&&<IndependentPracticeDialog
        key={JSON.stringify([learningKey,independentTopic.nodeId,practiceScope(planDetail,independentTopic)])}
        detail={planDetail} topic={independentTopic} onClose={()=>setIndependentPractice(null)} />}
      <DelayedPracticePanel key={planDetail.version.id} detail={planDetail} />
      {!isDirty && <GoalLessonStart key={learningKey} detail={planDetail} onStart={handleStartLesson}/>}
      <LessonContinuityPanel state={continuity} topics={learningOrder} resume={resumeTopic}
        onOpen={handleStartLesson} onPractice={onOpenAssessmentBuilder ? handleLessonPractice : undefined}
        canPractice={topic => planDetail.version.knowledgeAuthority.kind === 'model-only'
          || topic.sourceRefIds.some(id => planDetail.sourceRefs[id]?.status === 'current')}
        onRestore={nodeId => setLessonDisposition(nodeId)}
        error={learningProgress.detail === planDetail && learningProgress.error} />
      <StudyReadingControls detail={planDetail} topic={selectedNode} reading={reading} />

      {!isDraft && (
        nextStudyNode ? (
          <section
            aria-labelledby="study-plan-next-step"
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl border border-primary-500/30 bg-primary-500/5"
          >
            <div className="min-w-0">
              <h2 id="study-plan-next-step" className="text-sm font-semibold text-surface-900 dark:text-surface-100">
                {isContinuingTopic ? translateRecentFeature("studyPlans.ui.continue-with.f1636321") : translateRecentFeature("studyPlans.ui.start-with.746fa57e")} {nextStudyNode.title}
              </h2>
              <p className="mt-1 text-xs text-surface-600 dark:text-surface-300">
                {nextStudySourceRefId
                  ? isContinuingTopic
                    ? translateRecentFeature("i18nAudit.ui.continue-with-var0-then-sele.f9b45d3c", {var0: nextStudySourceTitle || translateRecentFeature("i18nAudit.ui.the-first-linked-source.6d082472")})
                    : translateRecentFeature("i18nAudit.ui.open-var0-to-study-the-topic.646a7093", {var0: nextStudySourceTitle || translateRecentFeature("i18nAudit.ui.the-first-linked-source.6d082472")})
                  : translateRecentFeature("studyPlans.ui.this-topic-has-no-linked-sou.9f1bf469")}
              </p>
            </div>
            <Button
              variant="filled"
              size="sm"
              onClick={() => void handleBeginLearning()}
              aria-label={nextStudySourceRefId
                ? translateRecentFeature("i18nAudit.ui.open-a-source-and-start-var0.580f7a3d", {var0: nextStudyNode.title})
                : translateRecentFeature("studyPlans.ui.browse-plan-source-material.75ca0a97")}
              className="flex-shrink-0"
            >
              <ArrowSquareOut size={16} />
              <span>{nextStudySourceRefId ? translateRecentFeature("audio.openSource") : translateRecentFeature("studyPlans.ui.browse-sources.c7e5e594")}</span>
            </Button>
          </section>
        ) : Object.keys(continuity.topics).length > 0 ? (
          <p className="text-sm text-surface-500">
            Remaining topics set aside? Restore them from Lesson progress to put them back on your path.
          </p>
        ) : (
          <div role="status" className="flex items-start gap-2 p-4 rounded-xl border border-emerald-500/25 bg-emerald-500/5 text-sm">
            <CheckCircle size={18} weight="fill" className="mt-0.5 text-emerald-600 dark:text-emerald-400" />
            <div>
              <p className="font-semibold text-surface-900 dark:text-surface-100">{translateRecentFeature("studyPlans.ui.no-topics-left-to-start.ece386fd")}</p>
              <p className="mt-1 text-xs text-surface-600 dark:text-surface-300">
                {translateRecentFeature("studyPlans.ui.select-any-topic-to-review-i.7545d8e9")}</p>
            </div>
          </div>
        )
      )}

      <LearnerEvidenceSection planDetail={planDetail} />

      {/* Interrupted Jobs Recovery Banner */}
      {interruptedJobs.length > 0 && (
        <StudyJobRecoveryList
          jobs={interruptedJobs}
          onResumeJob={(job) => { setRecoveryJob(job); setIsGeneratorOpen(true); }}
          onCancelJob={async (job) => {
                        try {
              await cancelStudyGenerationJob(job.id, job.cancellationEpoch ?? 0);
              setInterruptedJobs((prev) => prev.filter((j) => j.id !== job.id));
            } catch (err: any) {
              setErrorBanner(studyErrorMessage(err, translateRecentFeature("studyPlans.ui.could-not-discard-the-genera.0a2993b5")));
            }
          }}
        />
      )}

      {/* Notifications */}
      {errorBanner && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-600 dark:text-red-400 flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2">
            <Warning size={16} className="flex-shrink-0" />
            <span>{errorBanner}</span>
        </div>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            className="text-red-600 dark:text-red-400 font-bold hover:underline"
          >
            {translateRecentFeature("queue.dismiss")}</button>
      </div>
      )}

      {saveSuccessNotice && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-600 dark:text-emerald-400 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle size={16} weight="fill" />
            <span>{saveSuccessNotice}</span>
        </div>
          <button
            type="button"
            onClick={() => setSaveSuccessNotice(null)}
            className="text-emerald-600 dark:text-emerald-400 font-bold hover:underline"
          >
            {translateRecentFeature("queue.dismiss")}</button>
      </div>
      )}

      {/* Navigation tabs */}
      <div
        role="tablist"
        aria-label={translateRecentFeature("studyPlans.ui.editor-sections.114f21bf")}
        className="study-plan-editor-tabs flex items-center gap-1 border-b border-surface-200 dark:border-surface-700 text-xs font-semibold"
        data-horizontal-scroll="editor-sections"
      >
        <button
          role="tab"
          aria-selected={activeTab === 'outline'}
          onClick={() => setActiveTab('outline')}
          className={`min-h-11 flex-none whitespace-nowrap flex items-center gap-1.5 px-3 sm:px-4 py-2 border-b-2 transition-colors ${
            activeTab === 'outline'
              ? 'border-primary-500 text-primary-600 dark:text-primary-400'
              : 'border-transparent text-surface-500 hover:text-surface-800 dark:hover:text-surface-200'
          }`}
        >
          <ListNumbers size={16} />
          <span>{translateRecentFeature("studyPlans.ui.curriculum-outline.e2d63533")}</span>
        </button>

        <button
          role="tab"
          aria-selected={activeTab === 'sources'}
          onClick={() => setActiveTab('sources')}
          className={`min-h-11 flex-none whitespace-nowrap flex items-center gap-1.5 px-3 sm:px-4 py-2 border-b-2 transition-colors ${
            activeTab === 'sources'
              ? 'border-primary-500 text-primary-600 dark:text-primary-400'
              : 'border-transparent text-surface-500 hover:text-surface-800 dark:hover:text-surface-200'
          }`}
        >
          <FileText size={16} />
          <span>{translateRecentFeature("studyPlans.ui.source-material.51387c69")}</span>
        </button>

        <button
          role="tab"
          aria-selected={activeTab === 'assessments'}
          onClick={() => setActiveTab('assessments')}
          className={`min-h-11 flex-none whitespace-nowrap flex items-center gap-1.5 px-3 sm:px-4 py-2 border-b-2 transition-colors ${
            activeTab === 'assessments'
              ? 'border-primary-500 text-primary-600 dark:text-primary-400'
              : 'border-transparent text-surface-500 hover:text-surface-800 dark:hover:text-surface-200'
          }`}
        >
          <GraduationCap size={16} />
          <span>{translateRecentFeature("studyPlans.ui.assessments.72386a0c")}</span>
        </button>

        <button
          role="tab"
          aria-selected={activeTab === 'diff'}
          onClick={() => setActiveTab('diff')}
          className={`min-h-11 flex-none whitespace-nowrap flex items-center gap-1.5 px-3 sm:px-4 py-2 border-b-2 transition-colors ${
            activeTab === 'diff'
              ? 'border-primary-500 text-primary-600 dark:text-primary-400'
              : 'border-transparent text-surface-500 hover:text-surface-800 dark:hover:text-surface-200'
          }`}
        >
          <GitDiff size={16} />
          <span>{translateRecentFeature("studyPlans.ui.version-diff.4b3d2659")}</span>
        </button>

        <button
          role="tab"
          aria-selected={activeTab === 'history'}
          onClick={() => setActiveTab('history')}
          className={`min-h-11 flex-none whitespace-nowrap flex items-center gap-1.5 px-3 sm:px-4 py-2 border-b-2 transition-colors ${
            activeTab === 'history'
              ? 'border-primary-500 text-primary-600 dark:text-primary-400'
              : 'border-transparent text-surface-500 hover:text-surface-800 dark:hover:text-surface-200'
          }`}
        >
          <Clock size={16} />
          <span>{translateRecentFeature("studyPlans.ui.version-history.515f4514")}</span>
        </button>

        <button
          role="tab"
          aria-selected={activeTab === 'progress'}
          onClick={() => setActiveTab('progress')}
          className={`min-h-11 flex-none whitespace-nowrap flex items-center gap-1.5 px-3 sm:px-4 py-2 border-b-2 transition-colors ${
            activeTab === 'progress'
              ? 'border-primary-500 text-primary-600 dark:text-primary-400'
              : 'border-transparent text-surface-500 hover:text-surface-800 dark:hover:text-surface-200'
          }`}
        >
          <CheckCircle size={16} />
          <span>{translateRecentFeature("studyPlans.ui.evidence-gaps.55db3f5b")}</span>
        </button>
    </div>

      {/* Main Tab Panels */}
      {activeTab === 'outline' && (
        outlineMode === 'queue' ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <StudyPlanOutlineModeSwitch mode="queue" onChangeMode={handleOutlineModeChange} />
            </div>
            <StudyQueueView
              planDetail={planDetail}
              onStartGuidedReading={(entry, overview) => {
                void startGuidedSegment(planDetail, entry, overview, originTabId, () => {
                  void selectPlan(planDetail.plan.id, planDetail.version.id);
                });
              }}
              onInspectNode={(nodeId) => {
                setSelectedNodeId(nodeId);
                handleOutlineModeChange('list');
              }}
              onOpenGraph={() => handleOutlineModeChange('graph')}
              onOpenAssessments={() => setActiveTab('assessments')}
            />
          </div>
        ) : outlineMode === 'graph' ? (
          <div className="min-w-0 space-y-3">
          {isDirty ? <p className="text-sm text-muted-foreground">{translateRecentFeature("studyPlans.adaptiveGraph.saveDraft")}</p>
            : planDetail.version.nodes.filter(n => n.included && n.nodeId === selectedNode?.nodeId).map(n =>
              <AdaptiveGraphPanel key={JSON.stringify([learningKey,n.nodeId,n.title,n.learningObjectives,n.sourceRefIds])}
                detail={planDetail} node={n} onLinksChange={()=>setGraphRevision(x=>x+1)}/>)}
          <StudyPlanGraphView
            planDetail={planDetail}
            nodes={nodes}
            prerequisites={prerequisites}
            personalPrerequisites={isDirty ? undefined : personalPrerequisites}
            selectedNodeId={selectedNodeId}
            onSelectNode={setSelectedNodeId}
            onChangeNodes={handleNodesChange}
            onChangeNode={handleNodeUpdate}
            onChangePrerequisites={handlePrerequisitesChange}
            onChangeActivity={handleActivityChange}
            onStartLesson={handleStartLesson}
            onStartPractice={onOpenAssessmentBuilder ? handleLessonPractice : undefined}
            onStartIndependentPractice={nodeId=>setIndependentPractice({versionId:planDetail.version.id,nodeId})}
            canStartIndependentPractice={nodeId=>!isDirty&&planDetail.version.nodes.some(node=>
              node.nodeId===nodeId&&practiceScope(planDetail,node)!==null)}
            readingActionLabel={(topicId, documentId) => (documentId ? readingAssignmentFor(topicId, documentId) : reading.canOpen(topicId))
              ? reading.label(topicId) : undefined}
            onOpenReading={(topicId, documentId) => void reading.open(topicId, documentId ? readingAssignmentFor(topicId, documentId)?.id : undefined)}
            readingBusy={Boolean(reading.status)}
            onOpenSource={handleOpenSource}
            isReadOnly={!isDraft}
            mode="graph"
            onChangeMode={handleOutlineModeChange}
          />
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <StudyPlanOutlineModeSwitch mode="list" onChangeMode={handleOutlineModeChange} />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left: Outline column */}
              <div className="lg:col-span-5 space-y-4">
                <h3 className="text-xs font-bold text-surface-500 uppercase tracking-wider">
                  {translateRecentFeature("studyPlans.ui.topics.a27dccec")}{nodes.filter((n) => n.included).length})
                </h3>
                <PlanOutline
                  nodes={nodes}
                  prerequisites={prerequisites}
                  selectedNodeId={selectedNodeId}
                  activityByNodeId={planDetail.activityByNodeId}
                  onSelectNode={setSelectedNodeId}
                  onChangeNodes={handleNodesChange}
                  onChangeNode={handleNodeUpdate}
                  onStartLesson={handleStartLesson}
                  onOpenReading={(topicId) => void reading.open(topicId)}
                  readingActionLabel={(topicId) => reading.canOpen(topicId) ? reading.label(topicId) : undefined}
                  isReadOnly={!isDraft}
                />
              </div>

              {/* Right: Selected Node Editor */}
              <div className="lg:col-span-7 space-y-3">
                {selectedNode && reading.canOpen(selectedNode.nodeId) && (
                  <Button variant="tonal" size="sm" disabled={Boolean(reading.status)} onClick={() => void reading.open(selectedNode.nodeId)}>
                    {reading.label(selectedNode.nodeId)}
                  </Button>
                )}
                {selectedNode ? (
                  <PlanNodeEditor
                    node={selectedNode}
                    allNodes={nodes}
                    prerequisites={prerequisites}
                    activity={planDetail.activityByNodeId[selectedNode.nodeId] || 'not-started'}
                    sourceResolutions={planDetail.sourceRefs}
                    onChangeNode={handleNodeUpdate}
                    onChangePrerequisites={handlePrerequisitesChange}
                    onChangeActivity={(act) => handleActivityChange(selectedNode.nodeId, act)}
                    onOpenSource={handleOpenSource}
                    isReadOnly={!isDraft}
                  />
                ) : (
                  <div className="py-12 text-center text-xs text-surface-500">
                    {translateRecentFeature("studyPlans.ui.select-a-topic-from-the-outl.905db99b")}</div>
                )}
              </div>
            </div>
          </div>
        )
      )}

      {activeTab === 'sources' && (
        <div className="max-w-3xl space-y-4">
          <h3 className="text-sm font-bold text-surface-900 dark:text-surface-100">
            {translateRecentFeature("studyPlans.ui.source-material.51387c69")}</h3>
          {planDetail.version.knowledgeAuthority.kind === 'model-only' ? (
            <WebResearchPanel
              planId={planDetail.plan.id}
              planVersionId={planDetail.version.id}
            />
          ) : (
            <PlanSourceList
              sourceRefIds={Object.keys(planDetail.sourceRefs)}
              sourceResolutions={planDetail.sourceRefs}
              onOpenSource={handleOpenSource}
              isReadOnly={true}
            />
          )}
      </div>
      )}

      {activeTab === 'assessments' && (
        <AssessmentList
          planId={planDetail.plan.id}
          topics={nodes.filter((node) => node.included).map((node) => ({ nodeId: node.nodeId, title: node.title }))}
          onCreateNew={() => onOpenAssessmentBuilder?.(planDetail.plan.id, planDetail.version.id)}
          onCreateForTopic={(nodeId) => onOpenAssessmentBuilder?.(
            planDetail.plan.id,
            planDetail.version.id,
            undefined,
            assessmentConfigForTopic(nodeId),
            `${planDetail.plan.title} — ${nodes.find((node) => node.nodeId === nodeId)?.title || 'Topic'} Assessment`,
          )}
          onSelectBlueprint={(blueprintId, revisionId) => onOpenAssessmentBuilder?.(
            planDetail.plan.id,
            planDetail.version.id,
            revisionId || blueprintId,
          )}
        />
      )}

      {activeTab === 'diff' && (
        <div className="max-w-3xl space-y-4">
          <h3 className="text-sm font-bold text-surface-900 dark:text-surface-100">
            {translateRecentFeature("studyPlans.ui.changes-from-baseline.7ce0785d")}</h3>
          <PlanVersionDiff
            diff={planDetail.version.changeSummary}
            lockConflictsAcknowledged={lockConflictsAcknowledged}
            onAcknowledgeLockConflicts={() =>
              setLockConflictsAcknowledged(!lockConflictsAcknowledged)
            }
          />
      </div>
      )}

      {activeTab === 'history' && (
        <div className="max-w-3xl space-y-4">
          <h3 className="text-sm font-bold text-surface-900 dark:text-surface-100">
            {translateRecentFeature("studyPlans.ui.version-timeline.e1bb8da3")}</h3>
          <PlanVersionHistory
            versions={versionHistoryList}
            activeVersionId={planDetail.version.id}
            onSelectVersion={() => {}}
            canCreateDraft={!isDraft}
          />
      </div>
      )}

      {activeTab === 'progress' && (
        <div className="max-w-3xl space-y-4">
          <h3 className="text-sm font-bold text-surface-900 dark:text-surface-100">
            {translateRecentFeature("studyPlans.ui.demonstrated-evidence-gaps.3699aec3")}</h3>
          <StudyPlanProgress
            planId={planDetail.plan.id}
            nodeTitles={Object.fromEntries(nodes.map((n) => [n.nodeId, n.title]))}
            onPrepareAssessment={isDraft ? undefined : onPrepareAssessment}
            onOpenSource={(refId) => {
              if (refId) handleOpenSource(refId);
            }}
            onOpenLesson={handleStartLesson}
            onProposeCards={onProposeCards}
          />
      </div>
      )}

      {/* Discard Confirmation Dialog */}
      <ConfirmDialog
        isOpen={showDiscardConfirm}
        onClose={() => setShowDiscardConfirm(false)}
        onConfirm={handleConfirmDiscard}
        title={translateRecentFeature("studyPlans.ui.discard-active-draft.653213a3")}
        message={translateRecentFeature("studyPlans.ui.this-will-remove-your-uncomm.064e5740")}
        confirmLabel={translateRecentFeature("studyPlans.ui.discard-draft.539f3389")}
        variant="danger"
      />

      {/* Publish Diff Modal */}
      {showPublishDiffModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="publish-dialog-title"
          className="adaptive-dialog-layer bg-black/50 backdrop-blur-sm"
        >
          <div className="adaptive-dialog-panel adaptive-dialog-centered study-plans-dialog-wide w-full max-w-xl overflow-y-auto p-4 sm:p-6 rounded-2xl bg-surface-0 dark:bg-surface-850 shadow-2xl border border-surface-200 dark:border-surface-700 space-y-4">
            <h2 id="publish-dialog-title" className="text-lg font-bold text-surface-900 dark:text-surface-100">{translateRecentFeature("studyPlans.ui.publish-version-var0.49ca8b53", {var0: planDetail.plan.currentVersion + 1})}</h2>
            <p className="text-xs text-surface-500">
              {translateRecentFeature("studyPlans.ui.publishing-will-seal-this-ve.89264e01")}</p>

            <PlanVersionDiff
              diff={planDetail.version.changeSummary}
              lockConflictsAcknowledged={lockConflictsAcknowledged}
              onAcknowledgeLockConflicts={() =>
                setLockConflictsAcknowledged(!lockConflictsAcknowledged)
              }
            />

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-surface-200 dark:border-surface-700">
              <Button
                variant="text"
                size="sm"
                onClick={() => setShowPublishDiffModal(false)}
                disabled={isPublishing}
              >
                {translateRecentFeature("common.cancel")}</Button>
              <Button
                variant="filled"
                size="sm"
                disabled={isPublishing}
                onClick={handleConfirmPublish}
              >
                {isPublishing && <SpinnerGap size={16} className="animate-spin" />}
                <span>{isPublishing ? translateRecentFeature("studyPlans.ui.publishing.3ef5cb82") : translateRecentFeature("studyPlans.ui.confirm-publish.e178d35f")}</span>
              </Button>
          </div>
        </div>
      </div>
      )}
      {/* Curriculum Generator Modal */}
      {isGeneratorOpen && (
        <CurriculumGenerator
          planDetail={planDetail}
          isOpen={isGeneratorOpen}
          recoveryJob={recoveryJob}
          onOpenSource={(refId) => handleOpenSource(refId)}
          diagnosticSlot={diagnosticSlot}
          onClose={() => {
            setIsGeneratorOpen(false);
            void selectPlan(planDetail.plan.id).catch(() => setErrorBanner(translateRecentFeature("studyPlans.ui.could-not-reload-the-saved-d.dc93c7ff")));
          }}
          onSuccess={(updatedDetail) => {
            setIsGeneratorOpen(false);
            setNodes(updatedDetail.version.nodes);
            setPrerequisites(updatedDetail.version.prerequisites);
            setSaveSuccessNotice('Curriculum updated successfully.');
            void selectPlan(updatedDetail.plan.id, updatedDetail.version.id)
              .catch(() => setErrorBanner(translateRecentFeature("studyPlans.ui.could-not-reload-the-saved-d.dc93c7ff")));
          }}
        />
      )}
    </StudyPlansScrollContainer>
  );
};
