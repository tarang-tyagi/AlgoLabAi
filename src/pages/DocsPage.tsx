import { Link } from 'react-router-dom';

export default function DocsPage() {
  return (
    <div className="mx-auto max-w-[800px] px-4 py-10 sm:px-6">
      <h1>Documentation</h1>
      <p className="mt-2 text-sm text-ink-2">What AlgoLab AI supports today. If a capability is not listed, it is not supported.</p>

      <h2 className="mt-8">Workflow</h2>
      <ol className="mt-2 list-decimal space-y-1 pl-5 text-[15px]">
        <li>Describe a strategy in the Strategy Builder.</li>
        <li>Review the generated structured rules and edit anything that is wrong.</li>
        <li>Validate, then approve the strategy explicitly and save it.</li>
        <li>Create a backtest: choose an approved strategy, instrument, period, and assumptions.</li>
        <li>Review the results: metrics, equity curve, trades, and the stored configuration.</li>
      </ol>

      <h2 className="mt-8">Supported rules</h2>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-[15px]">
        <li>Simple moving average (SMA) and exponential moving average (EMA), periods 2 to 500.</li>
        <li>Relative strength index (RSI), periods 2 to 100, levels 0 to 100.</li>
        <li>Price comparisons against an indicator, another price field, or a fixed value.</li>
        <li>Moving-average crossovers and RSI threshold crossings.</li>
        <li>Conditions combined with AND or OR in one group per entry and exit. Nested groups are not supported.</li>
        <li>Optional stop-loss and take-profit as a percentage from entry.</li>
      </ul>
      <p className="mt-3 text-[15px]">Arbitrary natural-language instructions are not executable. If a description cannot be mapped to these rules, the builder says so and asks you to simplify it.</p>

      <h2 className="mt-8">Who calculates what</h2>
      <p className="mt-2 text-[15px]">The AI assistant helps interpret descriptions and explain concepts. Official backtest results come only from the deterministic simulation engine on the backend. The web application never computes official metrics itself.</p>

      <h2 className="mt-8">Developer notes</h2>
      <p className="mt-2 text-[15px]">The frontend expects a Spring Boot backend. Set <code className="rounded bg-sidebar px-1">VITE_API_BASE_URL</code> and <code className="rounded bg-sidebar px-1">VITE_DATA_MODE=api</code>. The proposed endpoint contract is documented in the repository README. Demo mode (<code className="rounded bg-sidebar px-1">VITE_DATA_MODE=demo</code>) uses synthetic data and labels it throughout.</p>

      <p className="mt-8 text-sm text-ink-2">Backtests are simulations, not predictions. See the <Link to="/terms" className="text-brand underline">Terms and Conditions</Link>.</p>
    </div>
  );
}
