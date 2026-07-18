import { getCountries, getCountryCallingCode, type CountryCode } from "libphonenumber-js/mobile";

export type { CountryCode };

export interface CountryOption {
  code: CountryCode;
  name: string;
  flag: string;
  callingCode: string;
}

/**
 * Converts an ISO 3166-1 alpha-2 code to its flag emoji by mapping each
 * letter to a Unicode regional indicator symbol — no image assets or flag
 * dataset needed.
 */
function flagFromCountryCode(code: string): string {
  return String.fromCodePoint(
    ...code
      .toUpperCase()
      .split("")
      .map((char) => 127397 + char.charCodeAt(0))
  );
}

let regionDisplayNames: Intl.DisplayNames | null | undefined;

/**
 * `Intl.DisplayNames` gives country names without bundling a names dataset.
 * Hedged with a try/catch: Hermes' Intl support has historically been
 * incomplete on older Expo SDKs. Falls back to the raw code (e.g. "GB")
 * if unavailable, which is still usable, just less friendly.
 */
function getRegionDisplayNames(): Intl.DisplayNames | null {
  if (regionDisplayNames !== undefined) return regionDisplayNames;
  try {
    regionDisplayNames = new Intl.DisplayNames(["en"], { type: "region" });
  } catch {
    regionDisplayNames = null;
  }
  return regionDisplayNames;
}

let cachedCountryOptions: CountryOption[] | null = null;

/** All countries libphonenumber-js has calling-code data for, sorted by name. */
export function getCountryOptions(): CountryOption[] {
  if (cachedCountryOptions) return cachedCountryOptions;

  const displayNames = getRegionDisplayNames();
  cachedCountryOptions = getCountries()
    .map((code) => ({
      code,
      name: displayNames?.of(code) ?? code,
      flag: flagFromCountryCode(code),
      callingCode: `+${getCountryCallingCode(code)}`,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return cachedCountryOptions;
}

export function isKnownCountryCode(code: string): code is CountryCode {
  return (getCountries() as string[]).includes(code);
}

export function getCallingCodeForCountry(code: CountryCode): string {
  return `+${getCountryCallingCode(code)}`;
}
