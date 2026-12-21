declare module 'auth/AuthProvider' {
  import type React from 'react';
  type AuthState = {
    isLoading: boolean;
    isSignout: boolean;
    isSessionUnverified: boolean;
    retrySessionRestore: () => Promise<void>;
  };
  const AuthProvider: React.ComponentType<{
    children: (state: AuthState) => React.ReactNode;
  }>;
  export default AuthProvider;
}

declare module 'auth/SignInScreen' {
  import type React from 'react';
  const SignInScreen: React.ComponentType;
  export default SignInScreen;
}

declare module 'auth/AccountScreen' {
  import type React from 'react';
  const AccountScreen: React.ComponentType;
  export default AccountScreen;
}

declare module '*.svg' {
  import React from 'react';
  import {SvgProps} from 'react-native-svg';

  const content: React.FC<SvgProps>;
  export default content;
}
