import {AppRegistry} from 'react-native';
import {StyleSheet, View} from 'react-native';
import appConfig from '../app.json';
import App from '../src/App';
import BrowserSyncStatus from './components/BrowserSyncStatus.web';
import PwaExperience from './components/PwaExperience.web';
import {registerMaterialDesignIconsFont} from './adapters/materialDesignIcons';

const rootTag = document.getElementById('root');

if (!rootTag) {
  throw new Error('The web application root element is missing.');
}

registerMaterialDesignIconsFont();

const BrowserApp = () => (
  <View style={styles.root}>
    <BrowserSyncStatus />
    <PwaExperience />
    <View style={styles.app}>
      <App />
    </View>
  </View>
);

const styles = StyleSheet.create({
  root: {flex: 1},
  app: {flex: 1},
});

AppRegistry.registerComponent(appConfig.name, () => BrowserApp);
AppRegistry.runApplication(appConfig.name, {rootTag});
