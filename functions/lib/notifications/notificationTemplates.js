"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildServerNotificationContent = buildServerNotificationContent;
function buildServerNotificationContent(opts) {
    const bn = opts.language === 'bn';
    switch (opts.category) {
        case 'deadline': {
            const label = opts.itemTitle || (bn ? 'নির্ধারিত কাজ' : 'Academic task');
            return {
                title: bn ? 'সময়সীমা অনুস্মারক · STUDY CAKE' : 'Deadline Reminder · STUDY CAKE',
                body: bn
                    ? `${label}${opts.dueDate ? ` (${opts.dueDate})` : ''} সম্পন্ন করার সময় এগিয়ে এসেছে।`
                    : `${label}${opts.dueDate ? ` (due ${opts.dueDate})` : ''} is awaiting completion.`,
                route: '/app/planner',
            };
        }
        case 'routine': {
            const routineName = opts.itemTitle || (bn ? 'সাপ্তাহিক পড়ার রুটিন' : 'Study Routine');
            return {
                title: bn ? 'রুটিন অনুস্মারক · STUDY CAKE' : 'Routine Reminder · STUDY CAKE',
                body: bn
                    ? `আপনার নির্ধারিত পড়ার সেশন শুরু হতে চলেছে: ${routineName}।`
                    : `Your scheduled study session is starting: ${routineName}.`,
                route: '/app/routine',
            };
        }
        case 'revision': {
            const topic = opts.itemTitle || (bn ? 'পুনরাবৃত্তি বিষয়' : 'Revision topic');
            return {
                title: bn ? 'রিভিশনের সময় হয়েছে · STUDY CAKE' : 'Spaced Revision Due · STUDY CAKE',
                body: bn
                    ? `আজকের পুনরাবৃত্তি সূচিতে রয়েছে: ${topic}।`
                    : `Scheduled on your spaced repetition plan today: ${topic}.`,
                route: '/app/revision',
            };
        }
        case 'focus':
            return {
                title: bn ? 'মনোযোগ সেশন সম্পন্ন' : 'Focus Session Complete',
                body: bn
                    ? 'আপনার মনোযোগ সেশন সম্পন্ন হয়েছে। এবার একটু বিশ্রাম নিন।'
                    : 'Focus session completed. Take a calm pause before your next block.',
                route: '/app/focus',
            };
        case 'break':
            return {
                title: bn ? 'বিরতি শেষ হয়েছে' : 'Break Complete',
                body: bn
                    ? 'বিরতি সম্পন্ন হয়েছে। প্রস্তুত হলে পরবর্তী সেশন শুরু করুন।'
                    : 'Break complete. Return to your study rhythm whenever ready.',
                route: '/app/focus',
            };
        default:
            return {
                title: bn ? 'STUDY CAKE বিজ্ঞপ্তি' : 'STUDY CAKE Notification',
                body: bn
                    ? 'আপনার অধ্যয়ন পরিকল্পনায় একটি নতুন আপডেট রয়েছে।'
                    : 'You have an upcoming update in your study workspace.',
                route: '/app/notifications',
            };
    }
}
//# sourceMappingURL=notificationTemplates.js.map