import type {
  AppLanguage,
  FocusSession,
  Habit,
  HabitLog,
  RevisionPlan,
  RoutineStudySession,
  StudyTask,
  Subject,
} from '../types';

export type MotivationTier = 'celebration' | 'momentum' | 'compassion';
export type ProgressBracket =
  | 'peak'
  | 'excellence'
  | 'strong_finish'
  | 'steady_build'
  | 'slow_start'
  | 'fresh_slate';
export type TimeWindow = 'morning' | 'afternoon' | 'evening' | 'night';
export type TrajectoryDirection = 'rising' | 'steady' | 'rebuilding' | 'baseline';
export type QuoteTheme =
  | 'discipline'
  | 'resilience'
  | 'curiosity'
  | 'consistency'
  | 'courage'
  | 'renewal';

export interface FamousQuoteEntry {
  id: string;
  en: string;
  bn: string;
  authorEn: string;
  authorBn: string;
  theme?: QuoteTheme;
}

export interface DailyProgressMetrics {
  routineSessionsCount: number;
  completedRoutineSessionsCount: number;
  tasksCount: number;
  completedTasksCount: number;
  focusMinutesToday: number;
  dailyCapacityMinutes: number;
}

export interface DailyAlgorithmicInput {
  todayKey: string;
  hourOfDay?: number;
  routineSessions: RoutineStudySession[];
  completedRoutineSessionIds: string[];
  todaysTasks: StudyTask[];
  allTasks?: StudyTask[];
  focusSessions: FocusSession[];
  dailyCapacityMinutes: number;
  habits?: Habit[];
  habitLogs?: HabitLog[];
  revisionPlans?: RevisionPlan[];
  subjects?: Subject[];
  language: AppLanguage;
}

export interface DailyProgressBreakdown {
  rawPercent: number;
  weightedScore: number;
  priorityWeightedRatio: number;
  completedItems: number;
  totalItems: number;
  routineCompleted: number;
  routineTotal: number;
  routinePercent: number | null;
  tasksCompleted: number;
  tasksTotal: number;
  taskPercent: number | null;
  highPriorityDone: number;
  highPriorityTotal: number;
  focusMinutesToday: number;
  dailyCapacityMinutes: number;
  focusPercent: number;
  habitsDoneToday: number;
  habitsTotal: number;
  revisionsDoneToday: number;
  revisionsDueToday: number;
  yesterdayFocusMinutes: number;
  trajectory: TrajectoryDirection;
  activeStudyStreakDays: number;
  timeWindow: TimeWindow;
  bracket: ProgressBracket;
}

export interface NextMicroStep {
  type: 'routine_session' | 'high_priority_task' | 'focus_sprint' | 'revision_recall' | 'celebrate_rest';
  title: string;
  durationMinutes?: number;
  route: string;
}

export interface SavedQuoteItem {
  id: string;
  tier: MotivationTier;
  theme: QuoteTheme;
  en: string;
  bn: string;
  authorEn: string;
  authorBn: string;
  savedAt: string;
}

export interface DailyMotivationResult {
  tier: MotivationTier;
  bracket: ProgressBracket;
  timeWindow: TimeWindow;
  trajectory: TrajectoryDirection;
  percent: number;
  weightedScore: number;
  emoji: string;
  title: string;
  primaryMessage: string;
  secondaryMessage?: string;
  contextualCoachNote: string;
  nextMicroStep: NextMicroStep;
  breakdown: DailyProgressBreakdown;
  quote: {
    id: string;
    tier: MotivationTier;
    theme: QuoteTheme;
    text: string;
    author: string;
    en: string;
    bn: string;
    authorEn: string;
    authorBn: string;
  };
}

export function calculateDailyProgressPercentage(metrics: DailyProgressMetrics): {
  percent: number;
  completedItems: number;
  totalItems: number;
} {
  const totalItems = Math.max(0, metrics.routineSessionsCount) + Math.max(0, metrics.tasksCount);
  const completedItems = Math.min(
    totalItems,
    Math.max(0, metrics.completedRoutineSessionsCount) + Math.max(0, metrics.completedTasksCount)
  );

  if (totalItems > 0) {
    return {
      percent: Math.min(100, Math.round((completedItems / totalItems) * 100)),
      completedItems,
      totalItems,
    };
  }

  if (metrics.focusMinutesToday > 0 && metrics.dailyCapacityMinutes > 0) {
    return {
      percent: Math.min(100, Math.round((metrics.focusMinutesToday / metrics.dailyCapacityMinutes) * 100)),
      completedItems: metrics.focusMinutesToday,
      totalItems: metrics.dailyCapacityMinutes,
    };
  }

  return { percent: 0, completedItems: 0, totalItems: 0 };
}

export function classifyMotivationTier(percent: number): MotivationTier {
  if (percent >= 90) return 'celebration';
  if (percent >= 30) return 'momentum';
  return 'compassion';
}

export function classifyProgressBracket(percent: number): ProgressBracket {
  const pct = Math.max(0, Math.min(100, Math.round(percent)));
  if (pct === 100) return 'peak';
  if (pct >= 90) return 'excellence';
  if (pct >= 65) return 'strong_finish';
  if (pct >= 30) return 'steady_build';
  if (pct >= 1) return 'slow_start';
  return 'fresh_slate';
}

export function detectTimeWindow(hourOfDay?: number): TimeWindow {
  const hr =
    typeof hourOfDay === 'number' && Number.isFinite(hourOfDay)
      ? ((Math.floor(hourOfDay) % 24) + 24) % 24
      : new Date().getHours();
  if (hr >= 5 && hr < 12) return 'morning';
  if (hr >= 12 && hr < 17) return 'afternoon';
  if (hr >= 17 && hr < 21) return 'evening';
  return 'night';
}

function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function computeStudyStreakDays(
  focusSessions: FocusSession[],
  tasks: StudyTask[],
  habitLogs: HabitLog[],
  todayKey: string,
  completedRoutineTodayCount = 0
): number {
  const activeDates = new Set<string>();
  for (const fs of focusSessions) {
    if (fs.outcome === 'completed' && fs.dateKey) activeDates.add(fs.dateKey);
  }
  for (const task of tasks) {
    if (task.status === 'completed') {
      const dk = task.updatedAt?.slice(0, 10) || task.scheduledDate;
      if (dk) activeDates.add(dk);
    }
  }
  for (const log of habitLogs) {
    if (log.completed && log.dateKey) activeDates.add(log.dateKey);
  }
  if (completedRoutineTodayCount > 0) {
    activeDates.add(todayKey);
  }

  let streak = 0;
  // Count today if active, then contiguous prior days; if today isn't active yet, check starting from yesterday
  let cursor = activeDates.has(todayKey) ? todayKey : shiftDateKey(todayKey, -1);
  for (let i = 0; i < 60; i += 1) {
    if (!activeDates.has(cursor)) break;
    streak += 1;
    cursor = shiftDateKey(cursor, -1);
  }
  return streak;
}

const TASK_PRIORITY_WEIGHT: Record<'high' | 'medium' | 'low', number> = {
  high: 1.5,
  medium: 1.15,
  low: 1.0,
};
const ROUTINE_SESSION_WEIGHT = 1.25;

