export const BRAND_CONFIG = {
  name: 'Prepskm',
  domainName: 'PREPSKM.IN',
  wordmarkPrefix: 'prep',
  wordmarkAccent: 'skm',
  wordmarkSuffix: '.in',
  websiteUrl: 'https://prepskm.in/',
  logoPath: '/assets/aistudio/IMG_1563_f58ccdc0.png',
  fullLogoPath: '/assets/aistudio/IMG_1537_a6d48942.png',
  ogImagePath: '/assets/prepskm-og-card.png',
  logoAlt: 'Prepskm',
  supportEmail: 'support@prepskm.in',
  creatorName: 'Sumit Kumar',
  creatorHandle: '@unfiltereddsumit',
  telegramHandle: '@prepskm',
  telegramUrl: 'https://t.me/prepskm',
  youtubeUrl: 'https://www.youtube.com/@unfiltereddsumit',
  disclaimer:
    'Independent, 100% Free Platform built by @unfiltereddsumit (Not affiliated with NTA, CBSE, or BSEB).',
  socials: [
    {
      id: 'telegram',
      label: 'Telegram @prepskm',
      handle: '@prepskm',
      url: 'https://t.me/prepskm',
    },
    {
      id: 'youtube',
      label: 'YouTube',
      handle: '@unfiltereddsumit',
      url: 'https://www.youtube.com/@unfiltereddsumit',
    },
    {
      id: 'instagram',
      label: 'Instagram',
      handle: '@unfiltereddsumit',
      url: 'https://www.instagram.com/unfiltereddsumit/',
    },
  ],
  googleSitelinks: [
    {
      title: 'Study Materials & Inline DPPs',
      path: '/materials',
      description: 'Free JEE, NEET, CBSE & BSEB chapter notes, formula sheets, PYQs & inline DPPs.',
    },
    {
      title: 'NTA CBT Mock Tests',
      path: '/cbt-mocks',
      description: 'Free JEE Main, JEE Advanced, NEET UG & BSEB 50% OMR mock tests with instant analysis.',
    },
    {
      title: 'Chapter-Wise DPPs',
      path: '/dpp',
      description: 'Timed Daily Practice Problems for Physics, Chemistry, Maths & Biology with solutions.',
    },
    {
      title: 'Preps AI Doubt Solver',
      path: '/preps-ai',
      description: 'Free 24/7 JEE, NEET & Board AI doubt solver with Photo OCR and Hinglish steps.',
    },
    {
      title: 'All-India XP Leaderboard',
      path: '/leaderboard',
      description: 'Exam-wise weekly and all-time study XP leaderboard for JEE, NEET, BSEB & CBSE.',
    },
    {
      title: 'About Prepskm',
      path: '/about',
      description: 'Independent, 100% free study platform built by Sumit Kumar (@unfiltereddsumit).',
    },
  ],
} as const;
