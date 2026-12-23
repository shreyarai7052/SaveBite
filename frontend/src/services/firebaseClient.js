import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { firebaseAuth, firestore, isFirebaseConfigured } from '../config/firebase.js';

const COMMISSION_RATE = 0.1;
const EXPIRY_MINUTES = 10;

function ensureFirebase() {
  if (!isFirebaseConfigured || !firebaseAuth || !firestore) {
    throw new Error('Firebase is not configured. Check frontend/.env values.');
  }
}

function makeError(message, status = 400) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (d) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 100) / 100;
}

function generatePickupCode() {
  return String(Math.floor(1000 + Math.random() * 9000));
}

function normalizePhone(phone) {
  const cleaned = String(phone || '').replace(/\s+/g, '');
  if (!/^(\+91)?[6-9]\d{9}$/.test(cleaned)) {
    throw makeError('Enter a valid 10-digit Indian mobile number.');
  }
  return cleaned.startsWith('+91') ? cleaned : `+91${cleaned}`;
}

function mapDoc(snap) {
  return { id: snap.id, ...snap.data() };
}

function getCurrentUid() {
  ensureFirebase();
  const uid = firebaseAuth.currentUser?.uid;
  if (!uid) throw makeError('Please log in to continue.', 401);
  return uid;
}

async function getCurrentUserProfile() {
  const uid = getCurrentUid();
  const snap = await getDoc(doc(firestore, 'users', uid));
  if (!snap.exists()) {
    throw makeError('User profile not found in Firestore.', 404);
  }
  return mapDoc(snap);
}

async function requireRole(...roles) {
  const user = await getCurrentUserProfile();
  if (!roles.includes(user.role)) {
    throw makeError('You do not have permission to perform this action.', 403);
  }
  return user;
}

function sanitizeOrderForCustomer(order) {
  const showCode = order.status === 'paid' || order.status === 'collected';
  return { ...order, pickup_code: showCode ? order.pickup_code : null };
}

function sanitizeOrderForVendor(order) {
  return { ...order, pickup_code: order.status === 'collected' ? order.pickup_code : null };
}

async function expireStaleReservations() {
  const nowIso = new Date().toISOString();
  const q = query(collection(firestore, 'orders'), where('status', '==', 'reserved'));
  const snap = await getDocs(q);

  for (const orderSnap of snap.docs) {
    const order = mapDoc(orderSnap);
    if (order.expires_at && order.expires_at <= nowIso) {
      await runTransaction(firestore, async (tx) => {
        const orderRef = doc(firestore, 'orders', order.id);
        const freshOrder = await tx.get(orderRef);
        if (!freshOrder.exists() || freshOrder.data().status !== 'reserved') return;

        const bagRef = doc(firestore, 'bags', order.bag_id);
        const freshBag = await tx.get(bagRef);
        tx.update(orderRef, { status: 'expired' });
        if (freshBag.exists()) {
          tx.update(bagRef, {
            quantity_left: Number(freshBag.data().quantity_left || 0) + Number(order.quantity || 1),
          });
        }
      });
    }
  }
}

async function enrichOrders(orders, sanitizer) {
  if (!orders.length) return [];
  const bagMap = new Map();
  const shopMap = new Map();

  const bagIds = [...new Set(orders.map((o) => o.bag_id))];
  const bagSnaps = await Promise.all(
    bagIds.map((bagId) => getDoc(doc(firestore, 'bags', bagId)))
  );
  for (const bSnap of bagSnaps) {
    if (bSnap.exists()) bagMap.set(bSnap.id, mapDoc(bSnap));
  }

  const shopIds = [...new Set([...bagMap.values()].map((b) => b.shop_id))];
  const shopSnaps = await Promise.all(
    shopIds.map((shopId) => getDoc(doc(firestore, 'shops', shopId)))
  );
  for (const sSnap of shopSnaps) {
    if (sSnap.exists()) shopMap.set(sSnap.id, mapDoc(sSnap));
  }

  return orders
    .map((order) => {
      const bag = bagMap.get(order.bag_id) || null;
      const shop = bag ? shopMap.get(bag.shop_id) || null : null;
      const amount = bag ? Math.round(Number(bag.price) * Number(order.quantity) * 100) / 100 : null;
      const base = sanitizer ? sanitizer(order) : order;
      return { ...base, amount, bag, shop };
    })
    .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));
}

