import React from 'react';
import { motion } from 'motion/react';

interface RevealProps {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}

export const EditorialReveal: React.FC<RevealProps> = ({ children, className = '', delay = 0 }) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.45, delay, ease: [0.16, 1, 0.3, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

interface EditorialCardProps {
  children: React.ReactNode;
  className?: string;
  warm?: boolean;
}

export const EditorialCard: React.FC<EditorialCardProps> = ({ children, className = '', warm = false }) => {
  return (
    <div
      className={`border border-[#D8D0B9] dark:border-[#3F3C34] rounded-xl p-6 transition-colors duration-200 ${
        warm
          ? 'bg-[#F2E8C8]/75 dark:bg-[#2E2C26]'
          : 'bg-white dark:bg-[#24231F]'
      } ${className}`}
    >
      {children}
    </div>
  );
};

export const EditorialDivider: React.FC<{ className?: string }> = ({ className = '' }) => (
  <hr className={`border-0 border-t border-[#D8D0B9] dark:border-[#3F3C34] ${className}`} />
);

import { t, type AppLanguage } from '../../core/src';

export const LoadingState: React.FC<{ label?: string; language?: AppLanguage }> = ({
  label,
  language = 'en',
}) => {
  const copy = t(language);
  return (
    <div className="w-full py-12 flex flex-col items-center justify-center text-center gap-3" role="status" aria-live="polite">
      <div className="w-8 h-8 border-2 border-[#D8D0B9] border-t-[#24231F] dark:border-[#3F3C34] dark:border-t-[#E8D99C] rounded-full animate-spin" />
      <p className="text-sm text-[#5C584D] dark:text-[#C8C0AA]">{label ?? copy.common.loading}</p>
    </div>
  );
};

export const EmptyState: React.FC<{
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}> = ({ title, description, actionLabel, onAction }) => (
  <div className="border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1] dark:bg-[#24231F] rounded-xl p-8 text-center">
    <h3 className="font-editorial text-xl text-[#24231F] dark:text-[#FAF8F1]">{title}</h3>
    <p className="mt-2 text-sm text-[#5C584D] dark:text-[#C8C0AA] max-w-md mx-auto leading-relaxed">{description}</p>
    {actionLabel && onAction && (
      <button
        type="button"
        onClick={onAction}
        className="mt-5 inline-flex items-center justify-center px-5 py-2.5 text-sm font-medium rounded-lg bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F] hover:opacity-90 transition-opacity whitespace-nowrap"
      >
        {actionLabel}
      </button>
    )}
  </div>
);

export const FeedbackBanner: React.FC<{
  tone: 'error' | 'success' | 'info';
  message: string;
  onDismiss?: () => void;
  dismissLabel?: string;
  language?: AppLanguage;
}> = ({ tone, message, onDismiss, dismissLabel, language = 'en' }) => {
  const copy = t(language);
  const toneStyles =
    tone === 'error'
      ? 'bg-[#F8EAE6] border-[#C98A7A] text-[#5C2318] dark:bg-[#3A221D] dark:border-[#8C4F41] dark:text-[#F6D6CE]'
      : tone === 'success'
      ? 'bg-[#EEF2E6] border-[#A7B58C] text-[#2B381B] dark:bg-[#232B1A] dark:border-[#5D6D45] dark:text-[#DFE8CE]'
      : 'bg-[#F2E8C8] border-[#D8D0B9] text-[#24231F] dark:bg-[#2E2C26] dark:border-[#3F3C34] dark:text-[#FAF8F1]';

  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`border rounded-lg px-4 py-3 text-sm flex items-center justify-between gap-4 ${toneStyles}`}
    >
      <span>{message}</span>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="text-xs font-medium underline underline-offset-4 shrink-0"
        >
          {dismissLabel ?? copy.common.dismiss}
        </button>
      )}
    </div>
  );
};
