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

import { useAuth } from '../contexts/AuthContext';

const API_REGISTER_URL =
    'http://10.0.2.2:5000/api/auth/register';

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

type RegisterScreenProps = {
    onBackToSignIn?: () => void;
};

const RegisterScreen = ({
    onBackToSignIn,
}: RegisterScreenProps) => {
    const { signUp } = useAuth();

    const pinInputRef =
        useRef<TextInput>(null);

    const confirmPinInputRef =
        useRef<TextInput>(null);

    const [firstName, setFirstName] =
        useState('');

    const [lastName, setLastName] =
        useState('');

    const [phoneNumber, setPhoneNumber] =
        useState('');

    const [email, setEmail] =
        useState('');

    const [pin, setPin] =
        useState('');

    const [confirmPin, setConfirmPin] =
        useState('');

    const [showPin, setShowPin] =
        useState(false);

    const [showConfirmPin, setShowConfirmPin] =
        useState(false);

    const [loading, setLoading] =
        useState(false);

    const [error, setError] =
        useState('');

    const [firstNameFocused, setFirstNameFocused] =
        useState(false);

    const [lastNameFocused, setLastNameFocused] =
        useState(false);

    const [phoneFocused, setPhoneFocused] =
        useState(false);

    const [emailFocused, setEmailFocused] =
        useState(false);

    const [pinFocused, setPinFocused] =
        useState(false);

    const [confirmPinFocused, setConfirmPinFocused] =
        useState(false);

    const cleanPhoneNumber = useMemo(
        () =>
            phoneNumber.replace(/\D/g, ''),
        [phoneNumber],
    );

    const cleanPin = useMemo(
        () => pin.replace(/\D/g, ''),
        [pin],
    );

    const cleanConfirmPin = useMemo(
        () =>
            confirmPin.replace(/\D/g, ''),
        [confirmPin],
    );

    const cleanEmail = useMemo(
        () => email.trim().toLowerCase(),
        [email],
    );

    const firstNameValid =
        firstName.trim().length >= 2;

    const lastNameValid =
        lastName.trim().length >= 2;

    const phoneValid =
        cleanPhoneNumber.length === 9 &&
        cleanPhoneNumber.startsWith('7');

    const pinValid =
        cleanPin.length === 4;

    const confirmPinValid =
        cleanConfirmPin.length === 4 &&
        cleanConfirmPin === cleanPin;

    const emailValid =
        cleanEmail.length === 0 ||
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
            cleanEmail,
        );

    const validate = () => {

        if (!firstNameValid) {
            setError(
                'Please enter your first name.',
            );
            return false;
        }

        if (!lastNameValid) {
            setError(
                'Please enter your last name.',
            );
            return false;
        }

        if (!phoneValid) {
            setError(
                'Enter a valid Uganda mobile number, for example 700 123 456.',
            );
            return false;
        }

        if (!emailValid) {
            setError(
                'Please enter a valid email address or leave it empty.',
            );
            return false;
        }

        if (!pinValid) {
            setError(
                'Your PIN must contain exactly 4 digits.',
            );
            return false;
        }

        if (!confirmPinValid) {
            setError(
                'The PINs do not match. Please check them and try again.',
            );
            return false;
        }

        return true;
    };

    const handleRegister = async () => {
        Keyboard.dismiss();
        setError('');

        if (!validate()) {
            return;
        }

        setLoading(true);

        try {
            const response = await fetch(
                API_REGISTER_URL,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type':
                            'application/json',
                    },

                    body: JSON.stringify({
                        phoneNumber: `+256${cleanPhoneNumber}`,
                        pin: cleanPin,
                        firstName:
                            firstName.trim(),
                        lastName:
                            lastName.trim(),

                        // Send empty string when
                        // user leaves email empty.
                        email: cleanEmail,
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
                    'We could not create your account. Please try again.',
                );
            }

            if (
                !data?.success ||
                !data?.data?.token
            ) {
                throw new Error(
                    data?.message ||
                    'Your account was not created. Please try again.',
                );
            }

            await signUp(
                data.data.token,
                data.data.user,
            );
        } catch (registrationError) {
            console.error(
                'FIELD FUSSION registration error:',
                registrationError,
            );

            if (
                registrationError instanceof TypeError
            ) {
                setError(
                    'Unable to connect to FIELD FUSSION. Check your internet connection and try again.',
                );
            } else {
                setError(
                    registrationError instanceof Error
                        ? registrationError.message
                        : 'Something went wrong. Please try again.',
                );
            }
        } finally {
            setLoading(false);
        }
    };

    return (
        <SafeAreaView
            style={styles.safeArea}>
            <StatusBar
                barStyle="dark-content"
                backgroundColor={
                    COLORS.background
                }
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
                    <View style={styles.header}>
                        <View style={styles.logoCircle}>
                            <Image
                                source={require('../assets/logo.png')}
                                style={styles.logoImage}
                                resizeMode="contain"
                                accessibilityLabel="FIELD FUSSION logo"
                            />
                        </View>

                        <Text
                            style={styles.title}>
                            Create your farm account
                        </Text>

                        <Text
                            style={styles.subtitle}>
                            Start managing your farm
                            smarter, wherever you are.
                        </Text>
                    </View>

                    {error ? (
                        <View
                            style={styles.errorBox}>
                            <Text
                                style={styles.errorTitle}>
                                Something needs your
                                attention
                            </Text>

                            <Text
                                style={styles.errorText}>
                                {error}
                            </Text>
                        </View>
                    ) : null}

                    <View style={styles.card}>
                        <View style={styles.field}>
                            <Text
                                style={styles.label}>
                                First name
                            </Text>

                            <TextInput
                                value={firstName}
                                onChangeText={value => {
                                    setFirstName(value);
                                    setError('');
                                }}
                                onFocus={() =>
                                    setFirstNameFocused(
                                        true,
                                    )
                                }
                                onBlur={() =>
                                    setFirstNameFocused(
                                        false,
                                    )
                                }
                                placeholder="Enter your first name"
                                placeholderTextColor={
                                    COLORS.textMuted
                                }
                                autoCapitalize="words"
                                autoCorrect={false}
                                style={[
                                    styles.input,
                                    firstNameFocused &&
                                    styles.inputFocused,
                                ]}
                            />
                        </View>

                        <View style={styles.field}>
                            <Text
                                style={styles.label}>
                                Last name
                            </Text>

                            <TextInput
                                value={lastName}
                                onChangeText={value => {
                                    setLastName(value);
                                    setError('');
                                }}
                                onFocus={() =>
                                    setLastNameFocused(
                                        true,
                                    )
                                }
                                onBlur={() =>
                                    setLastNameFocused(
                                        false,
                                    )
                                }
                                placeholder="Enter your last name"
                                placeholderTextColor={
                                    COLORS.textMuted
                                }
                                autoCapitalize="words"
                                autoCorrect={false}
                                style={[
                                    styles.input,
                                    lastNameFocused &&
                                    styles.inputFocused,
                                ]}
                            />
                        </View>

                        <View style={styles.field}>
                            <View
                                style={
                                    styles.labelRow
                                }>
                                <Text
                                    style={styles.label}>
                                    Mobile number
                                </Text>

                                <Text
                                    style={
                                        styles.countryLabel
                                    }>
                                    🇺🇬 Uganda
                                </Text>
                            </View>

                            <View
                                style={[
                                    styles.phoneContainer,
                                    phoneFocused &&
                                    styles.inputFocused,
                                ]}>
                                <View
                                    style={
                                        styles.countryCode
                                    }>
                                    <Text
                                        style={
                                            styles.countryCodeText
                                        }>
                                        +256
                                    </Text>
                                </View>

                                <TextInput
                                    value={phoneNumber}
                                    onChangeText={value => {
                                        const digits =
                                            value.replace(
                                                /\D/g,
                                                '',
                                            );

                                        setPhoneNumber(
                                            digits.slice(
                                                0,
                                                9,
                                            ),
                                        );
                                        setError('');
                                    }}
                                    onFocus={() =>
                                        setPhoneFocused(
                                            true,
                                        )
                                    }
                                    onBlur={() =>
                                        setPhoneFocused(
                                            false,
                                        )
                                    }
                                    placeholder="700 123 456"
                                    placeholderTextColor={
                                        COLORS.textMuted
                                    }
                                    keyboardType="phone-pad"
                                    maxLength={9}
                                    style={
                                        styles.phoneInput
                                    }
                                />
                            </View>
                        </View>

                        <View style={styles.field}>
                            <View
                                style={
                                    styles.labelRow
                                }>
                                <Text
                                    style={styles.label}>
                                    Email
                                </Text>

                                <Text
                                    style={
                                        styles.optionalLabel
                                    }>
                                    Optional
                                </Text>
                            </View>

                            <TextInput
                                value={email}
                                onChangeText={value => {
                                    setEmail(value);
                                    setError('');
                                }}
                                onFocus={() =>
                                    setEmailFocused(
                                        true,
                                    )
                                }
                                onBlur={() =>
                                    setEmailFocused(
                                        false,
                                    )
                                }
                                placeholder="you@example.com"
                                placeholderTextColor={
                                    COLORS.textMuted
                                }
                                keyboardType="email-address"
                                autoCapitalize="none"
                                autoCorrect={false}
                                textContentType="emailAddress"
                                style={[
                                    styles.input,
                                    emailFocused &&
                                    styles.inputFocused,
                                ]}
                            />
                        </View>

                        <View style={styles.field}>
                            <View style={styles.labelRow}>
                                <Text style={styles.label}>
                                    Create PIN
                                </Text>

                                <Pressable
                                    onPress={() =>
                                        setShowPin(value => !value)
                                    }>
                                    <Text style={styles.showText}>
                                        {showPin ? 'Hide' : 'Show'}
                                    </Text>
                                </Pressable>
                            </View>

                            <Pressable
                                style={styles.pinPressable}
                                onPress={() =>
                                    pinInputRef.current?.focus()
                                }>
                                <View style={styles.pinSlots}>
                                    {[0, 1, 2, 3].map(index => {
                                        const digit = cleanPin[index];

                                        const active =
                                            pinFocused &&
                                            index === cleanPin.length;

                                        return (
                                            <View
                                                key={index}
                                                style={[
                                                    styles.pinSlot,
                                                    active &&
                                                    styles.pinSlotActive,
                                                    digit &&
                                                    styles.pinSlotFilled,
                                                ]}>
                                                {digit ? (
                                                    showPin ? (
                                                        <Text
                                                            style={
                                                                styles.pinDigit
                                                            }>
                                                            {digit}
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
                                    })}
                                </View>
                            </Pressable>

                            <TextInput
                                ref={pinInputRef}
                                value={pin}
                                onChangeText={value => {
                                    const digits =
                                        value.replace(/\D/g, '');

                                    setPin(digits.slice(0, 4));
                                    setError('');
                                }}
                                onFocus={() =>
                                    setPinFocused(true)
                                }
                                onBlur={() =>
                                    setPinFocused(false)
                                }
                                keyboardType="number-pad"
                                maxLength={4}
                                caretHidden
                                secureTextEntry={!showPin}
                                style={styles.hiddenPinInput}
                            />

                            <Text style={styles.helperText}>
                                Use a 4 digit PIN.
                            </Text>
                        </View>
                        <View style={styles.field}>
                            <View style={styles.labelRow}>
                                <Text style={styles.label}>
                                    Confirm PIN
                                </Text>

                                <Pressable
                                    onPress={() =>
                                        setShowConfirmPin(
                                            value => !value,
                                        )
                                    }>
                                    <Text style={styles.showText}>
                                        {showConfirmPin
                                            ? 'Hide'
                                            : 'Show'}
                                    </Text>
                                </Pressable>
                            </View>

                            <Pressable
                                style={styles.pinPressable}
                                onPress={() =>
                                    confirmPinInputRef.current?.focus()
                                }>
                                <View style={styles.pinSlots}>
                                    {[0, 1, 2, 3].map(index => {
                                        const digit =
                                            cleanConfirmPin[index];

                                        const active =
                                            confirmPinFocused &&
                                            index ===
                                            cleanConfirmPin.length;

                                        return (
                                            <View
                                                key={index}
                                                style={[
                                                    styles.pinSlot,
                                                    active &&
                                                    styles.pinSlotActive,
                                                    digit &&
                                                    styles.pinSlotFilled,
                                                ]}>
                                                {digit ? (
                                                    showConfirmPin ? (
                                                        <Text
                                                            style={
                                                                styles.pinDigit
                                                            }>
                                                            {digit}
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
                                    })}
                                </View>
                            </Pressable>

                            <TextInput
                                ref={confirmPinInputRef}
                                value={confirmPin}
                                onChangeText={value => {
                                    const digits =
                                        value.replace(/\D/g, '');

                                    setConfirmPin(
                                        digits.slice(0, 4),
                                    );

                                    setError('');
                                }}
                                onFocus={() =>
                                    setConfirmPinFocused(true)
                                }
                                onBlur={() =>
                                    setConfirmPinFocused(false)
                                }
                                keyboardType="number-pad"
                                maxLength={4}
                                caretHidden
                                secureTextEntry={!showConfirmPin}
                                style={styles.hiddenPinInput}
                            />
                        </View>

                        <View
                            style={
                                styles.securityCard
                            }>
                            <Text
                                style={
                                    styles.securityIcon
                                }>
                                🔒
                            </Text>

                            <View
                                style={
                                    styles.securityContent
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
                                    Your PIN is encrypted
                                    and securely protected.
                                </Text>
                            </View>
                        </View>

                        <Pressable
                            disabled={loading}
                            onPress={handleRegister}
                            style={({ pressed }) => [
                                styles.registerButton,
                                pressed &&
                                styles.buttonPressed,
                                loading &&
                                styles.buttonDisabled,
                            ]}>
                            {loading ? (
                                <ActivityIndicator
                                    color={COLORS.white}
                                />
                            ) : (
                                <>
                                    <Text
                                        style={
                                            styles.registerButtonText
                                        }>
                                        Create Account
                                    </Text>

                                    <Text
                                        style={
                                            styles.registerArrow
                                        }>
                                        →
                                    </Text>
                                </>
                            )}
                        </Pressable>
                    </View>

                    <View
                        style={styles.footer}>
                        <Text
                            style={
                                styles.footerText
                            }>
                            Already have an account?
                        </Text>

                        <Pressable
                            onPress={
                                onBackToSignIn
                            }>
                            <Text
                                style={
                                    styles.footerLink
                                }>
                                Sign in
                            </Text>
                        </Pressable>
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
        backgroundColor:
            COLORS.background,
    },
    pinPressable: {
        alignItems: 'center',
    },
    scrollContent: {
        paddingHorizontal: 20,
        paddingTop: 24,
        paddingBottom: 40,
    },

    header: {
        alignItems: 'center',
        marginBottom: 24,
    },

    logoCircle: {
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 10,
    },

    logoLeaf: {
        fontSize: 30,
    },

    brand: {
        fontSize: 18,
        fontWeight: '800',
        color: COLORS.primary,
        marginBottom: 10,
    },

    title: {
        fontSize: 27,
        lineHeight: 34,
        fontWeight: '800',
        color: COLORS.text,
        textAlign: 'center',
    },

    subtitle: {
        marginTop: 8,
        fontSize: 14,
        lineHeight: 21,
        color: COLORS.textSecondary,
        textAlign: 'center',
        maxWidth: 330,
    },

    errorBox: {
        backgroundColor:
            COLORS.errorBackground,
        borderWidth: 1,
        borderColor:
            COLORS.errorBorder,
        borderRadius: 14,
        padding: 14,
        marginBottom: 16,
    },

    errorTitle: {
        fontSize: 13,
        fontWeight: '800',
        color: COLORS.error,
        marginBottom: 4,
    },

    errorText: {
        fontSize: 13,
        lineHeight: 19,
        color: COLORS.error,
    },

    card: {
        backgroundColor:
            COLORS.surface,
        borderRadius: 22,
        padding: 20,
        shadowOpacity: 0.06,
        shadowRadius: 16,
        shadowOffset: {
            width: 0,
            height: 6,
        },
        elevation: 3,
    },

    field: {
        marginBottom: 20,
    },

    labelRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 8,
    },

    label: {
        fontSize: 13,
        fontWeight: '700',
        color: COLORS.text,
    },

    countryLabel: {
        fontSize: 12,
        color: COLORS.textSecondary,
    },

    optionalLabel: {
        fontSize: 12,
        fontWeight: '600',
        color: COLORS.textMuted,
    },

    showText: {
        fontSize: 12,
        fontWeight: '700',
        color: COLORS.green,
    },

    input: {
        height: 52,
        borderWidth: 1,
        borderColor: COLORS.border,
        borderRadius: 13,
        paddingHorizontal: 15,
        fontSize: 15,
        color: COLORS.text,
        backgroundColor:
            COLORS.surface,
    },

    inputFocused: {
        borderColor:
            COLORS.borderFocused,
        borderWidth: 1.5,
    },

    phoneContainer: {
        height: 52,
        borderWidth: 1,
        borderColor: COLORS.border,
        borderRadius: 13,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor:
            COLORS.surface,
        overflow: 'hidden',
    },

    countryCode: {
        height: '100%',
        paddingHorizontal: 14,
        justifyContent: 'center',
        borderRightWidth: 1,
        borderRightColor:
            COLORS.border,
        backgroundColor:
            COLORS.greenLight,
    },

    countryCodeText: {
        fontSize: 14,
        fontWeight: '800',
        color: COLORS.primary,
    },

    phoneInput: {
        flex: 1,
        height: '100%',
        paddingHorizontal: 14,
        fontSize: 15,
        color: COLORS.text,
    },

    pinSlots: {
        flexDirection: 'row',
        justifyContent: 'center',
        gap: 12,
        marginTop: 4,
    },

    pinSlot: {
        width: 52,
        height: 52,
        borderRadius: 26,
        borderWidth: 1.5,
        borderColor: COLORS.border,
        backgroundColor:
            COLORS.background,
        alignItems: 'center',
        justifyContent: 'center',
    },

    pinSlotActive: {
        borderColor:
            COLORS.green,
        borderWidth: 2,
    },

    pinSlotFilled: {
        backgroundColor:
            COLORS.greenLight,
        borderColor:
            COLORS.green,
    },

    pinDot: {
        width: 10,
        height: 10,
        borderRadius: 5,
        backgroundColor:
            COLORS.primary,
    },

    pinDigit: {
        fontSize: 17,
        fontWeight: '800',
        color: COLORS.primary,
    },

    hiddenPinInput: {
        position: 'absolute',
        opacity: 0,
        width: '100%',
        height: 60,
    },

    helperText: {
        marginTop: 8,
        fontSize: 12,
        color: COLORS.textMuted,
    },

    securityCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor:
            COLORS.greenLight,
        borderRadius: 14,
        padding: 13,
        marginBottom: 18,
    },

    securityIcon: {
        fontSize: 19,
        marginRight: 10,
    },

    securityContent: {
        flex: 1,
    },

    securityTitle: {
        fontSize: 12,
        fontWeight: '800',
        color: COLORS.primary,
        marginBottom: 2,
    },

    securityText: {
        fontSize: 11,
        lineHeight: 16,
        color: COLORS.textSecondary,
    },

    registerButton: {
        height: 54,
        borderRadius: 14,
        backgroundColor:
            COLORS.primary,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
    },

    buttonPressed: {
        opacity: 0.88,
    },

    buttonDisabled: {
        opacity: 0.65,
    },

    registerButtonText: {
        fontSize: 15,
        fontWeight: '800',
        color: COLORS.white,
    },

    registerArrow: {
        marginLeft: 10,
        fontSize: 20,
        color: COLORS.amber,
        fontWeight: '800',
    },

    logoImage: {
        width: 240,
        height: 280,
    },

    footer: {
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        marginTop: 22,
    },

    footerText: {
        fontSize: 13,
        color: COLORS.textSecondary,
    },

    footerLink: {
        marginLeft: 5,
        fontSize: 13,
        fontWeight: '800',
        color: COLORS.green,
    },
});

export default RegisterScreen;
