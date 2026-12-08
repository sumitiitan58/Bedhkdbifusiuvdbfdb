import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

export type AppLanguage = 'en' | 'hinglish' | 'hi' | 'es' | 'ar' | 'fr' | 'pt' | 'id';

export interface LanguageOption {
  code: AppLanguage;
  label: string;
  nativeLabel: string;
  region: string;
  dir: 'ltr' | 'rtl';
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: 'en', label: 'English', nativeLabel: 'English', region: 'Global', dir: 'ltr' },
  { code: 'hinglish', label: 'Hinglish', nativeLabel: 'Hinglish', region: 'India', dir: 'ltr' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी', region: 'India', dir: 'ltr' },
  { code: 'es', label: 'Spanish', nativeLabel: 'Español', region: 'LATAM / Spain', dir: 'ltr' },
  { code: 'ar', label: 'Arabic', nativeLabel: 'العربية', region: 'MENA', dir: 'rtl' },
  { code: 'fr', label: 'French', nativeLabel: 'Français', region: 'EU / Africa', dir: 'ltr' },
  { code: 'pt', label: 'Portuguese', nativeLabel: 'Português', region: 'Brazil / PT', dir: 'ltr' },
  { code: 'id', label: 'Indonesian', nativeLabel: 'Bahasa Indonesia', region: 'SEA', dir: 'ltr' },
];

const LANGUAGE_STORAGE_KEY = 'prepskm_language_v2';
const EYECARE_STORAGE_KEY = 'prepskm_eyecare_paper_v1';

type TranslationEntry = Partial<Record<AppLanguage, string>> & { en: string };

