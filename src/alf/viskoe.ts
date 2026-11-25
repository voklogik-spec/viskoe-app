import {type Theme} from '@bsky.app/alf'

import {web} from '#/alf/util/platform'

/**
 * Viskoe frosted-glass surface for sticky headers on web:
 * airy white at 85% with a soft blur. Dark themes keep their solid surface.
 */
export function frostedHeader(t: Theme) {
  if (t.name !== 'light') return t.atoms.bg
  return [
    {backgroundColor: 'rgba(255, 255, 255, 0.85)'},
    web({
      backdropFilter: 'blur(14px) saturate(140%)',
      WebkitBackdropFilter: 'blur(14px) saturate(140%)',
    }),
  ]
}
