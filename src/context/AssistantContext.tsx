import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { errorMessage, services } from '../services';
import type { AssistantContextPayload, BacktestPlan, ChatMessage, StrategyConfig } from '../types';
import { newId } from '../utils/strategyDefaults';

interface AssistantValue {
  open: boolean;
  setOpen: (open: boolean) => void;
  messages: ChatMessage[];
  sending: boolean;
  runningBacktest: boolean;
  error: string | null;
  canRetry: boolean;
  send: (text: string) => Promise<void>;
  runPlan: (plan: BacktestPlan) => Promise<void>;
  retry: () => Promise<void>;
  newConversation: () => void;
  setPageContext: (ctx: AssistantContextPayload) => void;
}

const Ctx = createContext<AssistantValue | null>(null);

/** Conversation state lives in memory for the signed-in session. It is not persisted across reloads. */
export function AssistantProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [sending, setSending] = useState(false);
  const [runningBacktest, setRunningBacktest] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failedText, setFailedText] = useState<string | null>(null);
  const conversationId = useRef<string | null>(null);
  const context = useRef<AssistantContextPayload>({ page: 'unknown' });
  const busy = useRef(false);

  const setPageContext = useCallback((ctx: AssistantContextPayload) => { context.current = ctx; }, []);

  const run = useCallback(async (text: string, addUserMessage: boolean) => {
    if (busy.current || !text.trim()) return;
    busy.current = true;
    setSending(true);
    setError(null);
    setFailedText(null);
    if (addUserMessage) {
      setMessages((m) => [...m, { id: newId(), role: 'user', content: text, createdAt: new Date().toISOString() }]);
    }
    try {
      const res = await services.assistant.chat({ message: text, context: context.current, conversationId: conversationId.current });
      conversationId.current = res.conversationId;
      setMessages((m) => [...m, { id: newId(), role: 'assistant', content: res.reply, createdAt: new Date().toISOString(), source: res.source, actions: res.actions }]);
    } catch (e) {
      setError(errorMessage(e));
      setFailedText(text);
    } finally {
      busy.current = false;
      setSending(false);
    }
  }, []);

  const runPlan = useCallback(async (plan: BacktestPlan) => {
    if (busy.current) return;
    busy.current = true;
    setRunningBacktest(true);
    setError(null);
    try {
      const saved = await services.strategies.create({ config: plan.draft, status: 'approved' });
      const backtestRun = await services.backtests.create({
        strategyId: saved.id,
        instrument: plan.draft.instrument,
        market: plan.draft.market,
        timeframe: plan.draft.timeframe,
        startDate: plan.startDate,
        endDate: plan.endDate,
        settings: plan.settings,
      });
      setMessages((m) => [
        ...m,
        {
          id: newId(),
          role: 'assistant',
          content: backtestRun.status === 'completed'
            ? `Backtest completed for ${backtestRun.instrument} (${backtestRun.startDate} to ${backtestRun.endDate}).`
            : `Backtest finished with status "${backtestRun.status}".${backtestRun.error ? ` ${backtestRun.error}` : ''}`,
          createdAt: new Date().toISOString(),
          backtestResult: { run: backtestRun, assumptions: plan.assumptions },
        },
      ]);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      busy.current = false;
      setRunningBacktest(false);
    }
  }, []);

  const value = useMemo<AssistantValue>(() => ({
    open,
    setOpen,
    messages,
    sending,
    runningBacktest,
    error,
    canRetry: failedText !== null,
    send: (text) => run(text, true),
    runPlan,
    retry: async () => { if (failedText) await run(failedText, false); },
    newConversation: () => {
      setMessages([]);
      setError(null);
      setFailedText(null);
      conversationId.current = null;
    },
    setPageContext,
  }), [open, messages, sending, runningBacktest, error, failedText, run, runPlan, setPageContext]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAssistant(): AssistantValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAssistant must be used inside AssistantProvider');
  return v;
}

/** Pages call this so the assistant knows where the user is. Draft strategies and backtest ids are passed as context only. */
export function usePageContext(page: string, extra?: { backtestId?: string | null; strategy?: StrategyConfig | null }): void {
  const { setPageContext } = useAssistant();
  const backtestId = extra?.backtestId ?? null;
  const strategy = extra?.strategy ?? null;
  useEffect(() => {
    setPageContext({ page, backtestId, strategy });
  }, [page, backtestId, strategy, setPageContext]);
}
