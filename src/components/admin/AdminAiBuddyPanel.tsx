import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Loader2,
  Mic,
  MicOff,
  Redo2,
  RotateCcw,
  Send,
  Sparkles,
  Undo2,
} from 'lucide-react';
import { useMoreVault } from '../../context/MoreVaultContext';
import { getNodePathLabel } from '../../utils/moreVaultTree';
import type { AdminTaskStepLog } from '../../utils/adminBuddyHistory';
import { playClick, playSuccess } from '../../utils/soundEffects';

interface AdminAiBuddyPanelProps {
  currentFolderId?: string | null;
  compact?: boolean;
}

const QUICK_COMMANDS = [
  'Guess Paper ke andar Physics 2027 aur Chemistry 2027 folders banao',
  'Mock Tests ke andar JEE Main Series naam ki row banao aur uske andar Full Syllabus folder banao',
  'More section ke saare folders aur rows dikhao',
];

function StepStatusIcon({ status }: { status: AdminTaskStepLog['status'] }) {
  if (status === 'running') {
    return <Loader2 className="w-4 h-4 animate-spin text-sky-500 shrink-0" />;
  }
  if (status === 'done') {
    return <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />;
  }
  if (status === 'failed') {
    return <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />;
  }
  if (status === 'undone') {
    return <RotateCcw className="w-4 h-4 text-amber-500 shrink-0" />;
  }
  return <Clock className="w-4 h-4 text-slate-400 shrink-0" />;
}

function StepStatusLabel({ status }: { status: AdminTaskStepLog['status'] }) {
  const map: Record<AdminTaskStepLog['status'], { text: string; cls: string }> = {
    pending: { text: 'Queued', cls: 'text-slate-500 dark:text-slate-400' },
    running: { text: 'Running...', cls: 'text-sky-600 dark:text-sky-400 font-semibold' },
    done: { text: 'Completed', cls: 'text-emerald-600 dark:text-emerald-400 font-semibold' },
    failed: { text: 'Failed', cls: 'text-rose-600 dark:text-rose-400 font-semibold' },
    undone: { text: 'Undone', cls: 'text-amber-600 dark:text-amber-400 font-semibold' },
  };
  const info = map[status];
  return <span className={`text-[11px] font-mono uppercase tracking-wider ${info.cls}`}>{info.text}</span>;
}

