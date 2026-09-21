import { createAuthProviderMock } from './AuthProvider';
import { AccountScreenMock } from './AccountScreen';
import { SignInScreenMock } from './SignInScreen';

export default (module: string) => {
  switch (module) {
    case './AuthProvider':
      return {
        default: createAuthProviderMock({}),
      };
    case './SignInScreen':
      return {
        default: SignInScreenMock,
      };
    case './AccountScreen':
      return {
        default: AccountScreenMock,
      };
    default:
      throw new Error(`AuthMock: unknown module: ${module}`);
  }
};
