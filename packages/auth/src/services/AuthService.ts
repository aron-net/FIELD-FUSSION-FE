import * as Keychain from 'react-native-keychain';

type StoredAuth = {
  token: string;
  user: unknown | null;
};

class AuthService {
  private readonly SERVICE = 'ezyfarm.auth';

  async getCredentials(): Promise<string | null> {
    try {
      const credentials =
        await Keychain.getGenericPassword({
          service: this.SERVICE,
        });

      if (!credentials) {
        return null;
      }

      const storedAuth: StoredAuth =
        JSON.parse(credentials.password);

      return storedAuth.token || null;
    } catch (error) {
      console.error(
        'AuthService: Failed to read credentials',
        error,
      );

      return null;
    }
  }

  async setCredentials(
    token: string,
  ): Promise<void> {
    try {
      const user = await this.getUser();

      const storedAuth: StoredAuth = {
        token,
        user,
      };

      await Keychain.setGenericPassword(
        'ezyfarm',
        JSON.stringify(storedAuth),
        {
          service: this.SERVICE,
        },
      );
    } catch (error) {
      console.error(
        'AuthService: Failed to save credentials',
        error,
      );

      throw error;
    }
  }

  async setUser(
    user: unknown,
  ): Promise<void> {
    try {
      const token = await this.getCredentials();

      if (!token) {
        return;
      }

      const storedAuth: StoredAuth = {
        token,
        user,
      };

      await Keychain.setGenericPassword(
        'ezyfarm',
        JSON.stringify(storedAuth),
        {
          service: this.SERVICE,
        },
      );
    } catch (error) {
      console.error(
        'AuthService: Failed to save user',
        error,
      );

      throw error;
    }
  }

  async getUser(): Promise<unknown | null> {
    try {
      const credentials =
        await Keychain.getGenericPassword({
          service: this.SERVICE,
        });

      if (!credentials) {
        return null;
      }

      const storedAuth: StoredAuth =
        JSON.parse(credentials.password);

      return storedAuth.user || null;
    } catch (error) {
      console.error(
        'AuthService: Failed to read user',
        error,
      );

      return null;
    }
  }

  async getStoredAuth(): Promise<StoredAuth | null> {
    try {
      const credentials =
        await Keychain.getGenericPassword({
          service: this.SERVICE,
        });

      if (!credentials) {
        return null;
      }

      return JSON.parse(credentials.password);
    } catch (error) {
      console.error(
        'AuthService: Failed to read stored auth',
        error,
      );

      return null;
    }
  }

  async removeCredentials(): Promise<void> {
    try {
      await Keychain.resetGenericPassword({
        service: this.SERVICE,
      });
    } catch (error) {
      console.error(
        'AuthService: Failed to remove credentials',
        error,
      );
    }
  }

  static shared = new AuthService();
}

export default AuthService;
