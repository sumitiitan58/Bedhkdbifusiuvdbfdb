import { Link } from 'react-router-dom';
import { FileCheck2, ArrowLeft } from 'lucide-react';
import { PageLayout } from '../layouts/PageLayout';
import { ResponsiveContainer } from '../components/ResponsiveContainer';
import { SeoHead } from '../components/SeoHead';
import { BRAND_CONFIG } from '../assets/brand';

export default function TermsPage() {
  return (
    <PageLayout>
      <SeoHead
        title="Terms of Service | Prepskm"
        description="Terms of Service for Prepskm (prepskm.in) — 100% free JEE, NEET, CBSE & Bihar Board (BSEB) study platform."
        canonicalPath="/terms"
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
            <div className="flex items-center gap-2 text-xs font-semibold text-blue-700 dark:text-sky-400">
              <FileCheck2 className="w-4 h-4" />
              <span>Fair Use &amp; Academic Integrity</span>
            </div>
            <h1 className="font-display text-2xl sm:text-4xl font-bold text-slate-900 dark:text-white">
              Prepskm Terms of Service
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Last Updated: December 2, 2026 · https://prepskm.in/
            </p>
          </header>

          <section className="space-y-3">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">1. Free Educational Access &amp; Independence</h2>
            <p className="text-sm sm:text-base text-slate-700 dark:text-slate-300 leading-relaxed">
              Prepskm is provided 100% free of charge for self-study and competitive exam practice. Prepskm is an independent
              initiative created by {BRAND_CONFIG.creatorName} ({BRAND_CONFIG.creatorHandle}) and is not affiliated with,
              endorsed by, or officially connected to the National Testing Agency (NTA), CBSE, or Bihar School Examination
              Board (BSEB). All CBT mock tests, OMR simulators, and Prep Score analytics are educational simulations.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">2. Student Community Conduct (Group-Only Policy)</h2>
            <ul className="list-disc pl-5 space-y-2 text-sm sm:text-base text-slate-700 dark:text-slate-300 leading-relaxed">
              <li>Community chats are strictly academic study groups. Harassing language, spam, exam leaks, or non-academic solicitation will result in message removal, group freeze, or account ban by moderators.</li>
              <li>Do not share personal phone numbers, home addresses, or private passwords inside study rooms.</li>
              <li>XP Leaderboard integrity is enforced through automated anti-cheat daily caps and timing checks. Attempting to spoof scores or automate XP farming may reset leaderboard standings.</li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">3. Preps AI Accuracy Disclaimer</h2>
            <p className="text-sm sm:text-base text-slate-700 dark:text-slate-300 leading-relaxed">
              Preps AI solutions, OCR photo transcriptions, and subjective step-marking feedback are AI-assisted study aids.
              Students should always cross-verify critical formulas, NCERT statements, and official board marking schemes.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">4. Intellectual Property &amp; Takedowns</h2>
            <p className="text-sm sm:text-base text-slate-700 dark:text-slate-300 leading-relaxed">
              Study notes and question sets curated on Prepskm are for personal non-commercial preparation. If you are a
              copyright holder and believe any uploaded resource requires attribution or removal, please email{' '}
              <a href={`mailto:${BRAND_CONFIG.supportEmail}`} className="text-blue-600 dark:text-sky-400 font-semibold hover:underline">
                {BRAND_CONFIG.supportEmail}
              </a>
              .
            </p>
          </section>

          <footer className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 text-sm text-slate-600 dark:text-slate-400">
            <span>{BRAND_CONFIG.disclaimer}</span>
            <div className="flex items-center gap-4">
              <Link to="/privacy" className="text-blue-600 dark:text-sky-400 hover:underline font-medium">Privacy Policy</Link>
              <Link to="/contact" className="text-blue-600 dark:text-sky-400 hover:underline font-medium">Contact</Link>
            </div>
          </footer>
        </div>
      </ResponsiveContainer>
    </PageLayout>
  );
}