export function AdminAiBuddyPanel({
  currentFolderId = null,
  compact = false,
}: AdminAiBuddyPanelProps) {
  const {
    nodes,
    isAuthorizedAdmin,
    historyState,
    canUndo,
    canRedo,
    activeRun,
    busy,
    runAiBuddyCommand,
    undoLastTask,
    redoLastTask,
  } = useMoreVault();

  const [input, setInput] = useState('');
  const [listening, setListening] = useState(false);
  const [expandedTxId, setExpandedTxId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const currentPathLabel = getNodePathLabel(nodes, currentFolderId);

  const handleSubmit = async (e?: FormEvent, overrideText?: string) => {
    e?.preventDefault();
    const cmd = (overrideText ?? input).trim();
    if (!cmd || busy) return;
    playClick();
    setNotice(null);
    if (!overrideText) setInput('');
    try {
      const res = await runAiBuddyCommand(cmd, currentFolderId);
      if (res.ok) playSuccess();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Could not run Admin AI Buddy.');
    }
  };

  const handleUndo = async () => {
    if (!canUndo || busy) return;
    playClick();
    setNotice(null);
    const res = await undoLastTask();
    if (res.ok) playSuccess();
    else setNotice(res.message);
  };

  const handleRedo = async () => {
    if (!canRedo || busy) return;
    playClick();
    setNotice(null);
    const res = await redoLastTask();
    if (res.ok) playSuccess();
    else setNotice(res.message);
  };

  const toggleVoiceInput = () => {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => any; webkitSpeechRecognition?: new () => any })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => any }).webkitSpeechRecognition;

    if (!SpeechRec) {
      setNotice('Voice dictation is not supported in this browser. Type your command instead.');
      return;
    }

    if (listening) {
      setListening(false);
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = 'en-IN';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      setListening(true);
      rec.onresult = (event: any) => {
        const transcript = event?.results?.[0]?.[0]?.transcript || '';
        if (transcript.trim()) {
          setInput((prev) => (prev ? `${prev} ${transcript.trim()}` : transcript.trim()));
        }
      };
      rec.onerror = () => setListening(false);
      rec.onend = () => setListening(false);
      rec.start();
    } catch {
      setListening(false);
    }
  };

  if (!isAuthorizedAdmin) {
    return null;
  }

  return (
    <section
      data-testid="admin-ai-buddy-panel"
      className={`rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/90 shadow-sm ${
        compact ? 'p-4 space-y-4' : 'p-5 sm:p-6 space-y-5'
      }`}
    >
      {/* Header + Undo / Redo Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-[0.12em] preps-text-accent">
            <Bot className="w-4 h-4 shrink-0" />
            <span>Admin AI Buddy · Step-by-Step Autonomous Agent</span>
          </div>
          <h2 className="font-display text-lg sm:text-xl font-extrabold preps-text-primary">
            Command Folders, Guess Papers &amp; Reversible Tasks
          </h2>
          <p className="text-xs preps-text-secondary">
            Active location: <strong className="preps-text-primary">{currentPathLabel}</strong>. Har task ka har step live dikhega, aur aap kabhi bhi Undo ya Redo kar sakte ho.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="admin-buddy-undo-btn"
            onClick={handleUndo}
            disabled={!canUndo || busy}
            title={
              canUndo
                ? `Undo: ${historyState.undoStack[historyState.undoStack.length - 1]?.command}`
                : 'No completed task to undo'
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 preps-text-primary hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
          >
            <Undo2 className="w-3.5 h-3.5" />
            <span>Undo{historyState.undoStack.length > 0 ? ` (${historyState.undoStack.length})` : ''}</span>
          </button>

          <button
            type="button"
            data-testid="admin-buddy-redo-btn"
            onClick={handleRedo}
            disabled={!canRedo || busy}
            title={
              canRedo
                ? `Redo: ${historyState.redoStack[historyState.redoStack.length - 1]?.command}`
                : 'No undone task to redo'
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 preps-text-primary hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
          >
            <Redo2 className="w-3.5 h-3.5" />
            <span>Redo{historyState.redoStack.length > 0 ? ` (${historyState.redoStack.length})` : ''}</span>
          </button>
        </div>
      </div>

      {/* Command Input Form */}
      <form onSubmit={(e) => handleSubmit(e)} className="space-y-3">
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <input
              type="text"
              data-testid="admin-buddy-command-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={busy}
              placeholder='Bol ya likh: "Guess Paper ke andar Physics 2027 folder banao" ya "undo"'
              className="w-full px-3.5 py-2.5 pr-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm preps-text-primary placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]"
            />
            <button
              type="button"
              onClick={toggleVoiceInput}
              disabled={busy}
              aria-label={listening ? 'Stop voice input' : 'Speak command to Admin AI Buddy'}
              className={`absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg transition-colors ${
                listening
                  ? 'bg-rose-500 text-white'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
          </div>

          <button
            type="submit"
            data-testid="admin-buddy-run-btn"
            disabled={!input.trim() || busy}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold text-white bg-slate-900 dark:bg-sky-600 hover:bg-slate-800 dark:hover:bg-sky-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span>{busy ? 'Executing...' : 'Run Command'}</span>
          </button>
        </div>

        {/* Quick Command Suggestions */}
        <div className="flex flex-wrap gap-2">
          {QUICK_COMMANDS.map((cmd) => (
            <button
              key={cmd}
              type="button"
              disabled={busy}
              onClick={() => handleSubmit(undefined, cmd)}
              className="text-left text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/70 preps-text-secondary hover:preps-text-primary hover:border-slate-300 dark:hover:border-slate-600 transition-colors"
            >
              <Sparkles className="w-3 h-3 inline mr-1.5 preps-text-accent" />
              {cmd}
            </button>
          ))}
        </div>
      </form>

      {notice && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-200">
          {notice}
        </div>
      )}

      {/* Live Step-by-Step Execution Timeline */}
      {activeRun && (
        <div
          data-testid="admin-buddy-live-steps"
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/70 p-4 space-y-3"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-0.5">
              <p className="text-[11px] font-mono uppercase tracking-wider preps-text-accent font-bold">
                {activeRun.running ? 'Live Execution In Progress' : 'Latest Execution Report'}
              </p>
              <p className="text-sm font-bold preps-text-primary">{activeRun.summary}</p>
              <p className="text-xs preps-text-secondary">Command: &ldquo;{activeRun.command}&rdquo;</p>
            </div>
            {!activeRun.running && canUndo && (
              <button
                type="button"
                onClick={handleUndo}
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 preps-text-primary hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>Undo This</span>
              </button>
            )}
          </div>

          <ol className="space-y-2 pt-1">
            {activeRun.steps.map((step) => (
              <li
                key={step.id}
                className="flex items-start gap-2.5 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-950/70 px-3 py-2"
              >
                <div className="mt-0.5">
                  <StepStatusIcon status={step.status} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold preps-text-primary">
                      Step {step.stepNumber}: {step.title}
                    </span>
                    <StepStatusLabel status={step.status} />
                  </div>
                  {step.detail && (
                    <p className="text-xs preps-text-secondary mt-0.5 break-words">{step.detail}</p>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </div>
      )}

      {/* Reversible Task History Log */}
      {historyState.activityLog.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-mono font-bold uppercase tracking-[0.12em] preps-text-secondary">
              Task History ({historyState.activityLog.length}) · Undoable ({historyState.undoStack.length}) · Redoable ({historyState.redoStack.length})
            </h3>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-950/60">
            {historyState.activityLog.slice(0, compact ? 5 : 12).map((tx) => {
              const isExpanded = expandedTxId === tx.id;
              return (
                <div key={tx.id} className="px-3.5 py-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setExpandedTxId(isExpanded ? null : tx.id)}
                      className="flex items-center gap-2 text-left min-w-0 flex-1"
                    >
                      {isExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-semibold preps-text-primary truncate">
                          {tx.command}
                        </p>
                        <p className="text-[11px] preps-text-secondary truncate">
                          {tx.summary} · {tx.steps.length} step{tx.steps.length === 1 ? '' : 's'}
                        </p>
                      </div>
                    </button>

                    <span
                      className={`text-[11px] font-mono font-bold uppercase shrink-0 ${
                        tx.undone
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {tx.undone ? 'Undone' : 'Applied'}
                    </span>
                  </div>

                  {isExpanded && (
                    <ol className="pl-5 space-y-1.5 pt-1 border-t border-slate-100 dark:border-slate-800/80">
                      {tx.steps.map((st) => (
                        <li key={st.id} className="flex items-start gap-2 text-xs">
                          <StepStatusIcon status={st.status} />
                          <div className="min-w-0">
                            <span className="font-medium preps-text-primary">
                              Step {st.stepNumber}: {st.title}
                            </span>
                            {st.detail && (
                              <p className="text-[11px] preps-text-secondary">{st.detail}</p>
                            )}
                          </div>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
