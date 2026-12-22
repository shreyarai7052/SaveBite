import { useState } from 'react';
import {
  BadgeIndianRupee,
  CheckCircle2,
  Clock,
  CreditCard,
  KeyRound,
  MapPin,
  PlusCircle,
  Repeat,
  ShieldCheck,
  ShoppingBag,
  Store,
  User,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

const CONTENT = {
  en: {
    title: 'How to Use SaveBite',
    subtitle: 'Simple step-by-step guide for everyone',
    customerTab: 'Customer',
    vendorTab: 'Vendor',
    rulesTitle: 'Important Rules',
    customerCta: 'Browse Nearby Bags',
    vendorCta: 'Open My Shop',
    loginCta: 'Log in / Sign up',
    customerSteps: [
      {
        icon: MapPin,
        title: '1. Find nearby bags',
        desc: 'Open the Nearby tab. Switch between List and Map to see food shops close to you.',
      },
      {
        icon: Clock,
        title: '2. Check time & allergens',
        desc: 'Tap a bag to check the discounted price, pickup window, best-before time, and allergen note.',
      },
      {
        icon: ShoppingBag,
        title: '3. Reserve your bag',
        desc: 'Choose quantity and tap Reserve. Your bag is held safely for 10 minutes while you pay.',
      },
      {
        icon: CreditCard,
        title: '4. Pay & get 4-digit code',
        desc: 'Complete online payment. Your secret 4-digit pickup code appears in My Orders.',
      },
      {
        icon: KeyRound,
        title: '5. Pick up at the shop',
        desc: 'Visit the shop during pickup time, show your 4-digit code, and collect your fresh Surprise Bag.',
      },
    ],
    vendorSteps: [
      {
        icon: Store,
        title: '1. Register your shop',
        desc: 'Sign up as Shop Owner, enter shop name, address, location, and your 14-digit FSSAI number.',
      },
      {
        icon: ShieldCheck,
        title: '2. Wait for Admin approval',
        desc: 'Once the Admin verifies your FSSAI details and approves your shop, you can post bags.',
      },
      {
        icon: PlusCircle,
        title: '3. Post a Surprise Bag',
        desc: 'Open Add Bag, enter price, original value, quantity, pickup time, safe-by time, and allergen note.',
      },
      {
        icon: Repeat,
        title: '4. Repeat yesterday in 1 tap',
        desc: 'Save time every day by tapping "Repeat last" on Today or Add Bag to copy your previous listing.',
      },
      {
        icon: BadgeIndianRupee,
        title: '5. Verify code & track earnings',
        desc: 'Ask the customer for their 4-digit code, enter it in Verify to mark collected, and view payouts in Earnings.',
      },
    ],
    rules: [
      'Unpaid reservations expire automatically after 10 minutes and return to stock.',
      'Each 4-digit pickup code works only once and only at its own shop.',
      'Bags are hidden automatically once sold out or past their pickup / safe-by time.',
      'If a shop cancels a paid order, the customer receives a full refund.',
    ],
  },
  hi: {
    title: 'SaveBite Kaise Use Karein',
    subtitle: 'Customer aur Shop Owner ke liye aasan guide',
    customerTab: 'Customer (User)',
    vendorTab: 'Vendor (Shop)',
    rulesTitle: 'Zaroori Rules',
    customerCta: 'Nearby Bags Dekhein',
    vendorCta: 'Meri Shop Kholein',
    loginCta: 'Log in / Sign up',
    customerSteps: [
      {
        icon: MapPin,
        title: '1. Paas ki shops dekhein',
        desc: 'Nearby tab kholein. List ya Map par apne aas-paas ke Surprise Bags dekhein.',
      },
      {
        icon: Clock,
        title: '2. Time aur allergen check karein',
        desc: 'Bag par tap karke price, pickup time, best-before time aur allergen info zaroor dekhein.',
      },
      {
        icon: ShoppingBag,
        title: '3. Bag reserve karein',
        desc: 'Quantity chunein aur Reserve dabayein. Payment ke liye bag 10 minute tak hold rehta hai.',
      },
      {
        icon: CreditCard,
        title: '4. Pay karein aur 4-digit code paayein',
        desc: 'Online payment poora karein. Aapka 4-digit pickup code "My Orders" me dikhega.',
      },
      {
        icon: KeyRound,
        title: '5. Shop par jakar collect karein',
        desc: 'Pickup time ke andar shop par jaayein, apna 4-digit code dikhayein aur Surprise Bag le lein.',
      },
    ],
    vendorSteps: [
      {
        icon: Store,
        title: '1. Apni shop register karein',
        desc: 'Shop Owner ke roop me sign up karein. Shop ka naam, address, location aur 14-digit FSSAI number daalein.',
      },
      {
        icon: ShieldCheck,
        title: '2. Admin approval ka wait karein',
        desc: 'Admin aapki FSSAI detail check karke approve karega. Uske baad aap bags list kar sakte hain.',
      },
      {
        icon: PlusCircle,
        title: '3. Surprise Bag add karein',
        desc: 'Add Bag kholein aur price, original value, quantity, pickup time, safe-by time aur allergen note bharein.',
      },
      {
        icon: Repeat,
        title: '4. Ek tap me kal wala bag repeat karein',
        desc: 'Roz time bachane ke liye "Repeat last" dabayein aur pichhla bag aaj ke liye copy kar lein.',
      },
      {
        icon: BadgeIndianRupee,
        title: '5. Code verify karein aur earnings dekhein',
        desc: 'Customer se 4-digit code maang kar Verify tab me daalein aur Earnings tab me apni kamai dekhein.',
      },
    ],
    rules: [
      'Bina payment wali reservation 10 minute baad expire hokar stock me wapas aa jaati hai.',
      '4-digit pickup code sirf ek baar aur sirf usi shop par kaam karta hai.',
      'Stock khatam hone ya pickup / safe-by time nikalne ke baad bag apne aap hide ho jaata hai.',
      'Agar shop paid order cancel kare toh customer ko full refund milta hai.',
    ],
  },
};

export default function GuidePage() {
  const { user } = useAuth();
  const [audience, setAudience] = useState(
    user?.role === 'vendor' ? 'vendor' : 'customer'
  );
  const [lang, setLang] = useState('hi');

  const t = CONTENT[lang];
  const steps = audience === 'vendor' ? t.vendorSteps : t.customerSteps;

  return (
    <div className="flex flex-1 flex-col gap-4 px-4 py-4 pb-6">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h1 className="text-xl font-extrabold text-stone-900">{t.title}</h1>
          <p className="text-xs text-stone-500">{t.subtitle}</p>
        </div>
        <div className="flex shrink-0 rounded-xl border border-stone-200 bg-white p-0.5 text-xs font-bold">
          <button
            type="button"
            onClick={() => setLang('hi')}
            className={`rounded-lg px-2.5 py-1.5 transition ${
              lang === 'hi' ? 'bg-brand-600 text-white' : 'text-stone-600'
            }`}
          >
            हिंदी
          </button>
          <button
            type="button"
            onClick={() => setLang('en')}
            className={`rounded-lg px-2.5 py-1.5 transition ${
              lang === 'en' ? 'bg-brand-600 text-white' : 'text-stone-600'
            }`}
          >
            EN
          </button>
        </div>
      </div>

      {/* Customer / Vendor toggle */}
      <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-stone-200/80 p-1">
        <button
          type="button"
          onClick={() => setAudience('customer')}
          className={`flex h-11 items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition ${
            audience === 'customer'
              ? 'bg-white text-brand-700 shadow-sm'
              : 'text-stone-600'
          }`}
        >
          <User className="h-4 w-4" />
          {t.customerTab}
        </button>
        <button
          type="button"
          onClick={() => setAudience('vendor')}
          className={`flex h-11 items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition ${
            audience === 'vendor'
              ? 'bg-white text-brand-700 shadow-sm'
              : 'text-stone-600'
          }`}
        >
          <Store className="h-4 w-4" />
          {t.vendorTab}
        </button>
      </div>

      {/* Step cards */}
      <div className="space-y-2.5">
        {steps.map(({ icon: Icon, title, desc }) => (
          <div
            key={title}
            className="flex items-start gap-3 rounded-2xl border border-stone-200 bg-white p-3.5 shadow-sm"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
              <Icon className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-bold text-stone-900">{title}</h2>
              <p className="mt-0.5 text-xs leading-relaxed text-stone-600">
                {desc}
              </p>
            </div>
          </div>
        ))}
      </div>

      {/* Safety & important rules */}
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
        <h3 className="mb-2 flex items-center gap-1.5 text-sm font-bold text-amber-900">
          <CheckCircle2 className="h-4 w-4 text-amber-600" />
          {t.rulesTitle}
        </h3>
        <ul className="space-y-1.5 text-xs leading-relaxed text-amber-900/90">
          {t.rules.map((rule) => (
            <li key={rule} className="flex items-start gap-2">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-600" />
              <span>{rule}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* One clear main action */}
      {audience === 'vendor' ? (
        <Link
          to={user?.role === 'vendor' ? '/vendor' : '/register'}
          className="flex h-12 w-full items-center justify-center rounded-xl bg-brand-600 text-sm font-bold text-white shadow-sm hover:bg-brand-700"
        >
          {user?.role === 'vendor' ? t.vendorCta : t.loginCta}
        </Link>
      ) : (
        <Link
          to="/"
          className="flex h-12 w-full items-center justify-center rounded-xl bg-brand-600 text-sm font-bold text-white shadow-sm hover:bg-brand-700"
        >
          {t.customerCta}
        </Link>
      )}
    </div>
  );
}
