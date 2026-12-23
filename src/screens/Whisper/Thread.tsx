import {useEffect, useRef, useState} from 'react'
import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'
import {useNavigation} from '@react-navigation/native'
import {type NativeStackScreenProps} from '@react-navigation/native-stack'
import {countGraphemes} from 'unicode-segmenter/grapheme'

import {useGetTimeAgo} from '#/lib/hooks/useTimeAgo'
import {
  type CommonNavigatorParams,
  type NavigationProp,
} from '#/lib/routes/types'
import {cleanError} from '#/lib/strings/errors'
import {SHAPE_NAME} from '#/lib/whisper/api'
import {useProfilesByDid} from '#/state/queries/whisper-profiles'
import {
  useDeleteWhisperMutation,
  useDeleteWhisperReplyMutation,
  useOpenWhisperMutation,
  useReplyWhisperMutation,
  useWhisperQuery,
} from '#/state/queries/whispers'
import {useSession} from '#/state/session'
import {UserAvatar} from '#/view/com/util/UserAvatar'
import {atoms as a, useTheme} from '#/alf'
import {Admonition} from '#/components/Admonition'
import {Button, ButtonText} from '#/components/Button'
import * as TextField from '#/components/forms/TextField'
import * as Layout from '#/components/Layout'
import {Loader} from '#/components/Loader'
import * as Prompt from '#/components/Prompt'
import * as Toast from '#/components/Toast'
import {Text} from '#/components/Typography'
import {WhisperPushCard} from '#/components/whisper/PushCard'
import {ShapeSeats} from '#/components/whisper/Shapes'

const MAX = 140

