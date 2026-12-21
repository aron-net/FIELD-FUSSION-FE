import {translateText} from '../../sdk/src/localization';

describe('app localization', () => {
  it('uses the Luganda translation when selected', () => {
    expect(translateText('Sign in', 'lg')).toBe('Yingira');
  });

  it('keeps English as the default and preserves unknown text', () => {
    expect(translateText('Sign in', 'en')).toBe('Sign in');
    expect(translateText('A new server message', 'lg')).toBe(
      'A new server message',
    );
  });
});
