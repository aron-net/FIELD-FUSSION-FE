import React, {useEffect} from 'react';

import {Pressable, StyleSheet, Text, View} from 'react-native';

import RNBootSplash from 'react-native-bootsplash';

import {NavigationContainer} from '@react-navigation/native';

import {Provider as PaperProvider} from 'react-native-paper';

import {GestureHandlerRootView} from 'react-native-gesture-handler';

import AuthProvider, {
  type AuthProviderRenderData,
} from 'auth/src/providers/AuthProvider';

import SignInScreen from 'auth/src/screens/SignInScreen';

import RegisterScreen from 'auth/src/screens/RegisterScreen';

import ForgotPinScreen from 'auth/src/screens/ForgotPinScreen';

import MainNavigator from './navigation/MainNavigator';

import SplashScreen from './components/SplashScreen';

import ErrorBoundary from './components/ErrorBoundary';

import {theme} from './theme';
import LanguageProvider from './providers/LanguageProvider';

const SignInWrapper = () => {
  const [authScreen, setAuthScreen] = React.useState<
    'login' | 'register' | 'forgotPin'
  >('login');

  useEffect(() => {
    RNBootSplash.hide({fade: true});
  }, []);

  if (authScreen === 'register') {
    return <RegisterScreen onBackToSignIn={() => setAuthScreen('login')} />;
  }

  if (authScreen === 'forgotPin') {
    return <ForgotPinScreen onBackToLogin={() => setAuthScreen('login')} />;
  }

  return (
    <SignInScreen
      onRegister={() => setAuthScreen('register')}
      onForgotPin={() => setAuthScreen('forgotPin')}
    />
  );
};

const SessionVerificationFallback = ({
  onRetry,
}: {
  onRetry: () => Promise<void>;
}) => (
  <View style={styles.sessionVerification}>
    <Text style={styles.sessionVerificationTitle}>
      We couldn’t verify your saved session.
    </Text>
    <Text style={styles.sessionVerificationDescription}>
      Your session has been kept. Check your connection and try again.
    </Text>
    <Pressable
      accessibilityRole="button"
      onPress={onRetry}
      style={styles.sessionVerificationButton}>
      <Text style={styles.sessionVerificationButtonText}>Try again</Text>
    </Pressable>
  </View>
);

const App = () => {
  return (
    <GestureHandlerRootView style={styles.root}>
      <LanguageProvider>
        <PaperProvider theme={theme}>
          <ErrorBoundary name="AuthProvider">
            <AuthProvider>
              {(authData: AuthProviderRenderData) => {
                if (authData.isLoading) {
                  return <SplashScreen />;
                }

                if (authData.isSessionUnverified) {
                  return (
                    <SessionVerificationFallback
                      onRetry={authData.retrySessionRestore}
                    />
                  );
                }

                if (authData.isSignout) {
                  return <SignInWrapper />;
                }

                return (
                  <NavigationContainer
                    onReady={() => RNBootSplash.hide({fade: true})}>
                    <MainNavigator />
                  </NavigationContainer>
                );
              }}
            </AuthProvider>
          </ErrorBoundary>
        </PaperProvider>
      </LanguageProvider>
    </GestureHandlerRootView>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  sessionVerification: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
    padding: 24,
  },
  sessionVerificationTitle: {
    fontSize: 20,
    fontWeight: '700',
    textAlign: 'center',
  },
  sessionVerificationDescription: {
    marginTop: 12,
    maxWidth: 420,
    textAlign: 'center',
  },
  sessionVerificationButton: {
    marginTop: 20,
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  sessionVerificationButtonText: {
    fontSize: 16,
    fontWeight: '700',
  },
});

export default App;
