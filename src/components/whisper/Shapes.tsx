import {View} from 'react-native'
import Svg, {Polygon, Text as SvgText} from 'react-native-svg'

import {type Shape, SHAPE_CAPACITY} from '#/lib/whisper/api'
import {UserAvatar} from '#/view/com/util/UserAvatar'
import {Logotype} from '#/view/icons/Logotype'
import {atoms as a, useTheme} from '#/alf'
import {Text} from '#/components/Typography'

const VIOLET = '#7C3AED'
const LILAC = '#EDE9FE'
const PLUM = '#4C1D95'

/** Corner points of a shape inside a size x size box, first corner at the top, clockwise. */
function corners(shape: Shape, size: number, inset: number) {
  const n = SHAPE_CAPACITY[shape]
  const c = size / 2
  const r = size / 2 - inset
  return Array.from({length: n}, (_, i) => {
    const angle = -Math.PI / 2 + (i * 2 * Math.PI) / n
    return {x: c + r * Math.cos(angle), y: c + r * Math.sin(angle)}
  })
}

/**
 * Seat positions. On a Losange the seats are filled top, right, left, bottom.
 * On the larger shapes they run clockwise from the top.
 */
export function seatPoints(shape: Shape, size: number, inset: number) {
  const pts = corners(shape, size, inset)
  if (shape === 'losange') return [pts[0], pts[1], pts[3], pts[2]]
  return pts
}

/** The shape with its capacity written inside: the badge for a group. */
export function ShapeBadge({
  shape,
  size = 40,
  filled = true,
}: {
  shape: Shape
  size?: number
  filled?: boolean
}) {
  const pts = corners(shape, size, 2)
    .map(p => `${p.x},${p.y}`)
    .join(' ')
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <Polygon
        points={pts}
        fill={filled ? LILAC : 'none'}
        stroke={VIOLET}
        strokeWidth={size > 30 ? 1.8 : 1.4}
        strokeLinejoin="round"
      />
      <SvgText
        x={size / 2}
        y={size / 2 + size * 0.13}
        fontSize={size * (SHAPE_CAPACITY[shape] >= 10 ? 0.32 : 0.38)}
        fontWeight="600"
        fill={PLUM}
        textAnchor="middle">
        {String(SHAPE_CAPACITY[shape])}
      </SvgText>
    </Svg>
  )
}

/** The shape drawn large, with each member's avatar sitting on their seat. */
export function ShapeSeats({
  shape,
  seats,
  size = 240,
  centerLabel,
}: {
  shape: Shape
  /** `seat` is 1-based; when missing, seats fill in list order. `opened`
   * false dims the avatar (a Whisper not opened yet); true rings it. */
  seats: {did: string; avatar?: string; seat?: number; opened?: boolean}[]
  size?: number
  centerLabel?: string
}) {
  const t = useTheme()
  const n = SHAPE_CAPACITY[shape]
  if (seats.length > 0 && seats.every(m => m.opened === true)) {
    return <ShapeComplete seats={seats} size={size} />
  }
  const seatSize = n <= 4 ? 44 : n <= 10 ? 36 : 22
  const inset = seatSize / 2 + 2
  const outline = corners(shape, size, inset)
    .map(p => `${p.x},${p.y}`)
    .join(' ')
  const points = seatPoints(shape, size, inset)
  const bySeat = new Map(seats.map((m, i) => [(m.seat ?? i + 1) - 1, m]))
  return (
    <View style={[{width: size, height: size}, a.self_center]}>
      <Svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        style={{position: 'absolute'}}>
        <Polygon
          points={outline}
          fill={LILAC}
          fillOpacity={0.5}
          stroke={VIOLET}
          strokeWidth={2}
          strokeDasharray="6 5"
          strokeLinejoin="round"
        />
      </Svg>
      {points.map((p, i) => {
        const member = bySeat.get(i)
        return (
          <View
            key={i}
            style={[
              a.absolute,
              a.rounded_full,
              a.align_center,
              a.justify_center,
              {
                left: p.x - seatSize / 2,
                top: p.y - seatSize / 2,
                width: seatSize,
                height: seatSize,
                backgroundColor: member
                  ? undefined
                  : t.atoms.bg.backgroundColor,
                borderWidth: member ? 0 : 1.5,
                borderColor: '#C4B5FD',
                borderStyle: 'dashed',
              },
            ]}>
            {member ? (
              <View
                style={[
                  a.rounded_full,
                  member.opened === false && {opacity: 0.3},
                  member.opened === true && {
                    borderWidth: 2.5,
                    borderColor: VIOLET,
                    padding: 1,
                  },
                ]}>
                <UserAvatar
                  type="user"
                  size={member.opened === true ? seatSize - 7 : seatSize}
                  avatar={member.avatar}
                />
              </View>
            ) : n <= 10 ? (
              <Text style={[a.text_xs, {color: PLUM}]}>{i + 1}</Text>
            ) : null}
          </View>
        )
      })}
      <View style={[a.absolute, a.inset_0, a.align_center, a.justify_center]}>
        <Text style={[a.text_2xl, a.font_bold, {color: PLUM}]}>
          {centerLabel ?? `${seats.length}/${n}`}
        </Text>
      </View>
    </View>
  )
}

/**
 * Everyone opened the Whisper: the shape unfolds into a straight line of
 * Viskers, with the viskoé wordmark above it.
 */
function ShapeComplete({
  seats,
  size,
}: {
  seats: {did: string; avatar?: string; seat?: number}[]
  size: number
}) {
  const ordered = [...seats].sort((x, y) => (x.seat ?? 0) - (y.seat ?? 0))
  const gap = 6
  const avatar = Math.max(
    18,
    Math.min(
      44,
      Math.floor((size + 40 - gap * (ordered.length - 1)) / ordered.length),
    ),
  )
  return (
    <View
      style={[
        a.self_center,
        a.align_center,
        a.justify_center,
        a.gap_md,
        {minHeight: size * 0.75},
      ]}>
      <Logotype width={Math.min(160, size * 0.6)} />
      <View
        style={[
          a.flex_row,
          a.flex_wrap,
          a.justify_center,
          {gap, maxWidth: size + 40},
        ]}>
        {ordered.map(m => (
          <View
            key={m.did}
            style={[
              a.rounded_full,
              {borderWidth: 2.5, borderColor: VIOLET, padding: 1},
            ]}>
            <UserAvatar type="user" size={avatar - 7} avatar={m.avatar} />
          </View>
        ))}
      </View>
      <View
        style={[
          {
            height: 3,
            width: Math.min(size + 40, ordered.length * (avatar + gap)),
            backgroundColor: VIOLET,
            borderRadius: 2,
          },
        ]}
      />
    </View>
  )
}
