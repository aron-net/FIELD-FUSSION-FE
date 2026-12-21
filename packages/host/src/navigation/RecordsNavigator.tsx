import React from 'react';

import {createNativeStackNavigator} from '@react-navigation/native-stack';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import {useAppLanguage} from 'super-app-showcase-sdk';

import FarmLogsScreen from '../screens/FarmLogsScreen';
import ProductionScreen from '../screens/ProductionScreen';
import {colors} from '../theme';

export type RecordsStackParamList = {
  RecordsHome: {section?: 'crops' | 'harvests'} | undefined;
  ActivityLog: undefined;
};

const Stack = createNativeStackNavigator<RecordsStackParamList>();

const RecordsHomeRoute = ({
  route,
}: NativeStackScreenProps<RecordsStackParamList, 'RecordsHome'>) => {
  return <ProductionScreen initialSection={route.params?.section} />;
};

const RecordsNavigator = () => {
  const {t} = useAppLanguage();
  return (
    <Stack.Navigator
      initialRouteName="RecordsHome"
      screenOptions={{
        headerStyle: {backgroundColor: colors.background},
        headerTintColor: colors.onBackground,
        headerTitleStyle: {color: colors.onBackground},
        contentStyle: {backgroundColor: colors.background},
      }}>
      <Stack.Screen
        name="RecordsHome"
        component={RecordsHomeRoute}
        options={{headerShown: false}}
      />
      <Stack.Screen
        name="ActivityLog"
        component={FarmLogsScreen}
        options={{title: t('Farm activity log')}}
      />
    </Stack.Navigator>
  );
};

export default RecordsNavigator;
