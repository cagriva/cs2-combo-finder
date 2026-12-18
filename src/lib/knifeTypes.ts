export const POPULAR_KNIFE_TYPES = [
  'Karambit',
  'Butterfly Knife',
  'M9 Bayonet',
  'Talon Knife',
  'Skeleton Knife',
  'Bayonet',
  'Stiletto Knife',
] as const;

export const OTHER_KNIFE_TYPES = [
  'Nomad Knife',
  'Ursus Knife',
  'Huntsman Knife',
  'Flip Knife',
  'Classic Knife',
  'Falchion Knife',
  'Bowie Knife',
  'Paracord Knife',
  'Survival Knife',
  'Kukri Knife',
  'Gut Knife',
  'Shadow Daggers',
  'Navaja Knife',
] as const;

export const KNIFE_TYPES = [
  ...POPULAR_KNIFE_TYPES,
  ...OTHER_KNIFE_TYPES,
] as const;

export type KnifeTypeName = (typeof KNIFE_TYPES)[number];

const KNIFE_TYPE_SET = new Set<string>(KNIFE_TYPES);

/** Type guard verifying that a string is one of the 20 supported CS2 knife models. */
export function isValidKnifeType(value: string): value is KnifeTypeName {
  return KNIFE_TYPE_SET.has(value);
}
