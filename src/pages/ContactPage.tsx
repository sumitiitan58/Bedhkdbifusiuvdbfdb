import { Link } from 'react-router-dom';
import { ArrowLeft, ExternalLink, Mail, MessageCircle, Send, Youtube } from 'lucide-react';
import { PageLayout } from '../layouts/PageLayout';
import { ResponsiveContainer } from '../components/ResponsiveContainer';
import { SeoHead } from '../components/SeoHead';
import { BRAND_CONFIG } from '../assets/brand';

export default function ContactPage() {
  return (
    <PageLayout>
      <SeoHead
        title="Contact & Support | Prepskm"
        description="Reach the Prepskm team (@unfiltereddsumit), join the free @prepskm Telegram channel, report syllabus issues, or request data deletion."
        canonicalPath="/contact"
      />
      <ResponsiveContainer className="py-8 sm:py-12 max-w-4xl">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-600 dark:text-sky-400 hover:underline mb-6"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Prepskm Home
        </Link>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1120] p-6 sm:p-10 space-y-8">
          <header className="space-y-3 border-b border-slate-200 dark:border-slate-800 pb-6">
            <h1 className="font-display text-2xl sm:text-4xl font-bold text-slate-900 dark:text-white">
              Contact Prepskm &amp; Student Support
            </h1>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 max-w-2xl">
              Have a question paper request, spotted an answer-key typo, or need account/privacy help? Reach out directly on
              Telegram or email.
            </p>
          </header>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <a
              href={BRAND_CONFIG.telegramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="group rounded-xl border border-blue-200 dark:border-sky-500/30 bg-blue-50/60 dark:bg-sky-950/25 p-5 transition-colors hover:border-blue-400"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 font-bold text-slate-900 dark:text-white">
                  <Send className="w-4 h-4 text-blue-600 dark:text-sky-400" />
                  Telegram Community ({BRAND_CONFIG.telegramHandle})
                </span>
                <ExternalLink className="w-4 h-4 text-slate-400 group-hover:text-blue-600" />
              </div>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                Daily free PDFs, JEE/NEET/BSEB 2027 updates, formula drops, and fastest response for student requests.
              </p>
            </a>

            <a
              href={`mailto:${BRAND_CONFIG.supportEmail}`}
              className="group rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-5 transition-colors hover:border-slate-400"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 font-bold text-slate-900 dark:text-white">
                  <Mail className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  Official Support Email
                </span>
                <ExternalLink className="w-4 h-4 text-slate-400 group-hover:text-emerald-600" />
              </div>
              <p className="mt-2 text-sm font-mono text-blue-700 dark:text-sky-400">{BRAND_CONFIG.supportEmail}</p>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                For privacy/DPDP requests, content feedback, or copyright inquiries.
              </p>
            </a>

            <a
              href="https://www.youtube.com/@unfiltereddsumit"
              target="_blank"
              rel="noopener noreferrer"
              className="group rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-5 transition-colors hover:border-rose-400"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 font-bold text-slate-900 dark:text-white">
                  <Youtube className="w-4 h-4 text-rose-600" />
                  YouTube ({BRAND_CONFIG.creatorHandle})
                </span>
                <ExternalLink className="w-4 h-4 text-slate-400 group-hover:text-rose-500" />
              </div>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                Strategy plans, 60-day sprints, and chapter walk-throughs by Sumit Kumar.
              </p>
            </a>

            <Link
              to="/community"
              className="group rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-5 transition-colors hover:border-blue-400"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 font-bold text-slate-900 dark:text-white">
                  <MessageCircle className="w-4 h-4 text-blue-600 dark:text-sky-400" />
                  Live Student Study Groups
                </span>
              </div>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                Join moderated JEE, NEET, CBSE &amp; BSEB peer study groups directly inside Prepskm.
              </p>
            </Link>
          </div>
        </div>
      </ResponsiveContainer>
    </PageLayout>
  );
}