async function addNotification(userId, message) {
  await addDoc(collection(firestore, 'notifications'), {
    user_id: userId,
    message,
    read_at: null,
    created_at: new Date().toISOString(),
  });
}

function withTimeout(promise, ms, message) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(makeError(message, 504)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function mapFirebaseAuthError(err) {
  const code = err?.code || '';
  if (code === 'auth/email-already-in-use') return makeError('An account with this email already exists. Try logging in instead.', 409);
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return makeError('Invalid email or password.', 401);
  }
  if (code === 'auth/weak-password') return makeError('Password must be at least 6 characters.');
  if (code === 'auth/operation-not-allowed') {
    return makeError('Enable Email/Password sign-in in Firebase Console -> Authentication -> Sign-in method.');
  }
  if (code === 'permission-denied') {
    return makeError('Firestore permission denied. Publish the Security Rules in Firebase Console -> Firestore -> Security.', 403);
  }
  if (code === 'unavailable') {
    return makeError('Could not reach Firestore. Check your internet connection and try again.', 503);
  }
  return makeError(err?.message || 'Firebase request failed.');
}

// --- Direct Auth helpers ---
export async function fbRegister({ name, phone, email, password, role = 'customer' }) {
  ensureFirebase();
  if (role !== 'customer' && role !== 'vendor') {
    throw makeError('Please choose customer or vendor account type.');
  }
  const normalizedPhone = normalizePhone(phone);
  try {
    const cred = await withTimeout(
      createUserWithEmailAndPassword(firebaseAuth, email.trim().toLowerCase(), password),
      15000,
      'Sign up timed out. Check your internet connection.'
    );
    const userDoc = {
      name: name.trim(),
      phone: normalizedPhone,
      email: email.trim().toLowerCase(),
      role,
      created_at: new Date().toISOString(),
    };
    await withTimeout(
      setDoc(doc(firestore, 'users', cred.user.uid), userDoc),
      12000,
      'Account created, but saving profile to Firestore timed out. Check Firestore Security Rules and try logging in.'
    );
    return { user: { id: cred.user.uid, ...userDoc } };
  } catch (err) {
    throw mapFirebaseAuthError(err);
  }
}

export async function fbRegisterAdmin({ name, phone, email, password, inviteCode }) {
  ensureFirebase();
  const expectedCode = import.meta.env.VITE_ADMIN_INVITE_CODE || 'SAVEBITE-ADMIN';
  if (String(inviteCode || '').trim() !== expectedCode) {
    throw makeError('Invalid admin invite code.', 403);
  }
  const normalizedPhone = normalizePhone(phone);
  try {
    const cred = await withTimeout(
      createUserWithEmailAndPassword(firebaseAuth, email.trim().toLowerCase(), password),
      15000,
      'Sign up timed out. Check your internet connection.'
    );
    const userDoc = {
      name: name.trim(),
      phone: normalizedPhone,
      email: email.trim().toLowerCase(),
      role: 'admin',
      created_at: new Date().toISOString(),
    };
    await withTimeout(
      setDoc(doc(firestore, 'users', cred.user.uid), userDoc),
      12000,
      'Admin auth created, but saving role to Firestore timed out. Check Firestore Security Rules.'
    );
    return { user: { id: cred.user.uid, ...userDoc } };
  } catch (err) {
    throw mapFirebaseAuthError(err);
  }
}

export async function fbLogin(email, password) {
  ensureFirebase();
  try {
    const cred = await withTimeout(
      signInWithEmailAndPassword(firebaseAuth, email.trim().toLowerCase(), password),
      15000,
      'Log in timed out. Check your internet connection.'
    );
    const snap = await withTimeout(
      getDoc(doc(firestore, 'users', cred.user.uid)),
      12000,
      'Logged in, but loading profile from Firestore timed out.'
    );
    if (!snap.exists()) {
      const fallback = {
        name: cred.user.email.split('@')[0],
        phone: '',
        email: cred.user.email,
        role: 'customer',
        created_at: new Date().toISOString(),
      };
      await setDoc(doc(firestore, 'users', cred.user.uid), fallback);
      return { user: { id: cred.user.uid, ...fallback } };
    }
    return { user: mapDoc(snap) };
  } catch (err) {
    throw mapFirebaseAuthError(err);
  }
}

