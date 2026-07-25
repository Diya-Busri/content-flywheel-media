// Frontend audit F2 (Year 1.5) — default Jest mock for
// @react-native-community/netinfo. The real module's reachability probing
// isn't available under the jest-expo test environment (no native module
// bridge) and crashes on `isInternetReachable` — see use-search.ts's new
// useNetworkStatus() call, the first thing in this codebase to exercise
// NetInfo under test. addEventListener here never calls back, so
// useNetworkStatus's `isOnline` state stays at its own optimistic-true
// default forever — the correct "online" default for any test that
// doesn't care about connectivity. A test that specifically needs offline
// behaviour overrides this with its own `jest.mock('@react-native-
// community/netinfo', ...)` call, which takes priority over this
// moduleNameMapper-based default.
module.exports = {
  __esModule: true,
  default: {
    addEventListener: () => () => {},
  },
};
