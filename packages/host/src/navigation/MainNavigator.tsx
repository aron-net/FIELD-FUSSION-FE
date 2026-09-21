import React from 'react';

import {createNativeStackNavigator} from '@react-navigation/native-stack';

import RegisterScreen from 'auth/src/screens/RegisterScreen';

import TabsNavigator from './TabsNavigator';

export type MainStackParamList = {
  Register: undefined;
  Tabs: undefined;
};

const Main = createNativeStackNavigator<MainStackParamList>();

const MainNavigator = () => {
  return (
    <Main.Navigator
      initialRouteName="Tabs"
      screenOptions={{headerShown: false}}>
      <Main.Screen
        name="Tabs"
        component={TabsNavigator}
      />

      <Main.Screen
        name="Register"
        component={RegisterScreen}
      />
    </Main.Navigator>
  );
};

export default MainNavigator;