export function analyzeDailyAlgorithmicSignals(input: DailyAlgorithmicInput): {
  breakdown: DailyProgressBreakdown;
  nextMicroStep: NextMicroStep;
} {
  const isBn = input.language === 'bn';
  const capacity = Math.max(30, input.dailyCapacityMinutes || 180);
  const completedIdSet = new Set(input.completedRoutineSessionIds);
  const routineTotal = input.routineSessions.length;
  const routineCompleted = input.routineSessions.filter((s) => completedIdSet.has(s.id)).length;
  const tasksTotal = input.todaysTasks.length;
  const tasksCompleted = input.todaysTasks.filter((tItem) => tItem.status === 'completed').length;

  const focusMinutesToday = input.focusSessions
    .filter((f) => f.dateKey === input.todayKey && f.outcome === 'completed')
    .reduce((acc, cur) => acc + (cur.actualMinutes || cur.plannedMinutes || 0), 0);

  const raw = calculateDailyProgressPercentage({
    routineSessionsCount: routineTotal,
    completedRoutineSessionsCount: routineCompleted,
    tasksCount: tasksTotal,
    completedTasksCount: tasksCompleted,
    focusMinutesToday,
    dailyCapacityMinutes: capacity,
  });

  // Priority-weighted execution ratio across routine blocks & tasks
  let totalWeight = routineTotal * ROUTINE_SESSION_WEIGHT;
  let earnedWeight = routineCompleted * ROUTINE_SESSION_WEIGHT;

  let highPriorityTotal = 0;
  let highPriorityDone = 0;
  for (const task of input.todaysTasks) {
    const w = TASK_PRIORITY_WEIGHT[task.priority] ?? 1.0;
    totalWeight += w;
    if (task.status === 'completed') {
      earnedWeight += w;
    }
    if (task.priority === 'high') {
      highPriorityTotal += 1;
      if (task.status === 'completed') highPriorityDone += 1;
    }
  }

  const priorityWeightedRatio =
    totalWeight > 0
      ? Math.min(100, Math.round((earnedWeight / totalWeight) * 100))
      : raw.percent;

  const focusPercent = Math.min(100, Math.round((focusMinutesToday / capacity) * 100));

  const activeHabits = (input.habits ?? []).filter((h) => h.active);
  const habitLogs = input.habitLogs ?? [];
  const habitsTotal = activeHabits.length;
  const habitsDoneToday = activeHabits.filter((h) =>
    habitLogs.some((l) => l.habitId === h.id && l.dateKey === input.todayKey && l.completed)
  ).length;

  const revisions = input.revisionPlans ?? [];
  const revisionsDoneToday = revisions.filter((r) => r.lastReviewedDate === input.todayKey).length;
  const revisionsDueToday = revisions.filter((r) => r.nextReviewDate <= input.todayKey).length;

  // Weighted Composite Momentum Score (blends planned execution, focus depth, habits, and revision consistency)
  const habitRatio = habitsTotal > 0 ? Math.round((habitsDoneToday / habitsTotal) * 100) : priorityWeightedRatio;
  const revisionRatio =
    revisionsDueToday + revisionsDoneToday > 0
      ? Math.round((revisionsDoneToday / (revisionsDueToday + revisionsDoneToday)) * 100)
      : priorityWeightedRatio;

  const weightedScore =
    totalWeight > 0 || focusMinutesToday > 0
      ? Math.min(
          100,
          Math.round(
            priorityWeightedRatio * 0.65 +
              focusPercent * 0.2 +
              habitRatio * 0.1 +
              revisionRatio * 0.05
          )
        )
      : 0;

  // Multi-day Trajectory vs Yesterday
  const yesterdayKey = shiftDateKey(input.todayKey, -1);
  const yesterdayFocusMinutes = input.focusSessions
    .filter((f) => f.dateKey === yesterdayKey && f.outcome === 'completed')
    .reduce((acc, cur) => acc + (cur.actualMinutes || cur.plannedMinutes || 0), 0);
  const allTasks = input.allTasks ?? input.todaysTasks;
  const yesterdayTasksDone = allTasks.filter(
    (tItem) =>
      tItem.status === 'completed' &&
      (tItem.updatedAt?.startsWith(yesterdayKey) || tItem.scheduledDate === yesterdayKey)
  ).length;

  const todayEnergyPoints = routineCompleted + tasksCompleted + Math.round(focusMinutesToday / 25);
  const yesterdayEnergyPoints = yesterdayTasksDone + Math.round(yesterdayFocusMinutes / 25);

  let trajectory: TrajectoryDirection = 'baseline';
  if (yesterdayEnergyPoints === 0 && todayEnergyPoints === 0) {
    trajectory = 'baseline';
  } else if (todayEnergyPoints > yesterdayEnergyPoints) {
    trajectory = 'rising';
  } else if (todayEnergyPoints === yesterdayEnergyPoints) {
    trajectory = 'steady';
  } else {
    trajectory = 'rebuilding';
  }

  const activeStudyStreakDays = computeStudyStreakDays(
    input.focusSessions,
    allTasks,
    habitLogs,
    input.todayKey,
    routineCompleted
  );

  const timeWindow = detectTimeWindow(input.hourOfDay);
  const bracket = classifyProgressBracket(raw.percent);

  // Algorithmic Next Micro-Step Recommendation
  const subjectMap = new Map((input.subjects ?? []).map((s) => [s.id, s.name]));
  const openTasks = input.todaysTasks
    .filter((tItem) => tItem.status !== 'completed')
    .sort((a, b) => {
      const pOrder = { high: 0, medium: 1, low: 2 };
      const diff = pOrder[a.priority] - pOrder[b.priority];
      return diff !== 0 ? diff : a.estimatedMinutes - b.estimatedMinutes;
    });
  const openSessions = input.routineSessions.filter((s) => !completedIdSet.has(s.id));
  const dueRevision = revisions
    .filter((r) => r.nextReviewDate <= input.todayKey)
    .sort((a, b) => a.nextReviewDate.localeCompare(b.nextReviewDate))[0];

  let nextMicroStep: NextMicroStep;
  if (raw.percent === 100 && (routineTotal > 0 || tasksTotal > 0)) {
    nextMicroStep = {
      type: 'celebrate_rest',
      title: isBn
        ? 'আজকের সব লক্ষ্য সম্পন্ন — ২ মিনিটের প্রশান্ত শ্বাস-প্রশ্বাস বিরতি নিন'
        : 'All planned work done — take a calm 2-minute breathing pause',
      durationMinutes: 2,
      route: '/app/stress',
    };
  } else if (openTasks.length > 0 && openTasks[0].priority === 'high') {
    const tFirst = openTasks[0];
    nextMicroStep = {
      type: 'high_priority_task',
      title: isBn
        ? `জরুরি কাজ সম্পন্ন করুন: ${tFirst.title}`
        : `Complete high-priority task: ${tFirst.title}`,
      durationMinutes: tFirst.estimatedMinutes || 25,
      route: '/app/planner',
    };
  } else if (openSessions.length > 0) {
    const sFirst = openSessions[0];
    const subName = subjectMap.get(sFirst.subjectId) || (isBn ? 'অনির্ধারিত বিষয়' : 'Study Session');
    nextMicroStep = {
      type: 'routine_session',
      title: isBn
        ? `পরবর্তী রুটিন সেশন: ${subName}${sFirst.chapterName ? ` (${sFirst.chapterName})` : ''}`
        : `Next routine block: ${subName}${sFirst.chapterName ? ` (${sFirst.chapterName})` : ''}`,
      durationMinutes: 25,
      route: '/app/focus',
    };
  } else if (dueRevision) {
    nextMicroStep = {
      type: 'revision_recall',
      title: isBn
        ? `স্পেসড রিভিশন ঝালাই করুন: ${dueRevision.topic}`
        : `Review due spaced topic: ${dueRevision.topic}`,
      durationMinutes: 15,
      route: '/app/revision',
    };
  } else if (openTasks.length > 0) {
    const shortestTask = [...openTasks].sort((a, b) => a.estimatedMinutes - b.estimatedMinutes)[0];
    nextMicroStep = {
      type: 'high_priority_task',
      title: isBn
        ? `সহজ জয় দিয়ে শুরু করুন: ${shortestTask.title}`
        : `Quick win next: ${shortestTask.title}`,
      durationMinutes: shortestTask.estimatedMinutes || 20,
      route: '/app/planner',
    };
  } else {
    nextMicroStep = {
      type: 'focus_sprint',
      title: isBn
        ? 'ফোকাস ল্যাবে ১৫ মিনিটের একটি শান্ত পড়ার সেশন শুরু করুন'
        : 'Start a calm 15-minute focus sprint in Focus Lab',
      durationMinutes: 15,
      route: '/app/focus',
    };
  }

  return {
    breakdown: {
      rawPercent: raw.percent,
      weightedScore,
      priorityWeightedRatio,
      completedItems: raw.completedItems,
      totalItems: raw.totalItems,
      routineCompleted,
      routineTotal,
      routinePercent: routineTotal > 0 ? Math.round((routineCompleted / routineTotal) * 100) : null,
      tasksCompleted,
      tasksTotal,
      taskPercent: tasksTotal > 0 ? Math.round((tasksCompleted / tasksTotal) * 100) : null,
      highPriorityDone,
      highPriorityTotal,
      focusMinutesToday,
      dailyCapacityMinutes: capacity,
      focusPercent,
      habitsDoneToday,
      habitsTotal,
      revisionsDoneToday,
      revisionsDueToday,
      yesterdayFocusMinutes,
      trajectory,
      activeStudyStreakDays,
      timeWindow,
      bracket,
    },
    nextMicroStep,
  };
}

const BRACKET_EMOJIS: Record<ProgressBracket, string[]> = {
  peak: ['🥳', '🏆', '🎉', '👑', '🎓', '✨'],
  excellence: ['🌟', '🥳', '🎉', '😄', '💐', '✨'],
  strong_finish: ['🚀', '💪', '🔥', '👏', '⚡'],
  steady_build: ['🌱', '🌤️', '💪', '👏', '🧭'],
  slow_start: ['😔', '🫂', '🌧️', '🌱', '💙'],
  fresh_slate: ['😢', '😔', '🫂', '🌅', '💙'],
};

