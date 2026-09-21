import NetInfo from '@react-native-community/netinfo';

class NetworkService {
    async isOnline(): Promise<boolean> {
        const state = await NetInfo.fetch();

        return Boolean(
            state.isConnected &&
            state.isInternetReachable !== false,
        );
    }

    subscribe(
        listener: (isOnline: boolean) => void,
    ): () => void {
        return NetInfo.addEventListener(state => {
            listener(
                Boolean(
                    state.isConnected &&
                    state.isInternetReachable !== false,
                ),
            );
        });
    }

    static shared = new NetworkService();
}

export default NetworkService;
