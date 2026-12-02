import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, FieldPath, getFirestore } from 'firebase-admin/firestore';
import { starterBranch } from './starter-branch.js';

const sessionDuration = 8 * 60 * 60 * 1000;

export async function openFirebaseBackend() {
  const { FIREBASE_PROJECT_ID: projectId, FIREBASE_API_KEY: apiKey, FIREBASE_ADMIN_UIDS: adminUids } = process.env;
  const admins = new Set((adminUids || '').split(',').map(uid => uid.trim()).filter(Boolean));
  if (!projectId || !apiKey || !admins.size) {
    throw new Error('Firebase mode needs FIREBASE_PROJECT_ID, FIREBASE_API_KEY and FIREBASE_ADMIN_UIDS.');
  }
  const app = initializeApp({ projectId, credential: applicationDefault() });
  const db = getFirestore(app);
  const auth = getAuth(app);
  const branches = db.collection('branches');
  const visits = db.collection('visits');

  const branchData = (config, pending = 0) => ({
    config, pending, createdAt: FieldValue.serverTimestamp()
  });
  await db.runTransaction(async transaction => {
    const ref = branches.doc(starterBranch.id);
    if (!(await transaction.get(ref)).exists) transaction.create(ref, branchData(starterBranch));
  });

  return {
    store: {
      async read(id) {
        return (await branches.doc(id).get()).data()?.config;
      },
      async save(branch) {
        const ref = branches.doc(branch.id);
        await db.runTransaction(async transaction => {
          if ((await transaction.get(ref)).exists) transaction.update(ref, { config:branch });
          else transaction.create(ref, branchData(branch));
        });
      },
      async listBranches() {
        const snapshot = await branches.orderBy('createdAt').get();
        return snapshot.docs.map(document => {
          const { config, pending } = document.data();
          return { ...config, canCheckout: config.checkout || pending > 0 };
        });
      },
      async createVisit(code, visit) {
        const batch = db.batch();
        batch.create(visits.doc(code), visit);
        if (visit.checkout) batch.update(branches.doc(visit.branch_id), { pending:FieldValue.increment(1) });
        await batch.commit();
      },
      async checkout(code, branch, departed) {
        return db.runTransaction(async transaction => {
          const ref = visits.doc(code);
          const visit = (await transaction.get(ref)).data();
          if (!visit?.checkout || visit.branch_id !== branch) return false;
          if (!visit.departed) {
            transaction.update(ref, { departed });
            transaction.update(branches.doc(branch), { pending:FieldValue.increment(-1) });
          }
          return true;
        });
      },
      async listVisits(offset) {
        const snapshot = await visits.orderBy('arrived', 'desc').orderBy(FieldPath.documentId(), 'desc')
          .offset(offset).limit(51).select('branch_name', 'form_name', 'answers', 'arrived', 'departed', 'checkout').get();
        return snapshot.docs.map(document => document.data());
      }
    },
    async signIn(email, password) {
      if (typeof email !== 'string' || !email.trim() || typeof password !== 'string' || !password) return null;
      const emulator = process.env.FIREBASE_AUTH_EMULATOR_HOST;
      const endpoint = emulator ? 'http://' + emulator + '/identitytoolkit.googleapis.com'
        : 'https://identitytoolkit.googleapis.com';
      const response = await fetch(endpoint + '/v1/accounts:signInWithPassword?key=' + encodeURIComponent(apiKey), {
        method:'POST',
        headers:{ 'Content-Type':'application/json' },
        body:JSON.stringify({ email:email.trim(), password, returnSecureToken:true }),
        signal:AbortSignal.timeout(10000)
      });
      const result = await response.json();
      if (!response.ok) {
        const knownError = ['INVALID_LOGIN_CREDENTIALS','INVALID_PASSWORD','EMAIL_NOT_FOUND',
          'INVALID_EMAIL','USER_DISABLED','TOO_MANY_ATTEMPTS_TRY_LATER'];
        if (knownError.includes(result.error?.message)) return null;
        throw new Error('Firebase Authentication rejected the sign-in request.');
      }
      if (!admins.has(result.localId)) return null;
      return auth.createSessionCookie(result.idToken, { expiresIn:sessionDuration });
    },
    async authorize(session) {
      if (!session) return false;
      try {
        const account = await auth.verifySessionCookie(session, true);
        return admins.has(account.uid);
      } catch (error) {
        if (['auth/argument-error','auth/invalid-session-cookie','auth/session-cookie-expired',
          'auth/session-cookie-revoked','auth/user-disabled','auth/user-not-found'].includes(error.code)) return false;
        throw error;
      }
    }
  };
}
