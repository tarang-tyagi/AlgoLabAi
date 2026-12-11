import { useEffect, useMemo, useState } from 'react';
import { Link, useBlocker, useLocation, useSearchParams } from 'react-router-dom';
import { CheckCircle2, MessageSquare, Pencil, RotateCcw, Save, ShieldCheck, Sparkles, X } from 'lucide-react';
import { RulePreview } from '../components/strategy/RulePreview';
import { GroupEditor } from '../components/strategy/RuleEditor';
import { Button } from '../components/ui/Button';
import { StrategyStatusBadge } from '../components/ui/Badge';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { Checkbox, Input, Select, Textarea } from '../components/ui/Field';
import { PageHeader, Section } from '../components/ui/PageHeader';
import { ErrorState, Notice, Skeleton } from '../components/ui/States';
import { useAssistant, usePageContext } from '../context/AssistantContext';
import { usePreferences } from '../context/PreferencesContext';
import { useToast } from '../context/ToastContext';
import { useAsync } from '../hooks/useAsync';
import { errorMessage, services } from '../services';
import type { StoredStrategy, StrategyConfig, ValidationIssue } from '../types';
import { EXAMPLE_STRATEGIES, LIMITS, MARKETS, SIZING_LABELS, STRATEGY_TYPE_LABELS, TIMEFRAMES, emptyConfig } from '../utils/constants';
import { deriveStatus, issueFor, validateStrategy } from '../utils/validateStrategy';

const toNumber = (raw: string) => (raw === '' ? NaN : Number(raw));
const show = (n: number) => (Number.isFinite(n) ? n : '');

const STATUS_HELP = {
  draft: 'No rules yet. Describe a strategy and generate rules, or build them manually.',
  needs_review: 'Rules are structurally valid. Review them, run validation, then approve.',
  approved: 'Approved. Save this strategy to make it eligible for a backtest. Any edit removes approval.',
  invalid: 'Some rules have errors. Fix the highlighted fields.',
} as const;

