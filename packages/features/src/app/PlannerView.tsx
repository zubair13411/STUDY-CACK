import React, { useMemo, useState } from 'react';
import { Calendar, Check, Plus, Search, Trash2 } from 'lucide-react';
import {
  addDaysToDateKey,
  formatLocalizedDate,
  formatMinutes,
  formatNumber,
  formatTemplate,
  getMonthGridDateKeys,
  getWeekDateKeys,
  localizeValidationMessage,
  sortTasksByAdaptivePriority,
  subjectSchema,
  summarizeTaskMeta,
  t,
  taskSchema,
  toDateKey,
  toLocalizedDigits,
  type StudyTask,
  type SubjectColorToken,
  type TaskKind,
  type TaskPriority,
  type TaskRecurrence,
  type TaskStatus,
} from '../../../core/src';
import { EditorialCard, EmptyState, FeedbackBanner } from '../../../design-system/src';
import { useStudyCakeStore } from '../../../../apps/web/src/store/useStudyCakeStore';

type PlannerMode = 'daily' | 'weekly' | 'monthly';

export const PlannerView: React.FC = () => {
  const { language, subjects, tasks, addSubject, deleteSubject, addTask, updateTask, deleteTask } = useStudyCakeStore();
  const copy = t(language);

  const todayKey = toDateKey();
  const [viewMode, setViewMode] = useState<PlannerMode>('daily');
  const [selectedDate, setSelectedDate] = useState(todayKey);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterSubject, setFilterSubject] = useState('all');
  const [filterStatus, setFilterStatus] = useState<'all' | TaskStatus>('all');
  const [filterPriority, setFilterPriority] = useState<'all' | TaskPriority>('all');

  const [feedback, setFeedback] = useState<{ tone: 'error' | 'success'; message: string } | null>(null);

  // Subject form
  const [showSubjectForm, setShowSubjectForm] = useState(false);
  const [subName, setSubName] = useState('');
  const [subCode, setSubCode] = useState('');
  const [subColor, setSubColor] = useState<SubjectColorToken>('butter');
  const [subTarget, setSubTarget] = useState(180);

  // Task form
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [kind, setKind] = useState<TaskKind>('task');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [dueDate, setDueDate] = useState(todayKey);
  const [scheduledDate, setScheduledDate] = useState(todayKey);
  const [estimatedMinutes, setEstimatedMinutes] = useState(45);
  const [recurrence, setRecurrence] = useState<TaskRecurrence>('none');
  const [savingTask, setSavingTask] = useState(false);

  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sortTasksByAdaptivePriority(
      tasks.filter((tItem) => {
        if (filterSubject !== 'all' && tItem.subjectId !== filterSubject) return false;
        if (filterStatus !== 'all' && tItem.status !== filterStatus) return false;
        if (filterPriority !== 'all' && tItem.priority !== filterPriority) return false;
        if (q && !tItem.title.toLowerCase().includes(q) && !tItem.notes.toLowerCase().includes(q)) return false;
        return true;
      }),
      todayKey
    );
  }, [tasks, filterSubject, filterStatus, filterPriority, searchQuery, todayKey]);

  const weekDays = useMemo(() => getWeekDateKeys(selectedDate), [selectedDate]);
  const monthGrid = useMemo(() => {
    const [y, m] = selectedDate.split('-').map(Number);
    return getMonthGridDateKeys(y, m - 1);
  }, [selectedDate]);

  const handleCreateSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const parsed = subjectSchema.safeParse({
      name: subName,
      code: subCode,
      colorToken: subColor,
      weeklyTargetMinutes: Number(subTarget),
    });
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      setFeedback({
        tone: 'error',
        message: issue ? localizeValidationMessage(issue.message, copy) : copy.planner.invalidSubject,
      });
      return;
    }
    try {
      await addSubject({ ...parsed.data, archived: false });
      setSubName('');
      setSubCode('');
      setShowSubjectForm(false);
      setFeedback({
        tone: 'success',
        message: formatTemplate(copy.planner.subjectAddedMsg, { name: parsed.data.name }),
      });
    } catch (err) {
      setFeedback({ tone: 'error', message: err instanceof Error ? err.message : copy.planner.subjectSaveError });
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const parsed = taskSchema.safeParse({
      subjectId,
      title,
      notes,
      kind,
      priority,
      status: 'todo',
      dueDate,
      scheduledDate,
      estimatedMinutes: Number(estimatedMinutes),
      recurrence,
    });
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      setFeedback({
        tone: 'error',
        message: issue ? localizeValidationMessage(issue.message, copy) : copy.planner.invalidTask,
      });
      return;
    }
    setSavingTask(true);
    try {
      await addTask(parsed.data);
      setTitle('');
      setNotes('');
      setFeedback({
        tone: 'success',
        message: formatTemplate(copy.planner.taskScheduledMsg, {
          title: parsed.data.title,
          date: formatLocalizedDate(parsed.data.scheduledDate, language, 'medium'),
        }),
      });
    } catch (err) {
      setFeedback({ tone: 'error', message: err instanceof Error ? err.message : copy.planner.taskCreateError });
    } finally {
      setSavingTask(false);
    }
  };

  const handleCycleStatus = async (task: StudyTask) => {
    setFeedback(null);
    const next: TaskStatus =
      task.status === 'todo' ? 'in_progress' : task.status === 'in_progress' ? 'completed' : 'todo';
    try {
      await updateTask(task, { status: next });

      if (next === 'completed' && task.recurrence !== 'none') {
        const step = task.recurrence === 'daily' ? 1 : 7;
        await addTask({
          subjectId: task.subjectId,
          title: task.title,
          notes: task.notes,
          kind: task.kind,
          priority: task.priority,
          status: 'todo',
          dueDate: addDaysToDateKey(task.dueDate, step),
          scheduledDate: addDaysToDateKey(task.scheduledDate, step),
          estimatedMinutes: task.estimatedMinutes,
          recurrence: task.recurrence,
        });
        setFeedback({
          tone: 'success',
          message: formatTemplate(copy.planner.recurringScheduledMsg, { title: task.title }),
        });
      }
    } catch (err) {
      setFeedback({ tone: 'error', message: err instanceof Error ? err.message : copy.common.syncFailed });
    }
  };

  const handleReschedule = async (task: StudyTask, newDate: string) => {
    setFeedback(null);
    try {
      await updateTask(task, { scheduledDate: newDate });
      setFeedback({
        tone: 'success',
        message: formatTemplate(copy.planner.movedMsg, {
          title: task.title,
          date: formatLocalizedDate(newDate, language, 'medium'),
        }),
      });
    } catch (err) {
      setFeedback({ tone: 'error', message: err instanceof Error ? err.message : copy.common.syncFailed });
    }
  };

  const handleDeleteSubject = async (id: string) => {
    setFeedback(null);
    try {
      await deleteSubject(id);
    } catch (err) {
      setFeedback({ tone: 'error', message: err instanceof Error ? err.message : copy.common.syncFailed });
    }
  };

  const handleDeleteTask = async (id: string) => {
    setFeedback(null);
    try {
      await deleteTask(id);
    } catch (err) {
      setFeedback({ tone: 'error', message: err instanceof Error ? err.message : copy.common.syncFailed });
    }
  };

  const dailyTasks = filteredTasks.filter((tItem) => tItem.scheduledDate === selectedDate);

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#D8D0B9] dark:border-[#3F3C34]">
        <div>
          <p className="text-xs font-medium text-[#5C584D] dark:text-[#C8C0AA]">{copy.planner.eyebrow}</p>
          <h1 className="mt-1 font-editorial text-3xl sm:text-4xl">{copy.planner.title}</h1>
        </div>
        <div className="inline-flex p-1 rounded-lg bg-[#F2E8C8]/70 dark:bg-[#2E2C26] border border-[#D8D0B9] dark:border-[#3F3C34] self-start">
          {(
            [
              { id: 'daily', label: copy.planner.modeDaily },
              { id: 'weekly', label: copy.planner.modeWeekly },
              { id: 'monthly', label: copy.planner.modeMonthly },
            ] as { id: PlannerMode; label: string }[]
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setViewMode(m.id)}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                viewMode === m.id
                  ? 'bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F]'
                  : 'text-[#34322D] dark:text-[#C8C0AA]'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {feedback && (
        <FeedbackBanner
          tone={feedback.tone}
          message={feedback.message}
          onDismiss={() => setFeedback(null)}
          language={language}
        />
      )}

      {/* Subject Strip */}
      <EditorialCard warm>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-editorial text-xl">
              {copy.planner.subjectsHeading} ({formatNumber(subjects.length, language)})
            </h2>
            <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA]">{copy.planner.subjectsSubtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => setShowSubjectForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F]"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{showSubjectForm ? copy.common.close : copy.planner.addSubjectBtn}</span>
          </button>
        </div>

        {showSubjectForm && (
          <form
            onSubmit={handleCreateSubject}
            className="mt-4 pt-4 border-t border-[#D8D0B9] dark:border-[#3F3C34] grid grid-cols-1 sm:grid-cols-4 gap-3"
          >
            <input
              type="text"
              placeholder={copy.planner.subjectNamePlaceholder}
              value={subName}
              onChange={(e) => setSubName(e.target.value)}
              className="px-3 py-2 text-xs rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-white dark:bg-[#1B1A17]"
            />
            <input
              type="text"
              placeholder={copy.planner.subjectCodePlaceholder}
              value={subCode}
              onChange={(e) => setSubCode(e.target.value)}
              className="px-3 py-2 text-xs rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-white dark:bg-[#1B1A17]"
            />
            <select
              value={subColor}
              onChange={(e) => setSubColor(e.target.value as SubjectColorToken)}
              className="px-3 py-2 text-xs rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-white dark:bg-[#1B1A17]"
            >
              <option value="butter">{copy.enums.subjectColor.butter}</option>
              <option value="charcoal">{copy.enums.subjectColor.charcoal}</option>
              <option value="sand">{copy.enums.subjectColor.sand}</option>
              <option value="olive">{copy.enums.subjectColor.olive}</option>
              <option value="clay">{copy.enums.subjectColor.clay}</option>
            </select>
            <div className="flex gap-2">
              <input
                type="number"
                min={0}
                max={4200}
                value={subTarget}
                onChange={(e) => setSubTarget(Number(e.target.value))}
                aria-label={copy.planner.weeklyTargetAria}
                className="w-24 px-3 py-2 text-xs rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-white dark:bg-[#1B1A17] tabular-nums"
              />
              <button
                type="submit"
                className="flex-1 px-3 py-2 text-xs font-semibold rounded-lg bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F]"
              >
                {copy.common.save}
              </button>
            </div>
          </form>
        )}

        {subjects.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-3">
            {subjects.map((sub) => (
              <div
                key={sub.id}
                className="flex items-center gap-3 px-3.5 py-2 rounded-lg bg-white dark:bg-[#24231F] border border-[#D8D0B9] dark:border-[#3F3C34] text-xs"
              >
                <span className="font-semibold">{sub.name}</span>
                {sub.code && <span className="text-[#5C584D] dark:text-[#C8C0AA]">{sub.code}</span>}
                <button
                  type="button"
                  onClick={() => void handleDeleteSubject(sub.id)}
                  aria-label={`${copy.planner.deleteAriaPrefix} ${sub.name}`}
                  className="text-[#5C584D] hover:text-[#24231F] dark:hover:text-white"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </EditorialCard>

      {/* Main Split: New Task Form + Calendar/Task List */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <EditorialCard className="lg:col-span-4">
          <h2 className="font-editorial text-xl">{copy.planner.newTaskTitle}</h2>
          <form onSubmit={handleCreateTask} className="mt-4 space-y-3.5">
            <div>
              <label htmlFor="task-title" className="block text-xs font-semibold mb-1">
                {copy.planner.taskTitleLabel}
              </label>
              <input
                id="task-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={copy.planner.taskTitlePlaceholder}
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1] dark:bg-[#1B1A17]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="task-subject" className="block text-xs font-semibold mb-1">
                  {copy.planner.subjectLabel}
                </label>
                <select
                  id="task-subject"
                  value={subjectId}
                  onChange={(e) => setSubjectId(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1] dark:bg-[#1B1A17]"
                >
                  <option value="">{copy.common.generalStudy}</option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="task-kind" className="block text-xs font-semibold mb-1">
                  {copy.planner.typeLabel}
                </label>
                <select
                  id="task-kind"
                  value={kind}
                  onChange={(e) => setKind(e.target.value as TaskKind)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1] dark:bg-[#1B1A17]"
                >
                  <option value="task">{copy.enums.taskKind.task}</option>
                  <option value="assignment">{copy.enums.taskKind.assignment}</option>
                  <option value="reading">{copy.enums.taskKind.reading}</option>
                  <option value="exam_prep">{copy.enums.taskKind.exam_prep}</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="task-priority" className="block text-xs font-semibold mb-1">
                  {copy.planner.priorityLabel}
                </label>
                <select
                  id="task-priority"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as TaskPriority)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1] dark:bg-[#1B1A17]"
                >
                  <option value="low">{copy.enums.taskPriority.low}</option>
                  <option value="medium">{copy.enums.taskPriority.medium}</option>
                  <option value="high">{copy.enums.taskPriority.high}</option>
                </select>
              </div>
              <div>
                <label htmlFor="task-mins" className="block text-xs font-semibold mb-1">
                  {copy.planner.estMinutesLabel}
                </label>
                <input
                  id="task-mins"
                  type="number"
                  min={5}
                  max={600}
                  step={5}
                  value={estimatedMinutes}
                  onChange={(e) => setEstimatedMinutes(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1] dark:bg-[#1B1A17] tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="task-scheduled" className="block text-xs font-semibold mb-1">
                  {copy.planner.planDateLabel}
                </label>
                <input
                  id="task-scheduled"
                  type="date"
                  value={scheduledDate}
                  onChange={(e) => setScheduledDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1] dark:bg-[#1B1A17]"
                />
              </div>
              <div>
                <label htmlFor="task-due" className="block text-xs font-semibold mb-1">
                  {copy.planner.deadlineLabel}
                </label>
                <input
                  id="task-due"
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1] dark:bg-[#1B1A17]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="task-rec" className="block text-xs font-semibold mb-1">
                {copy.planner.recurrenceLabel}
              </label>
              <select
                id="task-rec"
                value={recurrence}
                onChange={(e) => setRecurrence(e.target.value as TaskRecurrence)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1] dark:bg-[#1B1A17]"
              >
                <option value="none">{copy.enums.taskRecurrence.none}</option>
                <option value="daily">{copy.enums.taskRecurrence.daily}</option>
                <option value="weekly">{copy.enums.taskRecurrence.weekly}</option>
              </select>
            </div>

            <div>
              <label htmlFor="task-notes" className="block text-xs font-semibold mb-1">
                {copy.planner.notesLabel}
              </label>
              <textarea
                id="task-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1] dark:bg-[#1B1A17]"
              />
            </div>

            <button
              type="submit"
              disabled={savingTask}
              className="w-full py-2.5 px-4 text-xs font-semibold rounded-lg bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F] hover:opacity-90"
            >
              {savingTask ? copy.planner.addingBtn : copy.planner.addTaskBtn}
            </button>
          </form>
        </EditorialCard>

        {/* Right: Search, Filters & View Modes */}
        <div className="lg:col-span-8 space-y-5">
          <EditorialCard>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="sm:col-span-2 relative">
                <Search className="w-4 h-4 absolute left-3 top-2.5 text-[#5C584D]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={copy.planner.searchPlaceholder}
                  aria-label={copy.planner.searchAria}
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1] dark:bg-[#1B1A17]"
                />
              </div>
              <select
                value={filterSubject}
                onChange={(e) => setFilterSubject(e.target.value)}
                aria-label={copy.planner.filterSubjectAria}
                className="px-3 py-2 text-xs rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1] dark:bg-[#1B1A17]"
              >
                <option value="all">{copy.planner.allSubjects}</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <div className="flex gap-2">
                <select
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value as 'all' | TaskStatus)}
                  aria-label={copy.planner.filterStatusAria}
                  className="flex-1 px-2.5 py-2 text-xs rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1] dark:bg-[#1B1A17]"
                >
                  <option value="all">{copy.planner.allStatus}</option>
                  <option value="todo">{copy.enums.taskStatus.todo}</option>
                  <option value="in_progress">{copy.enums.taskStatus.in_progress}</option>
                  <option value="completed">{copy.enums.taskStatus.completed}</option>
                </select>
                <select
                  value={filterPriority}
                  onChange={(e) => setFilterPriority(e.target.value as 'all' | TaskPriority)}
                  aria-label={copy.planner.filterPriorityAria}
                  className="flex-1 px-2.5 py-2 text-xs rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1] dark:bg-[#1B1A17]"
                >
                  <option value="all">{copy.planner.allPriority}</option>
                  <option value="high">{copy.enums.taskPriority.high}</option>
                  <option value="medium">{copy.enums.taskPriority.medium}</option>
                  <option value="low">{copy.enums.taskPriority.low}</option>
                </select>
              </div>
            </div>
          </EditorialCard>

          {viewMode === 'daily' && (
            <EditorialCard>
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#D8D0B9] dark:border-[#3F3C34]">
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4" />
                  <h2 className="font-editorial text-xl">
                    {copy.planner.dayPlanPrefix} · {formatLocalizedDate(selectedDate, language, 'medium')}
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedDate(addDaysToDateKey(selectedDate, -1))}
                    className="px-2.5 py-1 text-xs border border-[#D8D0B9] dark:border-[#3F3C34] rounded-md"
                  >
                    {copy.common.prev}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedDate(todayKey)}
                    className="px-2.5 py-1 text-xs border border-[#D8D0B9] dark:border-[#3F3C34] rounded-md"
                  >
                    {copy.common.today}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedDate(addDaysToDateKey(selectedDate, 1))}
                    className="px-2.5 py-1 text-xs border border-[#D8D0B9] dark:border-[#3F3C34] rounded-md"
                  >
                    {copy.common.next}
                  </button>
                </div>
              </div>

              {dailyTasks.length === 0 ? (
                <div className="pt-5">
                  <EmptyState
                    title={`${copy.planner.noTasksOnDatePrefix} ${formatLocalizedDate(selectedDate, language, 'medium')}`}
                    description={copy.planner.noTasksOnDateDesc}
                  />
                </div>
              ) : (
                <div className="divide-y divide-[#D8D0B9] dark:divide-[#3F3C34] mt-2">
                  {dailyTasks.map((task) => (
                    <div key={task.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() => void handleCycleStatus(task)}
                          aria-label={`${copy.planner.toggleStatusAriaPrefix} ${task.title}`}
                          className={`mt-0.5 w-5 h-5 rounded border flex items-center justify-center shrink-0 ${
                            task.status === 'completed'
                              ? 'bg-[#24231F] border-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F]'
                              : task.status === 'in_progress'
                              ? 'bg-[#E8D99C] border-[#24231F]'
                              : 'border-[#24231F] dark:border-[#D8D0B9]'
                          }`}
                        >
                          {task.status === 'completed' && <Check className="w-3.5 h-3.5" />}
                          {task.status === 'in_progress' && <span className="w-2 h-2 bg-[#24231F] rounded-full" />}
                        </button>
                        <div className="min-w-0">
                          <p
                            className={`text-sm font-medium ${
                              task.status === 'completed' ? 'line-through text-[#5C584D]' : ''
                            }`}
                          >
                            {task.title}
                          </p>
                          <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA]">
                            {summarizeTaskMeta(task, subjectMap.get(task.subjectId)?.name, copy, language)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleReschedule(task, addDaysToDateKey(task.scheduledDate, 1))}
                          className="px-2.5 py-1 text-xs border border-[#D8D0B9] dark:border-[#3F3C34] rounded-md hover:bg-[#F2E8C8]/60 dark:hover:bg-[#2E2C26]"
                        >
                          {copy.planner.reschedulePlusOneDay}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteTask(task.id)}
                          aria-label={`${copy.planner.deleteAriaPrefix} ${task.title}`}
                          className="p-1.5 text-[#5C584D] hover:text-[#24231F] dark:hover:text-white"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </EditorialCard>
          )}

          {viewMode === 'weekly' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {weekDays.map((dk) => {
                const dayList = filteredTasks.filter((tItem) => tItem.scheduledDate === dk);
                const mins = dayList
                  .filter((tItem) => tItem.status !== 'completed')
                  .reduce((a, b) => a + b.estimatedMinutes, 0);
                return (
                  <EditorialCard key={dk} warm={dk === todayKey}>
                    <div className="flex items-center justify-between pb-2 border-b border-[#D8D0B9] dark:border-[#3F3C34]">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedDate(dk);
                          setViewMode('daily');
                        }}
                        className="font-editorial text-lg hover:underline text-left"
                      >
                        {formatLocalizedDate(dk, language, 'weekday')}{' '}
                        {dk === todayKey ? `(${copy.common.today})` : ''}
                      </button>
                      <span className="text-xs text-[#5C584D] dark:text-[#C8C0AA] tabular-nums">
                        {formatMinutes(mins, language, copy.common.minuteUnitShort)} {copy.planner.openSuffix}
                      </span>
                    </div>
                    {dayList.length === 0 ? (
                      <p className="pt-3 text-xs text-[#5C584D] dark:text-[#C8C0AA]">{copy.planner.lightDayEmpty}</p>
                    ) : (
                      <ul className="mt-3 space-y-2">
                        {dayList.map((tItem) => (
                          <li key={tItem.id} className="flex items-center justify-between text-xs gap-2">
                            <button
                              type="button"
                              onClick={() => void handleCycleStatus(tItem)}
                              className={`text-left truncate ${
                                tItem.status === 'completed' ? 'line-through text-[#5C584D]' : ''
                              }`}
                            >
                              {tItem.title}
                            </button>
                            <span className="tabular-nums shrink-0 text-[#5C584D]">
                              {formatMinutes(tItem.estimatedMinutes, language, copy.common.minuteUnitShort)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </EditorialCard>
                );
              })}
            </div>
          )}

          {viewMode === 'monthly' && (
            <EditorialCard>
              <div className="flex items-center justify-between pb-4 border-b border-[#D8D0B9] dark:border-[#3F3C34]">
                <h2 className="font-editorial text-xl">
                  {copy.planner.monthlyCalendarPrefix} · {formatLocalizedDate(selectedDate, language, 'monthYear')}
                </h2>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedDate(addDaysToDateKey(selectedDate, -30))}
                    className="px-2.5 py-1 text-xs border border-[#D8D0B9] dark:border-[#3F3C34] rounded-md"
                  >
                    {copy.planner.prevMonth}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedDate(addDaysToDateKey(selectedDate, 30))}
                    className="px-2.5 py-1 text-xs border border-[#D8D0B9] dark:border-[#3F3C34] rounded-md"
                  >
                    {copy.planner.nextMonth}
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-7 gap-1.5 mt-4 text-center text-[11px] font-semibold text-[#5C584D]">
                {copy.planner.weekdaysShort.map((d) => (
                  <span key={d}>{d}</span>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1.5 mt-2">
                {monthGrid.map((dk) => {
                  const count = filteredTasks.filter(
                    (tItem) => tItem.scheduledDate === dk && tItem.status !== 'completed'
                  ).length;
                  const isCurrentMonth = dk.slice(0, 7) === selectedDate.slice(0, 7);
                  return (
                    <button
                      key={dk}
                      type="button"
                      onClick={() => {
                        setSelectedDate(dk);
                        setViewMode('daily');
                      }}
                      className={`min-h-[60px] p-1.5 rounded-lg border text-left flex flex-col justify-between transition-colors ${
                        dk === todayKey
                          ? 'bg-[#E8D99C] border-[#24231F] text-[#24231F]'
                          : isCurrentMonth
                          ? 'bg-[#FAF8F1] dark:bg-[#1B1A17] border-[#D8D0B9] dark:border-[#3F3C34]'
                          : 'opacity-45 border-[#D8D0B9]/50 dark:border-[#3F3C34]/50'
                      }`}
                    >
                      <span className="text-[11px] font-medium tabular-nums">
                        {toLocalizedDigits(dk.slice(8), language)}
                      </span>
                      {count > 0 && (
                        <span className="text-[10px] font-semibold tabular-nums">
                          {formatTemplate(
                            count > 1 ? copy.planner.taskCountPlural : copy.planner.taskCountSingular,
                            { count: formatNumber(count, language) }
                          )}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </EditorialCard>
          )}
        </div>
      </div>
    </div>
  );
};
