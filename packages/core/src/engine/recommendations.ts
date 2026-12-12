import { isPreferredRestDay, isValidDateKey } from '../dateUtils';
import { formatLocalizedDate, formatMinutes, formatNumber, formatPercent, formatRestDay } from '../i18n/formatters';
import { t } from '../i18n/index';
import type {
  AppLanguage,
  EngineRecommendation,
  Exam,
  FocusSession,
  RestDay,
  RevisionPlan,
  StudyTask,
  WellbeingCheckin,
} from '../types';
import { calculateFocusConsistency } from './consistency';
import { getDueRevisionPlans, getExamCountdownDays } from './revision';
import { proposeAdaptiveSchedule } from './scheduling';
import { analyzeWorkloadCapacity } from './workload';

export interface RecommendationContext {
  todayKey: string;
  dailyAvailableMinutes: number;
  preferredRestDay: RestDay;
  tasks: StudyTask[];
  focusSessions: FocusSession[];
  revisionPlans: RevisionPlan[];
  exams: Exam[];
  wellbeingCheckins: WellbeingCheckin[];
}

/**
 * Generates deterministic, explainable study recommendations.
 * Never diagnoses medical or psychological conditions.
 */
export function generateDeterministicRecommendations(
  ctx: RecommendationContext,
  language: AppLanguage = 'en'
): EngineRecommendation[] {
  if (!ctx || !isValidDateKey(ctx.todayKey)) return [];
  const recommendations: EngineRecommendation[] = [];
  const catalog = t(language);
  const isBn = language === 'bn';

  const workload = analyzeWorkloadCapacity({
    tasks: ctx.tasks,
    todayKey: ctx.todayKey,
    dailyAvailableMinutes: ctx.dailyAvailableMinutes,
    preferredRestDay: ctx.preferredRestDay,
  });

  // 1. Over-capacity check + concrete task move proposal
  const scheduleProposals = proposeAdaptiveSchedule(ctx.tasks, {
    todayKey: ctx.todayKey,
    dailyAvailableMinutes: ctx.dailyAvailableMinutes,
    preferredRestDay: ctx.preferredRestDay,
    language,
  });

  if (workload.todayUtilizationPercent > 100 && scheduleProposals.length > 0) {
    const first = scheduleProposals[0];
    const targetLabel = formatLocalizedDate(first.proposedScheduledDate, language, 'short');
    recommendations.push({
      id: `rec-workload-${first.taskId}`,
      category: 'workload',
      title: isBn
        ? 'আজকের পরিকল্পিত পড়াশোনা আপনার সামর্থ্য ছাড়িয়ে গেছে'
        : 'Planned study time exceeds today’s capacity',
      explanation: isBn
        ? `আজকের জন্য ${formatMinutes(workload.todayPlannedMinutes, language)} পড়া নির্ধারিত আছে, যেখানে আপনার সামর্থ্য ${formatMinutes(workload.dailyAvailableMinutes, language)} (${formatPercent(workload.todayUtilizationPercent, language)})। “${first.title}” কাজটি ${targetLabel} তারিখে সরিয়ে নেওয়ার কথা ভাবতে পারেন।`
        : `Today has ${workload.todayPlannedMinutes}m planned against ${workload.dailyAvailableMinutes}m available (${workload.todayUtilizationPercent}%). Consider moving "${first.title}" to ${first.proposedScheduledDate}.`,
      actionLabel: isBn ? `${targetLabel} তারিখে সরান` : `Move to ${first.proposedScheduledDate}`,
      actionTarget: 'planner',
      proposedTaskId: first.taskId,
      proposedDate: first.proposedScheduledDate,
    });
  } else if (workload.todayUtilizationPercent > 100) {
    recommendations.push({
      id: 'rec-workload-trim',
      category: 'workload',
      title: isBn ? 'আজকের পড়ার সূচি সামর্থ্যের চেয়ে বেশি' : 'Today’s study plan is above capacity',
      explanation: isBn
        ? `আজকের পরিকল্পিত সময় (${formatMinutes(workload.todayPlannedMinutes, language)}) আপনার নির্ধারিত সামর্থ্যের (${formatMinutes(workload.dailyAvailableMinutes, language)}) চেয়ে বেশি। তুলনামূলক কম জরুরি কোনো কাজ হালকা দিনে সরিয়ে রাখুন।`
        : `Your planned study time (${workload.todayPlannedMinutes}m) exceeds your available capacity (${workload.dailyAvailableMinutes}m). Consider moving a lower-priority task to a lighter day.`,
      actionLabel: isBn ? 'প্ল্যানার দেখুন' : 'Review Planner',
      actionTarget: 'planner',
    });
  }

  // 2. Rest day protection
  if (isPreferredRestDay(ctx.todayKey, ctx.preferredRestDay) && workload.todayPlannedMinutes > 60) {
    const restLabel = formatRestDay(ctx.preferredRestDay, catalog);
    recommendations.push({
      id: 'rec-rest-day',
      category: 'rest',
      title: isBn ? 'আপনার নির্ধারিত বিশ্রামের দিন সুরক্ষিত রাখুন' : 'Protect your scheduled rest day',
      explanation: isBn
        ? `আপনি ${restLabel}-কে বিশ্রামের দিন হিসেবে বেছে নিয়েছেন, অথচ আজ ${formatMinutes(workload.todayPlannedMinutes, language)} পড়া নির্ধারিত রয়েছে। কম জরুরি কাজ সরিয়ে নিলে সাপ্তাহিক ধারাবাহিকতা বজায় থাকবে।`
        : `You set ${ctx.preferredRestDay} as your rest day, yet ${workload.todayPlannedMinutes}m of tasks are scheduled today. Deferring non-urgent items helps sustain weekly consistency.`,
      actionLabel: isBn ? 'ওয়ার্কলোড ইঞ্জিন খুলুন' : 'Open Workload Engine',
      actionTarget: 'workload',
    });
  }

  // 3. Consecutive demanding days
  if (workload.consecutiveDemandingDays >= 3) {
    recommendations.push({
      id: 'rec-consecutive-days',
      category: 'rest',
      title: isBn ? 'টানা কয়েক দিন বেশি চাপের সূচি' : 'Multiple demanding study days in a row',
      explanation: isBn
        ? `টানা ${formatNumber(workload.consecutiveDemandingDays, language)} দিন আপনার দৈনিক সামর্থ্যের প্রায় ৮৫% বা তার বেশি কাজ নির্ধারিত রয়েছে। আগামীকাল একটি সংক্ষিপ্ত ফোকাস সেশন বা শান্ত বিরতি রাখলে গতি টেকসই থাকবে।`
        : `You have ${workload.consecutiveDemandingDays} consecutive days near or above 85% capacity. Scheduling a shorter focus block or mindful break tomorrow can keep your pace sustainable.`,
      actionLabel: isBn ? 'স্ট্রেস স্টুডিও খুলুন' : 'Open Stress Studio',
      actionTarget: 'stress',
    });
  }

  // 4. Due spaced revision
  const dueRevisions = getDueRevisionPlans(ctx.revisionPlans, ctx.todayKey);
  if (dueRevisions.length > 0) {
    recommendations.push({
      id: 'rec-revision-due',
      category: 'revision',
      title: isBn
        ? `আজ ${formatNumber(dueRevisions.length, language)}টি রিভিশন বিষয় প্রাপ্য হয়েছে`
        : `${dueRevisions.length} revision ${dueRevisions.length === 1 ? 'topic is' : 'topics are'} due today`,
      explanation: isBn
        ? `সময়মতো স্পেসড রিভিশন (যেমন: “${dueRevisions[0].topic}”) শেষ করলে শেষ মুহূর্তের তাড়াহুড়ো ছাড়াই পড়া মনে থাকে।`
        : `Completing scheduled spaced reviews (such as "${dueRevisions[0].topic}") on time keeps recall steady without last-minute cramming.`,
      actionLabel: isBn ? 'রিভিশন ল্যাব খুলুন' : 'Open Revision Lab',
      actionTarget: 'revision',
    });
  }

  // 5. Upcoming exam within 7 days
  const upcomingExams = (ctx.exams ?? []).filter((e) => {
    const days = getExamCountdownDays(e, ctx.todayKey);
    return days >= 0 && days <= 7;
  });
  if (upcomingExams.length > 0) {
    const nextExam = upcomingExams[0];
    const daysLeft = getExamCountdownDays(nextExam, ctx.todayKey);
    recommendations.push({
      id: `rec-exam-${nextExam.id}`,
      category: 'scheduling',
      title: isBn
        ? daysLeft === 0
          ? `আজই “${nextExam.title}”`
          : `${formatNumber(daysLeft, language)} দিন পর “${nextExam.title}”`
        : `${nextExam.title} in ${daysLeft === 0 ? 'today' : `${daysLeft} day${daysLeft === 1 ? '' : 's'}`}`,
      explanation: isBn
        ? `“${nextExam.title}” সামনে চলে আসায় একটানা পড়ার চেয়ে ছোট ও মনোযোগী রিভিশন ব্লক বেছে নিলে বাকি সময়টুকু কাজে লাগবে।`
        : `Because "${nextExam.title}" is approaching, prioritizing short, focused review blocks over passive rereading will use your remaining time well.`,
      actionLabel: isBn ? 'পরীক্ষার প্রস্তুতি সাজান' : 'Plan Exam Prep',
      actionTarget: 'revision',
    });
  }

  // 6. Focus completion insight
  const focus = calculateFocusConsistency(ctx.focusSessions, ctx.todayKey);
  if (focus.totalSessions >= 3 && focus.completionRatePercent < 65) {
    recommendations.push({
      id: 'rec-focus-length',
      category: 'focus',
      title: isBn
        ? 'সহজে সম্পন্ন করতে ছোট ফোকাস ব্লক চেষ্টা করুন'
        : 'Try shorter focus blocks for steadier completion',
      explanation: isBn
        ? `মোট ${formatNumber(focus.totalSessions, language)}টি ফোকাস সেশনে আপনার সম্পন্ন করার হার ${formatPercent(focus.completionRatePercent, language)}। ২০–২৫ মিনিটের ছোট সেশন বেছে নিলে মাঝপথে ক্লান্তি কম আসে।`
        : `Your focus session completion rate is ${focus.completionRatePercent}% across ${focus.totalSessions} sessions. Switching to 20–25 minute intervals often reduces mid-session fatigue.`,
      actionLabel: isBn ? 'ফোকাস টাইমার সমন্বয় করুন' : 'Adjust Focus Timer',
      actionTarget: 'focus',
    });
  }

  // 7. Gentle self-reported tiredness/stress prompt (non-diagnostic)
  const latestCheckin = [...(ctx.wellbeingCheckins ?? [])].sort((a, b) => b.dateKey.localeCompare(a.dateKey))[0];
  if (
    latestCheckin &&
    latestCheckin.dateKey === ctx.todayKey &&
    (latestCheckin.stressLevel >= 4 || latestCheckin.energyLevel <= 2)
  ) {
    recommendations.push({
      id: 'rec-wellbeing-pause',
      category: 'rest',
      title: isBn
        ? 'শুরু করার আগে পাঁচ মিনিটের শান্ত বিরতি নিন'
        : 'Take a five-minute mindful break before starting',
      explanation: isBn
        ? 'আজকের চেক-ইনে আপনার শক্তি কম বা কাজের চাপ বেশি বলে উল্লেখ রয়েছে। সংক্ষিপ্ত শ্বাস অনুশীলন বা সহজ কাজ দিয়ে শুরু করলে পড়াশোনা স্বস্তিদায়ক হবে।'
        : 'Your optional check-in today noted lower energy or higher workload tension. A brief breathing pause or lighter task order may make studying feel more manageable.',
      actionLabel: isBn ? 'স্ট্রেস স্টুডিও দেখুন' : 'Visit Stress Studio',
      actionTarget: 'stress',
    });
  }

  if (recommendations.length === 0) {
    recommendations.push({
      id: 'rec-steady-pace',
      category: 'workload',
      title: isBn ? 'আজকের পড়ার সূচি ভারসাম্যপূর্ণ রয়েছে' : 'Your study plan is balanced for today',
      explanation: isBn
        ? 'পরিকল্পিত পড়ার সময় আপনার দৈনিক সামর্থ্যের ভেতরেই আছে এবং কোনো বকেয়া কাজের চাপ জমা নেই।'
        : 'Planned study minutes sit comfortably within your daily capacity, with no overdue workload clusters detected.',
      actionLabel: isBn ? 'ফোকাস সেশন শুরু করুন' : 'Start Focus Session',
      actionTarget: 'focus',
    });
  }

  return recommendations;
}
