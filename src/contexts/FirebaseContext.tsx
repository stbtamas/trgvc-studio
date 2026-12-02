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
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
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
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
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
  signInWithGoogle: () => Promise<boolean>;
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
  const profileSyncInFlightRef = useRef<Map<string, Promise<boolean>>>(new Map());

  const ensureUserProfile = useCallback(async (u: User): Promise<boolean> => {
    if (!u.email || u.isAnonymous) return false;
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
        return true;
      } catch (err) {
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
      },
      (error) => {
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
      },
      (error) => {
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

  const signInWithGoogle = useCallback(async (): Promise<boolean> => {
    setAuthBusy(true);
    setAuthError(null);
    setAuthErrorDetails(null);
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
        if (profileReadyUid !== user.uid) {
          await ensureUserProfile(user);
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
      if (!user || !user.email || user.isAnonymous) return;
      try {
        if (profileReadyUid !== user.uid) {
          await ensureUserProfile(user);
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
      signInWithGoogle,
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
      signInWithGoogle,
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
