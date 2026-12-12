import React, { useMemo, useState } from 'react';
import { BookOpenCheck, CalendarClock, CheckCircle2, Plus, Trash2 } from 'lucide-react';
import {
  computeNextRevisionStep,
  DEFAULT_REVISION_INTERVALS,
  examSchema,
  formatLocalizedDate,
  formatNumber,
  formatTemplate,
  getDueRevisionPlans,
  getExamCountdownDays,
  localizeValidationMessage,
  revisionPlanSchema,
  sanitizeIntervals,
  t,
  toDateKey,
  toLocalizedDigits,
  type RevisionPlan,
} from '../../../core/src';
import { EditorialCard, EmptyState, FeedbackBanner } from '../../../design-system/src';
import { useStudyCakeStore } from '../../../../apps/web/src/store/useStudyCakeStore';

export const RevisionLabView: React.FC = () => {
  const {
    language,
    subjects,
    exams,
    revisionPlans,
    addExam,
    deleteExam,
    addRevisionPlan,
    updateRevisionPlan,
    deleteRevisionPlan,
  } = useStudyCakeStore();

  const copy = t(language);
  const todayKey = toDateKey();
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  const [examTitle, setExamTitle] = useState('');
  const [examSubjectId, setExamSubjectId] = useState('');
  const [examDate, setExamDate] = useState(todayKey);
  const [examNote, setExamNote] = useState('');

  const [topic, setTopic] = useState('');
  const [revSubjectId, setRevSubjectId] = useState('');
  const [intervalsText, setIntervalsText] = useState(DEFAULT_REVISION_INTERVALS.join(', '));
  const [nextReviewDate, setNextReviewDate] = useState(todayKey);

  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s.name])), [subjects]);
  const duePlans = useMemo(() => getDueRevisionPlans(revisionPlans, todayKey), [revisionPlans, todayKey]);

  const handleCreateExam = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const parsed = examSchema.safeParse({
      subjectId: examSubjectId,
      title: examTitle,
      examDate,
      targetReadinessNote: examNote,
    });
    if (!parsed.success) {
      setFeedback({
        tone: 'error',
        message: parsed.error.issues[0]?.message
          ? localizeValidationMessage(parsed.error.issues[0].message, copy)
          : copy.revision.invalidExamMsg,
      });
      return;
    }
    try {
      await addExam(parsed.data);
      setExamTitle('');
      setExamNote('');
      setFeedback({
        tone: 'success',
        message: formatTemplate(copy.revision.examAddedMsg, { title: parsed.data.title }),
      });
    } catch (err) {
      setFeedback({ tone: 'error', message: err instanceof Error ? err.message : copy.common.syncFailed });
    }
  };

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const parsedIntervals = sanitizeIntervals(
      intervalsText
        .split(',')
        .map((x) => Number(x.trim()))
        .filter((n) => Number.isFinite(n) && n > 0)
    );
    const parsed = revisionPlanSchema.safeParse({
      subjectId: revSubjectId,
      topic,
      intervalsDays: parsedIntervals,
      nextReviewDate,
    });
    if (!parsed.success) {
      setFeedback({
        tone: 'error',
        message: parsed.error.issues[0]?.message
          ? localizeValidationMessage(parsed.error.issues[0].message, copy)
          : copy.revision.invalidPlanMsg,
      });
      return;
    }
    try {
      await addRevisionPlan({
        ...parsed.data,
        currentStepIndex: 0,
        lastReviewedDate: '',
        completedReviewsCount: 0,
      });
      setTopic('');
      setFeedback({
        tone: 'success',
        message: formatTemplate(copy.revision.planScheduledMsg, { topic: parsed.data.topic }),
      });
    } catch (err) {
      setFeedback({ tone: 'error', message: err instanceof Error ? err.message : copy.common.syncFailed });
    }
  };

  const handleMarkReviewed = async (plan: RevisionPlan) => {
    setFeedback(null);
    try {
      const advance = computeNextRevisionStep(plan, todayKey);
      await updateRevisionPlan(plan, advance);
      setFeedback({
        tone: 'success',
        message: formatTemplate(copy.revision.reviewedMsg, {
          topic: plan.topic,
          date: formatLocalizedDate(advance.nextReviewDate, language, 'medium'),
        }),
      });
    } catch (err) {
      setFeedback({ tone: 'error', message: err instanceof Error ? err.message : copy.common.syncFailed });
    }
  };

  const handleDeleteExam = async (id: string) => {
    setFeedback(null);
    try {
      await deleteExam(id);
    } catch (err) {
      setFeedback({ tone: 'error', message: err instanceof Error ? err.message : copy.common.syncFailed });
    }
  };

  const handleDeletePlan = async (id: string) => {
    setFeedback(null);
    try {
      await deleteRevisionPlan(id);
    } catch (err) {
      setFeedback({ tone: 'error', message: err instanceof Error ? err.message : copy.common.syncFailed });
    }
  };

  return (
    <div className="space-y-8">
      <div className="pb-5 border-b border-[#D8D0B9] dark:border-[#3F3C34]">
        <p className="text-xs font-medium text-[#5C584D] dark:text-[#C8C0AA]">{copy.revision.eyebrow}</p>
        <h1 className="mt-1 font-editorial text-3xl sm:text-4xl">{copy.revision.title}</h1>
        <p className="mt-2 text-xs text-[#5C584D] dark:text-[#C8C0AA]">{copy.revision.subtitle}</p>
      </div>

      {feedback && (
        <FeedbackBanner
          tone={feedback.tone}
          message={feedback.message}
          language={language}
          onDismiss={() => setFeedback(null)}
        />
      )}

      <EditorialCard warm>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-[#D8D0B9] dark:border-[#3F3C34]">
          <div className="flex items-center gap-2.5">
            <CalendarClock className="w-5 h-5" />
            <h2 className="font-editorial text-2xl">{copy.revision.examsHeading}</h2>
          </div>
          <span className="text-xs text-[#5C584D] dark:text-[#C8C0AA] tabular-nums">
            {formatNumber(exams.length, language)} {copy.revision.scheduledSuffix}
          </span>
        </div>

        <form onSubmit={handleCreateExam} className="mt-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
          <input
            type="text"
            placeholder={copy.revision.examTitlePlaceholder}
            value={examTitle}
            onChange={(e) => setExamTitle(e.target.value)}
            className="px-3 py-2 text-xs rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-white dark:bg-[#1B1A17]"
          />
          <select
            value={examSubjectId}
            onChange={(e) => setExamSubjectId(e.target.value)}
            aria-label={copy.revision.subjectLabel}
            className="px-3 py-2 text-xs rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-white dark:bg-[#1B1A17]"
          >
            <option value="">{copy.common.generalStudy}</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
          <input
            type="date"
            aria-label={copy.revision.examDateAria}
            value={examDate}
            onChange={(e) => setExamDate(e.target.value)}
            className="px-3 py-2 text-xs rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-white dark:bg-[#1B1A17]"
          />
          <button
            type="submit"
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F]"
          >
            {copy.revision.addExamBtn}
          </button>
        </form>

        {exams.length > 0 && (
          <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-4">
            {[...exams]
              .sort((a, b) => a.examDate.localeCompare(b.examDate))
              .map((ex) => {
                const daysLeft = getExamCountdownDays(ex, todayKey);
                return (
                  <div
                    key={ex.id}
                    className="p-4 rounded-lg bg-white dark:bg-[#24231F] border border-[#D8D0B9] dark:border-[#3F3C34] flex items-start justify-between gap-2"
                  >
                    <div>
                      <p className="text-sm font-semibold">{ex.title}</p>
                      <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA]">
                        {subjectMap.get(ex.subjectId) || copy.common.general} ·{' '}
                        {formatLocalizedDate(ex.examDate, language, 'medium')}
                      </p>
                      <p className="mt-2 font-editorial text-xl tabular-nums">
                        {daysLeft > 0
                          ? `${formatNumber(daysLeft, language)} ${copy.revision.daysLeftSuffix}`
                          : daysLeft === 0
                            ? copy.revision.examToday
                            : copy.revision.examCompleted}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteExam(ex.id)}
                      aria-label={`${copy.planner.deleteAriaPrefix} ${ex.title}`}
                      className="text-[#5C584D] hover:text-[#24231F]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
          </div>
        )}
      </EditorialCard>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <EditorialCard className="lg:col-span-4">
          <h2 className="font-editorial text-xl">{copy.revision.addTopicTitle}</h2>
          <form onSubmit={handleCreatePlan} className="mt-4 space-y-4">
            <div>
              <label htmlFor="rev-topic" className="block text-xs font-semibold mb-1">
                {copy.revision.topicNameLabel}
              </label>
              <input
                id="rev-topic"
                type="text"
                required
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder={copy.revision.topicPlaceholder}
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1] dark:bg-[#1B1A17]"
              />
            </div>

            <div>
              <label htmlFor="rev-subject" className="block text-xs font-semibold mb-1">
                {copy.revision.subjectLabel}
              </label>
              <select
                id="rev-subject"
                value={revSubjectId}
                onChange={(e) => setRevSubjectId(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1] dark:bg-[#1B1A17]"
              >
                <option value="">{copy.common.general}</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="rev-intervals" className="block text-xs font-semibold mb-1">
                {copy.revision.intervalsLabel}
              </label>
              <input
                id="rev-intervals"
                type="text"
                value={intervalsText}
                onChange={(e) => setIntervalsText(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1] dark:bg-[#1B1A17] tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="rev-first-date" className="block text-xs font-semibold mb-1">
                {copy.revision.firstReviewLabel}
              </label>
              <input
                id="rev-first-date"
                type="date"
                value={nextReviewDate}
                onChange={(e) => setNextReviewDate(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1] dark:bg-[#1B1A17]"
              />
            </div>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 text-xs font-semibold rounded-lg bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{copy.revision.scheduleBtn}</span>
            </button>
          </form>
        </EditorialCard>

        <div className="lg:col-span-8 space-y-5">
          <EditorialCard>
            <div className="flex items-center justify-between pb-3 border-b border-[#D8D0B9] dark:border-[#3F3C34]">
              <h2 className="font-editorial text-xl">
                {copy.revision.dueReviewTitle} ({formatNumber(duePlans.length, language)})
              </h2>
              <span className="text-xs text-[#5C584D] dark:text-[#C8C0AA]">{copy.revision.spacedRecallQueue}</span>
            </div>

            {revisionPlans.length === 0 ? (
              <div className="pt-4">
                <EmptyState title={copy.revision.emptyTitle} description={copy.revision.emptyDesc} />
              </div>
            ) : (
              <div className="divide-y divide-[#D8D0B9] dark:divide-[#3F3C34] mt-2">
                {[...revisionPlans]
                  .sort((a, b) => a.nextReviewDate.localeCompare(b.nextReviewDate))
                  .map((plan) => {
                    const isDue = plan.nextReviewDate <= todayKey;
                    const intervalsLabel = toLocalizedDigits(plan.intervalsDays.join(', '), language);
                    return (
                      <div key={plan.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <BookOpenCheck className="w-4 h-4 shrink-0" />
                            <p className="text-sm font-semibold truncate">{plan.topic}</p>
                          </div>
                          <p className="mt-1 text-xs text-[#5C584D] dark:text-[#C8C0AA] tabular-nums">
                            {subjectMap.get(plan.subjectId) || copy.common.general} · {copy.revision.nextPrefix}{' '}
                            {formatLocalizedDate(plan.nextReviewDate, language, 'medium')}
                            {isDue ? ` ${copy.revision.dueTag}` : ''} · {copy.revision.completedCountPrefix}{' '}
                            {formatNumber(plan.completedReviewsCount, language)}
                            {copy.revision.timesSuffix} · {copy.revision.intervalsPrefix} [{intervalsLabel}]
                            {copy.common.daysUnitShort}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleMarkReviewed(plan)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F]"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{copy.revision.markReviewedBtn}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeletePlan(plan.id)}
                            aria-label={`${copy.planner.deleteAriaPrefix} ${plan.topic}`}
                            className="p-2 text-[#5C584D] hover:text-[#24231F]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}
          </EditorialCard>
        </div>
      </div>
    </div>
  );
};
