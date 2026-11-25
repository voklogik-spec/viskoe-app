import {forwardRef} from 'react'
import {type TextProps} from 'react-native'
import Svg, {
  Defs,
  LinearGradient,
  Path,
  type PathProps,
  Stop,
  type SvgProps,
} from 'react-native-svg'

import {flatten, useTheme} from '#/alf'

// Viskoe mark: a V inside a speech bubble with rising sound waves.
const ratio = 188 / 172

const BUBBLE = 'M61 162.5A78 78 0 1 0 32.5 134L22 186Z'
const V = 'M46 62L79 62L100 120L121 62L154 62L115 156L85 156Z'
const WAVES = [
  'M90 70C93 54 107 54 110 70',
  'M82 62C87 38 113 38 118 62',
  'M74 54C80 22 120 22 126 54',
]

type Props = {
  allowVariants?: boolean
  fill?: PathProps['fill']
  style?: TextProps['style']
} & Omit<SvgProps, 'style'>

export const Logo = forwardRef(function LogoImpl(props: Props, ref) {
  const t = useTheme()
  const {allowVariants: _allowVariants, fill, ...rest} = props
  const gradient = fill === 'sky'
  const styles = flatten(props.style)
  const _fill = gradient
    ? 'url(#viskoe)'
    : fill || styles?.color || t.palette.primary_500
  // @ts-expect-error it's fiiiiine
  const size = parseInt(rest.width || 32, 10)

  return (
    <Svg
      fill="none"
      // @ts-expect-error it's fiiiiine
      ref={ref}
      viewBox="14 8 172 188"
      accessibilityLabel="Viskoe"
      accessibilityHint=""
      {...rest}
      style={[{width: size, height: size * ratio}, styles]}>
      {gradient && (
        <Defs>
          <LinearGradient id="viskoe" x1="0" y1="1" x2="1" y2="0">
            <Stop offset="0" stopColor="#7B3FF2" stopOpacity="1" />
            <Stop offset="1" stopColor="#38B6F0" stopOpacity="1" />
          </LinearGradient>
        </Defs>
      )}
      <Path
        d={BUBBLE}
        stroke={_fill}
        strokeWidth={11}
        strokeLinejoin="round"
        fill="none"
      />
      <Path d={V} fill={_fill} />
      {WAVES.map((d, i) => (
        <Path
          key={d}
          d={d}
          stroke={_fill}
          strokeWidth={6.5}
          strokeLinecap="round"
          strokeOpacity={1 - i * 0.2}
          fill="none"
        />
      ))}
    </Svg>
  )
})
