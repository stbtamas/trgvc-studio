import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  createUserWithEmailAndPassword,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  isTransientFirestoreNetworkError,
  OperationType,
} from '../firebase';
import type { LyricCue, TimelineMarker, VisualizerConfig } from '../types';
import {
  normalizeFirestoreDocId,
  sanitizeAiCreationPayload,
  sanitizeCloudProjectPayload,
  sanitizeUserProfilePayload,
  type AiCreationKind,
} from '../utils/aiStudioHelpers';
import {
  formatFirebaseAuthError,
  type FormattedAuthError,
} from '../utils/authErrorHelpers';
import { getTrgvcDesktopBridge } from '../utils/desktopBridge';
import type { DesktopGoogleAuthPollResult } from '../utils/desktopGoogleAuth';

export interface CloudStudioProject {
  id: string;
  uid: string;
  name: string;
  trackTitle: string;
  artistName: string;
  aspectRatio: VisualizerConfig['aspectRatio'];
  template: string;
  paletteId: string;
  config: Partial<VisualizerConfig>;
  cues: LyricCue[];
  markers: TimelineMarker[];
  createdAtMs: number;
  updatedAtMs: number;
}

export interface CloudAiCreationRecord {
  id: string;
  uid: string;
  kind: AiCreationKind;
  model: string;
  prompt: string;
  summary: string;
  aspectRatio: string;
  createdAtMs: number;
}

interface FirebaseContextValue {
  user: User | null;
  authReady: boolean;
  authBusy: boolean;
  authError: string | null;
  authErrorDetails: FormattedAuthError | null;
  cloudError: string | null;
  cloudBusy: boolean;
  cloudProjects: CloudStudioProject[];
  aiCreations: CloudAiCreationRecord[];
  desktopGoogleAuthPending: boolean;
  signInWithGoogle: () => Promise<boolean>;
  cancelDesktopGoogleSignIn: () => void;
  reopenDesktopGoogleBrowser: () => Promise<void>;
  signInWithGoogleRedirect: () => Promise<void>;
  signInWithEmail: (input: { email: string; password: string }) => Promise<boolean>;
  registerWithEmail: (input: {
    displayName: string;
    email: string;
    password: string;
  }) => Promise<{ ok: boolean; verificationSent: boolean }>;
  sendPasswordReset: (email: string) => Promise<boolean>;
  resendVerificationEmail: () => Promise<boolean>;
  refreshCurrentUser: () => Promise<boolean>;
  signOutUser: () => Promise<void>;
  saveCloudProject: (input: {
    name: string;
    config: VisualizerConfig;
    cues: LyricCue[];
    markers: TimelineMarker[];
    existingId?: string;
  }) => Promise<CloudStudioProject | null>;
  deleteCloudProject: (projectId: string) => Promise<void>;
  logAiCreation: (input: {
    kind: AiCreationKind;
    model: string;
    prompt: string;
    summary?: string;
    aspectRatio?: string;
  }) => Promise<void>;
  deleteAiCreation: (creationId: string) => Promise<void>;
  clearAuthError: () => void;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

function timestampToMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis: unknown }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  return Date.now();
}

