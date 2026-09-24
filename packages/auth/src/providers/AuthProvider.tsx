import React from 'react';

import AuthService from '../services/AuthService';

import {AuthContext} from '../contexts/AuthContext';

enum ActionTypes {
  RESTORE_TOKEN = 'RESTORE_TOKEN',
  SIGN_IN = 'SIGN_IN',
  SIGN_OUT = 'SIGN_OUT',
}

type Action =
  | {
      type: ActionTypes.RESTORE_TOKEN;
      payload: boolean;
    }
  | {
      type: ActionTypes.SIGN_IN;
    }
  | {
      type: ActionTypes.SIGN_OUT;
    };

type State = {
  isLoading: boolean;
  isSignout: boolean;
};

const reducer = (prevState: State, action: Action): State => {
  switch (action.type) {
    case ActionTypes.RESTORE_TOKEN:
      return {
        ...prevState,
        isSignout: action.payload,
        isLoading: false,
      };

    case ActionTypes.SIGN_IN:
      return {
        ...prevState,
        isSignout: false,
      };

    case ActionTypes.SIGN_OUT:
      return {
        ...prevState,
        isSignout: true,
      };

    default:
      return prevState;
  }
};

const AuthProvider = ({
  children,
}: {
  children: (data: State) => React.ReactNode;
}) => {
  const [state, dispatch] = React.useReducer(reducer, {
    isLoading: true,
    isSignout: false,
  });

  const authContext = React.useMemo(
    () => ({
      signIn: async (token: string, user?: unknown) => {
        await AuthService.shared.setCredentials(token);

        if (user) {
          await AuthService.shared.setUser(user);
        }

        dispatch({
          type: ActionTypes.SIGN_IN,
        });
      },

      signOut: async () => {
        await AuthService.shared.removeCredentials();

        dispatch({
          type: ActionTypes.SIGN_OUT,
        });
      },

      signUp: async (token: string, user?: unknown) => {
        await AuthService.shared.setCredentials(token);

        if (user) {
          await AuthService.shared.setUser(user);
        }

        dispatch({
          type: ActionTypes.SIGN_IN,
        });
      },
    }),
    [],
  );

  React.useEffect(() => {
    const restoreSession = async () => {
      try {
        const userToken = await AuthService.shared.getCredentials();

        dispatch({
          type: ActionTypes.RESTORE_TOKEN,
          payload: !userToken,
        });
      } catch (error) {
        console.error('Failed to restore EzyFarm session:', error);

        dispatch({
          type: ActionTypes.RESTORE_TOKEN,
          payload: true,
        });
      }
    };

    restoreSession();
  }, []);

  return (
    <AuthContext.Provider value={authContext}>
      {children(state)}
    </AuthContext.Provider>
  );
};

export default AuthProvider;
