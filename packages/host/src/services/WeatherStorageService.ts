import * as Keychain from 'react-native-keychain';

import type {WeatherResponse} from './weatherApi';

type StoredWeather = {
  weather: WeatherResponse;
  savedAt: string;
};

class WeatherStorageService {
  private readonly SERVICE = 'ezyfarm.weather';

  async saveWeather(
    weather: WeatherResponse,
  ): Promise<void> {
    try {
      const storedWeather: StoredWeather = {
        weather,
        savedAt: new Date().toISOString(),
      };

      await Keychain.setGenericPassword(
        'ezyfarm-weather',
        JSON.stringify(storedWeather),
        {
          service: this.SERVICE,
        },
      );
    } catch (error) {
      console.error(
        'WeatherStorageService: Failed to save weather',
        error,
      );
    }
  }

  async getWeather(): Promise<StoredWeather | null> {
    try {
      const credentials =
        await Keychain.getGenericPassword({
          service: this.SERVICE,
        });

      if (!credentials) {
        return null;
      }

      const stored = JSON.parse(
        credentials.password,
      ) as StoredWeather;

      if (
        !stored?.weather ||
        !stored?.savedAt
      ) {
        return null;
      }

      return stored;
    } catch (error) {
      console.error(
        'WeatherStorageService: Failed to read weather',
        error,
      );

      return null;
    }
  }

  async clearWeather(): Promise<void> {
    try {
      await Keychain.resetGenericPassword({
        service: this.SERVICE,
      });
    } catch (error) {
      console.error(
        'WeatherStorageService: Failed to clear weather',
        error,
      );
    }
  }

  static shared =
    new WeatherStorageService();
}

export default WeatherStorageService;