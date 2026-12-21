import {MD3LightTheme} from 'react-native-paper';

export const colors = {
  background: '#F5F7F1',
  surface: '#FFFFFF',
  surfaceSoft: '#F8FAF7',
  surfaceVariant: '#E8F3EC',
  primary: '#163D31',
  primaryDark: '#0E2D24',
  primaryLight: '#2D8A51',
  primarySoft: '#E8F3EC',
  navigationBackground: '#163D31',
  navigationActive: '#B9F3C8',
  navigationInactive: '#D6E8DC',
  onPrimary: '#FFFFFF',
  text: '#17231D',
  secondary: '#6B766F',
  secondaryText: '#6B766F',
  mutedText: '#8A948D',
  onSurface: '#17231D',
  onBackground: '#17231D',
  border: '#E3E9E4',
  success: '#2D8A51',
  successSoft: '#E8F3EC',
  warning: '#C88719',
  warningSoft: '#FFF5DD',
  error: '#B42318',
  errorSoft: '#FEF3F2',
  errorBorder: '#FECACA',
  blue: '#3D6FA8',
  blueSoft: '#EAF1F8',
  rain: '#4B83B8',
  rainSoft: '#E8F1F8',
  shadow: '#163D31',
  white: '#FFFFFF',
  transparent: 'rgba(0,0,0,0)',
  priceUp: '#2D8A51',
  priceDown: '#B42318',
  priceUpText: '#2D8A51',
  priceDownText: '#B42318',
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radii = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  pill: 999,
} as const;

export const theme = {
  ...MD3LightTheme,
  colors: {
    ...MD3LightTheme.colors,
    background: colors.background,
    surface: colors.surface,
    surfaceVariant: colors.surfaceVariant,
    primary: colors.primary,
    onPrimary: colors.onPrimary,
    secondary: colors.secondary,
    onSurface: colors.onSurface,
    onBackground: colors.onBackground,
    outline: colors.border,
  },
};