const CELEBRATION_QUOTES: FamousQuoteEntry[] = [
  { id: 'cel_01', theme: 'consistency', en: 'Excellence is not an act, but a habit.', bn: 'উৎকর্ষতা কোনো একদিনের কাজ নয়, বরং এটি একটি নিয়মিত অভ্যাস।', authorEn: 'Aristotle', authorBn: 'অ্যারিস্টটল' },
  { id: 'cel_02', theme: 'consistency', en: 'Success is the sum of small efforts, repeated day in and day out.', bn: 'সাফল্য হলো প্রতিদিন নিরলসভাবে করা ছোট ছোট প্রচেষ্টার সমষ্টি।', authorEn: 'Robert Collier', authorBn: 'রবার্ট কলিয়ার' },
  { id: 'cel_03', theme: 'courage', en: 'The future belongs to those who believe in the beauty of their dreams.', bn: 'ভবিষ্যৎ তাদেরই যারা নিজের স্বপ্নের সৌন্দর্যে বিশ্বাস রাখে।', authorEn: 'Eleanor Roosevelt', authorBn: 'এলেনর রুজভেল্ট' },
  { id: 'cel_04', theme: 'discipline', en: 'Nothing will work unless you do.', bn: 'আপনি নিজে কাজ না করলে কোনো কিছুই কাজ করবে না।', authorEn: 'Maya Angelou', authorBn: 'মায়া অ্যাঞ্জেলো' },
  { id: 'cel_05', theme: 'discipline', en: 'Discipline is the bridge between goals and accomplishment.', bn: 'শৃঙ্খলা হলো লক্ষ্য এবং অর্জনের মধ্যকার সেতু।', authorEn: 'Jim Rohn', authorBn: 'জিম রন' },
  { id: 'cel_06', theme: 'courage', en: 'Dream is not that which you see while sleeping; it is something that does not let you sleep.', bn: 'স্বপ্ন সেটা নয় যা তুমি ঘুমিয়ে দেখো; স্বপ্ন হলো সেটাই যা তোমাকে ঘুমাতে দেয় না।', authorEn: 'A.P.J. Abdul Kalam', authorBn: 'এ.পি.জে. আবদুল কালাম' },
  { id: 'cel_07', theme: 'discipline', en: 'Genius is 1% inspiration and 99% perspiration.', bn: 'প্রতিভা হলো ১% অনুপ্রেরণা এবং ৯৯% কঠোর পরিশ্রম।', authorEn: 'Thomas Edison', authorBn: 'টমাস এডিসন' },
  { id: 'cel_08', theme: 'curiosity', en: 'Education is the most powerful weapon which you can use to change the world.', bn: 'শিক্ষা হলো সবচেয়ে শক্তিশালী অস্ত্র যা দিয়ে আপনি পৃথিবী বদলে দিতে পারেন।', authorEn: 'Nelson Mandela', authorBn: 'নেলসন ম্যান্ডেলা' },
  { id: 'cel_09', theme: 'curiosity', en: 'I have no special talent. I am only passionately curious.', bn: 'আমার কোনো বিশেষ প্রতিভা নেই; আমি কেবল প্রবলভাবে কৌতূহলী।', authorEn: 'Albert Einstein', authorBn: 'আলবার্ট আইনস্টাইন' },
  { id: 'cel_10', theme: 'curiosity', en: 'Nothing in life is to be feared, it is only to be understood.', bn: 'জীবনে ভয় পাওয়ার কিছু নেই, কেবল সব কিছু ভালোভাবে বোঝার বিষয় আছে।', authorEn: 'Marie Curie', authorBn: 'মারি কুরি' },
  { id: 'cel_11', theme: 'courage', en: 'You cannot cross the sea merely by standing and staring at the water.', bn: 'কেবল জলের দিকে তাকিয়ে দাঁড়িয়ে থাকলে সমুদ্র পাড়ি দেওয়া যায় না।', authorEn: 'Rabindranath Tagore', authorBn: 'রবীন্দ্রনাথ ঠাকুর' },
  { id: 'cel_12', theme: 'discipline', en: 'Well done is better than well said.', bn: 'সুন্দর কথার চেয়ে সুন্দর কাজ অনেক শ্রেয়।', authorEn: 'Benjamin Franklin', authorBn: 'বেঞ্জামিন ফ্র্যাঙ্কলিন' },
  { id: 'cel_13', theme: 'consistency', en: 'The secret of getting ahead is getting started.', bn: 'এগিয়ে যাওয়ার মূল রহস্য হলো কাজ শুরু করে দেওয়া।', authorEn: 'Mark Twain', authorBn: 'মার্ক টোয়েন' },
  { id: 'cel_14', theme: 'resilience', en: 'Great works are performed not by strength, but by perseverance.', bn: 'মহৎ কাজ কেবল শক্তি দিয়ে নয়, বরং অধ্যবসায় দিয়ে সম্পন্ন হয়।', authorEn: 'Samuel Johnson', authorBn: 'স্যামুয়েল জনসন' },
  { id: 'cel_15', theme: 'discipline', en: 'Quality means doing it right when no one is looking.', bn: 'গুণগত মান মানে হলো কেউ না দেখলেও কাজটি সঠিকভাবে করা।', authorEn: 'Henry Ford', authorBn: 'হেনরি ফোর্ড' },
  { id: 'cel_16', theme: 'discipline', en: 'He who conquers himself is the mightiest warrior.', bn: 'যিনি নিজেকে জয় করতে পারেন, তিনিই সর্বশ্রেষ্ঠ যোদ্ধা।', authorEn: 'Confucius', authorBn: 'কনফুসিয়াস' },
  { id: 'cel_17', theme: 'courage', en: 'Self-belief and hard work will always earn you success.', bn: 'আত্মবিশ্বাস এবং কঠোর পরিশ্রম সবসময় তোমাকে সাফল্য এনে দেবে।', authorEn: 'Virat Kohli', authorBn: 'বিরাট কোহলি' },
  { id: 'cel_18', theme: 'discipline', en: 'Luck is a dividend of sweat. The more you sweat, the luckier you get.', bn: 'সৌভাগ্য হলো ঘামের লভ্যাংশ। তুমি যত বেশি পরিশ্রম করবে, তত বেশি সৌভাগ্যবান হবে।', authorEn: 'Ray Kroc', authorBn: 'রে ক্রক' },
  { id: 'cel_19', theme: 'curiosity', en: 'The roots of education are bitter, but the fruit is sweet.', bn: 'শিক্ষার শিকড় তিক্ত হলেও এর ফল অত্যন্ত মিষ্টি।', authorEn: 'Aristotle', authorBn: 'অ্যারিস্টটল' },
  { id: 'cel_20', theme: 'resilience', en: 'Satisfaction lies in the effort, not in the attainment; full effort is full victory.', bn: 'তৃপ্তি প্রচেষ্টায় নিহিত, প্রাপ্তিতে নয়; পূর্ণ প্রচেষ্টাই পূর্ণ বিজয়।', authorEn: 'Mahatma Gandhi', authorBn: 'মহাত্মা গান্ধী' },
  { id: 'cel_21', theme: 'courage', en: 'Success doesn’t come to you, you go to it.', bn: 'সাফল্য তোমার কাছে আসবে না, তোমাকেই সাফল্যের দিকে এগিয়ে যেতে হবে।', authorEn: 'Marva Collins', authorBn: 'মার্ভা কলিন্স' },
  { id: 'cel_22', theme: 'curiosity', en: 'What we learn with pleasure we never forget.', bn: 'আনন্দের সাথে আমরা যা শিখি, তা কখনোই ভুলে যাই না।', authorEn: 'Alfred Mercier', authorBn: 'আলফ্রেড মার্সিয়ার' },
  { id: 'cel_23', theme: 'consistency', en: 'Champions keep playing until they get it right.', bn: 'বিজয়ীরা সঠিক না হওয়া পর্যন্ত চেষ্টা চালিয়ে যেতে থাকেন।', authorEn: 'Billie Jean King', authorBn: 'বিলি জিন কিং' },
  { id: 'cel_24', theme: 'discipline', en: 'Victory has a thousand fathers, and discipline is its truest friend.', bn: 'বিজয়ের হাজারো রূপ আছে, আর নিয়মানুবর্তিতাই এর সবচেয়ে বিশ্বস্ত সঙ্গী।', authorEn: 'John F. Kennedy', authorBn: 'জন এফ. কেনেডি' },
  { id: 'cel_25', theme: 'consistency', en: 'Action is the foundational key to all success.', bn: 'কর্মই হলো সমস্ত সাফল্যের মূল ভিত্তি।', authorEn: 'Pablo Picasso', authorBn: 'পাবলো পিকাসো' },
  { id: 'cel_26', theme: 'resilience', en: 'The harder you work for something, the greater you’ll feel when you achieve it.', bn: 'কোনো কিছুর জন্য তুমি যত কঠিন পরিশ্রম করবে, তা অর্জন করলে তত বেশি আনন্দ পাবে।', authorEn: 'Anonymous Scholar', authorBn: 'জ্ঞানতাপস' },
  { id: 'cel_27', theme: 'curiosity', en: 'Live as if you were to die tomorrow. Learn as if you were to live forever.', bn: 'এমনভাবে বাঁচো যেন কালই শেষ দিন; আর এমনভাবে শেখো যেন তুমি অনন্তকাল বাঁচবে।', authorEn: 'Mahatma Gandhi', authorBn: 'মহাত্মা গান্ধী' },
  { id: 'cel_28', theme: 'discipline', en: 'Take up one idea. Make that one idea your life—and success will follow.', bn: 'একটি মহৎ ধারণা গ্রহণ করো, সেটিকে জীবনের ব্রত বানাও—সাফল্য অনিবার্য।', authorEn: 'Swami Vivekananda', authorBn: 'স্বামী বিবেকানন্দ' },
  { id: 'cel_29', theme: 'resilience', en: 'Strength does not come from physical capacity; it comes from an indomitable will.', bn: 'শক্তি শারীরিক সামর্থ্য থেকে আসে না, আসে অদম্য ইচ্ছাশক্তি থেকে।', authorEn: 'Mahatma Gandhi', authorBn: 'মহাত্মা গান্ধী' },
  { id: 'cel_30', theme: 'renewal', en: 'Hold fast to your dreams, for when dreams shine bright, your hard work lights up the path.', bn: 'তোমার স্বপ্নকে শক্ত করে ধরে রাখো, কারণ কঠোর পরিশ্রমই স্বপ্নকে আলোকিত করে।', authorEn: 'Langston Hughes', authorBn: 'ল্যাংস্টন হিউজ' },
];

