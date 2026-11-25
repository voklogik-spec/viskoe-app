export type LogoVariant = 'default' | 'kawaii'

/** Viskoe has a single logo variant. */
export function useLogoVariant(_allowVariants = true): LogoVariant {
  return 'default'
}
