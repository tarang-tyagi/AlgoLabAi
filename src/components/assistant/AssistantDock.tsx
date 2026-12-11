import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { FlaskConical, Loader2, MessageSquare, Plus, Send, X } from 'lucide-react';
import { backendLabel, useConnection } from '../../context/ConnectionContext';
import { useAssistant } from '../../context/AssistantContext';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import type { BacktestPlan, ChatMessage, StrategyConfig } from '../../types';
import { EXECUTION_TIMING_LABELS, SIZING_LABELS } from '../../utils/constants';
import { formatCurrency, formatDate, formatInteger, formatNumber, formatPercent } from '../../utils/format';
import { describeGroup } from '../../utils/ruleText';

const SUGGESTIONS = [
  'Backtest an SMA 20/50 crossover on RELIANCE over the last 1 year.',
  'Buy TCS when RSI(14) crosses below 30 and sell when RSI(14) crosses above 70.',
  'Explain maximum drawdown.',
  'What is look-ahead bias?',
];

const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

export function AssistantDock() {
  const a = useAssistant();
  const conn = useConnection();
  const navigate = useNavigate();
  const [text, setText] = useState('');
  const [confirmNew, setConfirmNew] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(false);

  useEffect(() => {
    if (a.open) inputRef.current?.focus();
    else if (wasOpen.current) launcherRef.current?.focus();
    wasOpen.current = a.open;
  }, [a.open]);

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: 'end' });
  }, [a.messages, a.sending, a.error]);

  const submit = (value: string) => {
    const v = value.trim();
    if (!v || a.sending) return;
    setText('');
    void a.send(v);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit(text);
    }
  };

  const status = conn.mode === 'demo' ? 'Demo responses, not a live model' : backendLabel(conn);

  return (
    <>
      <button
        ref={launcherRef}
        type="button"
        onClick={() => a.setOpen(!a.open)}
        aria-label={a.open ? 'Close AlgoLab Assistant' : 'Open AlgoLab Assistant'}
        aria-expanded={a.open}
        className="fixed bottom-4 right-4 z-40 flex h-12 w-12 items-center justify-center rounded-lg bg-brand text-white shadow-md transition-colors hover:bg-brand-hover"
      >
        <MessageSquare className="h-5 w-5" aria-hidden />
      </button>

      {a.open && (
        <section
          role="dialog"
          aria-label="AlgoLab Assistant"
          onKeyDown={(e) => { if (e.key === 'Escape') a.setOpen(false); }}
          className="fixed inset-0 z-50 flex flex-col bg-surface sm:inset-auto sm:bottom-20 sm:right-4 sm:h-[min(620px,calc(100vh-6rem))] sm:w-[400px] sm:rounded-lg sm:border sm:border-line sm:shadow-lg"
        >
          <header className="flex items-start justify-between gap-2 border-b border-line px-4 py-3">
            <div>
              <h2 className="text-[15px]">AlgoLab Assistant</h2>
              <p className="text-xs text-ink-2">{status}</p>
            </div>
            <div className="flex items-center gap-1">
              <Button size="sm" variant="ghost" icon={<Plus className="h-4 w-4" aria-hidden />} onClick={() => (a.messages.length ? setConfirmNew(true) : a.newConversation())}>
                New conversation
              </Button>
              <button type="button" onClick={() => a.setOpen(false)} aria-label="Close assistant" className="rounded p-1.5 text-ink-2 hover:bg-canvas hover:text-ink">
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>
          </header>

          <div className="flex-1 overflow-y-auto px-4 py-3" role="log" aria-live="polite" aria-label="Conversation">
            {a.messages.length === 0 && (
              <div>
                <p className="text-sm text-ink">Ask about supported strategy rules, backtest settings, metrics, or validation errors.</p>
                <p className="mt-2 text-xs text-ink-2">
                  Replies are AI explanations, not backtest results. Official metrics come only from the simulation engine, and nothing here predicts prices or guarantees returns.
                </p>
                <ul className="mt-4 space-y-2">
                  {SUGGESTIONS.map((s) => (
                    <li key={s}>
                      <button type="button" onClick={() => submit(s)} disabled={a.sending} className="w-full rounded-md border border-line px-3 py-2 text-left text-sm hover:bg-tint disabled:opacity-50">
                        {s}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <ul className="space-y-3">
              {a.messages.map((m) => (
                <MessageItem
                  key={m.id}
                  m={m}
                  running={a.runningBacktest}
                  onLoadDraft={(draft) => { navigate('/app/strategy-builder', { state: { draft } }); a.setOpen(false); }}
                  onRunPlan={(plan) => void a.runPlan(plan)}
                  onOpenRun={(id) => { navigate(`/app/backtest/${encodeURIComponent(id)}`); a.setOpen(false); }}
                />
              ))}
            </ul>
            {(a.sending || a.runningBacktest) && (
              <p role="status" className="mt-3 flex items-center gap-2 text-sm text-ink-2">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                {a.runningBacktest ? 'Running backtest on historical NSE data' : 'Waiting for a reply'}
              </p>
            )}
            {a.error && (
              <div role="alert" className="mt-3 rounded-md border border-neg/40 bg-neg/10 p-3 text-sm">
                <p>{a.error}</p>
                {a.canRetry && <Button size="sm" className="mt-2" onClick={() => void a.retry()} disabled={a.sending}>Retry</Button>}
              </div>
            )}
            <div ref={endRef} />
          </div>

          <form
            className="border-t border-line p-3"
            onSubmit={(e) => { e.preventDefault(); submit(text); }}
          >
            <label htmlFor="assistant-input" className="sr-only">Message to AlgoLab Assistant</label>
            <div className="flex items-end gap-2">
              <textarea
                id="assistant-input"
                ref={inputRef}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={onKeyDown}
                rows={2}
                maxLength={2000}
                placeholder="Ask a question. Enter to send, Shift+Enter for a new line."
                className="min-h-[44px] flex-1 resize-none rounded-md border border-line px-3 py-2 text-sm placeholder:text-ink-muted"
              />
              <Button type="submit" variant="primary" disabled={a.sending || !text.trim()} aria-label="Send message" icon={<Send className="h-4 w-4" aria-hidden />} />
            </div>
          </form>
        </section>
      )}

      <ConfirmDialog
        open={confirmNew}
        title="Start a new conversation?"
        description="The current messages will be cleared from this session."
        confirmLabel="Clear and start new"
        danger
        onCancel={() => setConfirmNew(false)}
        onConfirm={() => { a.newConversation(); setConfirmNew(false); }}
      />
    </>
  );
}

function MessageItem({
  m,
  running,
  onLoadDraft,
  onRunPlan,
  onOpenRun,
}: {
  m: ChatMessage;
  running: boolean;
  onLoadDraft: (d: StrategyConfig) => void;
  onRunPlan: (p: BacktestPlan) => void;
  onOpenRun: (id: string) => void;
}) {
  const mine = m.role === 'user';
  return (
    <li className={mine ? 'flex flex-col items-end' : 'flex flex-col items-start'}>
      <p className="mb-0.5 text-xs text-ink-2">
        {mine ? 'You' : m.source === 'demo' ? 'Assistant (demo response)' : 'Assistant'} <span className="num">{time(m.createdAt)}</span>
      </p>
      <div className={`max-w-[92%] whitespace-pre-wrap rounded-md px-3 py-2 text-sm ${mine ? 'bg-tint text-ink' : 'border border-line bg-canvas text-ink'}`}>{m.content}</div>
      {m.actions?.map((act, i) => {
        if (act.type === 'RunBacktestPlan') {
          const p = act.plan;
          const s = p.settings;
          const c = p.draft;
          return (
            <div key={i} className="mt-2 w-[92%] rounded-md border border-line bg-surface p-3 text-xs shadow-sm">
              <p className="font-semibold text-ink">Review strategy &amp; settings before running</p>
              <dl className="mt-2 space-y-1.5 text-ink-2">
                <div>
                  <dt className="font-medium text-ink">Stock &amp; period</dt>
                  <dd className="num">{c.instrument} ({c.market}, {c.timeframe}) · {formatDate(p.startDate)} to {formatDate(p.endDate)}</dd>
                </div>
                <div>
                  <dt className="font-medium text-ink">Entry rule</dt>
                  <dd>{describeGroup(c.entry)}</dd>
                </div>
                <div>
                  <dt className="font-medium text-ink">Exit rule</dt>
                  <dd>{describeGroup(c.exit)}</dd>
                </div>
                {(c.stopLoss.enabled || c.takeProfit.enabled) && (
                  <div>
                    <dt className="font-medium text-ink">Risk rules</dt>
                    <dd>
                      {c.stopLoss.enabled ? `Stop-loss ${c.stopLoss.percent}%` : ''}
                      {c.stopLoss.enabled && c.takeProfit.enabled ? ' · ' : ''}
                      {c.takeProfit.enabled ? `Take-profit ${c.takeProfit.percent}%` : ''}
                    </dd>
                  </div>
                )}
                <div>
                  <dt className="font-medium text-ink">Backtest settings</dt>
                  <dd className="num">
                    Capital: {formatCurrency(s.initialCapital, 'INR')} · Sizing: {SIZING_LABELS[s.positionSizing.method]} ({s.positionSizing.value}) ·
                    Costs: {s.transactionCostBps} bps · Slippage: {s.slippageBps} bps · Timing: {EXECUTION_TIMING_LABELS[s.executionTiming]}
                  </dd>
                </div>
              </dl>
              {p.assumptions.length > 0 && (
                <div className="mt-2 rounded bg-canvas p-2">
                  <p className="font-medium text-ink">Assumed defaults:</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 text-ink-2">
                    {p.assumptions.map((a) => <li key={a}>{a}</li>)}
                  </ul>
                </div>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" variant="primary" disabled={running} icon={<FlaskConical className="h-3.5 w-3.5" aria-hidden />} onClick={() => onRunPlan(p)}>
                  Run Backtest
                </Button>
                <Button size="sm" disabled={running} onClick={() => onLoadDraft(c)}>
                  Open in Builder
                </Button>
              </div>
            </div>
          );
        }
        return (
          <Button key={i} size="sm" className="mt-2" onClick={() => onLoadDraft(act.draft)}>
            Load draft in Strategy Builder
          </Button>
        );
      })}
      {m.backtestResult && (() => {
        const { run, assumptions } = m.backtestResult;
        const met = run.metrics;
        return (
          <div className="mt-2 w-[92%] rounded-md border border-line bg-surface p-3 text-xs shadow-sm">
            <p className="font-semibold text-ink">Backtest result: {run.strategyName}</p>
            <p className="mt-0.5 text-ink-2">
              {run.instrument} ({run.market}, {run.timeframe}) · {formatDate(run.startDate)} to {formatDate(run.endDate)}
              {run.dataProvider ? ` · Source: ${run.dataProvider}` : ''}
            </p>
            {met && (
              <dl className="mt-2 grid grid-cols-2 gap-2 rounded bg-canvas p-2">
                <div><dt className="text-ink-2">Total Return</dt><dd className="num font-semibold">{formatPercent(met.totalReturnPct)}</dd></div>
                <div><dt className="text-ink-2">Net Profit</dt><dd className="num font-semibold">{formatCurrency(met.netProfit, run.currency)}</dd></div>
                <div><dt className="text-ink-2">Final Equity</dt><dd className="num font-medium">{formatCurrency(met.finalEquity, run.currency)}</dd></div>
                <div><dt className="text-ink-2">Max Drawdown</dt><dd className="num font-medium">{formatPercent(met.maxDrawdownPct)}</dd></div>
                <div><dt className="text-ink-2">Win Rate</dt><dd className="num font-medium">{formatPercent(met.winRatePct)}</dd></div>
                <div><dt className="text-ink-2">Trades / PF</dt><dd className="num font-medium">{formatInteger(met.tradeCount)} / {formatNumber(met.profitFactor)}</dd></div>
              </dl>
            )}
            {assumptions.length > 0 && (
              <div className="mt-2 rounded bg-canvas p-2">
                <p className="font-medium text-ink">Assumptions used:</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-ink-2">
                  {assumptions.map((a) => <li key={a}>{a}</li>)}
                </ul>
              </div>
            )}
            <div className="mt-3">
              <Button size="sm" variant="primary" onClick={() => onOpenRun(run.id)}>
                View full results
              </Button>
            </div>
          </div>
        );
      })()}
    </li>
  );
}
