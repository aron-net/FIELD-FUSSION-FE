import React from 'react';

import {Platform} from 'react-native';

import AuthService from '../services/AuthService';
import {getCurrentUser, UserApiError} from '../services/UserApi';

import {AuthContext} from '../contexts/AuthContext';

enum ActionTypes {
  RESTORE_TOKEN = 'RESTORE_TOKEN',
  RETRY_RESTORE = 'RETRY_RESTORE',
  SESSION_UNVERIFIED = 'SESSION_UNVERIFIED',
  SIGN_IN = 'SIGN_IN',
  SIGN_OUT = 'SIGN_OUT',
}

type Action =
  | {
      type: ActionTypes.RESTORE_TOKEN;
      payload: boolean;
    }
  | {
      type: ActionTypes.RETRY_RESTORE;
    }
  | {
      type: ActionTypes.SESSION_UNVERIFIED;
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
  isSessionUnverified: boolean;
};

export type AuthProviderRenderData = State & {
  retrySessionRestore: () => Promise<void>;
};

const reducer = (prevState: State, action: Action): State => {
  switch (action.type) {
    case ActionTypes.RESTORE_TOKEN:
      return {
        ...prevState,
        isSignout: action.payload,
        isLoading: false,
        isSessionUnverified: false,
      };

    case ActionTypes.RETRY_RESTORE:
      return {
        ...prevState,
        isLoading: true,
        isSignout: false,
        isSessionUnverified: false,
      };

    case ActionTypes.SESSION_UNVERIFIED:
      return {
        ...prevState,
        isLoading: false,
        isSignout: false,
        isSessionUnverified: true,
      };

    case ActionTypes.SIGN_IN:
      return {
        ...prevState,
        isLoading: false,
        isSignout: false,
        isSessionUnverified: false,
      };

    case ActionTypes.SIGN_OUT:
      return {
        ...prevState,
        isLoading: false,
        isSignout: true,
        isSessionUnverified: false,
      };

    default:
      return prevState;
  }
};

const AuthProvider = ({
  children,
}: {
  children: (data: AuthProviderRenderData) => React.ReactNode;
}) => {
  const [state, dispatch] = React.useReducer(reducer, {
    isLoading: true,
    isSignout: false,
    isSessionUnverified: false,
  });
  const restoreInProgress = React.useRef<Promise<void> | null>(null);

  const authContext = React.useMemo(
    () => ({
      signIn: async (token: string, user?: unknown) => {
        await AuthService.shared.setSession(token, user);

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
        await AuthService.shared.setSession(token, user);

        dispatch({
          type: ActionTypes.SIGN_IN,
        });
      },
    }),
    [],
  );

  const retrySessionRestore = React.useCallback(() => {
    if (restoreInProgress.current) {
      return restoreInProgress.current;
    }

    dispatch({type: ActionTypes.RETRY_RESTORE});
    const restorePromise = (async () => {
      try {
        const userToken = await AuthService.shared.getCredentials();

        if (!userToken) {
          dispatch({
            type: ActionTypes.RESTORE_TOKEN,
            payload: true,
          });
          return;
        }

        if (Platform.OS !== 'web') {
          dispatch({
            type: ActionTypes.RESTORE_TOKEN,
            payload: false,
          });
          return;
        }

        try {
          await getCurrentUser();
        } catch (error) {
          if (
            error instanceof UserApiError &&
            (error.status === 401 || error.status === 403)
          ) {
            try {
              await AuthService.shared.removeCredentials();
            } catch {
              dispatch({type: ActionTypes.SESSION_UNVERIFIED});
              return;
            }

            dispatch({
              type: ActionTypes.RESTORE_TOKEN,
              payload: true,
            });
            return;
          }

          dispatch({type: ActionTypes.SESSION_UNVERIFIED});
          return;
        }

        dispatch({
          type: ActionTypes.RESTORE_TOKEN,
          payload: false,
        });
      } catch (error) {
        if (Platform.OS === 'web') {
          dispatch({type: ActionTypes.SESSION_UNVERIFIED});
        } else {
          console.error('Failed to restore EzyFarm session:', error);
          dispatch({type: ActionTypes.RESTORE_TOKEN, payload: true});
        }
      }
    })();

    restoreInProgress.current = restorePromise;
    const clearRestorePromise = () => {
      if (restoreInProgress.current === restorePromise) {
        restoreInProgress.current = null;
      }
    };
    void restorePromise.then(clearRestorePromise, clearRestorePromise);

    return restorePromise;
  }, []);

  React.useEffect(() => {
    void retrySessionRestore();
  }, [retrySessionRestore]);

  return (
    <AuthContext.Provider value={authContext}>
      {children({...state, retrySessionRestore})}
    </AuthContext.Provider>
  );
};

export default AuthProvider;
