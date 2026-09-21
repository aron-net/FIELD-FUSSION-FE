import React, {
  useMemo,
  useRef,
  useState,
} from 'react';

import {
  ActivityIndicator,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

// import Svg, { Circle } from 'react-native-svg';

import { useAuth } from '../contexts/AuthContext';

const API_AUTH_URL =
  'http://10.0.2.2:5000/api/auth/login';

type SignInScreenProps = {
  onRegister?: () => void;
  onForgotPin?: () => void;
};

const COLORS = {
  primary: '#163D31',
  primaryDark: '#0E2D24',
  green: '#2D8A51',
  greenLight: '#E8F4EA',
  amber: '#F5B335',
  background: '#F5F7F1',
  surface: '#FFFFFF',
  text: '#17352A',
  textSecondary: '#71867A',
  textMuted: '#96A49C',
  border: '#D8E3DA',
  borderFocused: '#2D8A51',
  error: '#B42318',
  errorBackground: '#FEF3F2',
  errorBorder: '#FECACA',
  white: '#FFFFFF',
};

const SignInScreen = ({
  onRegister,
  onForgotPin,
}: SignInScreenProps) => {
  const { signIn } = useAuth();

  const pinInputRef =
    useRef<TextInput>(null);

  const [phoneNumber, setPhoneNumber] =
    useState('');

  const [pin, setPin] =
    useState('');

  const [showPin, setShowPin] =
    useState(false);

  const [loading, setLoading] =
    useState(false);

  const [error, setError] =
    useState('');

  const [phoneFocused, setPhoneFocused] =
    useState(false);

  const [pinFocused, setPinFocused] =
    useState(false);

  const [phoneTouched, setPhoneTouched] =
    useState(false);

  const [pinTouched, setPinTouched] =
    useState(false);

  const cleanPhoneNumber = useMemo(
    () => phoneNumber.replace(/\D/g, ''),
    [phoneNumber],
  );

  const cleanPin = useMemo(
    () => pin.replace(/\D/g, ''),
    [pin],
  );

  const phoneIsValid =
    cleanPhoneNumber.length === 9 &&
    cleanPhoneNumber.startsWith('7');

  const pinIsValid =
    cleanPin.length === 4;

  const handlePhoneChange = (
    value: string,
  ) => {
    setError('');

    const digits = value
      .replace(/\D/g, '')
      .slice(0, 9);

    setPhoneNumber(digits);
  };

  const handlePinChange = (
    value: string,
  ) => {
    setError('');

    const digits = value
      .replace(/\D/g, '')
      .slice(0, 4);

    setPin(digits);

    if (digits.length === 4) {
      setPinTouched(true);
    }
  };

  const validate = () => {
    if (!phoneIsValid) {
      setError(
        'Enter a valid Uganda mobile number, for example 700 123 456.',
      );

      setPhoneTouched(true);

      return false;
    }

    if (!pinIsValid) {
      setError(
        'Enter your 4-digit PIN to continue.',
      );

      setPinTouched(true);

      return false;
    }

    return true;
  };

  const handleSubmit = async () => {
    Keyboard.dismiss();

    setError('');

    if (!validate()) {
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(
        API_AUTH_URL,
        {
          method: 'POST',
          headers: {
            'Content-Type':
              'application/json',
          },
          body: JSON.stringify({
            phoneNumber: `+256${cleanPhoneNumber}`,
            pin: cleanPin,
          }),
        },
      );

      let data: any = null;

      try {
        data = await response.json();
      } catch {
        data = null;
      }

      if (!response.ok) {
        throw new Error(
          data?.message ||
          'We could not sign you in. Please check your phone number and PIN.',
        );
      }

      if (
        !data?.success ||
        !data?.data?.token
      ) {
        throw new Error(
          data?.message ||
          'Login was not accepted. Please check your phone number and PIN.',
        );
      }

      await signIn(
        data.data.token,
        data.data.user,
      );
    } catch (loginError) {
      console.error(
        'FIELD FUSSION login error:',
        loginError,
      );

      if (
        loginError instanceof TypeError
      ) {
        setError(
          'Unable to connect to FIELD FUSSION. Check your internet connection and try again.',
        );
      } else {
        setError(
          loginError instanceof Error
            ? loginError.message
            : 'Something went wrong. Please try again.',
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPin = () => {
    setError(
      'PIN recovery will be available soon. Please contact your FIELD FUSSION administrator for assistance.',
    );
    onForgotPin?.();
  };

  const handleRegister = () => {
    setError('');
    onRegister?.();
  };

  const showPhoneError =
    phoneTouched && !phoneIsValid;

  const showPinError =
    pinTouched && !pinIsValid;

  return (
    <SafeAreaView
      style={styles.safeArea}>
      <StatusBar
        barStyle="dark-content"
        backgroundColor={COLORS.background}
      />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={
          Platform.OS === 'ios'
            ? 'padding'
            : undefined
        }>
        <ScrollView
          contentContainerStyle={
            styles.scrollContent
          }
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <View style={styles.container}>
            {/* BRAND */}

            <View style={styles.brandSection}>
              <View style={styles.logoOuter}>
                <Image
                  source={require('../assets/logo.png')}
                  style={styles.logoImage}
                  resizeMode="contain"
                  accessibilityLabel="FIELD FUSSION logo"
                />
              </View>

              <Text style={styles.brandTagline}>
                Smart farming, simplified.
              </Text>
            </View>

            {/* LOGIN CARD */}

            <View style={styles.card}>
              <View
                style={
                  styles.headingSection
                }>
                <Text
                  style={styles.welcomeText}>
                  Welcome back
                </Text>

                <Text
                  style={styles.heading}>
                  Sign in to FIELD FUSSION
                </Text>

                <Text
                  style={styles.description}>
                  Manage your farm, records and
                  opportunities wherever you are.
                </Text>
              </View>

              {/* ERROR */}

              {error ? (
                <View
                  style={
                    styles.errorContainer
                  }>
                  <View
                    style={styles.errorIcon}>
                    <Text
                      style={
                        styles.errorIconText
                      }>
                      !
                    </Text>
                  </View>

                  <Text
                    style={styles.errorText}>
                    {error}
                  </Text>
                </View>
              ) : null}

              {/* PHONE NUMBER */}

              <View
                style={styles.fieldContainer}>
                <Text style={styles.label}>
                  Phone number
                </Text>

                <View
                  style={[
                    styles.inputContainer,
                    phoneFocused &&
                    styles.inputFocused,
                    showPhoneError &&
                    styles.inputError,
                  ]}>
                  <View
                    style={
                      styles.countryPrefix
                    }>
                    <Text style={styles.flag}>
                      🇺🇬
                    </Text>

                    <Text
                      style={
                        styles.prefixText
                      }>
                      +256
                    </Text>
                  </View>

                  <View
                    style={
                      styles.prefixDivider
                    }
                  />

                  <TextInput
                    value={phoneNumber}
                    onChangeText={
                      handlePhoneChange
                    }
                    onFocus={() =>
                      setPhoneFocused(true)
                    }
                    onBlur={() => {
                      setPhoneFocused(false);
                      setPhoneTouched(true);
                    }}
                    placeholder="700 123 456"
                    placeholderTextColor={
                      COLORS.textMuted
                    }
                    keyboardType="phone-pad"
                    inputMode="tel"
                    autoComplete="tel"
                    textContentType="telephoneNumber"
                    maxLength={9}
                    returnKeyType="next"
                    style={
                      styles.phoneInput
                    }
                    editable={!loading}
                    accessibilityLabel="Phone number"
                  />
                </View>

                {showPhoneError ? (
                  <Text
                    style={
                      styles.fieldError
                    }>
                    Enter a valid Uganda mobile
                    number.
                  </Text>
                ) : (
                  <Text
                    style={
                      styles.helperText
                    }>
                    Enter the 9 digits after +256.
                  </Text>
                )}
              </View>

              {/* PIN */}

              <View
                style={styles.fieldContainer}>
                <View
                  style={styles.labelRow}>
                  <Text style={styles.label}>
                    PIN
                  </Text>

                  <Pressable
                    onPress={
                      handleForgotPin
                    }
                    disabled={loading}
                    hitSlop={8}>
                    <Text
                      style={
                        styles.forgotPin
                      }>
                      Forgot PIN?
                    </Text>
                  </Pressable>
                </View>

                {/* Four circular PIN slots */}

                <Pressable
                  onPress={() =>
                    pinInputRef.current?.focus()
                  }
                  disabled={loading}
                  style={styles.pinRow}>
                  {[0, 1, 2, 3].map(
                    index => {
                      const isFilled =
                        index <
                        cleanPin.length;

                      const isActive =
                        index ===
                        cleanPin.length &&
                        pinFocused;

                      return (
                        <View
                          key={index}
                          style={[
                            styles.pinCircle,
                            isActive &&
                            styles.pinCircleActive,
                            isFilled &&
                            styles.pinCircleFilled,
                            showPinError &&
                            styles.pinCircleError,
                          ]}>
                          {isFilled ? (
                            showPin ? (
                              <Text
                                style={
                                  styles.pinDigit
                                }>
                                {
                                  cleanPin[
                                  index
                                  ]
                                }
                              </Text>
                            ) : (
                              <View
                                style={
                                  styles.pinDot
                                }
                              />
                            )
                          ) : null}
                        </View>
                      );
                    },
                  )}
                </Pressable>

                {/* Invisible keyboard input */}

                <TextInput
                  ref={pinInputRef}
                  value={pin}
                  onChangeText={
                    handlePinChange
                  }
                  onFocus={() =>
                    setPinFocused(true)
                  }
                  onBlur={() =>
                    setPinFocused(false)
                  }
                  keyboardType="number-pad"
                  inputMode="numeric"
                  maxLength={4}
                  secureTextEntry={!showPin}
                  autoComplete="password"
                  textContentType="password"
                  returnKeyType="done"
                  onSubmitEditing={
                    handleSubmit
                  }
                  style={
                    styles.hiddenPinInput
                  }
                  editable={!loading}
                  accessibilityLabel="PIN"
                />

                {/* PIN controls */}

                <View
                  style={
                    styles.pinBottomRow
                  }>
                  <Pressable
                    onPress={() =>
                      setShowPin(
                        value => !value,
                      )
                    }
                    disabled={loading}
                    hitSlop={8}>
                    <Text
                      style={
                        styles.showPinText
                      }>
                      {showPin
                        ? 'Hide PIN'
                        : 'Show PIN'}
                    </Text>
                  </Pressable>

                  <Text
                    style={styles.pinHint}>
                    4 digits
                  </Text>
                </View>

                {showPinError ? (
                  <Text
                    style={
                      styles.fieldError
                    }>
                    Enter your 4-digit PIN.
                  </Text>
                ) : (
                  <Text
                    style={
                      styles.helperText
                    }>
                    Enter the PIN you use to
                    access FIELD FUSSION.
                  </Text>
                )}
              </View>

              {/* SIGN IN */}

              <Pressable
                onPress={handleSubmit}
                disabled={loading}
                style={({ pressed }) => [
                  styles.signInButton,
                  pressed &&
                  !loading &&
                  styles.signInButtonPressed,
                  loading &&
                  styles.signInButtonDisabled,
                ]}
                accessibilityRole="button"
                accessibilityLabel="Sign in"
                accessibilityState={{
                  disabled: loading,
                  busy: loading,
                }}>
                {loading ? (
                  <>
                    <ActivityIndicator
                      size="small"
                      color={COLORS.white}
                    />

                    <Text
                      style={
                        styles.signInButtonText
                      }>
                      Signing in...
                    </Text>
                  </>
                ) : (
                  <>
                    <Text
                      style={
                        styles.signInButtonText
                      }>
                      Sign in
                    </Text>

                    <Text
                      style={styles.arrow}>
                      →
                    </Text>
                  </>
                )}
              </Pressable>

              {/* SECURITY */}

              <View
                style={
                  styles.securityContainer
                }>
                <View
                  style={
                    styles.securityIcon
                  }>
                  <Text
                    style={
                      styles.lockIcon
                    }>
                    🔒
                  </Text>
                </View>

                <View
                  style={
                    styles.securityTextContainer
                  }>
                  <Text
                    style={
                      styles.securityTitle
                    }>
                    Your account is secure
                  </Text>

                  <Text
                    style={
                      styles.securityText
                    }>
                    Your authenticated session is
                    securely stored on this device.
                  </Text>
                </View>
              </View>
            </View>

            {/* REGISTER */}

            <View
              style={
                styles.registerSection
              }>
              <Text
                style={styles.registerText}>
                New to FIELD FUSSION?
              </Text>

              <Pressable
                onPress={handleRegister}
                disabled={loading}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Create an account">
                <Text
                  style={
                    styles.registerLink
                  }>
                  Create an account
                </Text>
              </Pressable>
            </View>

            {/* FOOTER */}

            <View style={styles.footer}>
              <View
                style={styles.footerLine}
              />

              <View
                style={
                  styles.footerContent
                }>
                <Text
                  style={styles.footerIcon}>
                  🌾
                </Text>

                <Text
                  style={styles.footerText}>
                  Built for farmers
                </Text>
              </View>

              <View
                style={styles.footerLine}
              />
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },

  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },

  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingVertical: 24,
  },

  container: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },

  /* BRAND */

  brandSection: {
    alignItems: 'center',
    marginBottom: 24,
  },

  logoOuter: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },

  logoImage: {
    width: 140,
    height: 140,
  },

  logoInner: {
    width: 58,
    height: 58,
    borderRadius: 19,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },

  logoLeaf: {
    fontSize: 30,
  },

  brandName: {
    color: COLORS.primary,
    fontSize: 23,
    fontWeight: '900',
    letterSpacing: 3,
  },

  brandTagline: {
    marginTop: 5,
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: '500',
  },

  /* CARD */

  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 28,
    paddingHorizontal: 22,
    paddingVertical: 26,
    shadowColor: COLORS.primary,
    shadowOffset: {
      width: 0,
      height: 10,
    },
    shadowOpacity: 0.08,
    shadowRadius: 24,
    elevation: 4,
  },

  headingSection: {
    marginBottom: 24,
  },

  welcomeText: {
    color: COLORS.green,
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginBottom: 7,
  },

  heading: {
    color: COLORS.text,
    fontSize: 27,
    lineHeight: 34,
    fontWeight: '800',
  },

  description: {
    marginTop: 8,
    color: COLORS.textSecondary,
    fontSize: 14,
    lineHeight: 21,
  },

  /* ERROR */

  errorContainer: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: COLORS.errorBackground,
    borderWidth: 1,
    borderColor: COLORS.errorBorder,
    borderRadius: 14,
    padding: 13,
    marginBottom: 20,
  },

  errorIcon: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: COLORS.error,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
    marginTop: 1,
  },

  errorIconText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '900',
  },

  errorText: {
    flex: 1,
    color: COLORS.error,
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '500',
  },

  /* FIELDS */

  fieldContainer: {
    marginBottom: 20,
  },

  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },

  label: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 8,
  },

  forgotPin: {
    color: COLORS.green,
    fontSize: 13,
    fontWeight: '700',
  },

  /* PHONE */

  inputContainer: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 15,
    backgroundColor: COLORS.surface,
  },

  inputFocused: {
    borderColor: COLORS.borderFocused,
    borderWidth: 1.5,
  },

  inputError: {
    borderColor: COLORS.error,
  },

  countryPrefix: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 14,
    paddingRight: 10,
  },

  flag: {
    fontSize: 19,
    marginRight: 6,
  },

  prefixText: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: '700',
  },

  prefixDivider: {
    width: 1,
    height: 26,
    backgroundColor: COLORS.border,
  },

  phoneInput: {
    flex: 1,
    minHeight: 56,
    paddingHorizontal: 13,
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '600',
  },

  /* PIN CIRCLES */

  pinRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 8,
  },

  pinCircle: {
    width: 58,
    height: 58,
    borderRadius: 29,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },

  pinCircleActive: {
    borderColor: COLORS.green,
    borderWidth: 2,
    backgroundColor: COLORS.greenLight,
  },

  pinCircleFilled: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.greenLight,
  },

  pinCircleError: {
    borderColor: COLORS.error,
  },

  pinDot: {
    width: 13,
    height: 13,
    borderRadius: 7,
    backgroundColor: COLORS.primary,
  },

  pinDigit: {
    color: COLORS.primary,
    fontSize: 17,
    fontWeight: '800',
  },

  hiddenPinInput: {
    position: 'absolute',
    width: 1,
    height: 1,
    opacity: 0,
  },

  pinBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 5,
  },

  showPinText: {
    color: COLORS.green,
    fontSize: 12,
    fontWeight: '700',
  },

  pinHint: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: '500',
  },

  helperText: {
    marginTop: 6,
    color: COLORS.textMuted,
    fontSize: 12,
    lineHeight: 17,
  },

  fieldError: {
    marginTop: 6,
    color: COLORS.error,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '500',
  },

  /* SIGN IN BUTTON */

  signInButton: {
    minHeight: 58,
    borderRadius: 15,
    backgroundColor: COLORS.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    shadowColor: COLORS.primary,
    shadowOffset: {
      width: 0,
      height: 6,
    },
    shadowOpacity: 0.18,
    shadowRadius: 12,
    elevation: 3,
  },

  signInButtonPressed: {
    backgroundColor: COLORS.primaryDark,
    transform: [
      {
        scale: 0.99,
      },
    ],
  },

  signInButtonDisabled: {
    opacity: 0.65,
  },

  signInButtonText: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: '800',
    marginLeft: 8,
  },

  arrow: {
    color: COLORS.amber,
    fontSize: 23,
    fontWeight: '700',
    marginLeft: 10,
  },

  /* SECURITY */

  securityContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.greenLight,
    borderRadius: 15,
    padding: 13,
    marginTop: 18,
  },

  securityIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 11,
  },

  lockIcon: {
    fontSize: 17,
  },

  securityTextContainer: {
    flex: 1,
  },

  securityTitle: {
    color: COLORS.primary,
    fontSize: 12,
    fontWeight: '800',
    marginBottom: 2,
  },

  securityText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    lineHeight: 16,
  },

  /* REGISTER */

  registerSection: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    flexWrap: 'wrap',
    marginTop: 22,
  },

  registerText: {
    color: COLORS.textSecondary,
    fontSize: 13,
  },

  registerLink: {
    color: COLORS.green,
    fontSize: 13,
    fontWeight: '800',
    marginLeft: 5,
  },

  /* FOOTER */

  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 26,
  },

  footerLine: {
    flex: 1,
    height: 1,
    backgroundColor: COLORS.border,
  },

  footerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
  },

  footerIcon: {
    fontSize: 13,
    marginRight: 5,
  },

  footerText: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },
});

export default SignInScreen;
