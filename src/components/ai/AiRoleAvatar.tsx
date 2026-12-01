import { motion } from 'motion/react';

export type AiCharacterRole = 'prepsbot' | 'mentor' | 'tutor' | 'analytics';

interface AiRoleMeta {
  src: string;
  label: string;
  subtitle: string;
  ringClass: string;
  motionClass: string;
}

export const AI_ROLE_META: Record<AiCharacterRole, AiRoleMeta> = {
  prepsbot: {
    src: '/assets/aistudio/IMG_1644_501ed773.png',
    label: 'PrepsBot',
    subtitle: 'Instant AI Study Companion',
    ringClass: 'drop-shadow-[0_10px_18px_rgba(34,211,238,0.42)]',
    motionClass: 'bot-motion-prepsbot',
  },
  mentor: {
    src: '/assets/aistudio/IMG_1639_7f2c6896.png',
    label: 'PrepsAI Mentor',
    subtitle: 'Study Guidance & Strategy',
    ringClass: 'drop-shadow-[0_10px_18px_rgba(168,85,247,0.38)]',
    motionClass: 'bot-motion-mentor',
  },
  tutor: {
    src: '/assets/aistudio/IMG_1641_61c7e239.png',
    label: 'Doubt Solver Tutor',
    subtitle: 'Step-by-Step Equation Solver',
    ringClass: 'drop-shadow-[0_10px_18px_rgba(16,185,129,0.38)]',
    motionClass: 'bot-motion-tutor',
  },
  analytics: {
    src: '/assets/aistudio/IMG_1619_7c82df4f.png',
    label: 'AI Analytical Assistant',
    subtitle: 'Score & Accuracy Diagnostics',
    ringClass: 'drop-shadow-[0_10px_18px_rgba(245,158,11,0.38)]',
    motionClass: 'bot-motion-analytics',
  },
};

const SIZE_CLASSES = {
  xs: 'w-9 h-9',
  sm: 'w-11 h-11',
  md: 'w-16 h-16',
  lg: 'w-22 h-22',
  xl: 'w-28 h-28',
} as const;

export function AiRoleAvatar({
  role,
  size = 'md',
  animated = true,
  motionOverride,
  showShadow = false,
  className = '',
}: {
  role: AiCharacterRole;
  size?: keyof typeof SIZE_CLASSES;
  animated?: boolean;
  motionOverride?: string;
  showShadow?: boolean;
  className?: string;
}) {
  const meta = AI_ROLE_META[role];
  const activeMotionClass = motionOverride ?? (animated ? meta.motionClass : '');

  return (
    <motion.div
      data-ai-role={role}
      whileHover={{ scale: 1.1, y: -4, rotate: role === 'analytics' ? -4 : 4 }}
      whileTap={{ scale: 0.94 }}
      transition={{ type: 'spring', stiffness: 360, damping: 18 }}
      className={`relative shrink-0 bg-transparent flex items-center justify-center select-none ${SIZE_CLASSES[size]} ${className}`}
    >
      <img
        src={meta.src}
        alt={meta.label}
        className={`w-full h-full object-contain select-none pointer-events-none ${meta.ringClass} ${activeMotionClass}`}
        draggable={false}
      />
      {showShadow && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-1 left-1/2 -translate-x-1/2 w-[56%] h-1.5 rounded-full bg-cyan-400/25 blur-[4px] prepsbot-shadow"
        />
      )}
    </motion.div>
  );
}
