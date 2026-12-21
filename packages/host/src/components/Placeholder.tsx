import React, {FC} from 'react';
import {ActivityIndicator, StyleSheet, View} from 'react-native';
import {LocalizedText as Text} from 'super-app-showcase-sdk';
import {colors} from '../theme';

type Props = {
  label: string;
  icon?: string;
};

const Placeholder: FC<Props> = ({label}) => {
  return (
    <View style={styles.container}>
      <ActivityIndicator size="large" color={colors.primary} />
      <Text style={styles.text}>{label}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.background,
    gap: 16,
  },
  text: {
    fontSize: 16,
    color: colors.secondary,
  },
});

export default Placeholder;
