import React, {
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react';

import {
    ActivityIndicator,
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

import Logo from '../assets/logo.svg';

const API_BASE_URL = 'http://10.0.2.2:5000/api/auth';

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

type ForgotPinScreenProps = {
    onBackToLogin?: () => void;
};

type Step = 'phone' | 'otp' | 'newPin' | 'success';

const ForgotPinScreen = ({
    onBackToLogin,
}: ForgotPinScreenProps) => {
    const [step, setStep] = useState<Step>('phone');

    const [phoneNumber, setPhoneNumber] = useState('');
    const [otp, setOtp] = useState('');
    const [newPin, setNewPin] = useState('');
    const [confirmPin, setConfirmPin] = useState('');

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const [resendSeconds, setResendSeconds] = useState(0);

    const phoneInputRef = useRef<TextInput>(null);
    const otpInputRef = useRef<TextInput>(null);
    const pinInputRef = useRef<TextInput>(null);
    const confirmPinInputRef = useRef<TextInput>(null);

    const cleanPhoneNumber = useMemo(
        () => phoneNumber.replace(/\D/g, ''),
        [phoneNumber],
    );

    const cleanOtp = useMemo(
        () => otp.replace(/\D/g, ''),
        [otp],
    );

    const cleanNewPin = useMemo(
        () => newPin.replace(/\D/g, ''),
        [newPin],
    );

    const cleanConfirmPin = useMemo(
        () => confirmPin.replace(/\D/g, ''),
        [confirmPin],
    );

    const phoneIsValid =
        cleanPhoneNumber.length === 9 &&
        cleanPhoneNumber.startsWith('7');

    const otpIsValid =
        cleanOtp.length === 6;

    const pinIsValid =
        cleanNewPin.length === 4;

    const confirmPinIsValid =
        cleanConfirmPin.length === 4 &&
        cleanConfirmPin === cleanNewPin;

    useEffect(() => {
        if (resendSeconds <= 0) {
            return;
        }

        const timer = setInterval(() => {
            setResendSeconds(seconds => {
                if (seconds <= 1) {
                    clearInterval(timer);
                    return 0;
                }

                return seconds - 1;
            });
        }, 1000);

        return () => clearInterval(timer);
    }, [resendSeconds]);

    const showError = (message: string) => {
        setError(message);
    };

    const handlePhoneChange = (value: string) => {
        setError('');

        setPhoneNumber(
            value
                .replace(/\D/g, '')
                .slice(0, 9),
        );
    };

    const handleOtpChange = (value: string) => {
        setError('');

        const digits = value
            .replace(/\D/g, '')
            .slice(0, 6);

        setOtp(digits);

        if (digits.length === 6) {
            Keyboard.dismiss();
        }
    };

    const handlePinChange = (value: string) => {
        setError('');

        const digits = value
            .replace(/\D/g, '')
            .slice(0, 4);

        setNewPin(digits);

        if (digits.length === 4) {
            confirmPinInputRef.current?.focus();
        }
    };

    const handleConfirmPinChange = (value: string) => {
        setError('');

        setConfirmPin(
            value
                .replace(/\D/g, '')
                .slice(0, 4),
        );
    };

    const sendForgotPinRequest = async () => {
        const response = await fetch(
            `${API_BASE_URL}/forgot-pin`,
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    phoneNumber: `+256${cleanPhoneNumber}`,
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
                'Unable to send OTP. Please try again.',
            );
        }

        if (!data?.success) {
            throw new Error(
                data?.message ||
                'Unable to send OTP. Please try again.',
            );
        }
    };

    const handleSendOtp = async () => {
        Keyboard.dismiss();
        setError('');

        if (!phoneIsValid) {
            showError(
                'Enter a valid Uganda mobile number, for example 700 123 456.',
            );
            return;
        }

        setLoading(true);

        try {
            await sendForgotPinRequest();

            setStep('otp');

            setResendSeconds(60);

            setTimeout(() => {
                otpInputRef.current?.focus();
            }, 250);
        } catch (requestError) {
            console.error(
                'Forgot PIN request error:',
                requestError,
            );

            showError(
                requestError instanceof Error
                    ? requestError.message
                    : 'Unable to send OTP. Please try again.',
            );
        } finally {
            setLoading(false);
        }
    };

    const handleVerifyOtp = async () => {
        Keyboard.dismiss();
        setError('');

        if (!otpIsValid) {
            showError(
                'Enter the 6-digit OTP sent to your phone.',
            );
            return;
        }

        setLoading(true);

        try {
            const response = await fetch(
                `${API_BASE_URL}/verify-forgot-pin-otp`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type':
                            'application/json',
                    },
                    body: JSON.stringify({
                        phoneNumber: `+256${cleanPhoneNumber}`,
                        otp: cleanOtp,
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
                    'Unable to verify OTP.',
                );
            }

            if (!data?.success) {
                throw new Error(
                    data?.message ||
                    'Unable to verify OTP.',
                );
            }

            setStep('newPin');

            setTimeout(() => {
                pinInputRef.current?.focus();
            }, 250);
        } catch (verifyError) {
            console.error(
                'Forgot PIN OTP verification error:',
                verifyError,
            );

            showError(
                verifyError instanceof Error
                    ? verifyError.message
                    : 'Unable to verify OTP.',
            );
        } finally {
            setLoading(false);
        }
    };

    const handleResendOtp = async () => {
        if (resendSeconds > 0 || loading) {
            return;
        }

        setError('');
        setLoading(true);

        try {
            await sendForgotPinRequest();

            setOtp('');
            setResendSeconds(60);

            setTimeout(() => {
                otpInputRef.current?.focus();
            }, 200);
        } catch (resendError) {
            console.error(
                'Forgot PIN resend error:',
                resendError,
            );

            showError(
                resendError instanceof Error
                    ? resendError.message
                    : 'Unable to resend OTP.',
            );
        } finally {
            setLoading(false);
        }
    };

    const handleResetPin = async () => {
        Keyboard.dismiss();
        setError('');

        if (!pinIsValid) {
            showError(
                'Your new PIN must contain exactly 4 digits.',
            );
            return;
        }

        if (!confirmPinIsValid) {
            showError(
                'The PIN confirmation does not match.',
            );
            return;
        }

        setLoading(true);

        try {
            const response = await fetch(
                `${API_BASE_URL}/reset-pin`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type':
                            'application/json',
                    },
                    body: JSON.stringify({
                        phoneNumber: `+256${cleanPhoneNumber}`,
                        newPin: cleanNewPin,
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
                    'Unable to reset your PIN.',
                );
            }

            if (!data?.success) {
                throw new Error(
                    data?.message ||
                    'Unable to reset your PIN.',
                );
            }

            setStep('success');
        } catch (resetError) {
            console.error(
                'Forgot PIN reset error:',
                resetError,
            );

            showError(
                resetError instanceof Error
                    ? resetError.message
                    : 'Unable to reset your PIN.',
            );
        } finally {
            setLoading(false);
        }
    };

    const handleBack = () => {
        setError('');

        if (step === 'phone') {
            onBackToLogin?.();
            return;
        }

        if (step === 'otp') {
            setOtp('');
            setStep('phone');
            return;
        }

        if (step === 'newPin') {
            setNewPin('');
            setConfirmPin('');
            setStep('otp');
            return;
        }

        onBackToLogin?.();
    };

    const renderError = () => {
        if (!error) {
            return null;
        }

        return (
            <View style={styles.errorContainer}>
                <View style={styles.errorIcon}>
                    <Text style={styles.errorIconText}>
                        !
                    </Text>
                </View>

                <Text style={styles.errorText}>
                    {error}
                </Text>
            </View>
        );
    };

    const renderHeader = (
        title: string,
        description: string,
    ) => (
        <View style={styles.headingSection}>
            <Text style={styles.welcomeText}>
                Account recovery
            </Text>

            <Text style={styles.heading}>
                {title}
            </Text>

            <Text style={styles.description}>
                {description}
            </Text>
        </View>
    );

    const renderPhoneStep = () => (
        <>
            {renderHeader(
                'Forgot your PIN?',
                'Enter your registered phone number and we will send you a verification code.',
            )}

            {renderError()}

            <View style={styles.fieldContainer}>
                <Text style={styles.label}>
                    Phone number
                </Text>

                <View style={styles.inputContainer}>
                    <View style={styles.countryPrefix}>
                        <Text style={styles.flag}>
                            🇺🇬
                        </Text>

                        <Text style={styles.prefixText}>
                            +256
                        </Text>
                    </View>

                    <View style={styles.prefixDivider} />

                    <TextInput
                        ref={phoneInputRef}
                        value={phoneNumber}
                        onChangeText={handlePhoneChange}
                        placeholder="700 123 456"
                        placeholderTextColor={
                            COLORS.textMuted
                        }
                        keyboardType="phone-pad"
                        inputMode="tel"
                        maxLength={9}
                        style={styles.phoneInput}
                        editable={!loading}
                        autoFocus
                        accessibilityLabel="Phone number"
                    />
                </View>

                <Text style={styles.helperText}>
                    Enter the 9 digits after +256.
                </Text>
            </View>

            <Pressable
                onPress={handleSendOtp}
                disabled={loading}
                style={({ pressed }) => [
                    styles.primaryButton,
                    pressed &&
                    !loading &&
                    styles.buttonPressed,
                    loading &&
                    styles.buttonDisabled,
                ]}>
                {loading ? (
                    <>
                        <ActivityIndicator
                            size="small"
                            color={COLORS.white}
                        />

                        <Text style={styles.buttonText}>
                            Sending OTP...
                        </Text>
                    </>
                ) : (
                    <>
                        <Text style={styles.buttonText}>
                            Send OTP
                        </Text>

                        <Text style={styles.arrow}>
                            →
                        </Text>
                    </>
                )}
            </Pressable>
        </>
    );

    const renderOtpStep = () => (
        <>
            {renderHeader(
                'Verify your number',
                `Enter the 6-digit OTP sent to +256 ${cleanPhoneNumber}.`,
            )}

            {renderError()}

            <View style={styles.fieldContainer}>
                <Text style={styles.label}>
                    Verification code
                </Text>

                <TextInput
                    ref={otpInputRef}
                    value={otp}
                    onChangeText={handleOtpChange}
                    placeholder="000000"
                    placeholderTextColor={
                        COLORS.textMuted
                    }
                    keyboardType="number-pad"
                    inputMode="numeric"
                    maxLength={6}
                    style={styles.otpInput}
                    editable={!loading}
                    autoFocus
                    textContentType="oneTimeCode"
                    autoComplete="sms-otp"
                    accessibilityLabel="Verification code"
                />

                <Text style={styles.helperText}>
                    The code is valid for 5 minutes.
                </Text>
            </View>

            <Pressable
                onPress={handleVerifyOtp}
                disabled={loading}
                style={({ pressed }) => [
                    styles.primaryButton,
                    pressed &&
                    !loading &&
                    styles.buttonPressed,
                    loading &&
                    styles.buttonDisabled,
                ]}>
                {loading ? (
                    <>
                        <ActivityIndicator
                            size="small"
                            color={COLORS.white}
                        />

                        <Text style={styles.buttonText}>
                            Verifying...
                        </Text>
                    </>
                ) : (
                    <>
                        <Text style={styles.buttonText}>
                            Verify OTP
                        </Text>

                        <Text style={styles.arrow}>
                            →
                        </Text>
                    </>
                )}
            </Pressable>

            <View style={styles.resendContainer}>
                <Text style={styles.resendText}>
                    Didn't receive the code?
                </Text>

                <Pressable
                    onPress={handleResendOtp}
                    disabled={
                        resendSeconds > 0 ||
                        loading
                    }
                    hitSlop={8}>
                    <Text
                        style={[
                            styles.resendLink,
                            resendSeconds > 0 &&
                            styles.resendDisabled,
                        ]}>
                        {resendSeconds > 0
                            ? `Resend in ${resendSeconds}s`
                            : 'Resend OTP'}
                    </Text>
                </Pressable>
            </View>
        </>
    );

    const renderNewPinStep = () => (
        <>
            {renderHeader(
                'Create a new PIN',
                'Choose a new 4-digit PIN to secure your FIELD FUSSION account.',
            )}

            {renderError()}

            <View style={styles.fieldContainer}>
                <Text style={styles.label}>
                    New PIN
                </Text>

                <TextInput
                    ref={pinInputRef}
                    value={newPin}
                    onChangeText={handlePinChange}
                    placeholder="••••"
                    placeholderTextColor={
                        COLORS.textMuted
                    }
                    keyboardType="number-pad"
                    inputMode="numeric"
                    maxLength={4}
                    secureTextEntry
                    style={styles.pinInput}
                    editable={!loading}
                    autoFocus
                    accessibilityLabel="New PIN"
                />

                <Text style={styles.helperText}>
                    Your PIN must contain exactly 4 digits.
                </Text>
            </View>

            <View style={styles.fieldContainer}>
                <Text style={styles.label}>
                    Confirm new PIN
                </Text>

                <TextInput
                    ref={confirmPinInputRef}
                    value={confirmPin}
                    onChangeText={
                        handleConfirmPinChange
                    }
                    placeholder="••••"
                    placeholderTextColor={
                        COLORS.textMuted
                    }
                    keyboardType="number-pad"
                    inputMode="numeric"
                    maxLength={4}
                    secureTextEntry
                    style={styles.pinInput}
                    editable={!loading}
                    returnKeyType="done"
                    onSubmitEditing={
                        handleResetPin
                    }
                    accessibilityLabel="Confirm new PIN"
                />
            </View>

            <Pressable
                onPress={handleResetPin}
                disabled={loading}
                style={({ pressed }) => [
                    styles.primaryButton,
                    pressed &&
                    !loading &&
                    styles.buttonPressed,
                    loading &&
                    styles.buttonDisabled,
                ]}>
                {loading ? (
                    <>
                        <ActivityIndicator
                            size="small"
                            color={COLORS.white}
                        />

                        <Text style={styles.buttonText}>
                            Resetting PIN...
                        </Text>
                    </>
                ) : (
                    <>
                        <Text style={styles.buttonText}>
                            Reset PIN
                        </Text>

                        <Text style={styles.arrow}>
                            →
                        </Text>
                    </>
                )}
            </Pressable>
        </>
    );

    const renderSuccessStep = () => (
        <View style={styles.successContainer}>
            <View style={styles.successIcon}>
                <Text style={styles.successIconText}>
                    ✓
                </Text>
            </View>

            <Text style={styles.successTitle}>
                PIN reset successfully
            </Text>

            <Text style={styles.successText}>
                Your new PIN is ready. You can now sign
                in to your FIELD FUSSION account.
            </Text>

            <Pressable
                onPress={onBackToLogin}
                style={({ pressed }) => [
                    styles.primaryButton,
                    pressed &&
                    styles.buttonPressed,
                ]}>
                <Text style={styles.buttonText}>
                    Back to Login
                </Text>

                <Text style={styles.arrow}>
                    →
                </Text>
            </Pressable>
        </View>
    );

    const title =
        step === 'phone'
            ? 'Forgot PIN'
            : step === 'otp'
                ? 'Verify OTP'
                : step === 'newPin'
                    ? 'New PIN'
                    : 'PIN Reset';

    return (
        <SafeAreaView style={styles.safeArea}>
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
                    showsVerticalScrollIndicator={
                        false
                    }>
                    <View style={styles.container}>
                        <View style={styles.brandSection}>
                            <View style={styles.logoOuter}>
                                <Logo
                                    width={48}
                                    height={48}
                                />
                            </View>

                            <Text style={styles.brandName}>
                                FIELD FUSSION
                            </Text>

                            <Text
                                style={styles.brandTagline}>
                                Smart farming, simplified.
                            </Text>
                        </View>

                        <View style={styles.card}>
                            {step !== 'success' && (
                                <Pressable
                                    onPress={handleBack}
                                    disabled={loading}
                                    style={styles.backButton}
                                    hitSlop={8}>
                                    <Text
                                        style={styles.backText}>
                                        ← Back
                                    </Text>
                                </Pressable>
                            )}

                            {step === 'phone' &&
                                renderPhoneStep()}

                            {step === 'otp' &&
                                renderOtpStep()}

                            {step === 'newPin' &&
                                renderNewPinStep()}

                            {step === 'success' &&
                                renderSuccessStep()}
                        </View>

                        {step !== 'success' && (
                            <View style={styles.footer}>
                                <View
                                    style={styles.footerLine}
                                />

                                <View
                                    style={
                                        styles.footerContent
                                    }>
                                    <Text
                                        style={
                                            styles.footerIcon
                                        }>
                                        🌾
                                    </Text>

                                    <Text
                                        style={
                                            styles.footerText
                                        }>
                                        {title} • Secure recovery
                                    </Text>
                                </View>

                                <View
                                    style={styles.footerLine}
                                />
                            </View>
                        )}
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

    brandSection: {
        alignItems: 'center',
        marginBottom: 24,
    },

    logoOuter: {
        width: 72,
        height: 72,
        borderRadius: 24,
        backgroundColor:
            COLORS.greenLight,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 12,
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

    backButton: {
        alignSelf: 'flex-start',
        marginBottom: 18,
    },

    backText: {
        color: COLORS.green,
        fontSize: 13,
        fontWeight: '800',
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

    errorContainer: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        backgroundColor:
            COLORS.errorBackground,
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

    fieldContainer: {
        marginBottom: 20,
    },

    label: {
        color: COLORS.text,
        fontSize: 14,
        fontWeight: '700',
        marginBottom: 8,
    },

    inputContainer: {
        minHeight: 58,
        flexDirection: 'row',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: COLORS.border,
        borderRadius: 15,
        backgroundColor: COLORS.surface,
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

    otpInput: {
        minHeight: 62,
        borderWidth: 1,
        borderColor: COLORS.border,
        borderRadius: 15,
        backgroundColor: COLORS.surface,
        color: COLORS.primary,
        fontSize: 25,
        fontWeight: '800',
        letterSpacing: 8,
        textAlign: 'center',
        paddingHorizontal: 16,
    },

    pinInput: {
        minHeight: 58,
        borderWidth: 1,
        borderColor: COLORS.border,
        borderRadius: 15,
        backgroundColor: COLORS.surface,
        color: COLORS.primary,
        fontSize: 23,
        fontWeight: '800',
        letterSpacing: 8,
        textAlign: 'center',
        paddingHorizontal: 16,
    },

    helperText: {
        marginTop: 6,
        color: COLORS.textMuted,
        fontSize: 12,
        lineHeight: 17,
    },

    primaryButton: {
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

    buttonPressed: {
        backgroundColor:
            COLORS.primaryDark,
        transform: [
            {
                scale: 0.99,
            },
        ],
    },

    buttonDisabled: {
        opacity: 0.65,
    },

    buttonText: {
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

    resendContainer: {
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        flexWrap: 'wrap',
        marginTop: 20,
    },

    resendText: {
        color: COLORS.textSecondary,
        fontSize: 13,
    },

    resendLink: {
        color: COLORS.green,
        fontSize: 13,
        fontWeight: '800',
        marginLeft: 5,
    },

    resendDisabled: {
        color: COLORS.textMuted,
    },

    successContainer: {
        alignItems: 'center',
    },

    successIcon: {
        width: 76,
        height: 76,
        borderRadius: 38,
        backgroundColor:
            COLORS.greenLight,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 20,
    },

    successIconText: {
        color: COLORS.green,
        fontSize: 40,
        fontWeight: '900',
    },

    successTitle: {
        color: COLORS.text,
        fontSize: 24,
        fontWeight: '800',
        textAlign: 'center',
    },

    successText: {
        color: COLORS.textSecondary,
        fontSize: 14,
        lineHeight: 21,
        textAlign: 'center',
        marginTop: 10,
        marginBottom: 24,
    },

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

export default ForgotPinScreen;
