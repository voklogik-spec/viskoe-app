import Svg, {G, Path, Rect, type SvgProps} from 'react-native-svg'

import {WORDMARK} from '#/view/icons/Logotype'

/**
 * Viskoe header badge: an iris pill (#6D28D9) holding the white mark and
 * "viskoé" wordmark (lilac #E9D5FF accent on the é), with a luminous lilac
 * breath curve (#C4B5FD) on top.
 * White on #6D28D9 is about 7:1 contrast.
 */
const PILL = '#6D28D9'
const LILAC = '#C4B5FD'
const ACCENT = '#E9D5FF'
const W = 340
const H = 122
const ratio = H / W

export function ViskoeBadge({
  width = 120,
  ...rest
}: {width?: number} & Omit<SvgProps, 'width' | 'height'>) {
  return (
    <Svg
      fill="none"
      viewBox={`0 0 ${W} ${H}`}
      accessibilityRole="image"
      accessibilityLabel="Viskoe"
      accessibilityHint=""
      {...rest}
      width={width}
      height={width * ratio}>
      <Path
        d="M148 17C157 5 183 5 192 17"
        stroke={LILAC}
        strokeWidth={5}
        strokeLinecap="round"
      />
      <Rect x={0} y={22} width={W} height={100} rx={50} fill={PILL} />
      <G transform="translate(28 37) scale(0.3723) translate(-14 -8)">
        <Path
          d="M61 162.5A78 78 0 1 0 32.5 134L22 186Z"
          stroke="#FFFFFF"
          strokeWidth={13}
          strokeLinejoin="round"
        />
        <Path
          d="M46 62L79 62L100 120L121 62L154 62L115 156L85 156Z"
          fill="#FFFFFF"
        />
        <Path
          d="M82 62C87 38 113 38 118 62"
          stroke={LILAC}
          strokeWidth={9}
          strokeLinecap="round"
        />
      </G>
      <G transform="translate(108 97) scale(0.068)">
        <Path fill="#FFFFFF" d={WORDMARK} />
        <Rect
          x={2662}
          y={-800}
          width={88}
          height={220}
          rx={44}
          fill={ACCENT}
          transform="rotate(38 2706 -690)"
        />
      </G>
    </Svg>
  )
}