export async function fbLogout() {
  if (firebaseAuth) await signOut(firebaseAuth);
}

// --- Route dispatcher matching existing API paths ---
export async function firebaseRequest(path, options = {}) {
  try {
    return await _firebaseDispatch(path, options);
  } catch (err) {
    if (err?.status && !err?.code) throw err;
    throw mapFirebaseAuthError(err);
  }
}

async function _firebaseDispatch(path, { method = 'GET', body } = {}) {
  ensureFirebase();
  const [rawPath, queryString = ''] = path.split('?');
  const params = new URLSearchParams(queryString);

  // AUTH
  if (rawPath === '/api/auth/me' && method === 'GET') {
    const user = await getCurrentUserProfile();
    return { user };
  }
  if (rawPath === '/api/auth/me' && method === 'PATCH') {
    const uid = getCurrentUid();
    const updates = {};
    if (body?.name !== undefined) updates.name = body.name.trim();
    if (body?.phone !== undefined) updates.phone = normalizePhone(body.phone);
    await updateDoc(doc(firestore, 'users', uid), updates);
    const snap = await getDoc(doc(firestore, 'users', uid));
    return { user: mapDoc(snap) };
  }
  if (rawPath === '/api/admin/users' && method === 'GET') {
    await requireRole('admin');
    const snap = await getDocs(collection(firestore, 'users'));
    return { users: snap.docs.map(mapDoc) };
  }

  // SHOPS
  if (rawPath === '/api/shops/nearby' && method === 'GET') {
    const lat = Number(params.get('lat'));
    const lng = Number(params.get('lng'));
    const radiusKm = Number(params.get('radiusKm') || 5);
    const q = query(collection(firestore, 'shops'), where('status', '==', 'approved'));
    const snap = await getDocs(q);
    const shops = snap.docs
      .map(mapDoc)
      .map((s) => ({ ...s, distance_km: haversineKm(lat, lng, Number(s.latitude), Number(s.longitude)) }))
      .filter((s) => s.distance_km <= radiusKm)
      .sort((a, b) => a.distance_km - b.distance_km);
    return { shops };
  }
  if (rawPath === '/api/shops/me' && method === 'GET') {
    const user = await requireRole('vendor');
    const q = query(collection(firestore, 'shops'), where('owner_id', '==', user.id));
    const snap = await getDocs(q);
    return { shops: snap.docs.map(mapDoc) };
  }
  if (rawPath === '/api/shops' && method === 'POST') {
    const user = await requireRole('vendor');
    if (!/^\d{14}$/.test(String(body?.fssai_number || '').trim())) {
      throw makeError('FSSAI number must be exactly 14 digits.');
    }
    const payload = {
      owner_id: user.id,
      name: body.name.trim(),
      address: body.address.trim(),
      latitude: Number(body.latitude),
      longitude: Number(body.longitude),
      location_url: String(body.location_url || '').trim(),
      fssai_number: String(body.fssai_number).trim(),
      status: 'pending',
      created_at: new Date().toISOString(),
    };
    const ref = await addDoc(collection(firestore, 'shops'), payload);
    return { shop: { id: ref.id, ...payload } };
  }
  const shopUpdateMatch = rawPath.match(/^\/api\/shops\/([^/]+)$/);
  if (shopUpdateMatch && method === 'PATCH') {
    const user = await requireRole('vendor');
    const shopRef = doc(firestore, 'shops', shopUpdateMatch[1]);
    const existing = await getDoc(shopRef);
    if (!existing.exists() || existing.data().owner_id !== user.id) {
      throw makeError('You can only update your own shop.', 403);
    }
    const updates = {};
    if (body?.name !== undefined) updates.name = body.name.trim();
    if (body?.address !== undefined) updates.address = body.address.trim();
    if (body?.latitude !== undefined) updates.latitude = Number(body.latitude);
    if (body?.longitude !== undefined) updates.longitude = Number(body.longitude);
    if (body?.location_url !== undefined) updates.location_url = String(body.location_url || '').trim();
    if (body?.fssai_number !== undefined) updates.fssai_number = String(body.fssai_number).trim();
    await updateDoc(shopRef, updates);
    return { shop: mapDoc(await getDoc(shopRef)) };
  }
  if (rawPath === '/api/admin/shops' && method === 'GET') {
    await requireRole('admin');
    const snap = await getDocs(collection(firestore, 'shops'));
    return { shops: snap.docs.map(mapDoc) };
  }
  const adminShopStatus = rawPath.match(/^\/api\/admin\/shops\/([^/]+)\/status$/);
  if (adminShopStatus && method === 'PATCH') {
    await requireRole('admin');
    const shopRef = doc(firestore, 'shops', adminShopStatus[1]);
    await updateDoc(shopRef, { status: body.status });
    const snap = await getDoc(shopRef);
    return { shop: mapDoc(snap) };
  }

  // BAGS
  if (rawPath === '/api/bags/nearby' && method === 'GET') {
    const lat = Number(params.get('lat'));
    const lng = Number(params.get('lng'));
    const radiusKm = Number(params.get('radiusKm') || 5);
    const nowMs = Date.now();

    const shopsSnap = await getDocs(
      query(collection(firestore, 'shops'), where('status', '==', 'approved'))
    );
    const shopMap = new Map();
    for (const s of shopsSnap.docs) {
      const data = mapDoc(s);
      const distance_km = haversineKm(lat, lng, Number(data.latitude), Number(data.longitude));
      if (distance_km <= radiusKm) {
        shopMap.set(data.id, { ...data, distance_km });
      }
    }
    if (!shopMap.size) return { bags: [] };

    const bagsSnap = await getDocs(collection(firestore, 'bags'));
    const bags = bagsSnap.docs
      .map(mapDoc)
      .filter((b) => {
        if (!shopMap.has(b.shop_id)) return false;
        if (Number(b.quantity_left) <= 0) return false;
        if (new Date(b.pickup_end).getTime() <= nowMs) return false;
        if (new Date(b.safe_by).getTime() <= nowMs) return false;
        return true;
      })
      .map((b) => ({
        ...b,
        price: Number(b.price),
        original_value: Number(b.original_value),
        quantity_left: Number(b.quantity_left),
        shop: shopMap.get(b.shop_id),
      }))
      .sort((a, b) => a.shop.distance_km - b.shop.distance_km);
    return { bags };
  }

  const bagDetailMatch = rawPath.match(/^\/api\/bags\/([^/]+)$/);
  if (bagDetailMatch && method === 'GET') {
    const bSnap = await getDoc(doc(firestore, 'bags', bagDetailMatch[1]));
    if (!bSnap.exists()) throw makeError('Surprise Bag not found.', 404);
    const bag = mapDoc(bSnap);
    const sSnap = await getDoc(doc(firestore, 'shops', bag.shop_id));
    return {
      bag: {
        ...bag,
        price: Number(bag.price),
        original_value: Number(bag.original_value),
        quantity_left: Number(bag.quantity_left),
        shop: sSnap.exists() ? mapDoc(sSnap) : null,
      },
    };
  }

  if (rawPath === '/api/vendor/bags' && method === 'GET') {
    const user = await requireRole('vendor');
    const shopsSnap = await getDocs(
      query(collection(firestore, 'shops'), where('owner_id', '==', user.id))
    );
    const shopMap = new Map(shopsSnap.docs.map((s) => [s.id, mapDoc(s)]));
    if (!shopMap.size) return { bags: [] };

    const bagsSnap = await getDocs(collection(firestore, 'bags'));
    const bags = bagsSnap.docs
      .map(mapDoc)
      .filter((b) => shopMap.has(b.shop_id))
      .map((b) => ({ ...b, shop: shopMap.get(b.shop_id) }));
    return { bags };
  }

  if (rawPath === '/api/vendor/bags' && method === 'POST') {
    const user = await requireRole('vendor');
    const sSnap = await getDoc(doc(firestore, 'shops', body.shop_id));
    if (!sSnap.exists() || sSnap.data().owner_id !== user.id) {
      throw makeError('You can only add bags to your own shop.', 403);
    }
    if (sSnap.data().status !== 'approved') {
      throw makeError('Your shop must be approved by an admin before listing Surprise Bags.', 403);
    }
    const price = Number(body.price);
    const originalValue = Number(body.original_value);
    const qty = Number(body.quantity_left);
    if (!price || price <= 0) throw makeError('Price must be greater than 0.');
    if (!originalValue || originalValue < price) {
      throw makeError('Original value must be at least the bag price.');
    }
    if (!Number.isInteger(qty) || qty < 1) {
      throw makeError('Quantity must be at least 1 bag.');
    }
    if (new Date(body.pickup_end) <= new Date(body.pickup_start)) {
      throw makeError('Pickup end time must be after pickup start time.');
    }
    if (new Date(body.safe_by) < new Date(body.pickup_start)) {
      throw makeError('Safe-by time must be on or after pickup start time.');
    }
    const payload = {
      shop_id: body.shop_id,
      price,
      original_value: originalValue,
      quantity_left: qty,
      pickup_start: body.pickup_start,
      pickup_end: body.pickup_end,
      safe_by: body.safe_by,
      allergen_note: body.allergen_note || '',
      created_at: new Date().toISOString(),
    };
    const ref = await addDoc(collection(firestore, 'bags'), payload);
    return { bag: { id: ref.id, ...payload } };
  }

  if (rawPath === '/api/vendor/bags/repeat-yesterday' && method === 'POST') {
    const user = await requireRole('vendor');
    const sSnap = await getDoc(doc(firestore, 'shops', body.shop_id));
    if (!sSnap.exists() || sSnap.data().owner_id !== user.id) {
      throw makeError('You can only manage your own shop.', 403);
    }
    const bagsSnap = await getDocs(
      query(collection(firestore, 'bags'), where('shop_id', '==', body.shop_id))
    );
    const list = bagsSnap.docs.map(mapDoc).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    const last = list[0];
    if (!last) throw makeError('No previous bag found to repeat.', 404);

    const now = new Date();
    const start = new Date(now.getTime() + 60 * 60 * 1000);
    const duration = Math.max(
      new Date(last.pickup_end).getTime() - new Date(last.pickup_start).getTime(),
      2 * 60 * 60 * 1000
    );
    const payload = {
      shop_id: body.shop_id,
      price: Number(last.price),
      original_value: Number(last.original_value),
      quantity_left: Number(body.quantity_left || Math.max(last.quantity_left, 1)),
      pickup_start: start.toISOString(),
      pickup_end: new Date(start.getTime() + duration).toISOString(),
      safe_by: new Date(start.getTime() + duration + 2 * 60 * 60 * 1000).toISOString(),
      allergen_note: last.allergen_note || '',
      created_at: now.toISOString(),
    };
    const ref = await addDoc(collection(firestore, 'bags'), payload);
    return { bag: { id: ref.id, ...payload } };
  }

  const vendorBagPatch = rawPath.match(/^\/api\/vendor\/bags\/([^/]+)$/);
  if (vendorBagPatch && method === 'PATCH') {
    const user = await requireRole('vendor');
    const bagRef = doc(firestore, 'bags', vendorBagPatch[1]);
    const bagSnap = await getDoc(bagRef);
    if (!bagSnap.exists()) throw makeError('Bag not found.', 404);
    const shopSnap = await getDoc(doc(firestore, 'shops', bagSnap.data().shop_id));
    if (!shopSnap.exists() || shopSnap.data().owner_id !== user.id) {
      throw makeError('You can only update your own bags.', 403);
    }
    const updates = {};
    if (body?.price !== undefined) updates.price = Number(body.price);
    if (body?.original_value !== undefined) updates.original_value = Number(body.original_value);
    if (body?.quantity_left !== undefined) updates.quantity_left = Number(body.quantity_left);
    if (body?.pickup_start !== undefined) updates.pickup_start = body.pickup_start;
    if (body?.pickup_end !== undefined) updates.pickup_end = body.pickup_end;
    if (body?.safe_by !== undefined) updates.safe_by = body.safe_by;
    if (body?.allergen_note !== undefined) updates.allergen_note = body.allergen_note;
    await updateDoc(bagRef, updates);
    return { bag: mapDoc(await getDoc(bagRef)) };
  }

  const vendorBagDelete = rawPath.match(/^\/api\/vendor\/bags\/([^/]+)$/);
  if (vendorBagDelete && method === 'DELETE') {
    await requireRole('vendor');
    await deleteDoc(doc(firestore, 'bags', vendorBagDelete[1]));
    return { deleted: true };
  }

  // ORDERS
  if (rawPath === '/api/orders' && method === 'POST') {
    const user = await requireRole('customer');
    await expireStaleReservations();
    const qty = Number(body.quantity || 1);

    const result = await runTransaction(firestore, async (tx) => {
      const bagRef = doc(firestore, 'bags', body.bag_id);
      const bagSnap = await tx.get(bagRef);
      if (!bagSnap.exists()) throw makeError('Surprise Bag not found.', 404);
      const bag = mapDoc(bagSnap);
      if (Number(bag.quantity_left) < qty) {
        throw makeError('Sorry, not enough bags left.', 409);
      }
      if (new Date(bag.pickup_end).getTime() <= Date.now() || new Date(bag.safe_by).getTime() <= Date.now()) {
        throw makeError('This bag pickup window has ended.', 409);
      }

      tx.update(bagRef, { quantity_left: Number(bag.quantity_left) - qty });

      const orderRef = doc(collection(firestore, 'orders'));
      const orderData = {
        user_id: user.id,
        bag_id: bag.id,
        quantity: qty,
        pickup_code: generatePickupCode(),
        status: 'reserved',
        expires_at: new Date(Date.now() + EXPIRY_MINUTES * 60 * 1000).toISOString(),
        created_at: new Date().toISOString(),
      };
      tx.set(orderRef, orderData);

      return {
        ...sanitizeOrderForCustomer({ id: orderRef.id, ...orderData }),
        amount: Math.round(Number(bag.price) * qty * 100) / 100,
        bag,
      };
    });
    return { order: result };
  }

  if (rawPath === '/api/orders/me' && method === 'GET') {
    const user = await requireRole('customer');
    // Expire overdue reservations in background so orders load instantly
    expireStaleReservations().catch(() => {});
    const snap = await getDocs(
      query(collection(firestore, 'orders'), where('user_id', '==', user.id))
    );
    const orders = await enrichOrders(snap.docs.map(mapDoc), sanitizeOrderForCustomer);
    return { orders };
  }

  if (rawPath === '/api/vendor/orders' && method === 'GET') {
    const user = await requireRole('vendor');
    expireStaleReservations().catch(() => {});
    const shopsSnap = await getDocs(
      query(collection(firestore, 'shops'), where('owner_id', '==', user.id))
    );
    const shopIds = shopsSnap.docs.map((s) => s.id);
    if (!shopIds.length) return { orders: [] };

    const bagsSnap = await getDocs(collection(firestore, 'bags'));
    const bagIds = new Set(bagsSnap.docs.map(mapDoc).filter((b) => shopIds.includes(b.shop_id)).map((b) => b.id));
    const ordersSnap = await getDocs(collection(firestore, 'orders'));
    const matched = ordersSnap.docs.map(mapDoc).filter((o) => bagIds.has(o.bag_id));
    return { orders: await enrichOrders(matched, sanitizeOrderForVendor) };
  }

  if (rawPath === '/api/vendor/orders/verify-pickup' && method === 'POST') {
    const user = await requireRole('vendor');
    const sSnap = await getDoc(doc(firestore, 'shops', body.shop_id));
    if (!sSnap.exists() || sSnap.data().owner_id !== user.id) {
      throw makeError('You can only verify codes at your own shop.', 403);
    }

    const bagsSnap = await getDocs(
      query(collection(firestore, 'bags'), where('shop_id', '==', body.shop_id))
    );
    const bagIds = new Set(bagsSnap.docs.map((b) => b.id));
    const ordersSnap = await getDocs(
      query(collection(firestore, 'orders'), where('status', '==', 'paid'))
    );
    const match = ordersSnap.docs
      .map(mapDoc)
      .find((o) => o.pickup_code === String(body.pickup_code).trim() && bagIds.has(o.bag_id));

    if (!match) {
      throw makeError('Invalid pickup code, wrong shop, or already collected.');
    }

    const collected = await runTransaction(firestore, async (tx) => {
      const ref = doc(firestore, 'orders', match.id);
      const fresh = await tx.get(ref);
      if (!fresh.exists() || fresh.data().status !== 'paid') {
        throw makeError('This pickup code was already used.', 400);
      }
      tx.update(ref, { status: 'collected' });
      return { id: match.id, ...fresh.data(), status: 'collected' };
    });

    await addNotification(collected.user_id, 'Enjoy your Surprise Bag! Order marked collected.');
    return { order: collected };
  }

  const vendorCancel = rawPath.match(/^\/api\/vendor\/orders\/([^/]+)\/cancel$/);
  if (vendorCancel && method === 'POST') {
    await requireRole('vendor');
    return refundOrderInFirestore(vendorCancel[1]);
  }

  if (rawPath === '/api/vendor/earnings' && method === 'GET') {
    const user = await requireRole('vendor');
    const shopsSnap = await getDocs(
      query(collection(firestore, 'shops'), where('owner_id', '==', user.id))
    );
    const shopIds = shopsSnap.docs.map((s) => s.id);
    if (!shopIds.length) {
      return {
        earnings: { paid_orders: 0, collected_orders: 0, refunded_orders: 0, gross_sales: 0, commission: 0, net_earnings: 0 },
      };
    }

    const bagsSnap = await getDocs(collection(firestore, 'bags'));
    const bagMap = new Map(
      bagsSnap.docs.map(mapDoc).filter((b) => shopIds.includes(b.shop_id)).map((b) => [b.id, b])
    );
    const ordersSnap = await getDocs(collection(firestore, 'orders'));

    let paid_orders = 0;
    let collected_orders = 0;
    let refunded_orders = 0;
    let gross_sales = 0;

    for (const oSnap of ordersSnap.docs) {
      const o = oSnap.data();
      const bag = bagMap.get(o.bag_id);
      if (!bag) continue;
      const amt = Number(bag.price) * Number(o.quantity);
      if (o.status === 'paid') {
        paid_orders += 1;
        gross_sales += amt;
      } else if (o.status === 'collected') {
        collected_orders += 1;
        gross_sales += amt;
      } else if (o.status === 'refunded') {
        refunded_orders += 1;
      }
    }

    gross_sales = Math.round(gross_sales * 100) / 100;
    const commission = Math.round(gross_sales * COMMISSION_RATE * 100) / 100;
    return {
      earnings: {
        paid_orders,
        collected_orders,
        refunded_orders,
        gross_sales,
        commission,
        net_earnings: Math.round((gross_sales - commission) * 100) / 100,
      },
    };
  }

  if (rawPath === '/api/admin/orders' && method === 'GET') {
    await requireRole('admin');
    const snap = await getDocs(collection(firestore, 'orders'));
    return { orders: await enrichOrders(snap.docs.map(mapDoc), null) };
  }

  // PAYMENTS (Test Mode directly in Firestore)
  if (rawPath === '/api/payments/mock-confirm' && method === 'POST') {
    const user = await requireRole('customer');
    const orderId = body.order_id;

    const result = await runTransaction(firestore, async (tx) => {
      const orderRef = doc(firestore, 'orders', orderId);
      const oSnap = await tx.get(orderRef);
      if (!oSnap.exists()) throw makeError('Order not found.', 404);
      const order = mapDoc(oSnap);
      if (order.user_id !== user.id) throw makeError('Not your order.', 403);
      if (order.status !== 'reserved') throw makeError('Order is already paid or expired.', 409);
      if (order.expires_at && order.expires_at <= new Date().toISOString()) {
        throw makeError('Reservation expired. Please reserve again.', 409);
      }

      const bSnap = await tx.get(doc(firestore, 'bags', order.bag_id));
      const bag = bSnap.exists() ? mapDoc(bSnap) : null;
      const amount = bag ? Math.round(Number(bag.price) * Number(order.quantity) * 100) / 100 : 0;
      const commission = Math.round(amount * COMMISSION_RATE * 100) / 100;

      tx.update(orderRef, { status: 'paid' });
      const paymentRef = doc(firestore, 'payments', orderId);
      const paymentData = {
        order_id: orderId,
        provider_ref: `pay_fb_test_${Date.now()}`,
        amount,
        commission,
        status: 'paid',
        created_at: new Date().toISOString(),
      };
      tx.set(paymentRef, paymentData);

      return {
        order: { ...order, status: 'paid' },
        payment: { id: orderId, ...paymentData },
      };
    });

    await addNotification(user.id, `Payment confirmed! Your 4-digit pickup code is ${result.order.pickup_code}.`);
    return result;
  }

  const adminRefund = rawPath.match(/^\/api\/admin\/payments\/([^/]+)\/refund$/);
  if (adminRefund && method === 'POST') {
    await requireRole('admin');
    return refundOrderInFirestore(adminRefund[1]);
  }

  if (rawPath === '/api/admin/payments/commission-report' && method === 'GET') {
    await requireRole('admin');
    const snap = await getDocs(collection(firestore, 'payments'));
    const payments = snap.docs
      .map(mapDoc)
      .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));

    let gross_revenue = 0;
    let total_commission = 0;
    let total_refunded = 0;
    let paid_payments = 0;
    let refunded_payments = 0;

    for (const p of payments) {
      if (p.status === 'paid') {
        gross_revenue += Number(p.amount || 0);
        total_commission += Number(p.commission || 0);
        paid_payments += 1;
      } else if (p.status === 'refunded') {
        total_refunded += Number(p.amount || 0);
        refunded_payments += 1;
      }
    }

    gross_revenue = Math.round(gross_revenue * 100) / 100;
    total_commission = Math.round(total_commission * 100) / 100;
    total_refunded = Math.round(total_refunded * 100) / 100;

    return {
      summary: {
        paid_payments,
        refunded_payments,
        gross_revenue,
        total_commission,
        vendor_payout: Math.round((gross_revenue - total_commission) * 100) / 100,
        total_refunded,
        commission_rate: COMMISSION_RATE,
      },
      payments,
    };
  }

  // NOTIFICATIONS
  if (rawPath === '/api/notifications' && method === 'GET') {
    const uid = getCurrentUid();
    const snap = await getDocs(
      query(collection(firestore, 'notifications'), where('user_id', '==', uid))
    );
    const notifications = snap.docs
      .map(mapDoc)
      .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));
    return { notifications };
  }

  if (rawPath === '/api/notifications/read-all' && method === 'PATCH') {
    const uid = getCurrentUid();
    const snap = await getDocs(
      query(collection(firestore, 'notifications'), where('user_id', '==', uid))
    );
    const batch = writeBatch(firestore);
    const nowIso = new Date().toISOString();
    let updated = 0;
    for (const d of snap.docs) {
      if (!d.data().read_at) {
        batch.update(d.ref, { read_at: nowIso });
        updated += 1;
      }
    }
    if (updated > 0) await batch.commit();
    return { updated };
  }

  const notifReadMatch = rawPath.match(/^\/api\/notifications\/([^/]+)\/read$/);
  if (notifReadMatch && method === 'PATCH') {
    const uid = getCurrentUid();
    const ref = doc(firestore, 'notifications', notifReadMatch[1]);
    const snap = await getDoc(ref);
    if (!snap.exists()) throw makeError('Notification not found.', 404);
    if (snap.data().user_id !== uid) throw makeError('Not allowed.', 403);
    await updateDoc(ref, { read_at: snap.data().read_at || new Date().toISOString() });
    return { notification: mapDoc(await getDoc(ref)) };
  }

  throw makeError(`Unsupported route: ${method} ${rawPath}`, 404);
}

async function refundOrderInFirestore(orderId) {
  const result = await runTransaction(firestore, async (tx) => {
    const orderRef = doc(firestore, 'orders', orderId);
    const oSnap = await tx.get(orderRef);
    if (!oSnap.exists()) throw makeError('Order not found.', 404);
    const order = mapDoc(oSnap);
    if (order.status !== 'paid') throw makeError('Only paid orders can be refunded.', 409);

    const bagRef = doc(firestore, 'bags', order.bag_id);
    const bSnap = await tx.get(bagRef);
    const paymentRef = doc(firestore, 'payments', orderId);
    const pSnap = await tx.get(paymentRef);

    tx.update(orderRef, { status: 'refunded' });
    if (pSnap.exists()) tx.update(paymentRef, { status: 'refunded' });
    if (bSnap.exists()) {
      tx.update(bagRef, {
        quantity_left: Number(bSnap.data().quantity_left || 0) + Number(order.quantity || 1),
      });
    }

    return { order: { ...order, status: 'refunded' } };
  });

  await addNotification(result.order.user_id, 'Your order has been refunded.');
  return result;
}
