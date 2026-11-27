import { initializeApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import { getAI, getGenerativeModel, GoogleAIBackend, InferenceMode, type GenerativeModel } from 'firebase/ai';
import { ERA_SCHEMA, GOSPEL_SCHEMA, PRIEST_SCHEMA } from './schemas';

const TEXT_EN = [{ type: 'text' as const, languages: ['en'] }];

export interface Models { priestModel: GenerativeModel; gospelModel: GenerativeModel; eraModel: GenerativeModel }

export function initFirebase(): Models {
  const app = initializeApp({
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId: import.meta.env.VITE_FIREBASE_APP_ID,
  });
  // Debug provider in dev: the token printed in the console is registered in App Check.
  if (import.meta.env.DEV) (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN: boolean | string }).FIREBASE_APPCHECK_DEBUG_TOKEN = import.meta.env.VITE_APPCHECK_DEBUG_TOKEN || true;
  initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(import.meta.env.VITE_RECAPTCHA_SITE_KEY), isTokenAutoRefreshEnabled: true });

  const ai = getAI(app, { backend: new GoogleAIBackend() });
  const json = (schema: Record<string, unknown>) => ({ generationConfig: { responseMimeType: 'application/json', responseJsonSchema: schema } });
  const priestModel = getGenerativeModel(ai, {
    mode: InferenceMode.PREFER_ON_DEVICE,
    // on-device takes its schema separately from the cloud generationConfig
    onDeviceParams: { createOptions: { expectedInputs: [...TEXT_EN, { type: 'image' }], expectedOutputs: TEXT_EN }, promptOptions: { responseConstraint: PRIEST_SCHEMA } },
    inCloudParams: { model: 'gemini-3.5-flash-lite', ...json(PRIEST_SCHEMA) },
  });
  // gospels: batches of priest lines rewritten by the stronger cloud model
  const gospelModel = getGenerativeModel(ai, {
    mode: InferenceMode.ONLY_IN_CLOUD,
    inCloudParams: { model: 'gemini-3.5-flash', ...json(GOSPEL_SCHEMA) },
  });
  const eraModel = getGenerativeModel(ai, {
    mode: InferenceMode.ONLY_IN_CLOUD,
    inCloudParams: { model: 'gemini-3.5-flash-lite', ...json(ERA_SCHEMA) },
  });
  return { priestModel, gospelModel, eraModel };
}