const TRANSLATIONS: Record<string, TranslationEntry> = {
  // Primary Navigation
  'nav.home': {
    en: 'Home',
    hinglish: 'Home',
    hi: 'होम',
    es: 'Inicio',
    ar: 'الرئيسية',
    fr: 'Accueil',
    pt: 'Início',
    id: 'Beranda',
  },
  'nav.materials': {
    en: 'Materials & Notes',
    hinglish: 'Notes & PDFs',
    hi: 'स्टडी नोट्स',
    es: 'Apuntes',
    ar: 'المذكرات',
    fr: 'Fiches',
    pt: 'Materiais',
    id: 'Materi',
  },
  'nav.dpp': {
    en: 'Chapter DPPs',
    hinglish: 'Chapter DPPs',
    hi: 'चैप्टर DPP',
    es: 'Prácticas',
    ar: 'تمارين يومية',
    fr: 'Exercices',
    pt: 'Listas DPP',
    id: 'Latihan Bab',
  },
  'nav.mocks': {
    en: 'CBT Mocks',
    hinglish: 'CBT Mocks',
    hi: 'CBT मॉक्स',
    es: 'Simulacros',
    ar: 'اختبارات CBT',
    fr: 'Examens Blancs',
    pt: 'Simulados',
    id: 'Tryout CBT',
  },
  'nav.arena': {
    en: 'Apex Arena',
    hinglish: 'Apex Arena',
    hi: 'एपेक्स एरिना',
    es: 'Arena',
    ar: 'ساحة التحدي',
    fr: 'Arène',
    pt: 'Arena',
    id: 'Arena',
  },
  'nav.learn': {
    en: 'Learn & PYQs',
    hinglish: 'PYQ Hub',
    hi: 'लर्न व PYQs',
    es: 'Aprender',
    ar: 'تعلّم',
    fr: 'Apprendre',
    pt: 'Estudar',
    id: 'Belajar',
  },

  // Mobile Short Tabs
  'mobile.home': { en: 'Home', hinglish: 'Home', hi: 'होम', es: 'Inicio', ar: 'الرئيسية', fr: 'Accueil', pt: 'Início', id: 'Beranda' },
  'mobile.materials': { en: 'Notes', hinglish: 'Notes', hi: 'नोट्स', es: 'Apuntes', ar: 'مذكرات', fr: 'Fiches', pt: 'Notas', id: 'Materi' },
  'mobile.dpp': { en: 'DPPs', hinglish: 'DPPs', hi: 'DPP', es: 'Práctica', ar: 'تمارين', fr: 'Exos', pt: 'DPPs', id: 'Latihan' },
  'mobile.mocks': { en: 'Mocks', hinglish: 'Mocks', hi: 'मॉक्स', es: 'Tests', ar: 'موك', fr: 'Tests', pt: 'Testes', id: 'Tryout' },
  'mobile.arena': { en: 'Arena', hinglish: 'Arena', hi: 'एरिना', es: 'Arena', ar: 'الساحة', fr: 'Arène', pt: 'Arena', id: 'Arena' },

  // Sidebar Deep Tools
  'sidebar.deepTools': {
    en: 'Deep Tools',
    hinglish: 'Study Tools',
    hi: 'डीप टूल्स',
    es: 'Herramientas',
    ar: 'أدوات الدراسة',
    fr: 'Outils',
    pt: 'Ferramentas',
    id: 'Alat Belajar',
  },
  'sidebar.workspace': {
    en: 'Study Workspace',
    hinglish: 'Focus Desk',
    hi: 'स्टडी वर्कस्पेस',
    es: 'Espacio de Estudio',
    ar: 'مساحة الدراسة',
    fr: 'Espace d’Étude',
    pt: 'Espaço de Estudo',
    id: 'Ruang Belajar',
  },
  'sidebar.materials': {
    en: 'Study Materials & Notes',
    hinglish: 'Notes & PDFs',
    hi: 'स्टडी मटेरियल',
    es: 'Materiales y Apuntes',
    ar: 'المواد والمذكرات',
    fr: 'Fiches & Notes',
    pt: 'Materiais e Notas',
    id: 'Materi & Catatan',
  },
  'sidebar.dpp': {
    en: 'Chapter DPPs',
    hinglish: 'Chapter DPPs',
    hi: 'चैप्टर DPP',
    es: 'Prácticas por Tema',
    ar: 'تمارين الفصول',
    fr: 'Exercices Chapitre',
    pt: 'DPPs por Capítulo',
    id: 'Latihan per Bab',
  },
  'sidebar.mocks': {
    en: 'CBT Mock Tests',
    hinglish: 'NTA & Global CBT',
    hi: 'CBT मॉक टेस्ट',
    es: 'Simulacros CBT',
    ar: 'اختبارات محاكاة',
    fr: 'Examens CBT',
    pt: 'Simulados CBT',
    id: 'Tryout CBT',
  },
  'sidebar.tukka': {
    en: 'Tukka & Exam-IQ Lab',
    hinglish: 'Scientific Tukka Lab',
    hi: 'तुक्का व एग्जाम-IQ लैब',
    es: 'Lab de Estrategia',
    ar: 'مختبر استراتيجية الاختبار',
    fr: 'Lab Stratégie',
    pt: 'Lab de Estratégia',
    id: 'Lab Strategi Ujian',
  },
  'sidebar.social': {
    en: 'Study Squads & Duels',
    hinglish: 'Squads & 1v1 Duels',
    hi: 'स्टडी स्क्वाड व ड्यूल्स',
    es: 'Escuadrones y Duelos',
    ar: 'مجموعات وتحديات',
    fr: 'Groupes & Duels',
    pt: 'Grupos e Duelos',
    id: 'Skuad & Duel 1v1',
  },
  'sidebar.contribute': {
    en: 'Topper UGC Portal',
    hinglish: 'Contribute PYQs',
    hi: 'टॉपर UGC पोर्टल',
    es: 'Contribuir PYQs',
    ar: 'بوابة المساهمة',
    fr: 'Contribuer',
    pt: 'Contribuir',
    id: 'Portal Kontribusi',
  },
  'sidebar.ncert': {
    en: 'NCERT-to-PYQ',
    hinglish: 'NCERT-to-PYQ',
    hi: 'NCERT से PYQ',
    es: 'Concepto a PYQ',
    ar: 'منهج إلى أسئلة',
    fr: 'Cours vers Annales',
    pt: 'Teoria para PYQ',
    id: 'Konsep ke Soal',
  },
  'sidebar.mistakes': {
    en: 'Mistake Notebook',
    hinglish: 'Mistake Vault',
    hi: 'मिस्टेक नोटबुक',
    es: 'Cuaderno de Errores',
    ar: 'دفتر الأخطاء',
    fr: 'Carnet d’Erreurs',
    pt: 'Caderno de Erros',
    id: 'Buku Kesalahan',
  },
  'sidebar.analysis': {
    en: 'Test Analysis',
    hinglish: 'Score Autopsy',
    hi: 'टेस्ट एनालिसिस',
    es: 'Análisis de Tests',
    ar: 'تحليل الأداء',
    fr: 'Analyse des Tests',
    pt: 'Análise de Provas',
    id: 'Analisis Skor',
  },
  'sidebar.ai': {
    en: 'Preps AI Chat',
    hinglish: 'Preps AI Tutor',
    hi: 'प्रेप्स AI चैट',
    es: 'Tutor Preps AI',
    ar: 'المعلم الذكي AI',
    fr: 'Tuteur Preps AI',
    pt: 'Tutor Preps AI',
    id: 'Tutor Preps AI',
  },
  'sidebar.arena': {
    en: 'Apex Arena',
    hinglish: 'Apex Arena',
    hi: 'एपेक्स एरिना',
    es: 'Apex Arena',
    ar: 'ساحة أبيكس',
    fr: 'Apex Arena',
    pt: 'Apex Arena',
    id: 'Apex Arena',
  },
  'sidebar.profile': {
    en: 'Profile & Settings',
    hinglish: 'Profile & Settings',
    hi: 'प्रोफ़ाइल व सेटिंग्स',
    es: 'Perfil y Ajustes',
    ar: 'الملف والإعدادات',
    fr: 'Profil & Paramètres',
    pt: 'Perfil e Ajustes',
    id: 'Profil & Pengaturan',
  },

  // Top Bar Controls
  'top.search': {
    en: 'Search chapters, PYQs, mocks...',
    hinglish: 'Chapters, PYQs, mocks dhundo...',
    hi: 'चैप्टर, PYQ, मॉक खोजें...',
    es: 'Buscar temas, exámenes...',
    ar: 'ابحث عن الفصول والاختبارات...',
    fr: 'Rechercher chapitres, tests...',
    pt: 'Buscar capítulos, simulados...',
    id: 'Cari bab, soal, tryout...',
  },
  'top.guest': { en: 'Guest Mode', hinglish: 'Guest Mode', hi: 'गेस्ट मोड', es: 'Invitado', ar: 'وضع الضيف', fr: 'Invité', pt: 'Convidado', id: 'Tamu' },
  'top.signIn': { en: 'Start Free →', hinglish: 'Start Free →', hi: 'फ्री शुरू करें →', es: 'Empezar Gratis →', ar: 'ابدأ مجاناً →', fr: 'Commencer →', pt: 'Começar Grátis →', id: 'Mulai Gratis →' },
  'top.zen': { en: 'Zen', hinglish: 'Zen', hi: 'ज़ेन', es: 'Zen', ar: 'تركيز', fr: 'Zen', pt: 'Zen', id: 'Zen' },

  // Learn & PYQs Hub (BUG-01)
  'learn.title': {
    en: 'Learn & PYQs Hub',
    hinglish: 'Learn & PYQs Hub',
    hi: 'लर्न व PYQs हब',
    es: 'Centro de Aprendizaje y PYQs',
    ar: 'مركز التعلّم والأسئلة السابقة',
    fr: 'Hub Apprentissage & Annales',
    pt: 'Central de Estudos e PYQs',
    id: 'Pusat Belajar & Soal PYQ',
  },
  'learn.tabPyq': {
    en: 'Concept PYQs',
    hinglish: 'Concept PYQs',
    hi: 'कॉन्सेप्ट PYQs',
    es: 'PYQs por Concepto',
    ar: 'أسئلة المفاهيم',
    fr: 'Annales par Concept',
    pt: 'PYQs por Conceito',
    id: 'PYQ per Konsep',
  },
  'learn.tabPredictor': {
    en: '2027 Predictor',
    hinglish: '2027 Predictor',
    hi: '2027 प्रिडिक्टर',
    es: 'Predictor 2027',
    ar: 'توقعات 2027',
    fr: 'Prédicteur 2027',
    pt: 'Previsor 2027',
    id: 'Prediktor 2027',
  },
  'learn.tabNcert': {
    en: 'NCERT-to-PYQ',
    hinglish: 'NCERT-to-PYQ',
    hi: 'NCERT से PYQ',
    es: 'NCERT a PYQ',
    ar: 'المنهج إلى الأسئلة',
    fr: 'Cours vers Annales',
    pt: 'Teoria para PYQ',
    id: 'NCERT ke PYQ',
  },
};

