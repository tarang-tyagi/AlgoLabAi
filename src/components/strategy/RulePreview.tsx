import type { StrategyConfig } from '../../types';
import { SIZING_LABELS } from '../../utils/constants';
import { describeGroup } from '../../utils/ruleText';

function Lines({ lines, empty }: { lines: string[]; empty: string }) {
  if (lines.length === 0) return <p className="text-sm text-ink-2">{empty}</p>;
  return <ul className="list-disc space-y-1 pl-5 text-sm">{lines.map((l, i) => <li key={i}>{l}</li>)}</ul>;
}

/** Plain-language rendering of the structured configuration. It mirrors the fields, never the free-text description. */
export function RulePreview({ config }: { config: StrategyConfig }) {
  const sizing = config.positionSizing;
  return (
    <div className="space-y-4">
      <div><h3>Entry</h3><Lines lines={describeGroup(config.entry)} empty="No entry conditions defined." /></div>
      <div><h3>Exit</h3><Lines lines={describeGroup(config.exit)} empty="No exit conditions defined." /></div>
      <div>
        <h3>Risk and sizing</h3>
        <ul className="list-disc space-y-1 pl-5 text-sm">
          <li>{config.stopLoss.enabled ? `Stop-loss at ${config.stopLoss.percent}% from entry.` : 'No stop-loss rule.'}</li>
          <li>{config.takeProfit.enabled ? `Take-profit at ${config.takeProfit.percent}% from entry.` : 'No take-profit rule.'}</li>
          <li>Position size: {SIZING_LABELS[sizing.method]}, {sizing.value}{sizing.method === 'percent_equity' ? '%' : ' units'}.</li>
          <li>Transaction cost assumption: {config.transactionCostBps} basis points per trade side.</li>
        </ul>
      </div>
      <div>
        <h3>Execution</h3>
        <ul className="list-disc space-y-1 pl-5 text-sm">
          <li>Signals are evaluated on each completed {config.timeframe} bar.</li>
          <li>Order fill timing follows the execution convention chosen when a backtest is configured, as implemented by the simulation engine.</li>
        </ul>
      </div>
    </div>
  );
}
