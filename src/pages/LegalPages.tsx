import { Link } from 'react-router-dom';
import { Notice } from '../components/ui/States';

/** Date the draft text was last edited in this repository. Update when the text changes. */
const DRAFT_DATE = '2026-10-13';

interface LegalSection { id: string; title: string; body: string[] }

function LegalDocument({ title, sections, other }: { title: string; sections: LegalSection[]; other: { to: string; label: string } }) {
  return (
    <div className="mx-auto max-w-[1000px] px-4 py-10 sm:px-6">
      <h1>{title}</h1>
      <p className="mt-1 text-sm text-ink-2">Draft last edited {DRAFT_DATE}. Not yet in effect.</p>
      <div className="my-5">
        <Notice tone="warn" title="Draft for review before launch">
          This text was drafted for a portfolio project and has not been reviewed by a lawyer. It is not legal advice. Lines marked <strong>Needs verification</strong> are placeholders for business-specific facts that must be confirmed and completed before launch.
        </Notice>
      </div>
      <div className="grid gap-8 lg:grid-cols-[220px_1fr]">
        <nav aria-label="Table of contents" className="lg:sticky lg:top-20 lg:self-start">
          <p className="mb-2 text-sm font-semibold">Contents</p>
          <ol className="space-y-1 text-sm">{sections.map((s) => <li key={s.id}><a href={`#${s.id}`} className="text-ink-2 hover:text-ink">{s.title}</a></li>)}</ol>
          <p className="mt-4 text-sm"><Link to={other.to} className="text-brand hover:underline">{other.label}</Link></p>
        </nav>
        <div className="max-w-[68ch] space-y-8">
          {sections.map((s) => (
            <section key={s.id} id={s.id} className="scroll-mt-20">
              <h2 className="mb-2">{s.title}</h2>
              <div className="space-y-2 text-[15px] leading-7">{s.body.map((p, i) => <p key={i}>{p}</p>)}</div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}

const NV = 'Needs verification:';

export function PrivacyPage() {
  return (
    <LegalDocument
      title="Privacy Policy"
      other={{ to: '/terms', label: 'Read the Terms and Conditions' }}
      sections={[
        { id: 'operator', title: 'Who operates this service', body: [`${NV} operator name, legal identity, and registered address are not yet defined. Do not launch until they are added.`] },
        { id: 'collected', title: 'Information collected', body: ['AlgoLab AI is designed to handle the following categories of information. Confirm each against the deployed backend before launch.', `${NV} the exact list of data actually collected by the deployed system.`] },
        { id: 'account', title: 'Account data', body: ['Name, email address, and credentials needed to sign in. Passwords should be stored only as salted hashes by the backend, never in the browser.'] },
        { id: 'strategies', title: 'Strategy configurations', body: ['Strategy descriptions, structured rules, and settings you save, so you can reopen and reuse them.'] },
        { id: 'backtests', title: 'Backtest history', body: ['Each run stores its configuration, assumptions, and results so it can be reviewed later.'] },
        { id: 'ai', title: 'AI provider processing', body: ['Text you send to the strategy assistant, and the page context sent with it, may be processed by a third-party AI model provider.', `${NV} the provider name, the data they receive, and their retention terms.`] },
        { id: 'market-data', title: 'Market-data providers', body: ['Requests for historical data go to the configured market-data provider.', `${NV} the provider name and what request data is shared with it.`] },
        { id: 'retention', title: 'Storage and retention', body: [`${NV} where data is stored, for how long, and how deletion requests are handled.`] },
        { id: 'security', title: 'Security practices', body: ['Credentials and API keys for AI and data providers are kept on the server and are not included in the web application.', `${NV} the concrete security controls in place, such as encryption and access controls.`] },
        { id: 'rights', title: 'Your rights', body: [`${NV} which rights apply in the jurisdictions you serve (for example access, correction, deletion, and export) and how to exercise them.`] },
        { id: 'contact', title: 'Contact information', body: [`${NV} a genuine contact method for privacy questions. None is published yet.`] },
      ]}
    />
  );
}

export function TermsPage() {
  return (
    <LegalDocument
      title="Terms and Conditions"
      other={{ to: '/privacy', label: 'Read the Privacy Policy' }}
      sections={[
        { id: 'use', title: 'Permitted use', body: ['AlgoLab AI is a tool for researching rule-based strategies against historical data, for learning and analysis.', 'You may not use it to break the law, to attack or overload the service, or to access data that is not yours.'] },
        { id: 'responsibilities', title: 'User responsibilities', body: ['You are responsible for the strategies you create, the settings you choose, and any decision you make using the results. Keep your credentials confidential.'] },
        { id: 'simulation', title: 'Historical simulation limitations', body: ['Backtests are simulations on historical data. They are not predictions. Results depend on data quality, strategy assumptions, execution timing, transaction costs, and slippage, and real trading can differ materially.'] },
        { id: 'no-guarantee', title: 'No guarantee of investment returns', body: ['Nothing in AlgoLab AI is investment advice, a recommendation, or a promise of profit. A profitable historical result does not guarantee future performance. Simulated results are not actual investment returns.'] },
        { id: 'accuracy', title: 'Data accuracy limitations', body: ['Historical data may contain errors, gaps, or adjustments. Demo mode uses synthetic data that does not represent real prices.'] },
        { id: 'third-party', title: 'Third-party services', body: ['The service relies on third-party AI and market-data providers whose availability and terms are outside our control.', `${NV} the list of providers and their terms.`] },
        { id: 'ip', title: 'Intellectual property', body: [`${NV} ownership of the software, and licence terms for content you create. Not yet defined.`] },
        { id: 'liability', title: 'Limitation of liability', body: [`${NV} liability wording appropriate to the governing law. A lawyer should draft this section.`] },
        { id: 'termination', title: 'Termination', body: [`${NV} conditions under which accounts may be suspended or closed, and how you can close yours.`] },
        { id: 'changes', title: 'Changes to these terms', body: [`${NV} how changes will be announced and when they take effect.`] },
        { id: 'contact', title: 'Contact details', body: [`${NV} a genuine contact method. None is published yet.`] },
      ]}
    />
  );
}
