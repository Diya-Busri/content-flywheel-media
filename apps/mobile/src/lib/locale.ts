import { isKnownCountryCode, type CountryCode } from '@feedforward/shared';
import * as Localization from 'expo-localization';

/**
 * Device region, used only as a *starting point* for the country picker —
 * never assumed correct, and never a hardcoded fallback (e.g. always GB).
 * Returns null — forcing manual selection — if the device doesn't report a
 * region, or reports one libphonenumber-js doesn't have calling-code data
 * for.
 */
export function getDeviceCountryCode(): CountryCode | null {
  try {
    const region = Localization.getLocales()[0]?.regionCode;
    if (region && isKnownCountryCode(region)) {
      return region;
    }
  } catch {
    // expo-localization can throw in some environments (e.g. SSR).
  }
  return null;
}

/** ISO 639-1/639-2 language subtag, e.g. "en". Best-effort, for future localisation. */
export function getDeviceLanguageCode(): string | null {
  try {
    return Localization.getLocales()[0]?.languageCode ?? null;
  } catch {
    return null;
  }
}
