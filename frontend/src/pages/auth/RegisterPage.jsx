import { useState } from 'react';
import { Store, User, UserPlus } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { ErrorBanner } from '../../components/StateBanner.jsx';
import { useAuth } from '../../context/AuthContext.jsx';

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: '',
    phone: '',
    email: '',
    password: '',
    role: 'customer',
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  function update(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await register(form);
      navigate(user.role === 'vendor' ? '/vendor' : '/');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex flex-1 flex-col justify-center px-4 py-6">
      <div className="mb-5 text-center">
        <h1 className="text-2xl font-extrabold text-stone-900">Create Account</h1>
        <p className="mt-1 text-sm text-stone-500">
          Pick whether you buy bags or sell unsold food
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3.5 rounded-3xl border border-stone-200 bg-white p-5 shadow-sm">
        <ErrorBanner message={error} />

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => update('role', 'customer')}
            className={`flex h-14 flex-col items-center justify-center rounded-xl border-2 text-xs font-bold transition ${
              form.role === 'customer'
                ? 'border-brand-600 bg-brand-50 text-brand-700'
                : 'border-stone-200 bg-stone-50 text-stone-600'
            }`}
          >
            <User className="mb-0.5 h-5 w-5" />
            Customer
          </button>
          <button
            type="button"
            onClick={() => update('role', 'vendor')}
            className={`flex h-14 flex-col items-center justify-center rounded-xl border-2 text-xs font-bold transition ${
              form.role === 'vendor'
                ? 'border-brand-600 bg-brand-50 text-brand-700'
                : 'border-stone-200 bg-stone-50 text-stone-600'
            }`}
          >
            <Store className="mb-0.5 h-5 w-5" />
            Shop Owner
          </button>
        </div>

        <div>
          <label className="mb-1 block text-sm font-semibold text-stone-700">
            Full name
          </label>
          <input
            type="text"
            required
            value={form.name}
            onChange={(e) => update('name', e.target.value)}
            placeholder="Your name"
            className="h-12 w-full rounded-xl border border-stone-300 px-3.5 text-base focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-100"
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-semibold text-stone-700">
            Mobile number
          </label>
          <input
            type="tel"
            required
            value={form.phone}
            onChange={(e) => update('phone', e.target.value)}
            placeholder="9876543210"
            className="h-12 w-full rounded-xl border border-stone-300 px-3.5 text-base focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-100"
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-semibold text-stone-700">
            Email
          </label>
          <input
            type="email"
            required
            value={form.email}
            onChange={(e) => update('email', e.target.value)}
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
            minLength={6}
            value={form.password}
            onChange={(e) => update('password', e.target.value)}
            placeholder="At least 6 characters"
            className="h-12 w-full rounded-xl border border-stone-300 px-3.5 text-base focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-100"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-600 text-base font-bold text-white shadow-sm transition hover:bg-brand-700 disabled:opacity-60"
        >
          <UserPlus className="h-5 w-5" />
          {submitting ? 'Creating…' : 'Sign up'}
        </button>

        <p className="text-center text-sm text-stone-600">
          Already have an account?{' '}
          <Link to="/login" className="font-bold text-brand-700 underline">
            Log in
          </Link>
        </p>
      </form>
    </div>
  );
}
