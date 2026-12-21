import React, {useCallback, useEffect, useMemo, useState} from 'react';

import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  AppLanguageContext,
  translateText,
  type AppLanguage,
} from 'super-app-showcase-sdk';

const LANGUAGE_STORAGE_KEY = '@ezyfarm_language';

const isAppLanguage = (value: string | null): value is AppLanguage =>
  value === 'en' || value === 'lg';

const LanguageProvider = ({children}: {children: React.ReactNode}) => {
  const [language, setCurrentLanguage] = useState<AppLanguage>('en');

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(LANGUAGE_STORAGE_KEY)
      .then(savedLanguage => {
        if (active && isAppLanguage(savedLanguage)) {
          setCurrentLanguage(savedLanguage);
        }
      })
      .catch(error => {
        console.error(
          'LanguageProvider: Unable to load language preference',
          error,
        );
      });
    return () => {
      active = false;
    };
  }, []);

  const setLanguage = useCallback(async (nextLanguage: AppLanguage) => {
    try {
      await AsyncStorage.setItem(LANGUAGE_STORAGE_KEY, nextLanguage);
    } catch (error) {
      console.error(
        'LanguageProvider: Unable to save language preference',
        error,
      );
      throw error;
    }
    setCurrentLanguage(nextLanguage);
  }, []);

  const value = useMemo(
    () => ({
      language,
      setLanguage,
      t: (text: string) => translateText(text, language),
    }),
    [language, setLanguage],
  );

  return (
    <AppLanguageContext.Provider value={value}>
      {children}
    </AppLanguageContext.Provider>
  );
};

export default LanguageProvider;
