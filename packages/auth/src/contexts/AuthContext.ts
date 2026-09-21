import React from 'react';

type AuthContextValue = {
  signIn: (token: string, user?: unknown) => Promise<void>;
  signOut: () => Promise<void>;
  signUp: (token: string, user?: unknown) => Promise<void>;
};

const AuthContext = React.createContext<AuthContextValue>({
  signIn: async () => {},
  signOut: async () => {},
  signUp: async () => {},
});

const useAuth = () => React.useContext(AuthContext);

export {useAuth, AuthContext};
