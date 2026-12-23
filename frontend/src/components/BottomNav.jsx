import {
  BadgeIndianRupee,
  BookOpen,
  CheckCircle2,
  Home,
  KeyRound,
  PlusCircle,
  ReceiptText,
  ShoppingBag,
  Store,
  User,
  Users,
} from 'lucide-react';
import { NavLink } from 'react-router-dom';

const TABS = {
  customer: [
    { to: '/', label: 'Nearby', icon: Home, end: true },
    { to: '/orders', label: 'Orders', icon: ShoppingBag },
    { to: '/guide', label: 'Guide', icon: BookOpen },
    { to: '/profile', label: 'Profile', icon: User },
  ],
  vendor: [
    { to: '/vendor', label: 'Today', icon: Store, end: true },
    { to: '/vendor/add', label: 'Add Bag', icon: PlusCircle },
    { to: '/vendor/verify', label: 'Verify', icon: KeyRound },
    { to: '/vendor/earnings', label: 'Earnings', icon: BadgeIndianRupee },
    { to: '/guide', label: 'Guide', icon: BookOpen },
  ],
  admin: [
    { to: '/admin/shops', label: 'Shops', icon: CheckCircle2 },
    { to: '/admin/orders', label: 'Orders', icon: ReceiptText },
    { to: '/admin/commission', label: 'Money', icon: BadgeIndianRupee },
    { to: '/admin/users', label: 'Users', icon: Users },
  ],
};

export default function BottomNav({ role }) {
  const items = TABS[role] || TABS.customer;

  return (
    <nav className="fixed bottom-0 left-1/2 z-30 w-full max-w-[480px] -translate-x-1/2 border-t border-stone-200 bg-white/95 backdrop-blur">
      <div className="flex items-stretch justify-around px-1 py-1.5">
        {items.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex min-w-[58px] flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 py-1.5 text-[11px] font-medium transition ${
                isActive
                  ? 'bg-brand-50 text-brand-700'
                  : 'text-stone-500 hover:bg-stone-100 hover:text-stone-800'
              }`
            }
          >
            <Icon className="h-5 w-5" strokeWidth={2.1} />
            <span>{label}</span>
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