interface LanguageContextValue {
  lang: AppLanguage;
  setLang: (next: AppLanguage) => void;
  toggleLang: () => void;
  t: (key: string, fallback?: string) => string;
  currentLanguageMeta: LanguageOption;
  paperEyeCare: boolean;
  togglePaperEyeCare: () => void;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

const VALID_LANG_SET = new Set<AppLanguage>(SUPPORTED_LANGUAGES.map((l) => l.code));

function readInitialLanguage(): AppLanguage {
  if (typeof window === 'undefined') return 'en';
  try {
    const saved = window.localStorage.getItem(LANGUAGE_STORAGE_KEY) as AppLanguage | null;
    if (saved && VALID_LANG_SET.has(saved)) return saved;
  } catch {
    // ignore storage limits
  }
  return 'en';
}

function readInitialEyeCare(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(EYECARE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<AppLanguage>(readInitialLanguage);
  const [paperEyeCare, setPaperEyeCare] = useState<boolean>(readInitialEyeCare);

  const currentLanguageMeta = useMemo(
    () => SUPPORTED_LANGUAGES.find((l) => l.code === lang) ?? SUPPORTED_LANGUAGES[0],
    [lang]
  );

  useEffect(() => {
    document.documentElement.lang = lang === 'hinglish' ? 'en-IN' : lang;
    document.documentElement.dir = currentLanguageMeta.dir;
    try {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
    } catch {
      // ignore storage limits
    }
  }, [lang, currentLanguageMeta.dir]);

  useEffect(() => {
    if (paperEyeCare) {
      document.documentElement.dataset.eyecare = 'paper';
    } else {
      delete document.documentElement.dataset.eyecare;
    }
    try {
      window.localStorage.setItem(EYECARE_STORAGE_KEY, String(paperEyeCare));
    } catch {
      // ignore
    }
  }, [paperEyeCare]);

  const setLang = useCallback((next: AppLanguage) => {
    if (VALID_LANG_SET.has(next)) setLangState(next);
  }, []);

  const toggleLang = useCallback(() => {
    setLangState((prev) => {
      const idx = SUPPORTED_LANGUAGES.findIndex((l) => l.code === prev);
      return SUPPORTED_LANGUAGES[(idx + 1) % SUPPORTED_LANGUAGES.length].code;
    });
  }, []);

  const togglePaperEyeCare = useCallback(() => {
    setPaperEyeCare((prev) => !prev);
  }, []);

  const t = useCallback(
    (key: string, fallback?: string): string => {
      const entry = TRANSLATIONS[key];
      if (!entry) return fallback ?? key;
      return entry[lang] ?? entry.en ?? fallback ?? key;
    },
    [lang]
  );

  const value = useMemo<LanguageContextValue>(
    () => ({
      lang,
      setLang,
      toggleLang,
      t,
      currentLanguageMeta,
      paperEyeCare,
      togglePaperEyeCare,
    }),
    [lang, setLang, toggleLang, t, currentLanguageMeta, paperEyeCare, togglePaperEyeCare]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return ctx;
}