const MOMENTUM_QUOTES: FamousQuoteEntry[] = [
  { id: 'mom_01', theme: 'consistency', en: 'It does not matter how slowly you go as long as you do not stop.', bn: 'তুমি কত ধীরে এগোচ্ছ তা বড় কথা নয়, যতক্ষণ না তুমি থেমে যাচ্ছ।', authorEn: 'Confucius', authorBn: 'কনফুসিয়াস' },
  { id: 'mom_02', theme: 'courage', en: 'If you can’t fly then run, if you can’t run then walk, but whatever you do you have to keep moving forward.', bn: 'উড়তে না পারলে দৌড়াও, দৌড়াতে না পারলে হাঁটো—কিন্তু যাই করো না কেন, সামনে এগিয়ে যেতেই হবে।', authorEn: 'Martin Luther King Jr.', authorBn: 'মার্টিন লুথার কিং জুনিয়র' },
  { id: 'mom_03', theme: 'resilience', en: 'Perseverance is failing 19 times and succeeding the 20th.', bn: 'অধ্যবসায় হলো ১৯ বার ব্যর্থ হওয়ার পর ২০তম বারে সফল হওয়া।', authorEn: 'Julie Andrews', authorBn: 'জুলি অ্যান্ড্রুজ' },
  { id: 'mom_04', theme: 'courage', en: 'Success is not final, failure is not fatal: it is the courage to continue that counts.', bn: 'সাফল্যই শেষ নয়, ব্যর্থতাও চূড়ান্ত নয়; চালিয়ে যাওয়ার সাহসই সবচেয়ে বড় কথা।', authorEn: 'Winston Churchill', authorBn: 'উইনস্টন চার্চিল' },
  { id: 'mom_05', theme: 'renewal', en: 'Start where you are. Use what you have. Do what you can.', bn: 'তুমি যেখানে আছো সেখান থেকেই শুরু করো। তোমার যা আছে তা ব্যবহার করো এবং সাধ্যমতো চেষ্টা করো।', authorEn: 'Arthur Ashe', authorBn: 'আর্থার অ্যাশ' },
  { id: 'mom_06', theme: 'consistency', en: 'Little by little, one travels far.', bn: 'অল্প অল্প করেই মানুষ অনেক দূর পথ পাড়ি দেয়।', authorEn: 'J.R.R. Tolkien', authorBn: 'জে.আর.আর. টলকিন' },
  { id: 'mom_07', theme: 'resilience', en: 'Do not judge me by my successes, judge me by how many times I fell down and got back up again.', bn: 'আমার সাফল্য দিয়ে আমাকে বিচার কোরো না; বিচার কোরো কতবার পড়ে গিয়ে আমি আবার উঠে দাঁড়িয়েছি।', authorEn: 'Nelson Mandela', authorBn: 'নেলসন ম্যান্ডেলা' },
  { id: 'mom_08', theme: 'renewal', en: 'What you do today can improve all your tomorrows.', bn: 'আজ তুমি যা করছ, তা তোমার প্রতিটি আগামীকালকে আরও সুন্দর করে তুলতে পারে।', authorEn: 'Ralph Marston', authorBn: 'রালফ মার্স্টন' },
  { id: 'mom_09', theme: 'courage', en: 'Believe you can and you’re halfway there.', bn: 'বিশ্বাস করো যে তুমি পারবে, তাহলে তুমি অর্ধেক পথ পৌঁছে গেছ।', authorEn: 'Theodore Roosevelt', authorBn: 'থিওডোর রুজভেল্ট' },
  { id: 'mom_10', theme: 'discipline', en: 'Energy and persistence conquer all things.', bn: 'উদ্যম এবং অবিচল নিষ্ঠা সবকিছুকে জয় করে।', authorEn: 'Benjamin Franklin', authorBn: 'বেঞ্জামিন ফ্র্যাঙ্কলিন' },
  { id: 'mom_11', theme: 'consistency', en: 'Continuous improvement is better than delayed perfection.', bn: 'বিলম্বিত পূর্ণতার চেয়ে ধারাবাহিক উন্নতি অনেক ভালো।', authorEn: 'Mark Twain', authorBn: 'মার্ক টোয়েন' },
  { id: 'mom_12', theme: 'consistency', en: 'Don’t watch the clock; do what it does. Keep going.', bn: 'ঘড়ির দিকে তাকিয়ে থেকো না; ঘড়ি যা করে তাই করো—নিরন্তর এগিয়ে চলো।', authorEn: 'Sam Levenson', authorBn: 'স্যাম লেভেনসন' },
  { id: 'mom_13', theme: 'discipline', en: 'Push yourself, because no one else is going to do it for you.', bn: 'নিজেকে নিজেই এগিয়ে নাও, কারণ অন্য কেউ তোমার হয়ে তা করে দেবে না।', authorEn: 'Anonymous Educator', authorBn: 'শিক্ষাবিদ' },
  { id: 'mom_14', theme: 'renewal', en: 'It’s not about being the best. It’s about being better than you were yesterday.', bn: 'সেরা হওয়াটাই আসল নয়; গতকাল তুমি যেমন ছিলে, আজ তার চেয়ে ভালো হওয়াই আসল।', authorEn: 'Anonymous', authorBn: 'অজ্ঞাত' },
  { id: 'mom_15', theme: 'courage', en: 'A year from now you may wish you had started today.', bn: 'এক বছর পর তোমার মনে হতে পারে, যদি আজই কাজটা শুরু করতাম!', authorEn: 'Karen Lamb', authorBn: 'ক্যারেন ল্যাম্ব' },
  { id: 'mom_16', theme: 'consistency', en: 'Small daily improvements over time lead to stunning results.', bn: 'সময়ের সাথে সাথে প্রতিদিনের ছোট ছোট উন্নতি অভাবনীয় ফলাফল এনে দেয়।', authorEn: 'Robin Sharma', authorBn: 'রবিন শর্মা' },
  { id: 'mom_17', theme: 'discipline', en: 'Determination today leads to success tomorrow.', bn: 'আজকের দৃঢ় সংকল্পই আগামীকালের সাফল্যের পথ তৈরি করে।', authorEn: 'Maxime Lagacé', authorBn: 'ম্যাক্সিম লাগাসে' },
  { id: 'mom_18', theme: 'consistency', en: 'One step at a time is all it takes to reach the summit.', bn: 'শিখরে পৌঁছানোর জন্য একটির পর একটি পদক্ষেপ নেওয়াই যথেষ্ট।', authorEn: 'Emily Dickinson', authorBn: 'এমিলি ডিকিনসন' },
  { id: 'mom_19', theme: 'discipline', en: 'Wait for nothing; keep building brick by brick every single day.', bn: 'অপেক্ষা কোরো না; প্রতিদিন একটি করে ইট গেঁথে নিজের সাফল্য গড়ে তোলো।', authorEn: 'Will Smith', authorBn: 'উইল স্মিথ' },
  { id: 'mom_20', theme: 'curiosity', en: 'Mistakes are proof that you are trying.', bn: 'ভুল হওয়া মানেই হলো তুমি চেষ্টা করছ।', authorEn: 'Jennifer Lim', authorBn: 'জেনিফার লিম' },
  { id: 'mom_21', theme: 'courage', en: 'Keep your eyes on the stars, and your feet on the ground.', bn: 'তোমার দৃষ্টি রাখো তারার পানে, আর পা দুটো রাখো মাটিতে।', authorEn: 'Theodore Roosevelt', authorBn: 'থিওডোর রুজভেল্ট' },
  { id: 'mom_22', theme: 'curiosity', en: 'There are no secrets to success. It is the result of preparation, hard work, and learning from failure.', bn: 'সাফল্যের কোনো গোপন রহস্য নেই; এটি প্রস্তুতি, কঠোর পরিশ্রম এবং ভুল থেকে শেখার ফল।', authorEn: 'Colin Powell', authorBn: 'কলিন পাওয়েল' },
  { id: 'mom_23', theme: 'curiosity', en: 'The expert in anything was once a beginner.', bn: 'যেকোনো বিষয়ে দক্ষ ব্যক্তিও একসময় একেবারে নতুন ছিলেন।', authorEn: 'Helen Hayes', authorBn: 'হেলেন হেইস' },
  { id: 'mom_24', theme: 'discipline', en: 'Motivation gets you going, but discipline keeps you growing.', bn: 'অনুপ্রেরণা তোমাকে শুরু করতে সাহায্য করে, আর শৃঙ্খলা তোমাকে বেড়ে উঠতে সাহায্য করে।', authorEn: 'John C. Maxwell', authorBn: 'জন সি. ম্যাক্সওয়েল' },
  { id: 'mom_25', theme: 'resilience', en: 'Never give up on a dream just because of the time it will take to accomplish it.', bn: 'একটি স্বপ্ন পূরণ হতে সময় লাগবে ভেবে কখনো তা ছেড়ে দিও না।', authorEn: 'Earl Nightingale', authorBn: 'আর্ল নাইটিংগেল' },
  { id: 'mom_26', theme: 'consistency', en: 'Strive for progress, not perfection.', bn: 'পূর্ণতার পেছনে নয়, বরং অগ্রগতির পেছনে ছোটো।', authorEn: 'Dave Perlmutter', authorBn: 'ডেভ পার্লমাটার' },
  { id: 'mom_27', theme: 'consistency', en: 'Consistent action creates consistent results.', bn: 'ধারাবাহিক প্রচেষ্টাই ধারাবাহিক সাফল্য সৃষ্টি করে।', authorEn: 'Christine Caine', authorBn: 'ক্রিস্টিন কেইন' },
  { id: 'mom_28', theme: 'curiosity', en: 'Do the best you can until you know better. Then when you know better, do better.', bn: 'যতদিন আরও ভালো কিছু না জানো, নিজের সেরাটা দাও। যখন জানবে, তখন আরও ভালো করো।', authorEn: 'Maya Angelou', authorBn: 'মায়া অ্যাঞ্জেলো' },
  { id: 'mom_29', theme: 'discipline', en: 'Work hard in silence, let your success be your noise.', bn: 'নীরবে কঠোর পরিশ্রম করে যাও, তোমার সাফল্যই তোমার হয়ে কথা বলবে।', authorEn: 'Frank Ocean', authorBn: 'ফ্র্যাঙ্ক ওশান' },
  { id: 'mom_30', theme: 'courage', en: 'You are braver than you believe, stronger than you seem, and smarter than you think.', bn: 'তুমি যতটা ভাবো তার চেয়েও সাহসী, যতটা মনে হয় তার চেয়েও শক্তিশালী এবং বুদ্ধিমান।', authorEn: 'A.A. Milne', authorBn: 'এ.এ. মিলন' },
];

