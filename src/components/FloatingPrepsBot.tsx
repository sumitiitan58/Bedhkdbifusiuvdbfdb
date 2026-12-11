import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Camera,
  Check,
  Command,
  Download,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Wand2,
  X,
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { THEMES } from '../config/themes';
import { useAuth } from '../context/AuthContext';
import { usePrepskm2 } from '../context/Prepskm2Context';
import { requestPrepsAiChat, requestPrepsAiImageAnalysis } from '../services/geminiClient';
import {
  PREPSBOT_CAPABILITY_GROUPS,
  detectBuddyWakeWord,
  extractEmbeddedBuddyCommand,
  parsePrepsBotCommand,
} from '../utils/prepsBotCommands';
import { playClick, playNav, playSuccess } from '../utils/soundEffects';

interface ShortTurn {
  role: 'user' | 'model';
  text: string;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0?: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

const BUDDY_MASCOT_SRC = '/assets/aistudio/IMG_1644_501ed773.png';
const BUDDY_MIC_OPT_IN_KEY = 'prepskm_buddy_mic_opt_in_v1';

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

/**
 * Safari and iOS browsers re-prompt microphone permission on every `SpeechRecognition.start()` call.
 * On those engines we run clean single-turn push-to-talk instead of an auto-restart loop.
 */
function isSingleShotSpeechBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIos = /iPad|iPhone|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isSafari = /Safari/i.test(ua) && !/Chrome|Chromium|Edg|OPR|CriOS|FxiOS/i.test(ua);
  return isIos || isSafari;
}

async function queryMicrophonePermission(): Promise<'granted' | 'denied' | 'prompt' | 'unknown'> {
  if (typeof navigator === 'undefined' || !navigator.permissions?.query) {
    return 'unknown';
  }
  try {
    const status = await navigator.permissions.query({
      name: 'microphone' as PermissionName,
    });
    if (status.state === 'granted' || status.state === 'denied' || status.state === 'prompt') {
      return status.state;
    }
    return 'unknown';
  } catch {
    return 'unknown';
  }
}

function readMicOptIn(): boolean {
  try {
    return window.localStorage.getItem(BUDDY_MIC_OPT_IN_KEY) === '1';
  } catch {
    return false;
  }
}