export function FirebaseProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authErrorDetails, setAuthErrorDetails] = useState<FormattedAuthError | null>(null);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [cloudBusy, setCloudBusy] = useState(false);
  const [cloudProjects, setCloudProjects] = useState<CloudStudioProject[]>([]);
  const [aiCreations, setAiCreations] = useState<CloudAiCreationRecord[]>([]);
  const [profileReadyUid, setProfileReadyUid] = useState<string | null>(null);
  const [desktopGoogleAuthPending, setDesktopGoogleAuthPending] = useState(false);
  const desktopAuthSessionRef = useRef<{
    state: string;
    authUrl: string;
    cancelled: boolean;
  } | null>(null);
  const profileSyncInFlightRef = useRef<Map<string, Promise<boolean>>>(new Map());

  const ensureUserProfile = useCallback(async (u: User): Promise<boolean> => {
    if (!u.email || u.isAnonymous || !u.emailVerified) return false;
    const inflight = profileSyncInFlightRef.current.get(u.uid);
    if (inflight) return inflight;

    const run = (async (): Promise<boolean> => {
      const profilePath = `users/${u.uid}`;
      const userRef = doc(db, 'users', u.uid);
      const sanitized = sanitizeUserProfilePayload({
        uid: u.uid,
        displayName: u.displayName,
        email: u.email,
        photoURL: u.photoURL,
      });

      try {
        const existingSnap = await getDoc(userRef);
        if (existingSnap.exists()) {
          await setDoc(
            userRef,
            {
              ...sanitized,
              createdAt: existingSnap.data().createdAt ?? serverTimestamp(),
              updatedAt: serverTimestamp(),
            },
            { merge: false }
          );
        } else {
          await setDoc(userRef, {
            ...sanitized,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        setProfileReadyUid(u.uid);
        setCloudError(null);
        return true;
      } catch (err) {
        if (isTransientFirestoreNetworkError(err)) {
          setCloudError('Cloud sync is offline — it will reconnect automatically when back online.');
          if (typeof window !== 'undefined') {
            window.addEventListener(
              'online',
              () => {
                if (auth.currentUser?.uid === u.uid) {
                  void ensureUserProfile(auth.currentUser);
                }
              },
              { once: true }
            );
          }
          return false;
        }
        setCloudError('Signed in, but cloud profile sync is temporarily unavailable.');
        try {
          handleFirestoreError(err, OperationType.WRITE, profilePath);
        } catch {
          // Structured error logged via handleFirestoreError without breaking authentication
        }
        return false;
      } finally {
        profileSyncInFlightRef.current.delete(u.uid);
      }
    })();

    profileSyncInFlightRef.current.set(u.uid, run);
    return run;
  }, []);

  useEffect(() => {
    let active = true;
    // Complete any pending redirect sign-in seamlessly on return
    void getRedirectResult(auth)
      .then((result) => {
        if (!active || !result?.user) return;
        setAuthError(null);
        setAuthErrorDetails(null);
        void ensureUserProfile(result.user);
      })
      .catch((err) => {
        if (!active) return;
        const formatted = formatFirebaseAuthError(
          err,
          typeof window !== 'undefined' ? window.location.hostname : '',
          auth.app.options.projectId || ''
        );
        if (!formatted.isBenignCancel) {
          setAuthError(formatted.message);
          setAuthErrorDetails(formatted);
        }
      });

    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      setCloudError(null);
      if (!nextUser) {
        setProfileReadyUid(null);
        setCloudProjects([]);
        setAiCreations([]);
        return;
      }
      setAuthError(null);
      setAuthErrorDetails(null);
      void ensureUserProfile(nextUser);
    });
    return () => {
      active = false;
      unsub();
    };
  }, [ensureUserProfile]);

  // Attach real-time Firestore listeners ONLY when auth is ready and user is authenticated
  useEffect(() => {
    if (!authReady || !user) return;

    const projectsPath = `users/${user.uid}/projects`;
    const projectsQuery = query(
      collection(db, 'users', user.uid, 'projects'),
      where('uid', '==', user.uid),
      limit(50)
    );

    const unsubProjects = onSnapshot(
      projectsQuery,
      (snapshot) => {
        const next: CloudStudioProject[] = snapshot.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            uid: String(d.uid ?? user.uid),
            name: String(d.name ?? 'Untitled Project'),
            trackTitle: String(d.trackTitle ?? ''),
            artistName: String(d.artistName ?? ''),
            aspectRatio: (d.aspectRatio as VisualizerConfig['aspectRatio']) || '16:9',
            template: String(d.template ?? 'bar-spectrum'),
            paletteId: String(d.paletteId ?? 'obsidian-cyan'),
            config: (d.config && typeof d.config === 'object' ? d.config : {}) as Partial<VisualizerConfig>,
            cues: Array.isArray(d.cues) ? (d.cues as LyricCue[]) : [],
            markers: Array.isArray(d.markers) ? (d.markers as TimelineMarker[]) : [],
            createdAtMs: timestampToMs(d.createdAt),
            updatedAtMs: timestampToMs(d.updatedAt),
          };
        });
        next.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
        setCloudProjects(next);
        setCloudError(null);
      },
      (error) => {
        if (isTransientFirestoreNetworkError(error)) {
          setCloudError('Cloud projects sync paused while offline — reconnecting automatically.');
          return;
        }
        setCloudError('Cloud projects sync paused due to permissions or network.');
        try {
          handleFirestoreError(error, OperationType.LIST, projectsPath);
        } catch {
          // Logged via handleFirestoreError; keep UI resilient
        }
      }
    );

    const creationsPath = `users/${user.uid}/aiCreations`;
    const creationsQuery = query(
      collection(db, 'users', user.uid, 'aiCreations'),
      where('uid', '==', user.uid),
      limit(40)
    );

    const unsubCreations = onSnapshot(
      creationsQuery,
      (snapshot) => {
        const next: CloudAiCreationRecord[] = snapshot.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            uid: String(d.uid ?? user.uid),
            kind: (d.kind as AiCreationKind) || 'transcript',
            model: String(d.model ?? ''),
            prompt: String(d.prompt ?? ''),
            summary: String(d.summary ?? ''),
            aspectRatio: String(d.aspectRatio ?? ''),
            createdAtMs: timestampToMs(d.createdAt),
          };
        });
        next.sort((a, b) => b.createdAtMs - a.createdAtMs);
        setAiCreations(next);
        setCloudError(null);
      },
      (error) => {
        if (isTransientFirestoreNetworkError(error)) {
          return;
        }
        try {
          handleFirestoreError(error, OperationType.LIST, creationsPath);
        } catch {
          // Logged via handleFirestoreError
        }
      }
    );

    return () => {
      unsubProjects();
      unsubCreations();
    };
  }, [authReady, user]);

  const cancelDesktopGoogleSignIn = useCallback(() => {
    const activeSession = desktopAuthSessionRef.current;
    if (activeSession) {
      activeSession.cancelled = true;
      void fetch('/api/auth/desktop-google/cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ state: activeSession.state }),
      }).catch(() => {});
      desktopAuthSessionRef.current = null;
    }
    setDesktopGoogleAuthPending(false);
    setAuthBusy(false);
  }, []);

  const reopenDesktopGoogleBrowser = useCallback(async () => {
    const bridge = getTrgvcDesktopBridge();
    const activeSession = desktopAuthSessionRef.current;
    if (bridge && activeSession?.authUrl) {
      await bridge.openExternal(activeSession.authUrl).catch(() => {});
    }
  }, []);

  const signInWithGoogle = useCallback(async (): Promise<boolean> => {
    setAuthBusy(true);
    setAuthError(null);
    setAuthErrorDetails(null);

    // Native Electron Desktop: Google blocks embedded WebViews ("This browser or app may not be secure").
    // Use RFC 8252 System-Browser Loopback OAuth handoff in the user's real Chrome/Edge/Firefox browser.
    const desktopBridge = getTrgvcDesktopBridge();
    if (desktopBridge?.isNativeDesktop) {
      try {
        // Cancel any previous pending handoff cleanly
        if (desktopAuthSessionRef.current) {
          desktopAuthSessionRef.current.cancelled = true;
        }
        const startRes = await fetch('/api/auth/desktop-google/start', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
        });
        const startPayload = (await startRes.json().catch(() => ({}))) as {
          state?: string;
          authUrl?: string;
          expiresAtMs?: number;
          error?: string;
        };
        if (!startRes.ok || !startPayload.state || !startPayload.authUrl) {
          throw new Error(
            startPayload.error || 'Could not start system-browser Google sign-in.'
          );
        }

        const sessionState = {
          state: startPayload.state,
          authUrl: startPayload.authUrl,
          cancelled: false,
        };
        desktopAuthSessionRef.current = sessionState;
        setDesktopGoogleAuthPending(true);

        await desktopBridge.openExternal(startPayload.authUrl);

        const deadlineMs =
          typeof startPayload.expiresAtMs === 'number'
            ? startPayload.expiresAtMs
            : Date.now() + 5 * 60 * 1000;

        while (!sessionState.cancelled && Date.now() < deadlineMs) {
          await new Promise<void>((resolve) => setTimeout(resolve, 850));
          if (sessionState.cancelled) return false;

          const pollRes = await fetch(
            `/api/auth/desktop-google/poll?state=${encodeURIComponent(sessionState.state)}`,
            { cache: 'no-store' }
          );
          if (!pollRes.ok) {
            throw new Error('Google sign-in session expired. Please try again.');
          }
          const pollData = (await pollRes.json()) as DesktopGoogleAuthPollResult;
          if (sessionState.cancelled) return false;

          if (pollData.status === 'pending') {
            continue;
          }
          if (pollData.status === 'expired') {
            throw new Error('Google sign-in timed out. Click Continue with Google to try again.');
          }
          if (pollData.status === 'error') {
            throw new Error(pollData.error || 'Google sign-in failed in browser.');
          }
          if (pollData.status === 'completed') {
            const credential = GoogleAuthProvider.credential(
              pollData.idToken ?? null,
              pollData.accessToken ?? null
            );
            const result = await signInWithCredential(auth, credential);
            if (result.user) {
              setUser(result.user);
              void ensureUserProfile(result.user);
            }
            void desktopBridge.windowControl('focus').catch(() => {});
            return true;
          }
        }

        if (!sessionState.cancelled) {
          throw new Error('Google sign-in timed out. Please try again.');
        }
        return false;
      } catch (err) {
        const formatted = formatFirebaseAuthError(
          err,
          typeof window !== 'undefined' ? window.location.hostname : '',
          auth.app.options.projectId || ''
        );
        setAuthError(formatted.message);
        setAuthErrorDetails(formatted);
        return false;
      } finally {
        desktopAuthSessionRef.current = null;
        setDesktopGoogleAuthPending(false);
        setAuthBusy(false);
      }
    }

    // Standard Web Browser: signInWithPopup works natively
    try {
      const result = await signInWithPopup(auth, googleProvider);
      if (result.user) {
        setUser(result.user);
        // Sync Firestore profile without blocking or failing authentication
        void ensureUserProfile(result.user);
      }
      return true;
    } catch (err) {
      const formatted = formatFirebaseAuthError(
        err,
        typeof window !== 'undefined' ? window.location.hostname : '',
        auth.app.options.projectId || ''
      );
      setAuthError(formatted.message);
      setAuthErrorDetails(formatted);
      return false;
    } finally {
      setAuthBusy(false);
    }
  }, [ensureUserProfile]);

  const signInWithGoogleRedirect = useCallback(async (): Promise<void> => {
    setAuthBusy(true);
    setAuthError(null);
    setAuthErrorDetails(null);
    try {
      await signInWithRedirect(auth, googleProvider);
    } catch (err) {
      const formatted = formatFirebaseAuthError(
        err,
        typeof window !== 'undefined' ? window.location.hostname : '',
        auth.app.options.projectId || ''
      );
      setAuthError(formatted.message);
      setAuthErrorDetails(formatted);
      setAuthBusy(false);
    }
  }, []);

  const signInWithEmail = useCallback(
    async (input: { email: string; password: string }): Promise<boolean> => {
      setAuthBusy(true);
      setAuthError(null);
      setAuthErrorDetails(null);
      try {
        const result = await signInWithEmailAndPassword(
          auth,
          input.email.trim().toLowerCase(),
          input.password
        );
        if (result.user) {
          setUser(result.user);
          void ensureUserProfile(result.user);
        }
        return true;
      } catch (err) {
        const formatted = formatFirebaseAuthError(
          err,
          typeof window !== 'undefined' ? window.location.hostname : '',
          auth.app.options.projectId || ''
        );
        setAuthError(formatted.message);
        setAuthErrorDetails(formatted);
        return false;
      } finally {
        setAuthBusy(false);
      }
    },
    [ensureUserProfile]
  );

  const registerWithEmail = useCallback(
    async (input: {
      displayName: string;
      email: string;
      password: string;
    }): Promise<{ ok: boolean; verificationSent: boolean }> => {
      setAuthBusy(true);
      setAuthError(null);
      setAuthErrorDetails(null);
      try {
        const normalizedEmail = input.email.trim().toLowerCase();
        const result = await createUserWithEmailAndPassword(auth, normalizedEmail, input.password);
        let verificationSent = false;
        if (result.user) {
          const cleanName = input.displayName.trim().slice(0, 120);
          if (cleanName) {
            try {
              await updateProfile(result.user, { displayName: cleanName });
            } catch {
              // Non-fatal profile name update
            }
          }
          try {
            await sendEmailVerification(result.user);
            verificationSent = true;
          } catch {
            // Non-fatal verification email trigger
          }
          setUser(auth.currentUser ?? result.user);
          void ensureUserProfile(auth.currentUser ?? result.user);
        }
        return { ok: true, verificationSent };
      } catch (err) {
        const formatted = formatFirebaseAuthError(
          err,
          typeof window !== 'undefined' ? window.location.hostname : '',
          auth.app.options.projectId || ''
        );
        setAuthError(formatted.message);
        setAuthErrorDetails(formatted);
        return { ok: false, verificationSent: false };
      } finally {
        setAuthBusy(false);
      }
    },
    [ensureUserProfile]
  );

  const sendPasswordReset = useCallback(async (email: string): Promise<boolean> => {
    setAuthBusy(true);
    setAuthError(null);
    setAuthErrorDetails(null);
    try {
      await sendPasswordResetEmail(auth, email.trim().toLowerCase());
      return true;
    } catch (err) {
      const formatted = formatFirebaseAuthError(
        err,
        typeof window !== 'undefined' ? window.location.hostname : '',
        auth.app.options.projectId || ''
      );
      setAuthError(formatted.message);
      setAuthErrorDetails(formatted);
      return false;
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const resendVerificationEmail = useCallback(async (): Promise<boolean> => {
    const activeUser = auth.currentUser;
    if (!activeUser) return false;
    setAuthBusy(true);
    setAuthError(null);
    setAuthErrorDetails(null);
    try {
      await sendEmailVerification(activeUser);
      return true;
    } catch (err) {
      const formatted = formatFirebaseAuthError(
        err,
        typeof window !== 'undefined' ? window.location.hostname : '',
        auth.app.options.projectId || ''
      );
      setAuthError(formatted.message);
      setAuthErrorDetails(formatted);
      return false;
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const refreshCurrentUser = useCallback(async (): Promise<boolean> => {
    const activeUser = auth.currentUser;
    if (!activeUser) return false;
    setAuthBusy(true);
    try {
      await reload(activeUser);
      if (auth.currentUser?.emailVerified) {
        // Force ID token refresh so Firestore security rules immediately see email_verified == true
        await auth.currentUser.getIdToken(true);
      }
      setUser(auth.currentUser ? ({ ...auth.currentUser } as User) : null);
      if (auth.currentUser) {
        void ensureUserProfile(auth.currentUser);
      }
      return Boolean(auth.currentUser?.emailVerified);
    } catch {
      return false;
    } finally {
      setAuthBusy(false);
    }
  }, [ensureUserProfile]);

  const signOutUser = useCallback(async (): Promise<void> => {
    setAuthBusy(true);
    setAuthError(null);
    setAuthErrorDetails(null);
    try {
      await signOut(auth);
    } catch (err) {
      const formatted = formatFirebaseAuthError(
        err,
        typeof window !== 'undefined' ? window.location.hostname : '',
        auth.app.options.projectId || ''
      );
      setAuthError(formatted.message);
      setAuthErrorDetails(formatted);
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const saveCloudProject = useCallback(
    async (input: {
      name: string;
      config: VisualizerConfig;
      cues: LyricCue[];
      markers: TimelineMarker[];
      existingId?: string;
    }): Promise<CloudStudioProject | null> => {
      if (!user) return null;
      setCloudBusy(true);
      setCloudError(null);

      try {
        if (!user.emailVerified) {
          setCloudError(
            'Please verify your email address (check your inbox, then click "I\'ve Verified" in Account) before syncing projects to the cloud.'
          );
          return null;
        }

        if (profileReadyUid !== user.uid) {
          const profileSynced = await ensureUserProfile(user);
          if (!profileSynced) {
            throw new Error(
              'Could not sync your account profile to Cloud Firestore yet. Please try saving again.'
            );
          }
        }

        const sanitized = sanitizeCloudProjectPayload({
          uid: user.uid,
          name: input.name,
          config: input.config,
          cues: input.cues,
          markers: input.markers,
        });

        const existingMatch = input.existingId
          ? cloudProjects.find((p) => p.id === input.existingId)
          : cloudProjects.find((p) => p.name.toLowerCase() === sanitized.name.toLowerCase());

        const docId = existingMatch
          ? existingMatch.id
          : normalizeFirestoreDocId(`${sanitized.name}-${Date.now().toString(36)}`, 'proj');
        const projectPath = `users/${user.uid}/projects/${docId}`;
        const projectRef = doc(db, 'users', user.uid, 'projects', docId);

        try {
          if (existingMatch) {
            const existingSnap = await getDoc(projectRef);
            if (existingSnap.exists()) {
              await setDoc(projectRef, {
                ...sanitized,
                createdAt: existingSnap.data().createdAt,
                updatedAt: serverTimestamp(),
              });
            } else {
              await setDoc(projectRef, {
                ...sanitized,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
          } else {
            await setDoc(projectRef, {
              ...sanitized,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          handleFirestoreError(
            err,
            existingMatch ? OperationType.UPDATE : OperationType.CREATE,
            projectPath
          );
        }

        const now = Date.now();
        return {
          id: docId,
          ...sanitized,
          config: sanitized.config as Partial<VisualizerConfig>,
          createdAtMs: existingMatch?.createdAtMs ?? now,
          updatedAtMs: now,
        };
      } catch (err) {
        setCloudError(err instanceof Error ? err.message : 'Failed to save project to cloud.');
        return null;
      } finally {
        setCloudBusy(false);
      }
    },
    [user, profileReadyUid, ensureUserProfile, cloudProjects]
  );

  const deleteCloudProject = useCallback(
    async (projectId: string): Promise<void> => {
      if (!user) return;
      const projectPath = `users/${user.uid}/projects/${projectId}`;
      setCloudBusy(true);
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'projects', projectId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, projectPath);
      } finally {
        setCloudBusy(false);
      }
    },
    [user]
  );

  const logAiCreation = useCallback(
    async (input: {
      kind: AiCreationKind;
      model: string;
      prompt: string;
      summary?: string;
      aspectRatio?: string;
    }): Promise<void> => {
      if (!user || !user.email || user.isAnonymous || !user.emailVerified) return;
      try {
        if (profileReadyUid !== user.uid) {
          const synced = await ensureUserProfile(user);
          if (!synced) return;
        }
        const sanitized = sanitizeAiCreationPayload({
          uid: user.uid,
          kind: input.kind,
          model: input.model,
          prompt: input.prompt,
          summary: input.summary,
          aspectRatio: input.aspectRatio,
        });
        const creationId = normalizeFirestoreDocId(`${sanitized.kind}-${Date.now().toString(36)}`, 'ai');
        const creationPath = `users/${user.uid}/aiCreations/${creationId}`;
        try {
          await setDoc(doc(db, 'users', user.uid, 'aiCreations', creationId), {
            ...sanitized,
            createdAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, creationPath);
        }
      } catch (err) {
        console.error('Failed to log AI creation metadata:', err);
      }
    },
    [user, profileReadyUid, ensureUserProfile]
  );

  const deleteAiCreation = useCallback(
    async (creationId: string): Promise<void> => {
      if (!user) return;
      const creationPath = `users/${user.uid}/aiCreations/${creationId}`;
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'aiCreations', creationId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, creationPath);
      }
    },
    [user]
  );

  const clearAuthError = useCallback(() => {
    setAuthError(null);
    setAuthErrorDetails(null);
  }, []);

  const value = useMemo<FirebaseContextValue>(
    () => ({
      user,
      authReady,
      authBusy,
      authError,
      authErrorDetails,
      cloudError,
      cloudBusy,
      cloudProjects,
      aiCreations,
      desktopGoogleAuthPending,
      signInWithGoogle,
      cancelDesktopGoogleSignIn,
      reopenDesktopGoogleBrowser,
      signInWithGoogleRedirect,
      signInWithEmail,
      registerWithEmail,
      sendPasswordReset,
      resendVerificationEmail,
      refreshCurrentUser,
      signOutUser,
      saveCloudProject,
      deleteCloudProject,
      logAiCreation,
      deleteAiCreation,
      clearAuthError,
    }),
    [
      user,
      authReady,
      authBusy,
      authError,
      authErrorDetails,
      cloudError,
      cloudBusy,
      cloudProjects,
      aiCreations,
      desktopGoogleAuthPending,
      signInWithGoogle,
      cancelDesktopGoogleSignIn,
      reopenDesktopGoogleBrowser,
      signInWithGoogleRedirect,
      signInWithEmail,
      registerWithEmail,
      sendPasswordReset,
      resendVerificationEmail,
      refreshCurrentUser,
      signOutUser,
      saveCloudProject,
      deleteCloudProject,
      logAiCreation,
      deleteAiCreation,
      clearAuthError,
    ]
  );

  return <FirebaseContext.Provider value={value}>{children}</FirebaseContext.Provider>;
}

export function useFirebase(): FirebaseContextValue {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebase must be used inside a FirebaseProvider.');
  }
  return ctx;
}
