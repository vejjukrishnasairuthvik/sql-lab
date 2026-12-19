/**
 * One geography map for all three datasets, so a city, a country and a region
 * can never contradict each other inside the same row.
 */
export const CITY_COUNTRY: Array<[string, string]> = [
  ['Bengaluru', 'IN'],
  ['Hyderabad', 'IN'],
  ['Mumbai', 'IN'],
  ['Chennai', 'IN'],
  ['Pune', 'IN'],
  ['Austin', 'US'],
  ['Seattle', 'US'],
  ['Chicago', 'US'],
  ['Berlin', 'DE'],
  ['Munich', 'DE'],
  ['London', 'GB'],
  ['Manchester', 'GB'],
  ['Singapore', 'SG'],
  ['Toronto', 'CA'],
  ['Vancouver', 'CA'],
  ['Sydney', 'AU'],
];

/** Region -> the countries that actually sit in it. */
export const REGION_COUNTRIES: Record<string, string[]> = {
  APAC: ['IN', 'SG', 'AU'],
  EMEA: ['GB', 'DE'],
  AMER: ['US', 'CA'],
};

export function regionOf(country: string): string {
  for (const [region, countries] of Object.entries(REGION_COUNTRIES)) {
    if (countries.includes(country)) return region;
  }
  throw new Error(`No region defined for country ${country}`);
}

export const ALL_COUNTRIES: string[] = Object.values(REGION_COUNTRIES).flat();
