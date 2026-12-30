import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { STUDY_CAKE_LIVE_URL, t } from '../../../core/src';
import { FeedbackBanner, StudyCakeWordmark } from '../../../design-system/src';
import { useStudyCakeStore } from '../../../../apps/web/src/store/useStudyCakeStore';

const Shell: React.FC<{ title: string; subtitle: string; children: React.ReactNode }> = ({
  title,
  subtitle,
  children,
}) => {
  const { language, setLanguage } = useStudyCakeStore();
  const copy = t(language);

  return (
    <div className="min-h-screen bg-[#FAF8F1] dark:bg-[#1B1A17] text-[#24231F] dark:text-[#FAF8F1]">
      <header className="border-b border-[#D8D0B9] dark:border-[#3F3C34] px-4 sm:px-6 min-h-16 py-2 flex flex-wrap items-center justify-between gap-2 sm:gap-4">
        <Link to="/" aria-label={copy.nav.homeAria} className="shrink-0">
          <StudyCakeWordmark />
        </Link>
        <div className="flex items-center gap-2.5 sm:gap-4">
          <button
            type="button"
            onClick={() => setLanguage(language === 'en' ? 'bn' : 'en')}
            className="px-2.5 py-1.5 text-xs font-medium border border-[#D8D0B9] dark:border-[#3F3C34] rounded-lg hover:bg-[#F2E8C8]/60 dark:hover:bg-[#2E2C26] whitespace-nowrap"
          >
            {language === 'en' ? 'বাংলা' : 'EN'}
          </button>
          <Link to="/" className="inline-flex items-center gap-1.5 text-xs sm:text-sm hover:underline underline-offset-4 whitespace-nowrap">
            <ArrowLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            <span>{copy.common.backToHome}</span>
          </Link>
        </div>
      </header>
      <main className="max-w-3xl mx-auto px-6 py-14 space-y-8">
        <div className="pb-6 border-b border-[#D8D0B9] dark:border-[#3F3C34]">
          <p className="text-xs font-medium text-[#5C584D] dark:text-[#C8C0AA]">{subtitle}</p>
          <h1 className="mt-2 font-editorial text-4xl">{title}</h1>
        </div>
        <div className="space-y-5 text-sm leading-relaxed text-[#34322D] dark:text-[#C8C0AA]">
          {children}
        </div>
      </main>
    </div>
  );
};

export const PrivacyPage: React.FC = () => {
  const { language } = useStudyCakeStore();
  const copy = t(language);

  return (
    <Shell title={copy.info.privacy.title} subtitle={copy.info.legalSubtitle}>
      <p>{copy.info.privacy.intro}</p>
      <h2 className="font-editorial text-xl text-[#24231F] dark:text-[#FAF8F1] pt-3">
        {copy.info.privacy.wellbeingHeading}
      </h2>
      <p>{copy.info.privacy.wellbeingBody}</p>
      <h2 className="font-editorial text-xl text-[#24231F] dark:text-[#FAF8F1] pt-3">
        {copy.info.privacy.surveillanceHeading}
      </h2>
      <p>{copy.info.privacy.surveillanceBody}</p>
      <h2 className="font-editorial text-xl text-[#24231F] dark:text-[#FAF8F1] pt-3">
        {copy.info.privacy.exportHeading}
      </h2>
      <p>{copy.info.privacy.exportBody}</p>
    </Shell>
  );
};

export const TermsPage: React.FC = () => {
  const { language } = useStudyCakeStore();
  const copy = t(language);

  return (
    <Shell title={copy.info.terms.title} subtitle={copy.info.legalSubtitle}>
      <p>{copy.info.terms.intro}</p>
      <h2 className="font-editorial text-xl text-[#24231F] dark:text-[#FAF8F1] pt-3">
        {copy.info.terms.medicalHeading}
      </h2>
      <p>{copy.info.terms.medicalBody}</p>
      <h2 className="font-editorial text-xl text-[#24231F] dark:text-[#FAF8F1] pt-3">
        {copy.info.terms.accountHeading}
      </h2>
      <p>{copy.info.terms.accountBody}</p>
    </Shell>
  );
};

export const DocsPage: React.FC = () => {
  const { language } = useStudyCakeStore();
  const copy = t(language);

  return (
    <Shell title={copy.info.docs.title} subtitle={copy.info.docsSubtitle}>
      <p>{copy.info.docs.intro}</p>
      <ul className="list-disc pl-5 space-y-2">
        {copy.info.docs.bullets.map((b) => (
          <li key={b.label}>
            <strong>{b.label}</strong>: {b.detail}
          </li>
        ))}
      </ul>
    </Shell>
  );
};

export const ContactPage: React.FC = () => {
  const { language } = useStudyCakeStore();
  const copy = t(language);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim() || !email.includes('@') || message.trim().length < 10) {
      setError(copy.info.contact.validationError);
      return;
    }
    setSent(true);
    setName('');
    setEmail('');
    setMessage('');
  };

  return (
    <Shell title={copy.info.contact.title} subtitle={copy.info.contactSubtitle}>
      <p>{copy.info.contact.intro}</p>
      {error && (
        <FeedbackBanner tone="error" message={error} onDismiss={() => setError(null)} language={language} />
      )}
      {sent && <FeedbackBanner tone="success" message={copy.info.contact.sentSuccess} language={language} />}
      <form onSubmit={handleSubmit} className="space-y-4 pt-2" noValidate>
        <div>
          <label htmlFor="contact-name" className="block text-xs font-semibold mb-1">
            {copy.info.contact.nameLabel}
          </label>
          <input
            id="contact-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-white dark:bg-[#24231F]"
          />
        </div>
        <div>
          <label htmlFor="contact-email" className="block text-xs font-semibold mb-1">
            {copy.info.contact.emailLabel}
          </label>
          <input
            id="contact-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-white dark:bg-[#24231F]"
          />
        </div>
        <div>
          <label htmlFor="contact-msg" className="block text-xs font-semibold mb-1">
            {copy.info.contact.messageLabel}
          </label>
          <textarea
            id="contact-msg"
            rows={4}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-white dark:bg-[#24231F]"
          />
        </div>
        <button
          type="submit"
          className="px-6 py-2.5 text-sm font-semibold rounded-lg bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F]"
        >
          {copy.info.contact.sendBtn}
        </button>
      </form>

      <div className="pt-4 border-t border-[#D8D0B9] dark:border-[#3F3C34] text-xs text-[#5C584D] dark:text-[#C8C0AA] flex flex-wrap items-center gap-2">
        <span>{copy.common.liveWebsite}:</span>
        <a
          href={STUDY_CAKE_LIVE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-[#24231F] dark:text-[#FAF8F1] underline underline-offset-4"
        >
          {STUDY_CAKE_LIVE_URL}
        </a>
      </div>
    </Shell>
  );
};
