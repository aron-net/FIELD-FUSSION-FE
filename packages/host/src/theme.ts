import {MD3DarkTheme} from 'react-native-paper';

export const colors = {
  background: '#F5F7F1',
  surface: '#FFFDF7',
  surfaceVariant: '#E8F3EC',
  primary: '#163D31',
  primarySoft: '#E8F3EC',
  navigationBackground: '#163D31',
  navigationActive: '#B9F3C8',
  navigationInactive: '#D6E8DC',
  onPrimary: '#FFFFFF',
  secondary: '#6B766F',
  onSurface: '#17231D',
  onBackground: '#17231D',
  priceUp: '#2ECC71',
  priceDown: '#E74C3C',
  border: '#E3E9E4',
};

export const theme = {
  ...MD3DarkTheme,
  colors: {
    ...MD3DarkTheme.colors,
    background: colors.background,
    surface: colors.surface,
    surfaceVariant: colors.surfaceVariant,
    primary: colors.primary,
    onPrimary: colors.onPrimary,
    secondary: colors.secondary,
    onSurface: colors.onSurface,
    onBackground: colors.onBackground,
  },
};
