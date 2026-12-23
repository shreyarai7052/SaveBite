import { useState } from 'react';
import { ShieldCheck, UserPlus } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { ErrorBanner } from '../../components/StateBanner.jsx';
import { useAuth } from '../../context/AuthContext.jsx';

export default function AdminRegisterPage() {
  const { registerAdmin } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: '',
    phone: '',
    email: '',
    password: '',
    inviteCode: '',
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
      await registerAdmin(form);
      navigate('/admin/shops');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex flex-1 flex-col justify-center px-4 py-6">
      <div className="mb-5 text-center">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-stone-900 text-brand-200 shadow-sm">
          <ShieldCheck className="h-6 w-6" />
        </div>
        <h1 className="text-2xl font-extrabold text-stone-900">Admin Sign Up</h1>
        <p className="mt-1 text-sm text-stone-500">
          Create a protected SaveBite admin account
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-3.5 rounded-3xl border border-stone-200 bg-white p-5 shadow-sm"
      >
        <ErrorBanner message={error} />

        <div>
          <label className="mb-1 block text-sm font-semibold text-stone-700">
            Admin Invite Code
          </label>
          <input
            type="text"
            required
            value={form.inviteCode}
            onChange={(e) => update('inviteCode', e.target.value)}
            placeholder="Enter invite code"
            className="h-12 w-full rounded-xl border border-stone-300 px-3.5 text-base focus:border-stone-900 focus:outline-none focus:ring-2 focus:ring-stone-200"
          />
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
            placeholder="Admin name"
            className="h-12 w-full rounded-xl border border-stone-300 px-3.5 text-base focus:border-stone-900 focus:outline-none focus:ring-2 focus:ring-stone-200"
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
            className="h-12 w-full rounded-xl border border-stone-300 px-3.5 text-base focus:border-stone-900 focus:outline-none focus:ring-2 focus:ring-stone-200"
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
            placeholder="admin@savebite.in"
            className="h-12 w-full rounded-xl border border-stone-300 px-3.5 text-base focus:border-stone-900 focus:outline-none focus:ring-2 focus:ring-stone-200"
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
            className="h-12 w-full rounded-xl border border-stone-300 px-3.5 text-base focus:border-stone-900 focus:outline-none focus:ring-2 focus:ring-stone-200"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-stone-900 text-base font-bold text-white shadow-sm transition hover:bg-stone-800 disabled:opacity-60"
        >
          <UserPlus className="h-5 w-5" />
          {submitting ? 'Creating Admin…' : 'Create Admin Account'}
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