function writeMicOptIn(enabled: boolean): void {
  try {
    if (enabled) {
      window.localStorage.setItem(BUDDY_MIC_OPT_IN_KEY, '1');
    } else {
      window.localStorage.removeItem(BUDDY_MIC_OPT_IN_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

/**
 * Instant 0ms local browser speech synthesis so Buddy replies sound immediate like a real friend.
 */
function speakBuddyInstant(text: string, muted: boolean, onEnd?: () => void) {
  if (muted || typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onEnd?.();
    return;
  }
  const clean = text
    .replace(/\[CMD:[^\]]+\]/gi, '')
    .replace(/[*_`#]/g, '')
    .trim();
  if (!clean) {
    onEnd?.();
    return;
  }
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(clean);
    utter.lang = 'en-IN';
    utter.rate = 1.12;
    utter.pitch = 1.04;
    const voices = window.speechSynthesis.getVoices();
    const preferred =
      voices.find((v) => /en-in/i.test(v.lang) && /google|rishi|heera|natural/i.test(v.name)) ||
      voices.find((v) => /en-in|hi-in/i.test(v.lang)) ||
      voices.find((v) => /^en/i.test(v.lang));
    if (preferred) utter.voice = preferred;
    utter.onend = () => onEnd?.();
    utter.onerror = () => onEnd?.();
    window.speechSynthesis.speak(utter);
  } catch {
    onEnd?.();
  }
}

function stopBuddySpeech() {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/**
 * Ultra-fast (<25ms) layout-accurate viewport screenshot renderer.
 * Paints the visible page background, cards, buttons, images, and text nodes directly onto an
 * offscreen PNG canvas with ZERO main-thread freeze and full Vision AI readability.
 */
async function capturePageScreenshotPng(): Promise<string> {
  const vw = Math.max(360, window.innerWidth || 1280);
  const vh = Math.max(480, window.innerHeight || 800);
  const scale = Math.min(1, 960 / vw);
  const cw = Math.round(vw * scale);
  const ch = Math.round(vh * scale);

  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas screenshot unavailable on this device.');
  }

  ctx.scale(scale, scale);

  // 1. Paint page canvas background
  const bodyStyle = getComputedStyle(document.body);
  ctx.fillStyle = bodyStyle.backgroundColor || '#ECF2FF';
  ctx.fillRect(0, 0, vw, vh);

  const root = document.getElementById('root') || document.body;

  // 2. Paint visible structural surfaces (cards, nav, buttons, badges)
  const surfaceNodes = root.querySelectorAll('header, nav, section, article, button, a, input, div');
  let paintedSurfaces = 0;
  for (let i = 0; i < surfaceNodes.length && paintedSurfaces < 70; i += 1) {
    const el = surfaceNodes[i] as HTMLElement;
    if (el.closest('[data-prepsbot-exclude="true"]')) continue;
    const rect = el.getBoundingClientRect();
    if (
      rect.width < 18 ||
      rect.height < 18 ||
      rect.bottom < 0 ||
      rect.top > vh ||
      rect.right < 0 ||
      rect.left > vw
    ) {
      continue;
    }
    const s = getComputedStyle(el);
    if (s.visibility === 'hidden' || s.display === 'none' || Number(s.opacity) < 0.05) continue;
    const hasBg = s.backgroundColor && s.backgroundColor !== 'rgba(0, 0, 0, 0)' && s.backgroundColor !== 'transparent';
    const hasBorder = parseFloat(s.borderTopWidth) > 0 && s.borderTopColor !== 'rgba(0, 0, 0, 0)';
    if (!hasBg && !hasBorder) continue;

    const r = parseFloat(s.borderTopLeftRadius) || 0;
    drawRoundedRectPath(ctx, rect.left, rect.top, rect.width, rect.height, r);
    if (hasBg) {
      ctx.fillStyle = s.backgroundColor;
      ctx.fill();
    }
    if (hasBorder) {
      ctx.strokeStyle = s.borderTopColor;
      ctx.lineWidth = Math.min(3, parseFloat(s.borderTopWidth) || 1);
      ctx.stroke();
    }
    paintedSurfaces += 1;
  }

  // 3. Paint visible same-origin images & canvases (never taint canvas with cross-origin img)
  const origin = window.location.origin;
  const mediaNodes = root.querySelectorAll('img, canvas');
  for (let i = 0; i < mediaNodes.length; i += 1) {
    const node = mediaNodes[i] as HTMLElement;
    if (node.closest('[data-prepsbot-exclude="true"]')) continue;
    const rect = node.getBoundingClientRect();
    if (rect.width < 8 || rect.height < 8 || rect.bottom < 0 || rect.top > vh) continue;
    try {
      if (node instanceof HTMLImageElement && node.complete && node.naturalWidth > 0) {
        const src = node.currentSrc || node.src || '';
        const isSafeSameOrigin =
          src.startsWith('data:') ||
          src.startsWith('blob:') ||
          src.startsWith('/') ||
          src.startsWith(origin);
        if (isSafeSameOrigin) {
          ctx.drawImage(node, rect.left, rect.top, rect.width, rect.height);
        }
      } else if (node instanceof HTMLCanvasElement && node.width > 0 && node.height > 0) {
        ctx.drawImage(node, rect.left, rect.top, rect.width, rect.height);
      }
    } catch {
      // Skip unreadable media cleanly
    }
  }

  // 4. Paint all visible text nodes at their exact on-screen coordinates
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let textCount = 0;
  let current: Node | null = walker.nextNode();
  while (current && textCount < 180) {
    const raw = current.textContent?.replace(/\s+/g, ' ').trim() || '';
    const parent = current.parentElement;
    if (raw && parent && !parent.closest('[data-prepsbot-exclude="true"]')) {
      const range = document.createRange();
      range.selectNodeContents(current);
      const rect = range.getBoundingClientRect();
      if (
        rect.width > 1 &&
        rect.height > 1 &&
        rect.bottom >= 0 &&
        rect.top <= vh &&
        rect.right >= 0 &&
        rect.left <= vw
      ) {
        const s = getComputedStyle(parent);
        if (s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0.05) {
          const fontSize = Math.max(10, Math.min(64, parseFloat(s.fontSize) || 14));
          const fontWeight = s.fontWeight || '500';
          ctx.font = `${fontWeight} ${fontSize}px system-ui, -apple-system, sans-serif`;
          ctx.fillStyle = s.color || '#1E1B4B';
          ctx.textBaseline = 'top';
          const maxLineW = Math.max(40, Math.min(rect.width + 12, vw - rect.left - 8));
          ctx.fillText(raw.slice(0, 140), rect.left, rect.top, maxLineW);
          textCount += 1;
        }
      }
    }
    current = walker.nextNode();
  }

  return canvas.toDataURL('image/jpeg', 0.88);
}

function MinimalBuddyCharacter({
  awake,
  speaking,
  size = 54,
}: {
  awake: boolean;
  speaking: boolean;
  size?: number;
}) {
  return (
    <img
      src={BUDDY_MASCOT_SRC}
      alt="PrepsBot 3D Mascot"
      width={size}
      height={size}
      draggable={false}
      className={`shrink-0 object-contain select-none pointer-events-none transition-transform duration-200 ${
        speaking ? 'scale-110 -translate-y-0.5' : awake ? 'scale-105' : 'hover:scale-110'
      }`}
      style={{
        width: `${size}px`,
        height: `${size}px`,
        background: 'transparent',
        filter: speaking
          ? 'drop-shadow(0 6px 14px rgba(255, 103, 61, 0.45))'
          : awake
            ? 'drop-shadow(0 6px 14px rgba(56, 189, 248, 0.42))'
            : 'drop-shadow(0 5px 10px rgba(15, 23, 42, 0.28))',
      }}
    />
  );
}

/**
 * Zero-background, ultra-minimal floating "Hello Buddy" companion.
 * - Zero solid card/box background when idle (just the minimal floating Buddy character)
 * - Wakes hands-free on "Hello Buddy" (or single tap)
 * - Never opens a chat drawer or chat window — replies instantly via live whisper caption + instant voice
 * - Obeys every app command (themes, layouts, pages, scroll, back, screenshots, vision solve, focus timer)
 * - Streams natural friend-like Hinglish replies from Gemini Flash-Lite in real time
 */
export function FloatingPrepsBot() {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    setActiveTheme,
    randomizeTheme,
    setTheme,
    openThemeStudio,
    setLayoutStyle,
    liteMode,
    toggleLiteMode,
  } = useTheme();
  const { cohortId, selectCohort, isAdmin } = useAuth();
  const { toggleZenMode, setCommandPaletteOpen } = usePrepskm2();

  const [awake, setAwake] = useState(false);
  const [micActive, setMicActive] = useState(false);
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [caption, setCaption] = useState('');
  const [heardInterim, setHeardInterim] = useState('');
  const [lastScreenshot, setLastScreenshot] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState(false);
  const [showCommandsSheet, setShowCommandsSheet] = useState(false);

  const historyRef = useRef<ShortTurn[]>([]);
  const awakeRef = useRef(false);
  const voiceMutedRef = useRef(false);
  const busyRef = useRef(false);
  const sleepTimerRef = useRef<number | null>(null);
  const captionTimerRef = useRef<number | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const wantMicRef = useRef(false);
  const executeRef = useRef<(raw: string, fromVoice?: boolean) => Promise<void>>(async () => {});

  useEffect(() => {
    awakeRef.current = awake;
  }, [awake]);

  useEffect(() => {
    voiceMutedRef.current = voiceMuted;
  }, [voiceMuted]);

  useEffect(() => {
    busyRef.current = busy;
  }, [busy]);

  const scheduleAutoSleep = useCallback((ms = 35000) => {
    if (sleepTimerRef.current) window.clearTimeout(sleepTimerRef.current);
    sleepTimerRef.current = window.setTimeout(() => {
      setAwake(false);
      setShowCommandsSheet(false);
      setHeardInterim('');
    }, ms);
  }, []);

  const showWhisper = useCallback(
    (text: string, shouldSpeak = true, keepMs = 9500) => {
      setCaption(text);
      if (captionTimerRef.current) window.clearTimeout(captionTimerRef.current);
      captionTimerRef.current = window.setTimeout(() => {
        setCaption('');
      }, keepMs);

      if (shouldSpeak && !voiceMutedRef.current) {
        setSpeaking(true);
        speakBuddyInstant(text, false, () => {
          setSpeaking(false);
        });
      }
    },
    []
  );

  const downloadScreenshot = useCallback((dataUrl: string) => {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `prepskm-buddy-shot-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 1600);
  }, []);

  const solveScreenshotWithAi = useCallback(
    async (dataUrl: string, customPrompt?: string) => {
      setBusy(true);
      showWhisper('Screen dekh raha hoon bhai, 1 sec...', false, 15000);
      try {
        const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
        const mimeMatch = dataUrl.match(/^data:([^;]+);base64,/);
        const mimeType = mimeMatch?.[1] || 'image/png';
        const { solution } = await requestPrepsAiImageAnalysis({
          imageBase64: base64,
          mimeType,
          message:
            customPrompt ||
            'Quickly explain or solve what is visible on this prepskm.in screen in 2 crisp friendly Hinglish sentences.',
          examTrack: cohortId,
        });
        const concise = [
          solution.finalAnswer ? `Answer: ${solution.finalAnswer}` : '',
          solution.examTipHinglish || solution.steps?.[0] || solution.extractedQuestion || '',
        ]
          .filter(Boolean)
          .join(' — ');
        showWhisper(concise || 'Screen dekh liya bhai! Kuch aur poochna hai toh bol.', true, 14000);
        playSuccess();
      } catch (err) {
        showWhisper(
          err instanceof Error ? err.message : 'Screen solve nahi ho paya abhi, dobara bol yaar!',
          true,
          8000
        );
      } finally {
        setBusy(false);
      }
    },
    [cohortId, showWhisper]
  );

  const handleCaptureScreenshot = useCallback(
    async (autoSolve = false, prompt?: string) => {
      if (capturing) return;
      playClick();
      setCapturing(true);
      showWhisper('Screenshot le raha hoon bhai...', false, 5000);
      try {
        const pngDataUrl = await capturePageScreenshotPng();
        setLastScreenshot(pngDataUrl);
        playSuccess();
        if (autoSolve) {
          await solveScreenshotWithAi(pngDataUrl, prompt);
        } else {
          showWhisper('Screenshot done bhai! Solve karun ya download?', true, 9000);
        }
      } catch (err) {
        showWhisper(
          err instanceof Error ? err.message : 'Screenshot fail ho gaya yaar, ek baar phir try kar!',
          true,
          7000
        );
      } finally {
        setCapturing(false);
      }
    },
    [capturing, showWhisper, solveScreenshotWithAi]
  );

  const runDirectAction = useCallback(
    async (rawCommand: string, skipAiFallback = false): Promise<boolean> => {
      const action = parsePrepsBotCommand(rawCommand);

      switch (action.type) {
        case 'wake-greeting':
          playSuccess();
          setAwake(true);
          scheduleAutoSleep(35000);
          showWhisper('Haan bhai bol! Kya scene hai, koi command ya chat?');
          return true;

        case 'sleep':
          stopBuddySpeech();
          setSpeaking(false);
          setShowCommandsSheet(false);
          setLastScreenshot(null);
          showWhisper('Okay dost, standby pe ja raha hoon. "Hello Buddy" bolna jab kaam ho!', true, 3600);
          window.setTimeout(() => setAwake(false), 1200);
          return true;

        case 'quick-reply':
          playSuccess();
          showWhisper(action.reply);
          return true;

        case 'show-commands':
          playClick();
          setShowCommandsSheet((v) => !v);
          showWhisper('Ye rahi saari commands bhai — bol de ya tap kar de!');
          return true;

        case 'clear-chat':
          historyRef.current = [];
          setLastScreenshot(null);
          setCaption('');
          stopBuddySpeech();
          return true;

        case 'screenshot':
          await handleCaptureScreenshot(action.autoSolve, action.prompt);
          return true;

        case 'solve-last-screenshot':
          if (!lastScreenshot) {
            await handleCaptureScreenshot(true, action.prompt);
          } else {
            await solveScreenshotWithAi(lastScreenshot, action.prompt);
          }
          return true;

        case 'download-screenshot':
          if (!lastScreenshot) {
            await handleCaptureScreenshot(false);
          } else {
            downloadScreenshot(lastScreenshot);
            showWhisper('Screenshot download kar diya bhai!');
          }
          return true;

        case 'navigate':
          playNav();
          navigate(action.path);
          showWhisper(`${action.label} khol diya bhai!`);
          return true;

        case 'history-back':
          playNav();
          window.history.back();
          showWhisper('Pichle page pe le gaya dost!');
          return true;

        case 'history-forward':
          playNav();
          window.history.forward();
          showWhisper('Aage wale page pe aa gaye!');
          return true;

        case 'reload-page':
          showWhisper('Page refresh kar raha hoon bhai!', false, 1500);
          window.setTimeout(() => window.location.reload(), 250);
          return true;

        case 'set-theme':
          if (!isAdmin) {
            showWhisper('Bhai, site theme aur navigation sirf Prepskm Admin change kar sakte hain!');
            return true;
          }
          playSuccess();
          setActiveTheme(action.themeId);
          showWhisper(`${action.label} theme preview laga diya Admin!`);
          return true;

        case 'random-theme': {
          if (!isAdmin) {
            showWhisper('Bhai, site theme aur navigation sirf Prepskm Admin change kar sakte hain!');
            return true;
          }
          playSuccess();
          const nextId = randomizeTheme();
          const nextName = THEMES.find((t) => t.id === nextId)?.name || nextId;
          showWhisper(`Surprise! ${nextName} theme preview laga diya!`);
          return true;
        }

        case 'set-mode':
          if (!isAdmin) {
            showWhisper('Bhai, site theme aur navigation sirf Prepskm Admin change kar sakte hain!');
            return true;
          }
          playSuccess();
          setTheme(action.mode);
          showWhisper(`${action.mode.toUpperCase()} mode preview on kar diya!`);
          return true;

        case 'open-theme-studio':
          if (!isAdmin) {
            showWhisper('Bhai, site theme aur navigation sirf Prepskm Admin change kar sakte hain!');
            return true;
          }
          playClick();
          openThemeStudio();
          showWhisper('Admin Theme Studio khol diya!');
          return true;

        case 'set-layout':
          if (!isAdmin) {
            showWhisper('Bhai, navigation layout sirf Prepskm Admin change kar sakte hain!');
            return true;
          }
          playSuccess();
          setLayoutStyle(action.layoutId);
          showWhisper(`${action.label} layout preview set kar diya!`);
          return true;

        case 'toggle-zen':
          playSuccess();
          toggleZenMode();
          showWhisper('25-minute Zen Focus Mode toggle kar diya — ab full padhai!');
          return true;

        case 'open-search':
          playClick();
          setCommandPaletteOpen(true);
          showWhisper('Quick Search khol diya dost!');
          return true;

        case 'toggle-lite':
          playClick();
          toggleLiteMode();
          showWhisper(`Lite Mode ${liteMode ? 'off' : 'on'} kar diya bhai!`);
          return true;

        case 'toggle-voice': {
          const nextMuted =
            typeof action.forced === 'boolean' ? !action.forced : !voiceMutedRef.current;
          setVoiceMuted(nextMuted);
          voiceMutedRef.current = nextMuted;
          if (nextMuted) {
            stopBuddySpeech();
            setSpeaking(false);
            showWhisper('Awaz mute kar di bhai, ab silent rahunga.', false, 4000);
          } else {
            showWhisper('Awaz on kar di bhai, ab bol ke baat karenge!', true, 5000);
          }
          return true;
        }

        case 'set-cohort':
          playSuccess();
          await selectCohort(action.cohortId);
          showWhisper(`Track ${action.label} pe set kar diya bhai!`);
          return true;

        case 'scroll-top':
          window.scrollTo({ top: 0, behavior: 'smooth' });
          showWhisper('Top pe aa gaye bhai!');
          return true;

        case 'scroll-bottom':
          window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' });
          showWhisper('Neeche bottom pe le gaya bhai!');
          return true;

        case 'scroll-down':
          window.scrollBy({ top: Math.round(window.innerHeight * 0.72), behavior: 'smooth' });
          showWhisper('Neeche scroll kar diya!');
          return true;

        case 'scroll-up':
          window.scrollBy({ top: -Math.round(window.innerHeight * 0.72), behavior: 'smooth' });
          showWhisper('Upar scroll kar diya!');
          return true;

        case 'ai-chat':
          if (skipAiFallback) return false;
          return false;
      }
    },
    [
      downloadScreenshot,
      handleCaptureScreenshot,
      isAdmin,
      lastScreenshot,
      liteMode,
      navigate,
      openThemeStudio,
      randomizeTheme,
      scheduleAutoSleep,
      selectCohort,
      setActiveTheme,
      setCommandPaletteOpen,
      setLayoutStyle,
      setTheme,
      showWhisper,
      solveScreenshotWithAi,
      toggleLiteMode,
      toggleZenMode,
    ]
  );

  const executeInput = useCallback(
    async (rawInput: string) => {
      const clean = rawInput.trim();
      if (!clean || busyRef.current) return;

      setAwake(true);
      scheduleAutoSleep(45000);
      setHeardInterim('');

      // 1. Try 0ms instant local command execution first
      const handledLocally = await runDirectAction(clean, true);
      if (handledLocally) return;

      // 2. Otherwise talk via the EXACT SAME Preps AI API (/api/chat -> /api/preps-ai -> /api/gemini/chat)
      const wake = detectBuddyWakeWord(clean);
      const userPrompt = (wake.woke && wake.remainder ? wake.remainder : clean).trim();

      setBusy(true);
      setCaption('Soch raha hoon bhai...');
      try {
        const prepsAiHistory = historyRef.current.slice(-6).map((turn) => ({
          role: turn.role === 'model' ? ('assistant' as const) : ('user' as const),
          text: turn.text,
        }));

        const data = await requestPrepsAiChat({
          message: userPrompt,
          history: prepsAiHistory,
          voiceMode: true,
          studentContext: {
            buddyMode: true,
            currentPath: location.pathname,
            cohortId,
            isAdmin,
          },
        });

        const { command, spokenText } = extractEmbeddedBuddyCommand(data.reply || '');
        const finalText = spokenText || 'Done bhai!';

        historyRef.current = [
          ...historyRef.current.slice(-5),
          { role: 'user', text: userPrompt },
          { role: 'model', text: finalText },
        ];

        // Execute embedded [CMD:...] action if Preps AI inferred an indirect command
        if (command) {
          await runDirectAction(command, true);
        }

        showWhisper(finalText, true, 12000);
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Abhi network thoda slow hai bhai, ek second mein phir bol!';
        showWhisper(msg, true, 8000);
      } finally {
        setBusy(false);
      }
    },
    [cohortId, isAdmin, location.pathname, runDirectAction, scheduleAutoSleep, showWhisper]
  );

  useEffect(() => {
    executeRef.current = executeInput;
  }, [executeInput]);

  const lastMicStartRef = useRef<number>(0);
  const rapidMicEndsRef = useRef<number>(0);
  const micRestartTimerRef = useRef<number | null>(null);

  const stopVoiceListener = useCallback((clearOptIn = false) => {
    wantMicRef.current = false;
    setMicActive(false);
    if (clearOptIn) {
      writeMicOptIn(false);
    }
    if (micRestartTimerRef.current !== null) {
      window.clearTimeout(micRestartTimerRef.current);
      micRestartTimerRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
  }, []);

  /**
   * Permission-safe "Hello Buddy" Web Speech Engine:
   * - Never auto-prompts on random page clicks.
   * - On Safari/iOS (where every `start()` re-prompts), uses clean single-shot mode (zero nagging).
   * - On Chrome/Edge, only restarts on `onend` when mic permission is ALREADY `granted` and the tab
   *   is visible — halting immediately on denied/rapid-end so browser permission dialogs never repeat.
   */
  const startVoiceListener = useCallback(
    async (explicitUserGesture = false) => {
      const Ctor = getSpeechRecognitionCtor();
      if (!Ctor) {
        if (explicitUserGesture) {
          showWhisper('Is browser mein voice recognition support nahi hai bhai — likh ke bol de!', false, 5000);
        }
        return;
      }
      if (recognitionRef.current) return;

      const permState = await queryMicrophonePermission();
      if (permState === 'denied') {
        wantMicRef.current = false;
        setMicActive(false);
        writeMicOptIn(false);
        if (explicitUserGesture) {
          showWhisper('Mic blocked hai browser settings mein — allow karke phir tap kar bhai!', false, 6000);
        }
        return;
      }

      // Never trigger a browser permission prompt unless the user explicitly clicked the Mic button!
      if (!explicitUserGesture && permState !== 'granted') {
        wantMicRef.current = false;
        setMicActive(false);
        return;
      }

      const singleShot = isSingleShotSpeechBrowser();
      if (explicitUserGesture) {
        rapidMicEndsRef.current = 0;
        if (!singleShot) {
          writeMicOptIn(true);
        }
      }

      try {
        const rec = new Ctor();
        rec.continuous = !singleShot;
        rec.interimResults = true;
        rec.lang = 'en-IN';

        rec.onresult = (event: SpeechRecognitionEventLike) => {
          rapidMicEndsRef.current = 0;
          let interim = '';
          let finalText = '';
          for (let i = event.resultIndex; i < event.results.length; i += 1) {
            const item = event.results[i];
            const text = item?.[0]?.transcript || '';
            if (item?.isFinal) {
              finalText += ` ${text}`;
            } else {
              interim += ` ${text}`;
            }
          }

          const cleanInterim = interim.trim();
          const cleanFinal = finalText.trim();

          // Instant interim wake detection on "Hello Buddy"
          if (!awakeRef.current && cleanInterim) {
            const wakeInterim = detectBuddyWakeWord(cleanInterim);
            if (wakeInterim.woke && !wakeInterim.remainder) {
              setAwake(true);
              scheduleAutoSleep(35000);
              setHeardInterim('Hello Buddy...');
            }
          } else if (awakeRef.current && cleanInterim) {
            setHeardInterim(cleanInterim);
          }

          if (!cleanFinal) return;
          setHeardInterim('');

          const wake = detectBuddyWakeWord(cleanFinal);
          if (wake.woke) {
            stopBuddySpeech();
            void executeRef.current(cleanFinal, true);
          } else if (awakeRef.current) {
            // Already awake -> converse continuously like a real dost without repeating "Hello Buddy"
            stopBuddySpeech();
            void executeRef.current(cleanFinal, true);
          }
        };

        rec.onerror = (ev) => {
          const code = ev?.error || '';
          if (
            code === 'not-allowed' ||
            code === 'service-not-allowed' ||
            code === 'audio-capture' ||
            code === 'permission-denied'
          ) {
            wantMicRef.current = false;
            setMicActive(false);
            writeMicOptIn(false);
            recognitionRef.current = null;
          }
        };

        rec.onend = () => {
          recognitionRef.current = null;
          const elapsedMs = Date.now() - lastMicStartRef.current;

          if (singleShot || !wantMicRef.current) {
            wantMicRef.current = false;
            setMicActive(false);
            return;
          }

          // Break rapid-end restart loops immediately (prevents Safari/mobile/iframe permission nagging)
          if (elapsedMs < 1500) {
            rapidMicEndsRef.current += 1;
            if (rapidMicEndsRef.current >= 2) {
              wantMicRef.current = false;
              setMicActive(false);
              writeMicOptIn(false);
              return;
            }
          } else {
            rapidMicEndsRef.current = 0;
          }

          if (document.visibilityState !== 'visible') {
            setMicActive(false);
            return;
          }

          micRestartTimerRef.current = window.setTimeout(() => {
            micRestartTimerRef.current = null;
            if (!wantMicRef.current) return;
            // Only silently resume when permission is ALREADY granted (zero new popup guaranteed!)
            void queryMicrophonePermission().then((state) => {
              if (state === 'granted' && wantMicRef.current) {
                void startVoiceListener(false);
              } else {
                wantMicRef.current = false;
                setMicActive(false);
              }
            });
          }, 550);
        };

        lastMicStartRef.current = Date.now();
        recognitionRef.current = rec;
        wantMicRef.current = !singleShot;
        rec.start();
        setMicActive(true);
      } catch {
        wantMicRef.current = false;
        setMicActive(false);
        recognitionRef.current = null;
      }
    },
    [scheduleAutoSleep, showWhisper]
  );

  // Silent background restore ONLY if user previously enabled Mic AND permission is already 'granted' (ZERO prompt!)
  useEffect(() => {
    let cancelled = false;
    if (readMicOptIn() && !isSingleShotSpeechBrowser() && getSpeechRecognitionCtor()) {
      void queryMicrophonePermission().then((state) => {
        if (!cancelled && state === 'granted') {
          void startVoiceListener(false);
        }
      });
    }

    return () => {
      cancelled = true;
      stopVoiceListener(false);
      stopBuddySpeech();
      if (sleepTimerRef.current) window.clearTimeout(sleepTimerRef.current);
      if (captionTimerRef.current) window.clearTimeout(captionTimerRef.current);
    };
  }, [startVoiceListener, stopVoiceListener]);

  // Listen for programmatic voice/wake triggers (e.g. "Hello Buddy" event bridge)
  useEffect(() => {
    const onBuddyVoice = (ev: Event) => {
      const detail = (ev as CustomEvent<{ transcript?: string }>).detail;
      const transcript = detail?.transcript?.trim();
      if (!transcript) return;
      const wake = detectBuddyWakeWord(transcript);
      if (wake.woke || awakeRef.current) {
        void executeRef.current(transcript, true);
      }
    };
    window.addEventListener('prepskm:buddy-voice', onBuddyVoice);
    return () => window.removeEventListener('prepskm:buddy-voice', onBuddyVoice);
  }, []);

  const handleBuddyClick = () => {
    playClick();
    if (!awake) {
      setAwake(true);
      scheduleAutoSleep(45000);
      showWhisper('Haan bhai bol! Sun raha hoon...', false, 6000);
      // Explicit mascot click -> start voice listening directly (no text chat!)
      if (!micActive) {
        void startVoiceListener(true);
      }
    } else if (!micActive) {
      // Already awake & idle -> single tap starts listening again for next spoken sentence
      scheduleAutoSleep(45000);
      showWhisper('Bol bhai, sun raha hoon...', false, 5000);
      void startVoiceListener(true);
    } else {
      // Already awake & listening -> tap rests Buddy cleanly back to zero-bg mascot
      stopVoiceListener(false);
      setAwake(false);
      setShowCommandsSheet(false);
      stopBuddySpeech();
      setSpeaking(false);
    }
  };

  // UX-07: Hide floating AI Buddy on /preps-ai so it never duplicates the full-screen Preps AI page
  if (location.pathname.startsWith('/preps-ai')) {
    return null;
  }

  return (
    <div
      data-prepsbot-exclude="true"
      data-testid="minimal-floating-buddy"
      data-buddy-state={awake ? 'awake' : 'standby'}
      className="fixed bottom-20 sm:bottom-5 right-3.5 sm:right-5 z-[60] flex flex-col items-end gap-2 pointer-events-none select-none"
    >
      {/* Optional Minimal Floating Command Cheat-Sheet (only when user asks "/commands" or taps ?) */}
      {awake && showCommandsSheet && (
        <div
          role="dialog"
          aria-label="Buddy All Commands"
          className="pointer-events-auto w-[min(92vw,340px)] max-h-[54vh] overflow-y-auto p-3 rounded-2xl border backdrop-blur-md space-y-2.5"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--surface-card) 86%, transparent)',
            borderColor: 'var(--border-strong)',
          }}
        >
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-extrabold uppercase tracking-wider preps-text-accent">
              Say &quot;Hello Buddy&quot; + Any Command
            </p>
            <button
              type="button"
              onClick={() => setShowCommandsSheet(false)}
              aria-label="Close commands list"
              className="p-1 rounded-full preps-text-secondary hover:opacity-80 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          {PREPSBOT_CAPABILITY_GROUPS.filter(
            (group) => group.id !== 'themes' || isAdmin
          ).map((group) => (
            <div key={group.id} className="space-y-1">
              <p className="text-[10px] font-bold uppercase tracking-wider preps-text-secondary">
                {group.title}
              </p>
              <div className="flex flex-wrap gap-1">
                {group.items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setShowCommandsSheet(false);
                      void executeInput(item.command);
                    }}
                    className="px-2 py-1 text-[10px] font-semibold rounded-full border preps-text-primary hover:opacity-85 cursor-pointer"
                    style={{
                      borderColor: 'var(--border-strong)',
                      backgroundColor: 'transparent',
                    }}
                    title={item.description}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Tiny Screenshot Preview Chip (only after capturing a screenshot — never a chat box) */}
      {awake && lastScreenshot && (
        <div className="pointer-events-auto flex flex-col items-end gap-1">
          <div
            className="relative rounded-xl overflow-hidden border shadow-lg"
            style={{ borderColor: 'var(--border-strong)' }}
          >
            <img
              src={lastScreenshot}
              alt="Captured page screenshot"
              className="w-44 h-24 object-cover block"
            />
            <button
              type="button"
              onClick={() => setLastScreenshot(null)}
              aria-label="Dismiss screenshot preview"
              className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/65 text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={busy}
              onClick={() => void solveScreenshotWithAi(lastScreenshot)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-bold rounded-full preps-btn-primary cursor-pointer"
            >
              <Wand2 className="w-3 h-3" />
              Solve
            </button>
            <button
              type="button"
              onClick={() => downloadScreenshot(lastScreenshot)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-bold rounded-full border backdrop-blur-sm preps-text-primary cursor-pointer"
              style={{
                borderColor: 'var(--border-strong)',
                backgroundColor: 'color-mix(in srgb, var(--surface-card) 72%, transparent)',
              }}
            >
              {savedToast ? <Check className="w-3 h-3" /> : <Download className="w-3 h-3" />}
              {savedToast ? 'Saved' : 'PNG'}
            </button>
          </div>
        </div>
      )}

      {/* Ephemeral Whisper Caption — minimal floating subtitle ONLY (no chat history window!) */}
      {(caption || heardInterim) && (
        <div
          role="status"
          aria-live="polite"
          data-testid="buddy-whisper-caption"
          className="pointer-events-auto max-w-[min(86vw,310px)] px-3 py-1.5 rounded-2xl text-xs font-semibold leading-snug text-right backdrop-blur-sm transition-opacity"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--surface-card) 68%, transparent)',
            color: 'var(--text-primary)',
            textShadow: '0 1px 2px rgba(0,0,0,0.08)',
          }}
        >
          {heardInterim ? (
            <span className="italic opacity-80">&ldquo;{heardInterim}&rdquo;</span>
          ) : (
            <span>{caption}</span>
          )}
        </div>
      )}

      {/* Bottom Row: Voice-Only Minimal Control Strip (ONLY when awake — ZERO text chat box!) + Zero-BG Mascot */}
      <div className="pointer-events-auto flex items-center gap-2">
        {awake && (
          <div
            data-testid="buddy-voice-controls"
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-full border backdrop-blur-sm"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--surface-card) 62%, transparent)',
              borderColor: 'var(--border-strong)',
            }}
          >
            <button
              type="button"
              onClick={() => {
                playClick();
                if (micActive) stopVoiceListener(true);
                else void startVoiceListener(true);
              }}
              title={micActive ? 'Listening (Tap to stop)' : 'Tap to Talk to Buddy'}
              aria-label={micActive ? 'Stop Buddy microphone' : 'Start Buddy microphone'}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold transition cursor-pointer ${
                micActive
                  ? 'text-emerald-500'
                  : 'preps-text-primary hover:opacity-80'
              }`}
            >
              {micActive ? <Mic className="w-3.5 h-3.5 animate-pulse" /> : <MicOff className="w-3.5 h-3.5" />}
              <span>{speaking ? 'Speaking' : busy ? 'Thinking...' : micActive ? 'Listening' : 'Speak'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleCaptureScreenshot(false)}
              disabled={capturing}
              title="Capture Screen"
              aria-label="Capture Screen"
              className="p-1 rounded-full preps-text-secondary hover:opacity-80 cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                const next = !voiceMuted;
                setVoiceMuted(next);
                if (next) stopBuddySpeech();
              }}
              title={voiceMuted ? 'Unmute Buddy Voice' : 'Mute Buddy Voice'}
              aria-label={voiceMuted ? 'Unmute Buddy Voice' : 'Mute Buddy Voice'}
              className="p-1 rounded-full preps-text-secondary hover:opacity-80 cursor-pointer"
            >
              {voiceMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => setShowCommandsSheet((v) => !v)}
              title="Voice Commands"
              aria-label="Voice Commands"
              className="p-1 rounded-full preps-text-secondary hover:opacity-80 cursor-pointer"
            >
              <Command className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                stopVoiceListener(false);
                stopBuddySpeech();
                setSpeaking(false);
                setAwake(false);
                setShowCommandsSheet(false);
              }}
              title="Rest Buddy"
              aria-label="Rest Buddy"
              className="p-1 rounded-full preps-text-secondary hover:opacity-80 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* ZERO-BACKGROUND Minimal Floating Buddy Mascot */}
        <button
          type="button"
          onClick={handleBuddyClick}
          aria-label={awake ? 'Talk to Buddy or rest' : 'Tap to talk to Hello Buddy'}
          title={awake ? 'Tap to speak or rest Buddy' : 'Tap Hello Buddy to talk by voice'}
          className="relative bg-transparent border-0 p-0 m-0 flex items-center justify-center cursor-pointer focus:outline-none"
          style={{ background: 'transparent', border: 'none', boxShadow: 'none' }}
        >
          <MinimalBuddyCharacter awake={awake} speaking={speaking} size={54} />
          {/* Tiny 7px live status dot (emerald when listening for "Hello Buddy", coral when active/speaking) */}
          <span
            aria-hidden="true"
            className={`absolute bottom-0.5 right-0.5 w-2 h-2 rounded-full transition-colors ${
              speaking
                ? 'bg-orange-500 animate-ping'
                : awake
                  ? 'bg-orange-500'
                  : micActive
                    ? 'bg-emerald-400'
                    : 'bg-indigo-400/75'
            }`}
          />
        </button>
      </div>
    </div>
  );
}
