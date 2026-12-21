import {
  getInstallUiMode,
  isIosSafari,
  isMobileInstallDevice,
} from './PwaExperience.web';

describe('PWA install experience', () => {
  it('does not show an in-app install control on desktop', () => {
    expect(
      getInstallUiMode({
        installed: false,
        mobile: false,
        iosSafari: false,
        hasPrompt: true,
        showGuidance: true,
      }),
    ).toBeNull();
  });

  it('shows the native install action on mobile only when a prompt is available', () => {
    expect(
      getInstallUiMode({
        installed: false,
        mobile: true,
        iosSafari: false,
        hasPrompt: true,
        showGuidance: false,
      }),
    ).toBe('prompt');
    expect(
      getInstallUiMode({
        installed: false,
        mobile: true,
        iosSafari: false,
        hasPrompt: false,
        showGuidance: true,
      }),
    ).toBeNull();
  });

  it('shows Add to Home Screen guidance for iPhone Safari when no prompt is available', () => {
    expect(
      getInstallUiMode({
        installed: false,
        mobile: true,
        iosSafari: true,
        hasPrompt: false,
        showGuidance: true,
      }),
    ).toBe('ios-guidance');
  });

  it('hides install actions after the app is installed', () => {
    expect(
      getInstallUiMode({
        installed: true,
        mobile: true,
        iosSafari: true,
        hasPrompt: true,
        showGuidance: true,
      }),
    ).toBeNull();
  });

  it('recognizes Android and iPhone Safari without treating desktop as mobile', () => {
    expect(
      isMobileInstallDevice({
        userAgent:
          'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/130.0.0.0 Mobile Safari/537.36',
      }),
    ).toBe(true);
    expect(
      isMobileInstallDevice({
        userAgent:
          'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1',
      }),
    ).toBe(true);
    expect(
      isMobileInstallDevice({
        userAgent:
          'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36',
      }),
    ).toBe(false);
  });

  it('recognizes iPhone Safari and iPadOS Safari, but not Chrome on iOS', () => {
    expect(
      isIosSafari({
        userAgent:
          'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1',
      }),
    ).toBe(true);
    expect(
      isIosSafari({
        userAgent:
          'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1',
      }),
    ).toBe(true);
    expect(
      isIosSafari({
        userAgent:
          'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 CriOS/130.0.0.0 Mobile/15E148 Safari/604.1',
      }),
    ).toBe(false);
  });
});
