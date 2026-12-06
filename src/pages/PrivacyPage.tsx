import { Link } from 'react-router-dom';
import { ShieldCheck, Lock, Mail, ArrowLeft } from 'lucide-react';
import { PageLayout } from '../layouts/PageLayout';
import { ResponsiveContainer } from '../components/ResponsiveContainer';
import { SeoHead } from '../components/SeoHead';
import { BRAND_CONFIG } from '../assets/brand';

export default function PrivacyPage() {
  return (
    <PageLayout>
      <SeoHead
        title="Privacy Policy | Prepskm"
        description="Prepskm Privacy Policy covering zero-ad student study data, Google Sign-In minimal profile scopes, India DPDP Act Section 9 minor protection, and account deletion."
        canonicalPath="/privacy"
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
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              <ShieldCheck className="w-4 h-4" />
              <span>100% Free · Zero Ads · Student Privacy First</span>
            </div>
            <h1 className="font-display text-2xl sm:text-4xl font-bold text-slate-900 dark:text-white">
              Prepskm Privacy Policy
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Effective Date: December 2, 2026 · Applies to https://prepskm.in/
            </p>
          </header>

          <section className="space-y-3">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">1. Independent Educational Platform</h2>
            <p className="text-sm sm:text-base text-slate-700 dark:text-slate-300 leading-relaxed">
              Prepskm (<span className="font-semibold">prepskm.in</span>) is an independent, 100% free, ad-free educational
              study ecosystem built by {BRAND_CONFIG.creatorName} ({BRAND_CONFIG.creatorHandle}) for Class 9–12, CBSE,
              Bihar Board (BSEB), JEE, and NEET students. We are not affiliated with NTA, CBSE, or BSEB.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">2. Data We Collect & Minimal Google Sign-In</h2>
            <ul className="list-disc pl-5 space-y-2 text-sm sm:text-base text-slate-700 dark:text-slate-300 leading-relaxed">
              <li>
                <span className="font-semibold">Guest Mode (No Account Required):</span> You can browse notes, DPPs, CBT
                mocks, and study games without signing in. Guest progress is stored locally in your browser.
              </li>
              <li>
                <span className="font-semibold">Google Sign-In (Basic Profile Only):</span> When you choose to sign in with
                Google to sync your streak, Prep Score, Mistake Notebook, or Community groups across devices, we only request
                your basic Google profile (name, email, and profile photo). We never request Google Drive or Gmail access at login.
              </li>
              <li>
                <span className="font-semibold">Public Community Identity:</span> Your email address is strictly isolated in
                private user storage and never exposed to other students. In study groups and leaderboards, only your chosen
                public <span className="font-mono">@username</span>, display name, and exam track are visible.
              </li>
              <li>
                <span className="font-semibold">Preps AI Photo OCR:</span> Uploaded question photos are compressed on your
                device and sent securely to our server solely to extract and solve the academic question. We do not sell or
                share uploaded study photos with advertisers.
              </li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Lock className="w-4 h-4 text-blue-600 dark:text-sky-400" />
              3. Student & Minor Protection (India DPDP Act Section 9 Guidance)
            </h2>
            <p className="text-sm sm:text-base text-slate-700 dark:text-slate-300 leading-relaxed">
              Because many Class 9–12, JEE, and NEET learners are under 18 years of age, Prepskm enforces strict child-safety
              defaults aligned with India’s Digital Personal Data Protection (DPDP) Act principles:
            </p>
            <ul className="list-disc pl-5 space-y-2 text-sm sm:text-base text-slate-700 dark:text-slate-300 leading-relaxed">
              <li>Zero behavioral ad-tracking, zero third-party ad networks, and zero sale of student data.</li>
              <li>Strictly Group-Only student community — private 1-on-1 direct messaging between users is disabled at both the interface and database levels to prevent unmoderated contact.</li>
              <li>Students under 18 should review account creation with a parent or legal guardian, who may request data review or full deletion at any time.</li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">4. Your Rights & Account Deletion</h2>
            <p className="text-sm sm:text-base text-slate-700 dark:text-slate-300 leading-relaxed">
              You may back up or clear your local progress anytime from your Profile page, or request complete deletion of
              your synced Firebase account data by emailing{' '}
              <a href={`mailto:${BRAND_CONFIG.supportEmail}`} className="text-blue-600 dark:text-sky-400 font-semibold hover:underline">
                {BRAND_CONFIG.supportEmail}
              </a>
              . Requests are fulfilled within 7 business days.
            </p>
          </section>

          <footer className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 text-sm text-slate-600 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Mail className="w-4 h-4" />
              Questions? Contact <a href={`mailto:${BRAND_CONFIG.supportEmail}`} className="underline">{BRAND_CONFIG.supportEmail}</a>
            </span>
            <div className="flex items-center gap-4">
              <Link to="/terms" className="text-blue-600 dark:text-sky-400 hover:underline font-medium">Terms of Service</Link>
              <Link to="/contact" className="text-blue-600 dark:text-sky-400 hover:underline font-medium">Contact &amp; Support</Link>
            </div>
          </footer>
        </div>
      </ResponsiveContainer>
    </PageLayout>
  );
}