const COMPASSION_QUOTES: FamousQuoteEntry[] = [
  { id: 'cmp_01', theme: 'renewal', en: 'A journey of a thousand miles begins with a single step.', bn: 'হাজার মাইলের যাত্রাও শুরু হয় মাত্র একটি ছোট পদক্ষেপ দিয়ে।', authorEn: 'Lao Tzu', authorBn: 'লাওৎসে' },
  { id: 'cmp_02', theme: 'courage', en: 'It always seems impossible until it’s done.', bn: 'কাজটি শেষ হওয়ার আগ পর্যন্ত সবসময়ই তা অসম্ভব মনে হয়।', authorEn: 'Nelson Mandela', authorBn: 'নেলসন ম্যান্ডেলা' },
  { id: 'cmp_03', theme: 'renewal', en: 'Every morning brings new potential, but if you dwell on the misfortunes of yesterday you overlook tremendous opportunities.', bn: 'প্রতিটি সকাল নতুন সম্ভাবনা নিয়ে আসে; গতকালের হতাশায় ডুবে থাকলে নতুন সুযোগগুলো হারিয়ে যায়।', authorEn: 'Harvey Mackay', authorBn: 'হার্ভে ম্যাককে' },
  { id: 'cmp_04', theme: 'resilience', en: 'Fall seven times, stand up eight.', bn: 'সাতবার পড়ে গেলেও অষ্টমবার আবার উঠে দাঁড়াও।', authorEn: 'Japanese Proverb', authorBn: 'জাপানি প্রবাদ' },
  { id: 'cmp_05', theme: 'resilience', en: 'Ever tried. Ever failed. No matter. Try again. Fail again. Fail better.', bn: 'চেষ্টা করেছ, ব্যর্থ হয়েছ? কোনো ব্যাপার নয়। আবার চেষ্টা করো, আরও ভালোভাবে ঘুরে দাঁড়াও।', authorEn: 'Samuel Beckett', authorBn: 'স্যামুয়েল বেকেট' },
  { id: 'cmp_06', theme: 'courage', en: 'Arise, awake, and stop not until the goal is reached.', bn: 'ওঠো, জাগো এবং লক্ষ্যে না পৌঁছানো পর্যন্ত থেমো না।', authorEn: 'Swami Vivekananda', authorBn: 'স্বামী বিবেকানন্দ' },
  { id: 'cmp_07', theme: 'resilience', en: 'You may encounter many defeats, but you must not be defeated.', bn: 'জীবনে অনেক পরাজয়ের মুখোমুখি হতে পারো, কিন্তু কখনোই ভেঙে পড়া চলবে না।', authorEn: 'Maya Angelou', authorBn: 'মায়া অ্যাঞ্জেলো' },
  { id: 'cmp_08', theme: 'renewal', en: 'With the new day comes new strength and new thoughts.', bn: 'নতুন দিনের সাথে আসে নতুন শক্তি এবং নতুন ভাবনা।', authorEn: 'Eleanor Roosevelt', authorBn: 'এলেনর রুজভেল্ট' },
  { id: 'cmp_09', theme: 'resilience', en: 'Our greatest glory is not in never failing, but in rising every time we fail.', bn: 'কখনো ব্যর্থ না হওয়াতে নয়, বরং প্রতিবার ব্যর্থতার পর উঠে দাঁড়ানোর মধ্যেই আমাদের শ্রেষ্ঠত্ব।', authorEn: 'Confucius', authorBn: 'কনফুসিয়াস' },
  { id: 'cmp_10', theme: 'renewal', en: 'Tomorrow is always fresh, with no mistakes in it yet.', bn: 'আগামীকাল সবসময়ই নতুন ও সতেজ, যেখানে এখনো কোনো ভুল লেখা হয়নি।', authorEn: 'L.M. Montgomery', authorBn: 'এল.এম. মন্টগোমারি' },
  { id: 'cmp_11', theme: 'curiosity', en: 'Failure is simply the opportunity to begin again, this time more intelligently.', bn: 'ব্যর্থতা হলো নতুন করে শুরু করার একটি সুযোগ—এবার আরও বুদ্ধিমত্তার সাথে।', authorEn: 'Henry Ford', authorBn: 'হেনরি ফোর্ড' },
  { id: 'cmp_12', theme: 'consistency', en: 'Don’t let what you cannot do interfere with what you can do.', bn: 'তুমি যা করতে পারো না, তা যেন তোমার যা করার সামর্থ্য আছে তার পথে বাধা না হয়ে দাঁড়ায়।', authorEn: 'John Wooden', authorBn: 'জন উডেন' },
  { id: 'cmp_13', theme: 'renewal', en: 'Even the darkest night will end and the sun will rise.', bn: 'সবচেয়ে অন্ধকার রাতও একসময় শেষ হয় এবং নতুন সূর্য উদিত হয়।', authorEn: 'Victor Hugo', authorBn: 'ভিক্টর হুগো' },
  { id: 'cmp_14', theme: 'resilience', en: 'Only in the darkness can you see the stars.', bn: 'কেবল ঘন অন্ধকারেই আকাশের তারাগুলো সবচেয়ে উজ্জ্বলভাবে দেখা যায়।', authorEn: 'Martin Luther King Jr.', authorBn: 'মার্টিন লুথার কিং জুনিয়র' },
  { id: 'cmp_15', theme: 'renewal', en: 'You are never too old to set another goal or to dream a new dream.', bn: 'নতুন লক্ষ্য স্থির করতে বা নতুন স্বপ্ন দেখতে কখনোই খুব দেরি হয়ে যায় না।', authorEn: 'C.S. Lewis', authorBn: 'সি.এস. লুইস' },
  { id: 'cmp_16', theme: 'resilience', en: 'Tough times never last, but tough people do.', bn: 'কঠিন সময় কখনোই চিরস্থায়ী হয় না, কিন্তু দৃঢ়চেতা মানুষ টিকে থাকে।', authorEn: 'Robert H. Schuller', authorBn: 'রবার্ট এইচ. শুলার' },
  { id: 'cmp_17', theme: 'courage', en: 'Optimism is the faith that leads to achievement. Nothing can be done without hope and confidence.', bn: 'আশাবাদ হলো সেই বিশ্বাস যা সাফল্যের দিকে নিয়ে যায়; আশা ও আত্মবিশ্বাস ছাড়া কিছুই অর্জন করা যায় না।', authorEn: 'Helen Keller', authorBn: 'হেলেন কেলার' },
  { id: 'cmp_18', theme: 'renewal', en: 'The best time to plant a tree was 20 years ago. The second best time is now.', bn: 'একটি গাছ লাগানোর সেরা সময় ছিল ২০ বছর আগে; দ্বিতীয় সেরা সময় হলো ঠিক এখনই।', authorEn: 'Chinese Proverb', authorBn: 'চীনা প্রবাদ' },
  { id: 'cmp_19', theme: 'curiosity', en: 'Look up at the stars and not down at your feet. Never give up work.', bn: 'পায়ের দিকে নয়, আকাশের তারার দিকে তাকাও এবং নিজের কাজ কখনোই ছেড়ে দিও না।', authorEn: 'Stephen Hawking', authorBn: 'স্টিফেন হকিং' },
  { id: 'cmp_20', theme: 'renewal', en: 'Write it on your heart that every day is the best day in the year.', bn: 'হৃদয়ে লিখে রাখো যে প্রতিটি দিনই বছরের সেরা দিন।', authorEn: 'Ralph Waldo Emerson', authorBn: 'রালফ ওয়াল্ডো এমারসন' },
  { id: 'cmp_21', theme: 'courage', en: 'When you feel like quitting, think about why you started.', bn: 'যখন হাল ছেড়ে দিতে ইচ্ছা করবে, তখন মনে কোরো কেন তুমি শুরু করেছিলে।', authorEn: 'Anonymous', authorBn: 'অজ্ঞাত' },
  { id: 'cmp_22', theme: 'resilience', en: 'Courage doesn’t always roar. Sometimes courage is the quiet voice at the end of the day saying, I will try again tomorrow.', bn: 'সাহস সবসময় গর্জন করে না; কখনো কখনো দিনশেষে শান্ত স্বরে বলা “আমি আগামীকাল আবার চেষ্টা করব”—সেটাই আসল সাহস।', authorEn: 'Mary Anne Radmacher', authorBn: 'মেরি অ্যান র‍্যাডম্যাকার' },
  { id: 'cmp_23', theme: 'curiosity', en: 'Failure is the condiment that gives success its flavor.', bn: 'ব্যর্থতাই সাফল্যকে তার আসল স্বাদ এনে দেয়।', authorEn: 'Truman Capote', authorBn: 'ট্রুম্যান ক্যাপোটি' },
  { id: 'cmp_24', theme: 'resilience', en: 'The comeback is always stronger than the setback.', bn: 'পিছিয়ে পড়ার চেয়ে ঘুরে দাঁড়ানোর শক্তি সবসময়ই বেশি হয়।', authorEn: 'Anonymous', authorBn: 'অজ্ঞাত' },
  { id: 'cmp_25', theme: 'curiosity', en: 'I have not failed. I’ve just found 10,000 ways that won’t work.', bn: 'আমি ব্যর্থ হইনি; আমি কেবল এমন ১০,০০০ উপায় খুঁজে পেয়েছি যা কাজ করে না।', authorEn: 'Thomas Edison', authorBn: 'টমাস এডিসন' },
  { id: 'cmp_26', theme: 'renewal', en: 'How wonderful it is that nobody need wait a single moment before starting to improve the world—and oneself.', bn: 'কত চমৎকার বিষয় যে নিজেকে উন্নত করার জন্য এক মুহূর্তও অপেক্ষা করার প্রয়োজন নেই।', authorEn: 'Anne Frank', authorBn: 'অ্যান ফ্র্যাঙ্ক' },
  { id: 'cmp_27', theme: 'renewal', en: 'Clouds come floating into my life, no longer to carry rain or usher storm, but to add color to my sunset sky.', bn: 'জীবনের মেঘগুলো সবসময় ঝড়-বৃষ্টি আনতে আসে না; কখনো তা সূর্যাস্তের আকাশে রঙ ছড়াতে আসে।', authorEn: 'Rabindranath Tagore', authorBn: 'রবীন্দ্রনাথ ঠাকুর' },
  { id: 'cmp_28', theme: 'consistency', en: 'Focus on the step in front of you, not the whole staircase.', bn: 'পুরো সিঁড়ির কথা না ভেবে, শুধু তোমার সামনের প্রথম ধাপটির দিকে মনোযোগ দাও।', authorEn: 'Anonymous', authorBn: 'অজ্ঞাত' },
  { id: 'cmp_29', theme: 'renewal', en: 'Forgive yourself for not knowing what you didn’t know before you learned it.', bn: 'যা শেখোনি তা না জানার জন্য নিজেকে ক্ষমা করে দাও এবং নতুনভাবে শুরু করো।', authorEn: 'Maya Angelou', authorBn: 'মায়া অ্যাঞ্জেলো' },
  { id: 'cmp_30', theme: 'resilience', en: 'Do not be embarrassed by your failures, learn from them and start again.', bn: 'নিজের ব্যর্থতায় লজ্জিত হোয়ো না; তা থেকে শিক্ষা নাও এবং নতুন উদ্যমে আবার শুরু করো।', authorEn: 'Richard Branson', authorBn: 'রিচার্ড ব্র্যানসন' },
];

