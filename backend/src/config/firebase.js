import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { env } from './env.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Lazy Firebase Admin initializer for the backend (project: savebite-2436f).
 * Requires:
 *   1. `npm --prefix backend install firebase-admin`
 *   2. Service account JSON at FIREBASE_SERVICE_ACCOUNT_PATH (never commit it to Git!)
 */
let cached = null;

export async function getFirebaseAdmin() {
  if (cached) return cached;

  const keyPath =
    process.env.FIREBASE_SERVICE_ACCOUNT_PATH ||
    path.resolve(__dirname, '../../firebase-service-account.json');

  if (!fs.existsSync(keyPath)) {
    throw new Error(
      `Firebase service account file not found at: ${keyPath}. Download it from Firebase Console -> Project Settings -> Service accounts -> Generate new private key.`
    );
  }

  const { initializeApp, cert, getApps } = await import('firebase-admin/app');
  const { getFirestore } = await import('firebase-admin/firestore');
  const { getAuth } = await import('firebase-admin/auth');
  const { getMessaging } = await import('firebase-admin/messaging');

  const serviceAccount = JSON.parse(fs.readFileSync(keyPath, 'utf8'));
  const app = getApps().length
    ? getApps()[0]
    : initializeApp({
        credential: cert(serviceAccount),
        projectId: serviceAccount.project_id || env.firebaseProjectId,
      });

  cached = {
    app,
    firestore: getFirestore(app),
    auth: getAuth(app),
    messaging: getMessaging(app),
  };
  return cached;
}
