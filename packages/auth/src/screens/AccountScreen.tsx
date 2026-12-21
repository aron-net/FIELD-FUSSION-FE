import React from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import {
  LocalizedText as Text,
  LocalizedTextInput as TextInput,
  useAppLanguage,
} from 'super-app-showcase-sdk';
import {useBottomTabBarHeight} from 'react-native-bottom-tabs';
import AuthService from '../services/AuthService';
import {useAuth} from '../contexts/AuthContext';
import {
  getCurrentUser,
  updateCurrentUser,
  type UserProfile,
} from '../services/UserApi';
import {colors as appColors} from 'super-app-showcase-sdk';

const colors = {
  background: appColors.background,
  surface: appColors.surface,
  primary: appColors.primary,
  secondary: appColors.secondary,
  onPrimary: appColors.onPrimary,
  onSurface: appColors.onSurface,
  border: appColors.border,
};

const AccountScreen = () => {
  const {signOut} = useAuth();
  const {language, setLanguage, t} = useAppLanguage();
  const tabBarHeight = useBottomTabBarHeight();
  const [profile, setProfile] = React.useState<UserProfile | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [editing, setEditing] = React.useState(false);
  const [firstName, setFirstName] = React.useState('');
  const [lastName, setLastName] = React.useState('');
  const [email, setEmail] = React.useState('');

  React.useEffect(() => {
    let isMounted = true;

    const loadProfile = async () => {
      try {
        const user = await getCurrentUser();
        if (isMounted) {
          setProfile(user);
          try {
            await AuthService.shared.setUser(user);
          } catch (cacheError) {
            console.error(
              'AccountScreen: Failed to cache remote profile',
              cacheError,
            );
            Alert.alert(
              t('Profile loaded'),
              t(
                'Your latest details are shown, but could not be saved for offline use.',
              ),
            );
          }
        }
      } catch (error) {
        console.warn(
          'AccountScreen: Unable to refresh the remote profile',
          error,
        );
        const storedUser = await AuthService.shared.getUser();
        const user =
          storedUser && typeof storedUser === 'object'
            ? (storedUser as Record<string, unknown>)
            : null;

        if (isMounted) {
          if (user) {
            setProfile({
              firstName:
                typeof user.firstName === 'string' ? user.firstName : '',
              lastName: typeof user.lastName === 'string' ? user.lastName : '',
              phoneNumber:
                typeof user.phoneNumber === 'string' ? user.phoneNumber : '',
              email: typeof user.email === 'string' ? user.email : '',
            });
            Alert.alert(
              t('Showing saved profile'),
              t('Your profile could not be refreshed from the server.'),
            );
          } else {
            Alert.alert(
              t('Profile unavailable'),
              t(
                error instanceof Error
                  ? error.message
                  : 'Your account details could not be loaded.',
              ),
            );
          }
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    loadProfile();

    return () => {
      isMounted = false;
    };
  }, [t]);

  const beginEditing = () => {
    setFirstName(profile?.firstName ?? '');
    setLastName(profile?.lastName ?? '');
    setEmail(profile?.email ?? '');
    setEditing(true);
  };

  const handleSaveProfile = async () => {
    const cleanFirstName = firstName.trim();
    const cleanLastName = lastName.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (cleanFirstName.length < 2 || cleanLastName.length < 2) {
      Alert.alert(
        t('Invalid name'),
        t('First and last names must have 2 characters.'),
      );
      return;
    }
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      Alert.alert(
        t('Invalid email'),
        t('Enter a valid email address or leave it empty.'),
      );
      return;
    }

    setSaving(true);
    try {
      const updatedUser = await updateCurrentUser({
        firstName: cleanFirstName,
        lastName: cleanLastName,
        email: cleanEmail,
      });
      setProfile(updatedUser);
      setEditing(false);
      try {
        await AuthService.shared.setUser(updatedUser);
      } catch (cacheError) {
        console.error(
          'AccountScreen: Failed to cache updated profile',
          cacheError,
        );
        Alert.alert(
          t('Profile updated'),
          t(
            'Your details were updated on the server but could not be saved for offline use.',
          ),
        );
      }
    } catch (error) {
      console.error('AccountScreen: Failed to update profile', error);
      Alert.alert(
        t('Profile not saved'),
        t(error instanceof Error ? error.message : 'Please try again.'),
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut();
    } catch (error) {
      console.error('AccountScreen: Failed to sign out', error);
      Alert.alert(
        t('Unable to sign out'),
        t(
          'Your session could not be removed from this device. Please try again.',
        ),
      );
    }
  };

  const displayName =
    [profile?.firstName, profile?.lastName].filter(Boolean).join(' ') ||
    'Farmer';

  const changeLanguage = async (nextLanguage: 'en' | 'lg') => {
    try {
      await setLanguage(nextLanguage);
    } catch {
      Alert.alert(
        t('Language not saved'),
        t('Your language preference could not be saved. Try again.'),
      );
    }
  };

  return (
    <View style={styles.container}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          Platform.OS === 'web' && styles.webScrollContent,
        ]}
        showsVerticalScrollIndicator={false}>
        <View style={styles.card}>
          <Image
            source={require('../assets/logo.png')}
            style={styles.logo}
            resizeMode="contain"
            accessibilityLabel="EzyFarm logo"
          />
          <Text style={styles.title}>{displayName}</Text>
          <Text style={styles.subtitle}>EzyFarm account</Text>
          {loading ? (
            <ActivityIndicator
              color={colors.primary}
              style={styles.profileLoading}
              accessibilityLabel="Loading account details"
            />
          ) : (
            <View style={styles.details}>
              {editing ? (
                <>
                  <TextInput
                    value={firstName}
                    onChangeText={setFirstName}
                    placeholder="First name"
                    placeholderTextColor={colors.secondary}
                    autoCapitalize="words"
                    accessibilityLabel="First name"
                    style={styles.input}
                  />
                  <TextInput
                    value={lastName}
                    onChangeText={setLastName}
                    placeholder="Last name"
                    placeholderTextColor={colors.secondary}
                    autoCapitalize="words"
                    accessibilityLabel="Last name"
                    style={styles.input}
                  />
                  <TextInput
                    value={email}
                    onChangeText={setEmail}
                    placeholder="Email (optional)"
                    placeholderTextColor={colors.secondary}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoComplete="email"
                    accessibilityLabel="Email"
                    style={styles.input}
                  />
                </>
              ) : (
                <>
                  {profile?.phoneNumber ? (
                    <Text style={styles.detail}>{profile.phoneNumber}</Text>
                  ) : null}
                  {profile?.email ? (
                    <Text style={styles.detail}>{profile.email}</Text>
                  ) : null}
                </>
              )}
              {profile?.phoneNumber && editing ? (
                <Text style={styles.detail}>{profile.phoneNumber}</Text>
              ) : null}
            </View>
          )}
        </View>
        <View style={styles.languageCard}>
          <Text style={styles.languageTitle}>{t('Language')}</Text>
          <Text style={styles.languageHint}>
            {t('Choose the language used in the app.')}
          </Text>
          <View style={styles.languageOptions}>
            {(['en', 'lg'] as const).map(option => (
              <Pressable
                key={option}
                accessibilityRole="button"
                accessibilityState={{selected: language === option}}
                onPress={() => changeLanguage(option)}
                style={[
                  styles.languageOption,
                  language === option && styles.languageOptionSelected,
                ]}>
                <Text
                  style={[
                    styles.languageOptionText,
                    language === option && styles.languageOptionTextSelected,
                  ]}>
                  {option === 'en' ? 'English' : 'Luganda'}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      </ScrollView>

      <View
        style={[
          styles.footer,
          Platform.OS === 'web' && styles.webFooter,
          {paddingBottom: tabBarHeight + 8},
        ]}>
        {!loading ? (
          editing ? (
            <View style={styles.profileActions}>
              <Pressable
                style={[styles.button, styles.secondaryButton]}
                onPress={() => setEditing(false)}
                disabled={saving}
                accessibilityRole="button">
                <Text style={styles.secondaryButtonText}>Cancel</Text>
              </Pressable>
              <Pressable
                style={[styles.button, saving && styles.buttonDisabled]}
                onPress={handleSaveProfile}
                disabled={saving}
                accessibilityRole="button">
                {saving ? (
                  <ActivityIndicator color={colors.onPrimary} />
                ) : (
                  <Text style={styles.buttonText}>Save Profile</Text>
                )}
              </Pressable>
            </View>
          ) : (
            <Pressable
              style={[styles.button, styles.secondaryButton]}
              onPress={beginEditing}
              accessibilityRole="button">
              <Text style={styles.secondaryButtonText}>Edit Profile</Text>
            </Pressable>
          )
        ) : null}
        <Pressable
          style={({pressed}) => [
            styles.button,
            pressed && styles.buttonPressed,
          ]}
          onPress={handleSignOut}
          accessibilityRole="button">
          <Text style={styles.buttonText}>Sign Out</Text>
        </Pressable>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
  },
  webScrollContent: {
    alignSelf: 'center',
    maxWidth: 820,
    width: '100%',
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: colors.border,
  },
  languageCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 16,
    borderWidth: 1,
    gap: 8,
    marginTop: 14,
    padding: 18,
  },
  languageTitle: {
    color: colors.onSurface,
    fontSize: 16,
    fontWeight: '700',
  },
  languageHint: {
    color: colors.secondary,
    fontSize: 13,
  },
  languageOptions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  languageOption: {
    alignItems: 'center',
    backgroundColor: colors.background,
    borderColor: colors.border,
    borderRadius: 12,
    borderWidth: 1,
    flex: 1,
    minHeight: 44,
    justifyContent: 'center',
  },
  languageOptionSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  languageOptionText: {
    color: colors.secondary,
    fontSize: 14,
    fontWeight: '600',
  },
  languageOptionTextSelected: {
    color: colors.onPrimary,
  },
  logo: {
    width: 112,
    height: 112,
    marginBottom: 8,
  },
  title: {
    color: colors.onSurface,
    fontSize: 20,
    fontWeight: '700',
    textAlign: 'center',
  },
  subtitle: {
    color: colors.secondary,
    fontSize: 14,
  },
  details: {
    alignItems: 'center',
    gap: 4,
    marginTop: 12,
  },
  detail: {
    color: colors.onSurface,
    fontSize: 14,
  },
  input: {
    width: '100%',
    minHeight: 48,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    color: colors.onSurface,
  },
  profileLoading: {
    marginTop: 16,
  },
  footer: {
    padding: 16,
    backgroundColor: colors.background,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  webFooter: {
    alignSelf: 'center',
    maxWidth: 820,
    width: '100%',
  },
  profileActions: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 10,
  },
  button: {
    backgroundColor: colors.primary,
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  secondaryButton: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  secondaryButtonText: {
    color: colors.primary,
    fontSize: 16,
    fontWeight: '600',
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  buttonPressed: {
    opacity: 0.86,
  },
  buttonText: {
    color: colors.onPrimary,
    fontSize: 16,
    fontWeight: '600',
  },
});

export default AccountScreen;