type Props = NativeStackScreenProps<CommonNavigatorParams, 'WhisperThread'>
export function WhisperThreadScreen({route}: Props) {
  const {id} = route.params
  const {t: l} = useLingui()
  const t = useTheme()
  const navigation = useNavigation<NavigationProp>()
  const {currentAccount} = useSession()
  const getTimeAgo = useGetTimeAgo()
  const {data, isLoading, error} = useWhisperQuery(id)
  const open = useOpenWhisperMutation()
  const reply = useReplyWhisperMutation(id)
  const delReply = useDeleteWhisperReplyMutation(id)
  const del = useDeleteWhisperMutation()
  const deletePrompt = Prompt.usePromptControl()
  const [text, setText] = useState('')
  const opened = useRef(false)

  const whisper = data?.whisper
  const replies = data?.replies ?? []
  const mine = whisper?.author === currentAccount?.did
  const {data: profiles} = useProfilesByDid(
    whisper
      ? [
          whisper.author,
          ...whisper.seats.map(s => s.did),
          ...replies.map(r => r.author),
        ]
      : [],
  )

  // Opening the Whisper lights your seat on the shape.
  useEffect(() => {
    if (!whisper || mine || opened.current) return
    const seat = whisper.seats.find(s => s.did === currentAccount?.did)
    if (seat && !seat.openedAt) {
      opened.current = true
      open.mutate(whisper.id)
    }
  }, [whisper, mine, currentAccount?.did, open])

  const length = countGraphemes(text)
  const onReply = async () => {
    try {
      await reply.mutateAsync(text.trim())
      setText('')
    } catch (e) {
      Toast.show(cleanError(e), {type: 'error'})
    }
  }

  const openedCount = whisper?.seats.filter(s => s.openedAt).length ?? 0
  const author = whisper ? profiles?.get(whisper.author) : undefined

  return (
    <Layout.Screen testID="WhisperThreadScreen">
      <Layout.Header.Outer>
        <Layout.Header.BackButton />
        <Layout.Header.Content>
          <Layout.Header.TitleText>
            <Trans>Whisper</Trans>
          </Layout.Header.TitleText>
        </Layout.Header.Content>
        <Layout.Header.Slot>
          {mine && (
            <Button
              label={l`Delete Whisper`}
              size="small"
              variant="ghost"
              color="negative"
              onPress={deletePrompt.open}>
              <ButtonText>
                <Trans>Delete</Trans>
              </ButtonText>
            </Button>
          )}
        </Layout.Header.Slot>
      </Layout.Header.Outer>
      <Layout.Content>
        {isLoading ? (
          <View style={[a.py_5xl, a.align_center]}>
            <Loader size="xl" />
          </View>
        ) : error || !whisper ? (
          <View style={[a.p_lg]}>
            <Admonition type="error">
              {error
                ? cleanError(error)
                : l`This Whisper is no longer available.`}
            </Admonition>
          </View>
        ) : (
          <View style={[a.p_lg, a.gap_lg]}>
            <View style={[a.flex_row, a.gap_md]}>
              <UserAvatar type="user" size={44} avatar={author?.avatar} />
              <View style={[a.flex_1, a.gap_xs]}>
                <Text style={[a.text_md, a.font_bold]}>
                  {author?.displayName || author?.handle || ''}
                  <Text
                    style={[
                      a.text_sm,
                      a.font_normal,
                      t.atoms.text_contrast_medium,
                    ]}>
                    {' '}
                    · {getTimeAgo(whisper.createdAt, new Date())}
                  </Text>
                </Text>
                <Text style={[a.text_lg, a.leading_snug]}>{whisper.text}</Text>
              </View>
            </View>

            <View style={[a.align_center, a.gap_sm, a.py_md]}>
              <ShapeSeats
                shape={whisper.group.shape}
                size={whisper.group.shape === 'triacontagon' ? 240 : 200}
                centerLabel={`${openedCount}/${whisper.seats.length}`}
                seats={whisper.seats.map(s => ({
                  did: s.did,
                  seat: s.seat,
                  opened: !!s.openedAt,
                  avatar: profiles?.get(s.did)?.avatar,
                }))}
              />
              <Text style={[a.text_sm, t.atoms.text_contrast_medium]}>
                {openedCount === whisper.seats.length ? (
                  <Trans>Everyone has opened it</Trans>
                ) : (
                  <Trans>
                    {openedCount} of {whisper.seats.length} opened ·{' '}
                    {SHAPE_NAME[whisper.group.shape]}
                  </Trans>
                )}
              </Text>
            </View>

            <View
              style={[
                a.gap_sm,
                a.border_t,
                a.pt_lg,
                t.atoms.border_contrast_low,
              ]}>
              {replies.map(r => {
                const p = profiles?.get(r.author)
                return (
                  <View
                    key={r.id}
                    style={[a.flex_row, a.gap_sm, a.align_start]}>
                    <UserAvatar type="user" size={30} avatar={p?.avatar} />
                    <View style={[a.flex_1]}>
                      <Text style={[a.text_sm, a.font_bold]}>
                        {p?.displayName || p?.handle || ''}
                        <Text
                          style={[
                            a.text_xs,
                            a.font_normal,
                            t.atoms.text_contrast_medium,
                          ]}>
                          {' '}
                          · {getTimeAgo(r.createdAt, new Date())}
                        </Text>
                      </Text>
                      <Text style={[a.text_md, a.leading_snug]}>{r.text}</Text>
                    </View>
                    {r.author === currentAccount?.did && (
                      <Button
                        label={l`Delete reply`}
                        size="tiny"
                        variant="ghost"
                        color="secondary"
                        onPress={() => delReply.mutate(r.id)}>
                        <ButtonText>
                          <Trans>Delete</Trans>
                        </ButtonText>
                      </Button>
                    )}
                  </View>
                )
              })}
              <TextField.Root isInvalid={length > MAX}>
                <TextField.Input
                  label={l`Reply inside the Whisper`}
                  placeholder={l`Reply inside the Whisper…`}
                  value={text}
                  onChangeText={setText}
                  multiline
                />
              </TextField.Root>
              <View style={[a.flex_row, a.justify_between, a.align_center]}>
                <Text style={[a.text_xs, t.atoms.text_contrast_medium]}>
                  <Trans>Only the people in this group see replies.</Trans>{' '}
                  {MAX - length}
                </Text>
                <Button
                  label={l`Send reply`}
                  size="small"
                  color="primary"
                  disabled={reply.isPending || !text.trim() || length > MAX}
                  onPress={() => void onReply()}>
                  <ButtonText>
                    <Trans>Reply</Trans>
                  </ButtonText>
                </Button>
              </View>
            </View>
            {!mine && <WhisperPushCard />}
          </View>
        )}
      </Layout.Content>
      <Prompt.Basic
        control={deletePrompt}
        title={l`Delete this Whisper?`}
        description={l`It disappears for everyone in the group, along with its replies.`}
        confirmButtonCta={l`Delete`}
        confirmButtonColor="negative"
        onConfirm={() => {
          del.mutate(id, {onSuccess: () => navigation.goBack()})
        }}
      />
    </Layout.Screen>
  )
}
