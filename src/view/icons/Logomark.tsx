import Svg, {Path, type PathProps, type SvgProps} from 'react-native-svg'

import {usePalette} from '#/lib/hooks/usePalette'

// Viskoe mark (single colour).
const ratio = 188 / 172

const BUBBLE = 'M61 162.5A78 78 0 1 0 32.5 134L22 186Z'
const V = 'M46 62L79 62L100 120L121 62L154 62L115 156L85 156Z'
const WAVES = [
  'M90 70C93 54 107 54 110 70',
  'M82 62C87 38 113 38 118 62',
  'M74 54C80 22 120 22 126 54',
]

export function Logomark({
  fill,
  ...rest
}: {fill?: PathProps['fill']} & SvgProps) {
  const pal = usePalette('default')
  // @ts-expect-error it's fiiiiine
  const size = parseInt(rest.width || 32)
  const color = fill || pal.text.color

  return (
    <Svg
      fill="none"
      viewBox="14 8 172 188"
      {...rest}
      width={size}
      height={Number(size) * ratio}>
      <Path
        d={BUBBLE}
        stroke={color}
        strokeWidth={11}
        strokeLinejoin="round"
        fill="none"
      />
      <Path d={V} fill={color} />
      {WAVES.map((d, i) => (
        <Path
          key={d}
          d={d}
          stroke={color}
          strokeWidth={6.5}
          strokeLinecap="round"
          strokeOpacity={1 - i * 0.2}
          fill="none"
        />
      ))}
    </Svg>
  )
}
