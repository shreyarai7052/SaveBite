import { useState } from 'react';
import { LogIn, ShoppingBag } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { USE_FIREBASE } from '../../api/client.js';
import { ErrorBanner } from '../../components/StateBanner.jsx';
import { useAuth } from '../../context/AuthContext.jsx';

const DEMO_ACCOUNTS = [
  { label: 'Customer', email: 'aarav@example.in', pass: 'Customer@1234' },
  { label: 'Vendor', email: 'meera@bakery.in', pass: 'Vendor@1234' },
  { label: 'Admin', email: 'admin@surplusfood.in', pass: 'Admin@1234' },
];

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  function goByRole(role) {
    if (role === 'vendor') navigate('/vendor');
    else if (role === 'admin') navigate('/admin/shops');
    else navigate('/');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await login(email, password);
      goByRole(user.role);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  function fillDemo(acc) {
    setEmail(acc.email);
    setPassword(acc.pass);
    setError('');
  }

  return (
    <div className="flex flex-1 flex-col justify-center px-4 py-8">
      <div className="mb-6 text-center">
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-600 text-white shadow-sm">
          <ShoppingBag className="h-7 w-7" />
        </div>
        <h1 className="text-2xl font-extrabold text-stone-900">SaveBite</h1>
        <p className="mt-1 text-sm text-stone-500">
          Fresh surplus food bags at great prices
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 rounded-3xl border border-stone-200 bg-white p-5 shadow-sm">
        <ErrorBanner message={error} />

        <div>
          <label className="mb-1 block text-sm font-semibold text-stone-700">
            Email
          </label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="h-12 w-full rounded-xl border border-stone-300 px-3.5 text-base focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-100"
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-semibold text-stone-700">
            Password
          </label>
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter password"
            className="h-12 w-full rounded-xl border border-stone-300 px-3.5 text-base focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-100"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-600 text-base font-bold text-white shadow-sm transition hover:bg-brand-700 disabled:opacity-60"
        >
          <LogIn className="h-5 w-5" />
          {submitting ? 'Logging in…' : 'Log in'}
        </button>

        <p className="text-center text-sm text-stone-600">
          New here?{' '}
          <Link to="/register" className="font-bold text-brand-700 underline">
            Create account
          </Link>
        </p>
        <p className="text-center text-xs text-stone-500">
          Need help?{' '}
          <Link to="/guide" className="font-semibold text-brand-700 underline">
            How to use (Customer &amp; Vendor Guide)
          </Link>
        </p>
        <p className="text-center text-xs text-stone-400">
          <Link to="/admin-signup" className="font-semibold text-stone-600 underline">
            Admin Sign Up
          </Link>
        </p>
      </form>

      {!USE_FIREBASE && (
        <div className="mt-5 rounded-2xl border border-stone-200 bg-white p-3.5">
          <p className="mb-2 text-center text-xs font-semibold uppercase tracking-wide text-stone-500">
            Quick fill demo accounts
          </p>
          <div className="grid grid-cols-3 gap-2">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.label}
                type="button"
                onClick={() => fillDemo(acc)}
                className="rounded-xl border border-stone-200 bg-stone-50 px-2 py-2 text-xs font-semibold text-stone-700 hover:border-brand-500 hover:bg-brand-50 hover:text-brand-700"
              >
                {acc.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
