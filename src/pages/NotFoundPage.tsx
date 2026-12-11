import { Link } from 'react-router-dom';
import { buttonClass } from '../components/ui/Button';

export default function NotFoundPage() {
  return (
    <div className="mx-auto max-w-md px-4 py-24 text-center">
      <h1>Page not found</h1>
      <p className="mt-2 text-sm text-ink-2">The address does not match any page in AlgoLab AI.</p>
      <Link to="/" className={`${buttonClass('primary')} mt-6`}>Go to the home page</Link>
    </div>
  );
}
