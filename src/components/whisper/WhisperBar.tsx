import {ScrollView, View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'
import {useNavigation} from '@react-navigation/native'

import {type NavigationProp} from '#/lib/routes/types'
import {planAllows, SHAPE_NAME, SHAPES} from '#/lib/whisper/api'
import {useBusinessQuery} from '#/state/queries/business'
import {useWhisperGroupsQuery} from '#/state/queries/whisper-groups'
import {useUnreadWhispersQuery} from '#/state/queries/whispers'
import {atoms as a, useTheme} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import {Text} from '#/components/Typography'
import {ShapeBadge} from '#/components/whisper/Shapes'
import {device, useStorage} from '#/storage'

/**
 * Home-screen row under "What's your Visk?": your Whisper groups as their
 * shapes, then a faint "+" shape for each kind of group you can create.
 */
export function WhisperBar() {
  const {t: l} = useLingui()
  const t = useTheme()
  const navigation = useNavigation<NavigationProp>()
  const {data: groups, error} = useWhisperGroupsQuery()
  const {data: unread = 0} = useUnreadWhispersQuery()
  const {data: business} = useBusinessQuery()
  const [introSeen = false, setIntroSeen] = useStorage(device, [
    'whisperIntroSeen',
  ])
  if (error) return null // e.g. an account that is not hosted on Viskoe

  return (
    <View style={[a.border_b, t.atoms.border_contrast_low, a.py_sm]}>
      {!introSeen && (
        <View
          style={[
            a.mx_lg,
            a.mb_sm,
            a.p_md,
            a.rounded_md,
            a.gap_xs,
            {
              backgroundColor: '#F5F3FF',
              borderWidth: 1,
              borderColor: '#DDD6FE',
            },
          ]}>
          <Text style={[a.text_md, a.font_bold, {color: '#4C1D95'}]}>
            <Trans>Tutti or Whisper: you choose who hears you</Trans>
          </Text>
          <Text style={[a.text_sm, a.leading_snug, t.atoms.text_contrast_high]}>
            <Trans>
              A Visk above goes to everyone (Tutti). A Whisper goes only to a
              small group of your Viskers, the people who follow you. Tap a
              shape below to make a group: a Losange holds 4 and is free.
            </Trans>
          </Text>
          <Text style={[a.text_sm, a.leading_snug, t.atoms.text_contrast_high]}>
            <Trans>
              Each person's seat lights up when they open your Whisper. When
              everyone has opened it, the shape unfolds.
            </Trans>
          </Text>
          <Button
            label={l`Close the Whisper introduction`}
            size="small"
            color="primary"
            style={[a.self_start, a.mt_xs]}
            onPress={() => setIntroSeen(true)}>
            <ButtonText>
              <Trans>Got it</Trans>
            </ButtonText>
          </Button>
        </View>
      )}
      <View style={[a.flex_row, a.align_center, a.px_lg, a.pb_xs]}>
        <Text style={[a.text_sm, a.font_bold, t.atoms.text_contrast_medium]}>
          <Trans>Whisper</Trans>
        </Text>
        <View style={[a.flex_1]} />
        <Button
          label={l`Open your Whispers`}
          size="tiny"
          variant="ghost"
          color={unread > 0 ? 'primary' : 'secondary'}
          onPress={() => navigation.navigate('WhispersInbox')}>
          <ButtonText>
            {unread > 0 ? (
              <Trans>Whispers · {unread} new</Trans>
            ) : (
              <Trans>Whispers</Trans>
            )}
          </ButtonText>
        </Button>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[a.px_md, a.gap_xs]}>
        {(groups ?? []).map(g => (
          <Button
            key={g.id}
            label={l`Whisper to ${g.name}`}
            onPress={() =>
              navigation.navigate('WhisperCompose', {groupId: g.id})
            }>
            <View style={[a.align_center, a.gap_2xs, a.px_xs, {width: 76}]}>
              <ShapeBadge shape={g.shape} size={44} />
              <Text style={[a.text_xs, a.font_bold]} numberOfLines={1}>
                {g.name}
              </Text>
            </View>
          </Button>
        ))}
        {SHAPES.map(s => (
          <Button
            key={s}
            label={l`New ${SHAPE_NAME[s]}`}
            onPress={() =>
              planAllows(business, s)
                ? navigation.navigate('WhisperGroupEdit', {id: 'new', shape: s})
                : navigation.navigate('Business')
            }>
            <View
              style={[
                a.align_center,
                a.gap_2xs,
                a.px_xs,
                {width: 76, opacity: 0.6},
              ]}>
              <ShapeBadge shape={s} size={44} filled={false} />
              <Text
                style={[a.text_xs, t.atoms.text_contrast_medium]}
                numberOfLines={1}>
                + {SHAPE_NAME[s]}
              </Text>
            </View>
          </Button>
        ))}
      </ScrollView>
    </View>
  )
}