const QUOTE_POOLS: Record<MotivationTier, FamousQuoteEntry[]> = {
  celebration: CELEBRATION_QUOTES,
  momentum: MOMENTUM_QUOTES,
  compassion: COMPASSION_QUOTES,
};

const inMemoryDeckStore = new Map<string, number[]>();
const inMemoryLastQuoteStore = new Map<string, string>();
const inMemoryEmojiIdxStore = new Map<string, number>();
const inMemorySavedQuotesStore = new Map<string, SavedQuoteItem[]>();

function shuffleIndices(length: number, lastId?: string, pool?: FamousQuoteEntry[]): number[] {
  const arr = Array.from({ length }, (_, i) => i);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  if (lastId && pool && arr.length > 1 && pool[arr[0]].id === lastId) {
    const swapIdx = 1 + Math.floor(Math.random() * (arr.length - 1));
    [arr[0], arr[swapIdx]] = [arr[swapIdx], arr[0]];
  }
  return arr;
}

export function selectContextPreferredTheme(params: {
  tier: MotivationTier;
  timeWindow: TimeWindow;
  trajectory: TrajectoryDirection;
  highPriorityOpen: boolean;
}): QuoteTheme {
  if (params.tier === 'compassion') {
    return params.timeWindow === 'night' || params.trajectory === 'rebuilding'
      ? 'renewal'
      : 'resilience';
  }
  if (params.tier === 'momentum') {
    if (params.highPriorityOpen) return 'courage';
    if (params.trajectory === 'rising') return 'consistency';
    return params.timeWindow === 'morning' ? 'discipline' : 'resilience';
  }
  return params.timeWindow === 'night' ? 'curiosity' : 'discipline';
}

