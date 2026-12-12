import type { AppLanguage } from '../../core/src';
import type { NotificationCategory } from './types';

export interface NotificationTemplateInput {
  category: NotificationCategory;
  language: AppLanguage;
  itemTitle?: string;
  subjectName?: string;
  dueDate?: string;
  minutes?: number;
  mode?: string;
}

export interface NotificationTemplateOutput {
  title: string;
  body: string;
  route: string;
}

/**
 * Deterministic notification copy builder.
 * Privacy guarantee: never includes self-reported wellbeing check-ins or private journal notes.
 */
export function renderNotificationTemplate(input: NotificationTemplateInput): NotificationTemplateOutput {
  const { category, language, itemTitle, subjectName, dueDate, minutes, mode } = input;
  const bn = language === 'bn';

  switch (category) {
    case 'deadline': {
      const label = itemTitle || (bn ? 'নির্ধারিত পড়া' : 'Academic task');
      return {
        title: bn ? 'সময়সীমা অনুস্মারক · STUDY CAKE' : 'Deadline Reminder · STUDY CAKE',
        body: bn
          ? `${label}${dueDate ? ` (${dueDate})` : ''} সম্পন্ন করার সময় এগিয়ে এসেছে।`
          : `${label}${dueDate ? ` (due ${dueDate})` : ''} is awaiting completion.`,
        route: '/app/planner',
      };
    }

    case 'focus': {
      const mins = minutes ?? 25;
      const label = subjectName || (bn ? 'মনোযোগ সেশন' : 'Focus session');
      return {
        title: bn ? 'মনোযোগ সেশন সম্পন্ন' : 'Focus Session Complete',
        body: bn
          ? `${label} এর ${mins} মিনিটের মনোযোগ সেশন সম্পন্ন হয়েছে। এবার একটু বিশ্রাম নিন।`
          : `${label} completed (${mins} min). Take a calm pause before your next block.`,
        route: '/app/focus',
      };
    }

    case 'break': {
      const mins = minutes ?? 5;
      const modeLabel = mode === 'long_break' ? (bn ? 'দীর্ঘ বিরতি' : 'Long break') : (bn ? 'বিরতি' : 'Break');
      return {
        title: bn ? 'বিরতি শেষ হয়েছে' : 'Break Complete',
        body: bn
          ? `${mins} মিনিটের ${modeLabel} সম্পন্ন হয়েছে। প্রস্তুত হলে পরবর্তী সেশন শুরু করুন।`
          : `${modeLabel} (${mins} min) finished. Return to your study rhythm whenever ready.`,
        route: '/app/focus',
      };
    }

    case 'revision': {
      const topic = itemTitle || (bn ? 'পুনরাবৃত্তি বিষয়' : 'Revision topic');
      return {
        title: bn ? 'রিভিশনের সময় হয়েছে · STUDY CAKE' : 'Spaced Revision Due · STUDY CAKE',
        body: bn
          ? `আজকের পুনরাবৃত্তি সূচিতে রয়েছে: ${topic}।`
          : `Scheduled on your spaced repetition plan today: ${topic}.`,
        route: '/app/revision',
      };
    }

    case 'routine': {
      const subject = subjectName || (bn ? 'পড়াশোনা' : 'Study Session');
      const topic = itemTitle ? ` (${itemTitle})` : '';
      return {
        title: bn ? 'পড়ার সময় হয়েছে · STUDY CAKE' : 'Study Session Starting · STUDY CAKE',
        body: bn
          ? `${subject}${topic} এর নির্ধারিত সেশন শুরু করার সময় হয়েছে। প্রস্তুত হন।`
          : `Time to begin ${subject}${topic}. Settle into your calm study rhythm.`,
        route: '/app/routine',
      };
    }

    case 'test':
    default: {
      return {
        title: bn ? 'পরীক্ষামূলক বিজ্ঞপ্তি · STUDY CAKE' : 'Test Notification · STUDY CAKE',
        body: bn
          ? 'আপনার STUDY CAKE বিজ্ঞপ্তি চ্যানেল সক্রিয় রয়েছে এবং শান্ত সময়সূচি অনুসরণ করছে।'
          : 'Your STUDY CAKE notification channel is active and respecting your quiet hours.',
        route: '/app/notifications',
      };
    }
  }
}
