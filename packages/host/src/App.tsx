import React, { useEffect } from 'react';

import RNBootSplash from 'react-native-bootsplash';

import { NavigationContainer } from '@react-navigation/native';

import { Provider as PaperProvider } from 'react-native-paper';

import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { PriceProvider } from 'super-app-showcase-sdk';

import AuthProvider from 'auth/src/providers/AuthProvider';

import SignInScreen from 'auth/src/screens/SignInScreen';

import RegisterScreen from 'auth/src/screens/RegisterScreen';

import ForgotPinScreen from 'auth/src/screens/ForgotPinScreen';

import MainNavigator from './navigation/MainNavigator';

import SplashScreen from './components/SplashScreen';

import ErrorBoundary from './components/ErrorBoundary';

import { theme } from './theme';

const SignInWrapper = () => {
  const [authScreen, setAuthScreen] =
    React.useState<
      'login' | 'register' | 'forgotPin'
    >('login');

  useEffect(() => {
    RNBootSplash.hide({ fade: true });
  }, []);

  if (authScreen === 'register') {
    return (
      <RegisterScreen
        onBackToSignIn={() =>
          setAuthScreen('login')
        }
      />
    );
  }

  if (authScreen === 'forgotPin') {
    return (
      <ForgotPinScreen
        onBackToLogin={() =>
          setAuthScreen('login')
        }
      />
    );
  }

  return (
    <SignInScreen
      onRegister={() =>
        setAuthScreen('register')
      }
      onForgotPin={() =>
        setAuthScreen('forgotPin')
      }
    />
  );
};

const App = () => {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <PaperProvider theme={theme}>
        <PriceProvider>
          <ErrorBoundary name="AuthProvider">
            <AuthProvider>
              {(authData: {
                isSignout: boolean;
                isLoading: boolean;
              }) => {
                if (authData.isLoading) {
                  return <SplashScreen />;
                }

                if (authData.isSignout) {
                  return <SignInWrapper />;
                }

                return (
                  <NavigationContainer
                    onReady={() => RNBootSplash.hide({ fade: true })}>
                    <MainNavigator />
                  </NavigationContainer>
                );
              }}
            </AuthProvider>
          </ErrorBoundary>
        </PriceProvider>
      </PaperProvider>
    </GestureHandlerRootView>
  );
};

export default App;
