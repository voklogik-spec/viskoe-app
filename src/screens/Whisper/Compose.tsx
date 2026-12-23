import {useState} from 'react'
import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'
import {useNavigation} from '@react-navigation/native'
import {type NativeStackScreenProps} from '@react-navigation/native-stack'
import {countGraphemes} from 'unicode-segmenter/grapheme'

import {
  type CommonNavigatorParams,
  type NavigationProp,
} from '#/lib/routes/types'
import {SHAPE_NAME} from '#/lib/whisper/api'
import {useWhisperGroupsQuery} from '#/state/queries/whisper-groups'
import {useProfilesByDid} from '#/state/queries/whisper-profiles'
import {useSendWhisperMutation} from '#/state/queries/whispers'
import {atoms as a, useTheme} from '#/alf'
import {Admonition} from '#/components/Admonition'
import {Button, ButtonText} from '#/components/Button'
import * as TextField from '#/components/forms/TextField'
import * as Layout from '#/components/Layout'
import {Loader} from '#/components/Loader'
import * as Toast from '#/components/Toast'
import {Text} from '#/components/Typography'
import {ShapeBadge, ShapeSeats} from '#/components/whisper/Shapes'

const MAX = 140

type Props = NativeStackScreenProps<CommonNavigatorParams, 'WhisperCompose'>
export function WhisperComposeScreen({route}: Props) {
  const {t: l} = useLingui()
  const t = useTheme()
  const navigation = useNavigation<NavigationProp>()
  const {data: groups, isLoading} = useWhisperGroupsQuery()
  const group = groups?.find(g => g.id === route.params.groupId)
  const {data: profiles} = useProfilesByDid(
    group?.members.map(m => m.did) ?? [],
  )
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const send = useSendWhisperMutation()
  const length = countGraphemes(text)
  const tooLong = length > MAX

  const onSend = async () => {
    if (!group) return
    setError(null)
    try {
      const res = await send.mutateAsync({groupId: group.id, text: text.trim()})
      Toast.show(l`Whisper sent`, {type: 'success'})
      navigation.replace('WhisperThread', {id: res.whisper.id})
    } catch (e) {
      setError(e instanceof Error ? e.message : l`Something went wrong`)
    }
  }

  return (
    <Layout.Screen testID="WhisperComposeScreen">
      <Layout.Header.Outer>
        <Layout.Header.BackButton />
        <Layout.Header.Content>
          <Layout.Header.TitleText>
            <Trans>Whisper</Trans>
          </Layout.Header.TitleText>
        </Layout.Header.Content>
        <Layout.Header.Slot />
      </Layout.Header.Outer>
      <Layout.Content>
        {isLoading ? (
          <View style={[a.py_5xl, a.align_center]}>
            <Loader size="xl" />
          </View>
        ) : !group ? (
          <View style={[a.p_lg]}>
            <Admonition type="error">
              <Trans>This group no longer exists.</Trans>
            </Admonition>
          </View>
        ) : (
          <View style={[a.p_lg, a.gap_lg]}>
            <View style={[a.flex_row, a.align_center, a.gap_md]}>
              <ShapeBadge shape={group.shape} size={44} />
              <View style={[a.flex_1]}>
                <Text style={[a.text_lg, a.font_bold]} numberOfLines={1}>
                  {group.name}
                </Text>
                <Text style={[a.text_sm, t.atoms.text_contrast_medium]}>
                  <Trans>
                    Only these {group.members.length} Viskers will see it ·{' '}
                    {SHAPE_NAME[group.shape]}
                  </Trans>
                </Text>
              </View>
              <Button
                label={l`Edit group`}
                size="small"
                variant="ghost"
                color="secondary"
                onPress={() =>
                  navigation.navigate('WhisperGroupEdit', {id: group.id})
                }>
                <ButtonText>
                  <Trans>Edit</Trans>
                </ButtonText>
              </Button>
            </View>

            {group.members.length === 0 ? (
              <Admonition type="warning">
                <Trans>
                  Add Viskers to this group before you Whisper to it.
                </Trans>
              </Admonition>
            ) : (
              <ShapeSeats
                shape={group.shape}
                size={group.shape === 'triacontagon' ? 220 : 180}
                seats={group.members.map(m => ({
                  did: m.did,
                  seat: m.seat,
                  avatar: profiles?.get(m.did)?.avatar,
                }))}
              />
            )}

            <View style={[a.gap_xs]}>
              <TextField.Root isInvalid={tooLong}>
                <TextField.Input
                  label={l`Your Whisper`}
                  placeholder={l`Whisper something…`}
                  value={text}
                  onChangeText={setText}
                  multiline
                  numberOfLines={4}
                  autoFocus
                />
              </TextField.Root>
              <Text
                style={[
                  a.text_sm,
                  a.text_right,
                  tooLong
                    ? {color: t.palette.negative_500}
                    : t.atoms.text_contrast_medium,
                ]}>
                {MAX - length}
              </Text>
            </View>

            {error && <Admonition type="error">{error}</Admonition>}

            <Button
              label={l`Send Whisper`}
              color="primary"
              size="large"
              disabled={
                send.isPending ||
                tooLong ||
                !text.trim() ||
                group.members.length === 0
              }
              onPress={() => void onSend()}>
              <ButtonText>
                {send.isPending ? (
                  <Trans>Sending…</Trans>
                ) : (
                  <Trans>Send Whisper</Trans>
                )}
              </ButtonText>
            </Button>
          </View>
        )}
      </Layout.Content>
    </Layout.Screen>
  )
}