export default function StrategyBuilderPage() {
  const { prefs } = usePreferences();
  const { notify } = useToast();
  const assistant = useAssistant();
  const location = useLocation();
  const [params] = useSearchParams();
  const editId = params.get('id');

  const [description, setDescription] = useState('');
  const [config, setConfig] = useState<StrategyConfig | null>(null);
  const [approved, setApproved] = useState(false);
  const [validated, setValidated] = useState(false);
  const [showIssues, setShowIssues] = useState(false);
  const [serverIssues, setServerIssues] = useState<ValidationIssue[]>([]);
  const [editing, setEditing] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [notes, setNotes] = useState<string[]>([]);
  const [unsupported, setUnsupported] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [validating, setValidating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedId, setSavedId] = useState<string | null>(editId);
  const [originalStatus, setOriginalStatus] = useState<StoredStrategy['status'] | null>(null);
  const [dialog, setDialog] = useState<null | 'approve' | 'reset' | 'regenerate' | 'reapprove'>(null);

  const loaded = useAsync<StoredStrategy | null>((signal) => (editId ? services.strategies.get(editId, { signal }) : Promise.resolve(null)), [editId]);

  useEffect(() => {
    const s = loaded.data;
    if (!s) return;
    setConfig(s.config);
    setDescription(s.config.description);
    setApproved(s.status === 'approved');
    setValidated(s.status === 'approved');
    setOriginalStatus(s.status);
    setSavedId(s.id);
    setEditing(params.get('edit') === '1');
    setDirty(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded.data]);

  useEffect(() => {
    const draft = (location.state as { draft?: StrategyConfig } | null)?.draft;
    if (draft) {
      setConfig(draft);
      setDescription(draft.description);
      setNotes(['This draft came from the assistant. Review every rule before approving.']);
      setShowIssues(true);
      setDirty(true);
      window.history.replaceState({}, '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const localIssues = useMemo(() => (config ? validateStrategy(config) : []), [config]);
  const issues = useMemo(() => {
    const seen = new Set<string>();
    return [...localIssues, ...serverIssues].filter((i) => !seen.has(i.path + i.message) && seen.add(i.path + i.message));
  }, [localIssues, serverIssues]);
  const shownIssues = showIssues ? issues : [];
  const status = deriveStatus({ hasConfig: config !== null, issues: localIssues, approved });
  const err = (path: string) => issueFor(shownIssues, path);

  usePageContext('strategy-builder', { strategy: config });

  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && currentLocation.pathname + currentLocation.search !== nextLocation.pathname + nextLocation.search);
  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);

  const change = (next: StrategyConfig) => {
    setConfig(next);
    setApproved(false);
    setValidated(false);
    setServerIssues([]);
    setDirty(true);
  };
  const set = <K extends keyof StrategyConfig>(key: K, value: StrategyConfig[K]) => config && change({ ...config, [key]: value });

  const generate = async () => {
    setDialog(null);
    setGenerating(true);
    setGenError(null);
    setUnsupported(null);
    try {
      const res = await services.strategies.generateDraft(description.trim());
      if (!res.config) {
        setUnsupported(res.unsupportedReason ?? 'This description could not be mapped to supported rules.');
        return;
      }
      const base = emptyConfig(prefs);
      setConfig({ ...base, ...res.config, market: res.config.market || base.market });
      setNotes(res.notes);
      setApproved(false);
      setValidated(false);
      setServerIssues([]);
      setShowIssues(true);
      setEditing(false);
      setDirty(true);
    } catch (e) {
      setGenError(errorMessage(e));
    } finally {
      setGenerating(false);
    }
  };

  const validate = async () => {
    if (!config) return;
    setShowIssues(true);
    setValidating(true);
    try {
      const res = await services.strategies.validate(config);
      setServerIssues(res.issues);
      const ok = res.valid && localIssues.length === 0;
      setValidated(ok);
      notify(ok ? 'Validation passed. Review the rules, then approve.' : 'Validation found issues. Fix them and validate again.', ok ? 'success' : 'error');
    } catch (e) {
      notify(errorMessage(e), 'error');
    } finally {
      setValidating(false);
    }
  };

  const save = async () => {
    if (!config) return;
    setDialog(null);
    setShowIssues(true);
    setSaving(true);
    try {
      const payload = { config: { ...config, description: description.trim() || config.description }, status };
      const stored = savedId ? await services.strategies.update(savedId, payload) : await services.strategies.create(payload);
      setSavedId(stored.id);
      setOriginalStatus(stored.status);
      setDirty(false);
      notify(stored.status === 'approved' ? 'Strategy saved and approved.' : 'Draft saved.', 'success');
    } catch (e) {
      notify(errorMessage(e), 'error');
    } finally {
      setSaving(false);
    }
  };

  const onSave = () => (originalStatus === 'approved' && !approved && dirty ? setDialog('reapprove') : void save());

  const reset = () => {
    setConfig(null); setDescription(''); setApproved(false); setValidated(false); setServerIssues([]); setShowIssues(false);
    setEditing(false); setNotes([]); setUnsupported(null); setGenError(null); setDirty(false); setDialog(null);
  };

  if (editId && loaded.loading) return <div role="status" aria-label="Loading strategy"><Skeleton className="mb-4 h-8 w-64" /><Skeleton className="h-96 w-full" /></div>;
  if (editId && loaded.error) return <ErrorState message={loaded.error} onRetry={loaded.reload} title="This strategy could not be loaded" />;

  const canApprove = config !== null && validated && issues.length === 0 && !approved;

  return (
    <div>
      <PageHeader
        title="Strategy Builder"
        description="Describe an idea in plain English. AI proposes structured rules, you review and approve them, and only then can a backtest use them."
        actions={<Button onClick={() => assistant.setOpen(true)} icon={<MessageSquare className="h-4 w-4" aria-hidden />}>Ask the assistant</Button>}
      />

      <div className="space-y-6">
        <Section title="1. Describe your trading strategy" description="The description is interpreted into supported rules. Nothing runs until you approve.">
          <div className="space-y-3 p-4">
            <Textarea
              label="Describe your trading strategy"
              rows={4}
              maxLength={LIMITS.descriptionMax}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Example: Buy when the 20-day moving average crosses above the 50-day moving average. Exit when the 20-day average crosses below the 50-day average."
              hint={`${description.length} of ${LIMITS.descriptionMax} characters`}
            />
            <div className="flex flex-wrap items-end gap-3">
              <Select label="Example strategy" value="" onChange={(e) => { const ex = EXAMPLE_STRATEGIES.find((x) => x.label === e.target.value); if (ex) setDescription(ex.text); }} wrapperClassName="w-56">
                <option value="">Choose an example</option>
                {EXAMPLE_STRATEGIES.map((x) => <option key={x.label} value={x.label}>{x.label}</option>)}
              </Select>
              <Button variant="primary" loading={generating} disabled={!description.trim()} icon={<Sparkles className="h-4 w-4" aria-hidden />}
                onClick={() => (config && dirty ? setDialog('regenerate') : void generate())}>Generate Rules</Button>
              <Button variant="ghost" disabled={!description} onClick={() => setDescription('')} icon={<X className="h-4 w-4" aria-hidden />}>Clear</Button>
              {!config && <Button variant="ghost" onClick={() => { setConfig({ ...emptyConfig(prefs), description }); setEditing(true); setDirty(true); }}>Build rules manually</Button>}
            </div>
            {genError && <Notice tone="error" title="Rules could not be generated">{genError} Your description is kept. <button type="button" className="font-medium text-brand underline" onClick={() => void generate()}>Try again</button></Notice>}
            {unsupported && <Notice tone="warn" title="This description is not supported yet">{unsupported}</Notice>}
          </div>
        </Section>

        {config && (
          <>
            <Section
              title="2. Review and edit rules"
              description="Fields are read-only until you choose Edit rules. Any change removes approval."
              actions={<div className="flex items-center gap-2"><StrategyStatusBadge status={status} /></div>}
            >
              <div className="space-y-5 p-4">
                <p className="text-sm text-ink-2">{STATUS_HELP[status]}</p>
                {notes.length > 0 && <Notice title="Interpretation notes"><ul className="list-disc pl-4">{notes.map((n) => <li key={n}>{n}</li>)}</ul></Notice>}
                {showIssues && issues.length > 0 && (
                  <Notice tone="error" title={`${issues.length} issue${issues.length === 1 ? '' : 's'} to fix`}>
                    <ul className="list-disc pl-4">{issues.map((i) => <li key={i.path + i.message}>{i.message}</li>)}</ul>
                  </Notice>
                )}
                <fieldset disabled={!editing} className="space-y-6">
                  <legend className="sr-only">Strategy configuration</legend>
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    <Input label="Strategy Name" value={config.name} onChange={(e) => set('name', e.target.value)} error={err('name')} maxLength={LIMITS.nameMax + 20} />
                    <Input label="Instrument" value={config.instrument} onChange={(e) => set('instrument', e.target.value.toUpperCase())} error={err('instrument')} hint="Ticker symbol, for example SPY." />
                    <Select label="Market" value={config.market} onChange={(e) => set('market', e.target.value)} error={err('market')}>
                      {[...new Set([...MARKETS, config.market].filter(Boolean))].map((m) => <option key={m} value={m}>{m}</option>)}
                    </Select>
                    <Select label="Timeframe" value={config.timeframe} onChange={(e) => set('timeframe', e.target.value)} error={err('timeframe')}>
                      {[...new Set([...TIMEFRAMES, config.timeframe].filter(Boolean))].map((t) => <option key={t} value={t}>{t}</option>)}
                    </Select>
                    <Select label="Strategy Type" value={config.strategyType} onChange={(e) => set('strategyType', e.target.value as StrategyConfig['strategyType'])} hint="A label for organising strategies. It does not change how rules run.">
                      {Object.entries(STRATEGY_TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </Select>
                    <Input label="Initial Capital" type="number" min={0} value={show(config.initialCapital)} onChange={(e) => set('initialCapital', toNumber(e.target.value))} error={err('initialCapital')} />
                    <Select label="Position Sizing" value={config.positionSizing.method} onChange={(e) => set('positionSizing', { method: e.target.value as StrategyConfig['positionSizing']['method'], value: e.target.value === 'percent_equity' ? 100 : 1 })}>
                      {Object.entries(SIZING_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </Select>
                    <Input label={config.positionSizing.method === 'percent_equity' ? 'Position size (% of equity)' : 'Position size (units)'} type="number" min={0} value={show(config.positionSizing.value)}
                      onChange={(e) => set('positionSizing', { ...config.positionSizing, value: toNumber(e.target.value) })} error={err('positionSizing.value')} />
                    <Input label="Transaction Cost (basis points per side)" type="number" min={0} value={show(config.transactionCostBps)} onChange={(e) => set('transactionCostBps', toNumber(e.target.value))} error={err('transactionCostBps')} hint="100 basis points equal 1%." />
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Checkbox label="Use a stop-loss rule" checked={config.stopLoss.enabled} onChange={(e) => set('stopLoss', { ...config.stopLoss, enabled: e.target.checked })} />
                      {config.stopLoss.enabled && <Input label="Stop-loss (% from entry)" type="number" step="any" value={show(config.stopLoss.percent)} onChange={(e) => set('stopLoss', { ...config.stopLoss, percent: toNumber(e.target.value) })} error={err('stopLoss.percent')} />}
                    </div>
                    <div className="space-y-2">
                      <Checkbox label="Use a take-profit rule" checked={config.takeProfit.enabled} onChange={(e) => set('takeProfit', { ...config.takeProfit, enabled: e.target.checked })} />
                      {config.takeProfit.enabled && <Input label="Take-profit (% from entry)" type="number" step="any" value={show(config.takeProfit.percent)} onChange={(e) => set('takeProfit', { ...config.takeProfit, percent: toNumber(e.target.value) })} error={err('takeProfit.percent')} />}
                    </div>
                  </div>
                  <GroupEditor title="Entry Conditions" base="entry" group={config.entry} issues={shownIssues} onChange={(g) => set('entry', g)} />
                  <GroupEditor title="Exit Conditions" base="exit" group={config.exit} issues={shownIssues} onChange={(g) => set('exit', g)} />
                </fieldset>
              </div>
            </Section>

            <Section title="3. Rule summary" description="This is generated from the structured fields above, not from your original text.">
              <div className="p-4"><RulePreview config={config} /></div>
            </Section>

            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-surface p-4">
              <Button onClick={() => setEditing((e) => !e)} icon={<Pencil className="h-4 w-4" aria-hidden />}>{editing ? 'Done editing' : 'Edit rules'}</Button>
              <Button onClick={() => void validate()} loading={validating} icon={<ShieldCheck className="h-4 w-4" aria-hidden />}>Validate Strategy</Button>
              <Button variant="primary" disabled={!canApprove} onClick={() => setDialog('approve')} icon={<CheckCircle2 className="h-4 w-4" aria-hidden />}>Approve Strategy</Button>
              <Button onClick={onSave} loading={saving} icon={<Save className="h-4 w-4" aria-hidden />}>{approved ? 'Save Strategy' : 'Save Draft'}</Button>
              <Button variant="ghost" onClick={() => setDialog('reset')} icon={<RotateCcw className="h-4 w-4" aria-hidden />}>Reset</Button>
              {!canApprove && !approved && <p className="text-xs text-ink-2">Approval unlocks after validation passes with no issues.</p>}
              {savedId && !dirty && <Link to="/app/strategies" className="ml-auto text-sm font-medium text-brand hover:underline">View in My Strategies</Link>}
              {approved && savedId && !dirty && <Link to={`/app/backtest/new?strategyId=${encodeURIComponent(savedId)}`} className="text-sm font-medium text-brand hover:underline">Set up a backtest</Link>}
            </div>
          </>
        )}
      </div>

      <ConfirmDialog open={dialog === 'approve'} title="Approve this strategy?" description="Approval confirms you reviewed every rule below. It does not start a backtest." confirmLabel="Approve Strategy"
        onCancel={() => setDialog(null)} onConfirm={() => { setApproved(true); setDialog(null); notify('Marked as approved in this editor. Save the strategy to make it eligible for a backtest.', 'info'); }}>
        {config && <RulePreview config={config} />}
      </ConfirmDialog>
      <ConfirmDialog open={dialog === 'reset'} title="Reset the builder?" description="The description, generated rules, and unsaved edits will be discarded. Saved strategies are not affected." confirmLabel="Reset" danger onCancel={() => setDialog(null)} onConfirm={reset} />
      <ConfirmDialog open={dialog === 'regenerate'} title="Replace the current rules?" description="Generating again replaces the rules shown, including any edits you made." confirmLabel="Generate and replace" onCancel={() => setDialog(null)} onConfirm={() => void generate()} />
      <ConfirmDialog open={dialog === 'reapprove'} title="Saving removes approval" description="This strategy was approved before. Your changes mean it must be validated and approved again before it can be backtested." confirmLabel="Save as unapproved" onCancel={() => setDialog(null)} onConfirm={() => void save()} />
      <ConfirmDialog open={blocker.state === 'blocked'} title="Leave without saving?" description="You have unsaved changes to this strategy." confirmLabel="Leave page" danger
        onCancel={() => blocker.reset?.()} onConfirm={() => blocker.proceed?.()} />
    </div>
  );
}
