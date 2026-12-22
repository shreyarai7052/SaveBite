import { useEffect, useState } from 'react';
import { Bell, LogOut, Save } from 'lucide-react';
import { api } from '../../api/client.js';
import { ErrorBanner, SuccessBanner } from '../../components/StateBanner.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { formatDateTime } from '../../utils/format.js';

export default function ProfilePage() {
  const { user, setUser, logout } = useAuth();
  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [notifications, setNotifications] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    api
      .get('/api/notifications')
      .then((d) => setNotifications(d.notifications || []))
      .catch(() => {});
  }, []);

  async function saveProfile(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const data = await api.patch('/api/auth/me', { name, phone });
      setUser(data.user);
      setSuccess('Profile saved.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function markAllRead() {
    try {
      await api.patch('/api/notifications/read-all');
      setNotifications((prev) =>
        prev.map((n) => ({ ...n, read_at: n.read_at || new Date().toISOString() }))
      );
    } catch {
      // ignore
    }
  }

  return (
    <div className="flex flex-1 flex-col gap-4 px-4 py-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-extrabold text-stone-900">Profile</h1>
          <p className="text-xs capitalize text-stone-500">
            {user?.role} • {user?.email}
          </p>
        </div>
        <button
          type="button"
          onClick={logout}
          className="flex h-10 items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 text-xs font-bold text-red-600"
        >
          <LogOut className="h-4 w-4" />
          Log out
        </button>
      </div>

      <form
        onSubmit={saveProfile}
        className="space-y-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm"
      >
        <ErrorBanner message={error} />
        <SuccessBanner message={success} />

        <div>
          <label className="mb-1 block text-xs font-semibold text-stone-700">
            Name
          </label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="h-11 w-full rounded-xl border border-stone-300 px-3 text-sm focus:border-brand-600 focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-stone-700">
            Phone
          </label>
          <input
            type="tel"
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="h-11 w-full rounded-xl border border-stone-300 px-3 text-sm focus:border-brand-600 focus:outline-none"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand-600 text-sm font-bold text-white"
        >
          <Save className="h-4 w-4" />
          {saving ? 'Saving…' : 'Save changes'}
        </button>
      </form>

      <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-1.5 text-sm font-bold text-stone-900">
            <Bell className="h-4 w-4 text-brand-600" />
            Messages
          </h2>
          {notifications.some((n) => !n.read_at) && (
            <button
              type="button"
              onClick={markAllRead}
              className="text-xs font-semibold text-brand-700 underline"
            >
              Mark all read
            </button>
          )}
        </div>

        {notifications.length === 0 ? (
          <p className="text-sm text-stone-500">No messages yet.</p>
        ) : (
          <div className="space-y-2">
            {notifications.map((n) => (
              <div
                key={n.id}
                className={`rounded-xl border p-3 text-xs ${
                  n.read_at
                    ? 'border-stone-100 bg-stone-50 text-stone-600'
                    : 'border-brand-200 bg-brand-50 font-medium text-stone-900'
                }`}
              >
                <p>{n.message}</p>
                <p className="mt-1 text-[11px] text-stone-400">
                  {formatDateTime(n.created_at)}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