export function drawUniqueDailyQuote(
  tier: MotivationTier,
  uidScope = 'default',
  preferredTheme?: QuoteTheme
): FamousQuoteEntry {
  const pool = QUOTE_POOLS[tier];
  const deckKey = `study_cake_quote_deck_${uidScope}_${tier}`;
  const lastKey = `study_cake_last_quote_${uidScope}_${tier}`;

  let deck: number[] | null = null;
  let lastId: string | undefined;

  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const rawDeck = window.localStorage.getItem(deckKey);
      if (rawDeck) {
        const parsed = JSON.parse(rawDeck);
        if (Array.isArray(parsed) && parsed.length > 0) {
          deck = parsed.filter((n) => typeof n === 'number' && n >= 0 && n < pool.length);
        }
      }
      lastId = window.localStorage.getItem(lastKey) ?? undefined;
    } catch {
      // Fallback to in-memory
    }
  }

  if (!deck) {
    const mem = inMemoryDeckStore.get(deckKey);
    if (mem && mem.length > 0) deck = [...mem];
    lastId = lastId ?? inMemoryLastQuoteStore.get(lastKey);
  }

  if (!deck || deck.length === 0) {
    deck = shuffleIndices(pool.length, lastId, pool);
  }

  // Context-aware match among remaining unused deck items (guarantees 0 repeats across full cycle & reshuffle boundary)
  let pickPos = 0;
  if (preferredTheme && deck.length > 1) {
    const matchPos = deck.findIndex(
      (idx) => pool[idx]?.theme === preferredTheme && pool[idx]?.id !== lastId
    );
    if (matchPos >= 0) pickPos = matchPos;
  }

  const [nextIndex] = deck.splice(pickPos, 1);
  const chosen = pool[nextIndex] ?? pool[0];

  inMemoryDeckStore.set(deckKey, deck);
  inMemoryLastQuoteStore.set(lastKey, chosen.id);

  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(deckKey, JSON.stringify(deck));
      window.localStorage.setItem(lastKey, chosen.id);
    } catch {
      // Ignore storage quota errors
    }
  }

  return chosen;
}

function nextEmojiForBracket(bracket: ProgressBracket, uidScope = 'default'): string {
  const list = BRACKET_EMOJIS[bracket];
  const key = `study_cake_emoji_idx_${uidScope}_${bracket}`;
  let current = inMemoryEmojiIdxStore.get(key) ?? 0;

  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const raw = window.localStorage.getItem(key);
      if (raw !== null) {
        const parsed = Number(raw);
        if (Number.isInteger(parsed) && parsed >= 0) current = parsed;
      }
    } catch {
      // Ignore
    }
  }

  const nextIdx = (current + 1) % list.length;
  inMemoryEmojiIdxStore.set(key, nextIdx);
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(key, String(nextIdx));
    } catch {
      // Ignore
    }
  }

  return list[current % list.length];
}

export function getSavedQuotes(uidScope = 'default'): SavedQuoteItem[] {
  const key = `study_cake_saved_quotes_${uidScope}`;
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const raw = window.localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed as SavedQuoteItem[];
      }
    } catch {
      // Fallback to in-memory
    }
  }
  return inMemorySavedQuotesStore.get(key) ?? [];
}

export function toggleSavedQuote(
  quote: Omit<SavedQuoteItem, 'savedAt'>,
  uidScope = 'default'
): { saved: SavedQuoteItem[]; isNowSaved: boolean } {
  const key = `study_cake_saved_quotes_${uidScope}`;
  const current = getSavedQuotes(uidScope);
  const exists = current.some((item) => item.id === quote.id);
  const next = exists
    ? current.filter((item) => item.id !== quote.id)
    : [{ ...quote, savedAt: new Date().toISOString() }, ...current];

  inMemorySavedQuotesStore.set(key, next);
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }
  return { saved: next, isNowSaved: !exists };
}

function buildCoachNote(
  breakdown: DailyProgressBreakdown,
  language: AppLanguage
): string {
  const isBn = language === 'bn';
  const { timeWindow, trajectory, activeStudyStreakDays, highPriorityDone, highPriorityTotal, focusMinutesToday } =
    breakdown;

  const parts: string[] = [];

  if (isBn) {
    const windowNote =
      timeWindow === 'morning'
        ? 'সকালের সতেজ সময়েই শক্ত ভিত্তি গড়ে তুলছেন।'
        : timeWindow === 'afternoon'
          ? 'দিনের মাঝপথে ছন্দ ধরে রাখা দারুণ কার্যকর।'
          : timeWindow === 'evening'
            ? 'সন্ধ্যার শান্ত সময়ে মনোযোগী অগ্রগতি চোখে পড়ার মতো।'
            : 'রাতের নিরিবিলি সময়ে নিজেকে চাপ না দিয়ে সচেতন গতিতে এগোন।';
    parts.push(windowNote);

    if (activeStudyStreakDays >= 2) {
      parts.push(`আপনি টানা ${activeStudyStreakDays} দিন ধরে পড়াশোনার ধারাবাহিকতা বজায় রেখেছেন।`);
    }
    if (highPriorityTotal > 0) {
      parts.push(`উচ্চ-গুরুত্বপূর্ণ কাজ সম্পন্ন: ${highPriorityDone}/${highPriorityTotal}টি।`);
    }
    if (trajectory === 'rising') {
      parts.push('গতকালের তুলনায় আজকের গতি স্পষ্টভাবে ঊর্ধ্বমুখী।');
    } else if (focusMinutesToday > 0) {
      parts.push(`আজ ফোকাস ল্যাবে ${focusMinutesToday} মিনিট গভীর অধ্যয়ন যুক্ত হয়েছে।`);
    }
  } else {
    const windowNote =
      timeWindow === 'morning'
        ? 'Strong morning rhythm sets the tone for an unhurried day.'
        : timeWindow === 'afternoon'
          ? 'Midday steadiness turns planned intent into real output.'
          : timeWindow === 'evening'
            ? 'Focused evening effort compounds steadily without rushing.'
            : 'During late hours, honor sustainable pace and restful closure.';
    parts.push(windowNote);

    if (activeStudyStreakDays >= 2) {
      parts.push(`${activeStudyStreakDays}-day continuous study streak active.`);
    }
    if (highPriorityTotal > 0) {
      parts.push(`High-priority focus: ${highPriorityDone}/${highPriorityTotal} complete.`);
    }
    if (trajectory === 'rising') {
      parts.push('Pace is trending ahead of yesterday.');
    } else if (focusMinutesToday > 0) {
      parts.push(`${focusMinutesToday}m of verified focus recorded today.`);
    }
  }

  return parts.join(' ');
}

