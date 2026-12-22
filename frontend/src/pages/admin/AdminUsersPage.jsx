import { useEffect, useState } from 'react';
import { api } from '../../api/client.js';
import { ErrorBanner, LoadingState } from '../../components/StateBanner.jsx';

export default function AdminUsersPage() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/api/admin/users')
      .then((d) => setUsers(d.users || []))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingState message="Loading users…" />;

  return (
    <div className="flex flex-1 flex-col gap-3 px-4 py-4">
      <div>
        <h1 className="text-xl font-extrabold text-stone-900">Users</h1>
        <p className="text-xs text-stone-500">
          {users.length} registered account{users.length === 1 ? '' : 's'}
        </p>
      </div>

      <ErrorBanner message={error} />

      <div className="space-y-2 pb-2">
        {users.map((u) => (
          <div
            key={u.id}
            className="flex items-center justify-between rounded-2xl border border-stone-200 bg-white p-3.5 shadow-sm"
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-stone-900">{u.name}</p>
              <p className="truncate text-xs text-stone-500">{u.email}</p>
              <p className="text-[11px] text-stone-400">{u.phone}</p>
            </div>
            <span className="shrink-0 rounded-full bg-stone-100 px-2.5 py-1 text-[11px] font-bold capitalize text-stone-700">
              {u.role}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
