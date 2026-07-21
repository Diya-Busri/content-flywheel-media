import NetInfo from '@react-native-community/netinfo';
import { useEffect, useState } from 'react';

/**
 * True once NetInfo has reported the device as offline (isConnected false,
 * or isInternetReachable explicitly false — isInternetReachable can be
 * null while NetInfo is still determining reachability, which is treated
 * as "assume online" rather than flashing an offline banner on every
 * mount). Starts optimistic (true = online) since a real device is almost
 * always connected at mount time, and a false positive here just means
 * one failed request before the real status arrives.
 */
export function useNetworkStatus(): { isOnline: boolean } {
  const [isOnline, setIsOnline] = useState(true);

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      setIsOnline(state.isConnected !== false && state.isInternetReachable !== false);
    });
    return unsubscribe;
  }, []);

  return { isOnline };
}