export function buildDailyMotivationPopup(params: {
  percent: number;
  language: AppLanguage;
  uidScope?: string;
  studentName?: string;
  algorithmic?: DailyAlgorithmicInput;
}): DailyMotivationResult {
  const analysis = params.algorithmic
    ? analyzeDailyAlgorithmicSignals(params.algorithmic)
    : analyzeDailyAlgorithmicSignals({
        todayKey: new Date().toISOString().slice(0, 10),
        routineSessions: [],
        completedRoutineSessionIds: [],
        todaysTasks: [],
        focusSessions: [],
        dailyCapacityMinutes: 180,
        language: params.language,
      });

  const pct = params.algorithmic
    ? analysis.breakdown.rawPercent
    : Math.max(0, Math.min(100, Math.round(params.percent)));

  const breakdown: DailyProgressBreakdown = params.algorithmic
    ? analysis.breakdown
    : {
        ...analysis.breakdown,
        rawPercent: pct,
        weightedScore: pct,
        priorityWeightedRatio: pct,
        bracket: classifyProgressBracket(pct),
      };

  const tier = classifyMotivationTier(pct);
  const bracket = classifyProgressBracket(pct);
  const emoji = nextEmojiForBracket(bracket, params.uidScope ?? 'default');
  const preferredTheme = selectContextPreferredTheme({
    tier,
    timeWindow: breakdown.timeWindow,
    trajectory: breakdown.trajectory,
    highPriorityOpen: breakdown.highPriorityTotal > breakdown.highPriorityDone,
  });
  const quoteEntry = drawUniqueDailyQuote(
    tier,
    params.uidScope ?? 'default',
    preferredTheme
  );

  const firstName = params.studentName?.trim().split(' ')[0] || '';
  const isBn = params.language === 'bn';

  let title = '';
  let primaryMessage = '';
  let secondaryMessage: string | undefined;

  if (bracket === 'peak') {
    if (isBn) {
      title = firstName
        ? `অভিনন্দন, ${firstName}! ১০০% নিখুঁত সাফল্য!`
        : 'অভিনন্দন! ১০০% নিখুঁত সাফল্য!';
      primaryMessage =
        'আপনি আজকের পুরো রুটিন ও কাজ ১০০% নিখুঁতভাবে সম্পন্ন করেছেন! আপনার এই নিষ্ঠা, একাগ্রতা এবং সময়ানুবর্তিতা সত্যিই অনুকরণীয়।';
    } else {
      title = firstName
        ? `Congratulations, ${firstName}! 100% Complete!`
        : 'Congratulations! 100% Complete!';
      primaryMessage =
        'You completed 100% of your planned routine and tasks today! Your discipline, calm focus, and follow-through set an inspiring benchmark.';
    }
  } else if (bracket === 'excellence') {
    if (isBn) {
      title = firstName
        ? `অভিনন্দন, ${firstName}! অসাধারণ অর্জন!`
        : 'অভিনন্দন! অসাধারণ অর্জন!';
      primaryMessage = `দারুণ হয়েছে! আপনি আজকের রুটিন ও কাজের ${pct}% সম্পন্ন করেছেন। সফলতার চূড়ান্ত ধাপে আপনি দারুণভাবে পৌঁছে গেছেন!`;
    } else {
      title = firstName
        ? `Congratulations, ${firstName}! Outstanding Achievement!`
        : 'Congratulations! Outstanding Achievement!';
      primaryMessage = `Brilliant performance! You completed ${pct}% of today’s routine and tasks. You are finishing the day with true excellence!`;
    }
  } else if (bracket === 'strong_finish') {
    if (isBn) {
      title = firstName
        ? `দারুণ এগোচ্ছেন, ${firstName}! জয়ের খুব কাছাকাছি!`
        : 'দারুণ এগোচ্ছেন! জয়ের খুব কাছাকাছি!';
      primaryMessage = `আপনি ইতিমধ্যেই আজকের রুটিন ও কাজের ${pct}% সম্পন্ন করেছেন—বড় একটি অংশ আপনার আয়ত্তে চলে এসেছে!`;
      secondaryMessage = `আজকের আপনার এই চমৎকার গতি দেখে আমি দৃঢ়ভাবে বিশ্বাস করি—বাকি অল্প কাজটুকুও আপনি শেষ করতে পারবেন এবং আগামীকাল থেকেই আপনার পুরো কাজ ১০০% সফলভাবে সম্পন্ন করবেন!`;
    } else {
      title = firstName
        ? `Strong Finish Ahead, ${firstName}!`
        : 'Strong Finish Ahead!';
      primaryMessage = `You have already completed ${pct}% of today’s routine and study work—most of your day is won!`;
      secondaryMessage = `Seeing your strong progress today at ${pct}%, I genuinely believe you will finish the rest of your study and complete all your full tasks starting tomorrow!`;
    }
  } else if (bracket === 'steady_build') {
    if (isBn) {
      title = firstName
        ? `দারুণ প্রচেষ্টা, ${firstName}! ছন্দ তৈরি হচ্ছে!`
        : 'দারুণ প্রচেষ্টা! ছন্দ তৈরি হচ্ছে!';
      primaryMessage = `আপনি আজকের রুটিন ও কাজের ${pct}% সম্পন্ন করেছেন। প্রতিটি সম্পন্ন কাজই আপনাকে লক্ষ্যের আরও কাছে নিয়ে যাচ্ছে!`;
      secondaryMessage = `আজকের আপনার এই ধারাবাহিক প্রচেষ্টা দেখে আমি বিশ্বাস করি—আপনি বাকি পড়াশোনাও সম্পন্ন করতে পারবেন এবং আগামীকাল থেকেই আপনার পুরো দিনের কাজ অনায়াসে শেষ করবেন!`;
    } else {
      title = firstName
        ? `Solid Momentum, ${firstName}! Keep Rising!`
        : 'Solid Momentum! Keep Rising!';
      primaryMessage = `You have completed ${pct}% of your routine and study tasks today. Every deliberate block compounds your confidence!`;
      secondaryMessage = `Seeing your steady progress today at ${pct}%, I truly believe in you—you can finish the rest of your study and complete your full tasks starting tomorrow!`;
    }
  } else if (bracket === 'slow_start') {
    if (isBn) {
      title = firstName
        ? `হতাশ হবেন না, ${firstName} — প্রতিটি শুরু মূল্যবান`
        : 'হতাশ হবেন না — প্রতিটি ছোট শুরুই মূল্যবান';
      primaryMessage =
        breakdown.timeWindow === 'morning'
          ? `দিন মাত্র শুরু হয়েছে এবং আপনি ইতিমধ্যেই ${pct}% এগিয়েছেন। নিজেকে চাপ না দিয়ে ধীরস্থিরভাবে পরবর্তী সেশনটি ধরুন।`
          : `আপনি আজ আপনার রুটিনের ${pct}% সম্পন্ন করতে পেরেছেন। কখনো কখনো দিন ভারী বা কঠিন হতে পারে—মন খারাপ করবেন না।`;
      secondaryMessage =
        'ছোট একটি পদক্ষেপ দিয়েই নতুন গতি তৈরি হয়। আমি বিশ্বাস করি আগামীকাল আপনি আরও দৃঢ়ভাবে ফিরে এসে দারুণ অগ্রগতি করবেন!';
    } else {
      title = firstName
        ? `Keep Heart, ${firstName} — Every Step Counts`
        : 'Keep Your Chin Up — Every Step Counts';
      primaryMessage =
        breakdown.timeWindow === 'morning'
          ? `Your day is still unfolding and you’ve already covered ${pct}%. Keep a calm, unhurried pace as you step into the next block.`
          : `You reached ${pct}% of today’s study plan. Some days carry unexpected friction or fatigue—be gentle with yourself.`;
      secondaryMessage =
        'One small focused step builds tomorrow’s comeback. Take a calm breath, reset, and rise stronger tomorrow!';
    }
  } else {
    if (isBn) {
      title = firstName
        ? `মন খারাপ করবেন না, ${firstName}`
        : 'মন খারাপ করবেন না — নতুন শুরু এখনই';
      primaryMessage =
        breakdown.timeWindow === 'morning'
          ? 'আজকের সাদা পাতা এখনো খোলা রয়েছে (০%)। মাত্র ১০–১৫ মিনিটের একটি ছোট সেশন দিয়েই সুন্দর সূচনা করা সম্ভব।'
          : 'আজ এখনো কোনো নির্ধারিত অংশ সম্পন্ন হয়নি (০%)। এতে হতাশ হওয়ার কিছু নেই—প্রতিটি শিক্ষার্থীর জীবনেই এমন বিশ্রাম বা বিরতির দিন আসে।';
      secondaryMessage =
        'পুরো দিনের হিসাব ভুলে আজ শুধু একটি ছোট কাজ বেছে নিন, এবং আগামীকাল নতুন উদ্যমে আপনার পুরো রুটিন শুরু করুন!';
    } else {
      title = firstName
        ? `Gentle Reset, ${firstName}`
        : 'Gentle Reset — A Fresh Start Awaits';
      primaryMessage =
        breakdown.timeWindow === 'morning'
          ? 'Your study canvas is fresh at 0% this morning. Starting a single 10-minute session is all it takes to spark momentum.'
          : 'No scheduled items have been checked off yet today (0%). Don’t be discouraged—every student encounters heavy or paused days.';
      secondaryMessage =
        'Let go of today’s pressure, complete one tiny step if energy allows, and come back tomorrow ready to improve your progress!';
    }
  }

  const resolvedTheme: QuoteTheme = quoteEntry.theme ?? preferredTheme;
  const contextualCoachNote = buildCoachNote(breakdown, params.language);

  return {
    tier,
    bracket,
    timeWindow: breakdown.timeWindow,
    trajectory: breakdown.trajectory,
    percent: pct,
    weightedScore: breakdown.weightedScore,
    emoji,
    title,
    primaryMessage,
    secondaryMessage,
    contextualCoachNote,
    nextMicroStep: analysis.nextMicroStep,
    breakdown,
    quote: {
      id: quoteEntry.id,
      tier,
      theme: resolvedTheme,
      text: isBn ? quoteEntry.bn : quoteEntry.en,
      author: isBn ? quoteEntry.authorBn : quoteEntry.authorEn,
      en: quoteEntry.en,
      bn: quoteEntry.bn,
      authorEn: quoteEntry.authorEn,
      authorBn: quoteEntry.authorBn,
    },
  };
}
