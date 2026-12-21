import React, {useEffect, useRef, useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import {colors} from '../../src/theme';

type InstallChoice = {
  outcome: 'accepted' | 'dismissed';
  platform: string;
};

type BrowserEvent = {
  preventDefault: () => void;
};

type DeferredInstallPrompt = BrowserEvent & {
  prompt: () => Promise<void>;
  userChoice: Promise<InstallChoice>;
};

type ServiceWorkerLike = {
  state?: string;
  postMessage: (message: {type: string}) => void;
  addEventListener: (eventName: string, listener: () => void) => void;
};

type ServiceWorkerRegistrationLike = {
  waiting: ServiceWorkerLike | null;
  installing: ServiceWorkerLike | null;
  addEventListener: (eventName: string, listener: () => void) => void;
  update: () => Promise<void>;
};

type ServiceWorkerContainerLike = {
  controller: ServiceWorkerLike | null;
  addEventListener: (eventName: string, listener: () => void) => void;
  removeEventListener: (eventName: string, listener: () => void) => void;
  register: (
    url: string,
    options: {scope: string; updateViaCache: 'none'},
  ) => Promise<ServiceWorkerRegistrationLike>;
};

type PwaWindow = {
  addEventListener: (
    eventName: string,
    listener: (event?: BrowserEvent) => void,
  ) => void;
  removeEventListener: (
    eventName: string,
    listener: (event?: BrowserEvent) => void,
  ) => void;
  setTimeout: (callback: () => void, delay: number) => number;
  clearTimeout: (timerId: number) => void;
  matchMedia: (query: string) => {matches: boolean};
  isSecureContext: boolean;
  location: {href: string; reload: () => void};
  sessionStorage: {
    getItem: (key: string) => string | null;
    setItem: (key: string, value: string) => void;
  };
};

type PwaNavigator = {
  onLine?: boolean;
  standalone?: boolean;
  serviceWorker?: ServiceWorkerContainerLike;
  userAgent?: string;
  userAgentData?: {mobile?: boolean};
  platform?: string;
  maxTouchPoints?: number;
};

type PwaDocument = {
  querySelector: (selector: string) => {href: string} | null;
};

type PwaGlobal = typeof globalThis & {
  window?: PwaWindow;
  navigator?: PwaNavigator;
  document?: PwaDocument;
};

const getPwaGlobal = () => globalThis as PwaGlobal;
const INSTALL_GUIDANCE_SESSION_KEY = 'field-fussion-install-guidance-shown';

type InstallUiModeOptions = {
  installed: boolean;
  mobile: boolean;
  iosSafari: boolean;
  hasPrompt: boolean;
  showGuidance: boolean;
};

export const isMobileInstallDevice = (
  browser: PwaNavigator | undefined = getPwaGlobal().navigator,
) => {
  const userAgent = browser?.userAgent ?? '';

  return (
    browser?.userAgentData?.mobile === true ||
    /Android|iPhone|iPad|iPod|Mobile/i.test(userAgent) ||
    (browser?.platform === 'MacIntel' && (browser.maxTouchPoints ?? 0) > 1)
  );
};

export const isIosSafari = (
  browser: PwaNavigator | undefined = getPwaGlobal().navigator,
) => {
  const userAgent = browser?.userAgent ?? '';
  const isAppleMobileDevice =
    /iPhone|iPad|iPod/i.test(userAgent) ||
    (browser?.platform === 'MacIntel' && (browser.maxTouchPoints ?? 0) > 1);

  return (
    isAppleMobileDevice &&
    /Safari/i.test(userAgent) &&
    !/(CriOS|FxiOS|EdgiOS|OPiOS)/i.test(userAgent)
  );
};

export const getInstallUiMode = ({
  installed,
  mobile,
  iosSafari,
  hasPrompt,
  showGuidance,
}: InstallUiModeOptions): 'prompt' | 'ios-guidance' | null => {
  if (installed) {
    return null;
  }
  if (mobile && hasPrompt) {
    return 'prompt';
  }
  if (iosSafari && !hasPrompt && showGuidance) {
    return 'ios-guidance';
  }
  return null;
};

const installPromptSubscribers = new Set<
  (prompt: DeferredInstallPrompt | null) => void
>();
let deferredInstallPrompt: DeferredInstallPrompt | null = null;

const publishInstallPrompt = (prompt: DeferredInstallPrompt | null) => {
  deferredInstallPrompt = prompt;
  for (const subscriber of installPromptSubscribers) {
    subscriber(prompt);
  }
};

const captureInstallPrompt = (event?: BrowserEvent) => {
  if (
    !event ||
    !isMobileInstallDevice() ||
    !('prompt' in event) ||
    !('userChoice' in event)
  ) {
    return;
  }
  event.preventDefault();
  publishInstallPrompt(event as DeferredInstallPrompt);
};

getPwaGlobal().window?.addEventListener?.(
  'beforeinstallprompt',
  captureInstallPrompt,
);

const isInstalled = () => {
  const {window, navigator} = getPwaGlobal();
  return (
    window?.matchMedia('(display-mode: standalone)').matches === true ||
    navigator?.standalone === true
  );
};

const PwaExperience = () => {
  const [isOnline, setIsOnline] = useState(
    () => getPwaGlobal().navigator?.onLine !== false,
  );
  const [installPrompt, setInstallPrompt] =
    useState<DeferredInstallPrompt | null>(() => deferredInstallPrompt);
  const [installed, setInstalled] = useState(isInstalled);
  const [showInstallHelp, setShowInstallHelp] = useState(false);
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorkerLike | null>(
    null,
  );
  const [installing, setInstalling] = useState(false);
  const reloadAfterUpdate = useRef(false);

  useEffect(() => {
    const {window, navigator, document} = getPwaGlobal();
    if (!window || !navigator || !document) {
      return undefined;
    }

    const handleInstallPrompt = (prompt: DeferredInstallPrompt | null) => {
      setInstallPrompt(prompt);
      if (prompt) {
        setShowInstallHelp(false);
      }
    };
    const handleInstalled = () => {
      setInstalled(true);
      publishInstallPrompt(null);
      setShowInstallHelp(false);
    };
    const handleNetworkChange = () => {
      setIsOnline(navigator.onLine !== false);
    };
    const handleControllerChange = () => {
      if (reloadAfterUpdate.current) {
        window.location.reload();
      }
    };

    installPromptSubscribers.add(handleInstallPrompt);
    handleInstallPrompt(deferredInstallPrompt);
    window.addEventListener('appinstalled', handleInstalled);
    window.addEventListener('online', handleNetworkChange);
    window.addEventListener('offline', handleNetworkChange);

    const showInstallGuidanceOnce = () => {
      if (isInstalled() || !isIosSafari()) {
        return;
      }
      try {
        if (
          window.sessionStorage.getItem(INSTALL_GUIDANCE_SESSION_KEY) ===
          'shown'
        ) {
          return;
        }
        window.sessionStorage.setItem(INSTALL_GUIDANCE_SESSION_KEY, 'shown');
      } catch {
        // Continue with the in-memory guidance if session storage is unavailable.
      }
      setShowInstallHelp(true);
    };
    const installHelpTimer = window.setTimeout(() => {
      if (!deferredInstallPrompt) {
        showInstallGuidanceOnce();
      }
    }, 2500);

    if (
      window.isSecureContext &&
      navigator.serviceWorker &&
      document.querySelector('link[rel="manifest"]')
    ) {
      const manifestLink = document.querySelector('link[rel="manifest"]');
      const appRoot = new URL('.', manifestLink?.href || window.location.href);
      const serviceWorkerUrl = new URL('service-worker.js', appRoot);
      const serviceWorkerContainer = navigator.serviceWorker;

      serviceWorkerContainer.addEventListener(
        'controllerchange',
        handleControllerChange,
      );

      serviceWorkerContainer
        .register(serviceWorkerUrl.href, {
          scope: appRoot.pathname,
          updateViaCache: 'none',
        })
        .then(registration => {
          const showWaitingWorker = () => {
            if (registration.waiting && serviceWorkerContainer.controller) {
              setWaitingWorker(registration.waiting);
            }
          };

          showWaitingWorker();
          registration.addEventListener('updatefound', () => {
            const installingWorker = registration.installing;
            installingWorker?.addEventListener('statechange', () => {
              if (installingWorker.state === 'installed') {
                showWaitingWorker();
              }
            });
          });
          registration.update().catch(error => {
            console.error(
              'FIELD FUSSION could not check for PWA updates.',
              error,
            );
          });
        })
        .catch(error => {
          console.error(
            'FIELD FUSSION service-worker registration failed.',
            error,
          );
        });
    } else {
      showInstallGuidanceOnce();
    }

    return () => {
      window.clearTimeout(installHelpTimer);
      installPromptSubscribers.delete(handleInstallPrompt);
      window.removeEventListener('appinstalled', handleInstalled);
      window.removeEventListener('online', handleNetworkChange);
      window.removeEventListener('offline', handleNetworkChange);
      if (navigator.serviceWorker) {
        navigator.serviceWorker.removeEventListener(
          'controllerchange',
          handleControllerChange,
        );
      }
    };
  }, []);

  const handleInstall = async () => {
    if (!installPrompt || installing) {
      return;
    }

    setInstalling(true);
    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      publishInstallPrompt(null);
      setShowInstallHelp(choice.outcome !== 'accepted');
    } catch (error) {
      console.error('FIELD FUSSION installation prompt failed.', error);
      publishInstallPrompt(null);
      setShowInstallHelp(true);
    } finally {
      setInstalling(false);
    }
  };

  const handleUpdate = () => {
    if (!waitingWorker) {
      return;
    }

    reloadAfterUpdate.current = true;
    waitingWorker.postMessage({type: 'ACTIVATE_PWA_UPDATE'});
  };

  const showOfflineNotice = !isOnline;
  const installUiMode = getInstallUiMode({
    installed,
    mobile: isMobileInstallDevice(),
    iosSafari: isIosSafari(),
    hasPrompt: installPrompt !== null,
    showGuidance: showInstallHelp,
  });
  const showInstallButton = installUiMode === 'prompt';
  const showInstallGuidance = installUiMode === 'ios-guidance';

  if (
    !showOfflineNotice &&
    !showInstallButton &&
    !showInstallGuidance &&
    !waitingWorker
  ) {
    return null;
  }

  return (
    <View accessibilityLiveRegion="polite" style={styles.container}>
      {showOfflineNotice ? (
        <Text style={styles.message}>
          Offline: the app shell and saved browser farm activities may be
          available. Weather, marketplace, AI, and live server operations need a
          connection.
        </Text>
      ) : null}
      {showInstallButton ? (
        <View style={styles.row}>
          <Text style={styles.message}>
            Install FIELD FUSSION for quick access on this device.
          </Text>
          <Pressable
            accessibilityRole="button"
            disabled={installing}
            onPress={handleInstall}
            style={styles.button}>
            <Text style={styles.buttonText}>
              {installing ? 'Opening…' : 'Install'}
            </Text>
          </Pressable>
        </View>
      ) : null}
      {showInstallGuidance ? (
        <View style={styles.row}>
          <Text style={styles.message}>
            To add FIELD FUSSION, tap Share in Safari, then choose “Add to Home
            Screen”.
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => setShowInstallHelp(false)}
            style={styles.dismissButton}>
            <Text style={styles.dismissText}>Dismiss</Text>
          </Pressable>
        </View>
      ) : null}
      {waitingWorker ? (
        <View style={styles.row}>
          <Text style={styles.message}>
            A FIELD FUSSION update is ready. Your saved farm activities will be
            kept.
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={handleUpdate}
            style={styles.button}>
            <Text style={styles.buttonText}>Refresh to update</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.primarySoft,
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'space-between',
  },
  message: {
    color: colors.text,
    flexShrink: 1,
    fontSize: 12,
  },
  button: {
    backgroundColor: colors.primary,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  buttonText: {
    color: colors.onPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  dismissButton: {
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  dismissText: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '700',
  },
});

export default PwaExperience;
