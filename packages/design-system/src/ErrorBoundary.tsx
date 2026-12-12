import React from 'react';
import { t, type AppLanguage } from '../../core/src';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode; language?: AppLanguage }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'An unexpected error occurred.' };
  }

  componentDidCatch(error: Error) {
    console.error('STUDY CAKE ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      const docLang = typeof document !== 'undefined' && document.documentElement.lang === 'bn' ? 'bn' : 'en';
      const lang: AppLanguage = this.props.language ?? docLang;
      const copy = t(lang);
      return (
        <div className="min-h-screen bg-[#FAF8F1] text-[#24231F] flex items-center justify-center p-6">
          <div className="max-w-lg w-full border border-[#D8D0B9] bg-white rounded-xl p-8">
            <h1 className="font-editorial text-2xl">{copy.errorBoundary.title}</h1>
            <p className="mt-3 text-sm text-[#5C584D] leading-relaxed">
              {copy.errorBoundary.description}
            </p>
            <p className="mt-3 text-xs text-[#5C584D] bg-[#FAF8F1] border border-[#D8D0B9] rounded-lg p-3 break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 px-5 py-2.5 text-sm font-medium bg-[#24231F] text-[#FAF8F1] rounded-lg hover:opacity-90"
            >
              {copy.common.reloadApp}
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
