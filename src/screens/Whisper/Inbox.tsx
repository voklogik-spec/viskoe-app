import {useEffect, useMemo} from 'react'
import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'
import {useNavigation} from '@react-navigation/native'
import {type NativeStackScreenProps} from '@react-navigation/native-stack'

import {useGetTimeAgo} from '#/lib/hooks/useTimeAgo'
import {
  type CommonNavigatorParams,
  type NavigationProp,
} from '#/lib/routes/types'
import {cleanError} from '#/lib/strings/errors'
import {clearAppBadge} from '#/lib/whisper/push'
import {useProfilesByDid} from '#/state/queries/whisper-profiles'
import {useWhispersQuery} from '#/state/queries/whispers'
import {useSession} from '#/state/session'
import {UserAvatar} from '#/view/com/util/UserAvatar'
import {atoms as a, useTheme} from '#/alf'
import {Admonition} from '#/components/Admonition'
import {Button, ButtonText} from '#/components/Button'
import * as Layout from '#/components/Layout'
import {Loader} from '#/components/Loader'
import {Text} from '#/components/Typography'
import {WhisperPushCard} from '#/components/whisper/PushCard'
import {ShapeBadge} from '#/components/whisper/Shapes'

type Props = NativeStackScreenProps<CommonNavigatorParams, 'WhispersInbox'>
export function WhispersInboxScreen(_props: Props) {
  const {t: l} = useLingui()
  const t = useTheme()
  const navigation = useNavigation<NavigationProp>()
  const {currentAccount} = useSession()
  const getTimeAgo = useGetTimeAgo()
  const query = useWhispersQuery()
  const whispers = useMemo(
    () => query.data?.pages.flatMap(p => p.whispers) ?? [],
    [query.data],
  )
  const {data: profiles} = useProfilesByDid(whispers.map(w => w.author))
  useEffect(() => {
    if (typeof window !== 'undefined') clearAppBadge()
  }, [])

  return (
    <Layout.Screen testID="WhispersInboxScreen">
      <Layout.Header.Outer>
        <Layout.Header.BackButton />
        <Layout.Header.Content>
          <Layout.Header.TitleText>
            <Trans>Whispers</Trans>
          </Layout.Header.TitleText>
        </Layout.Header.Content>
        <Layout.Header.Slot />
      </Layout.Header.Outer>
      <Layout.Content>
        <WhisperPushCard />
        {query.isLoading ? (
          <View style={[a.py_5xl, a.align_center]}>
            <Loader size="xl" />
          </View>
        ) : query.error ? (
          <View style={[a.p_lg]}>
            <Admonition type="error">{cleanError(query.error)}</Admonition>
          </View>
        ) : !whispers.length ? (
          <Text
            style={[
              a.p_xl,
              a.text_md,
              a.text_center,
              t.atoms.text_contrast_medium,
            ]}>
            <Trans>
              No Whispers yet. When someone adds you to their Losange, Decagon
              or Triacontagon, their Whispers appear here.
            </Trans>
          </Text>
        ) : (
          <View>
            {whispers.map(w => {
              const mine = w.author === currentAccount?.did
              const mySeat = w.seats.find(s => s.did === currentAccount?.did)
              const unread = !mine && mySeat && !mySeat.openedAt
              const opened = w.seats.filter(s => s.openedAt).length
              const author = profiles?.get(w.author)
              return (
                <Button
                  key={w.id}
                  label={l`Open Whisper`}
                  onPress={() =>
                    navigation.navigate('WhisperThread', {id: w.id})
                  }>
                  {({hovered, pressed}) => (
                    <View
                      style={[
                        a.flex_1,
                        a.flex_row,
                        a.gap_md,
                        a.px_lg,
                        a.py_md,
                        a.border_b,
                        t.atoms.border_contrast_low,
                        unread && {backgroundColor: '#F5F3FF'},
                        (hovered || pressed) && t.atoms.bg_contrast_25,
                      ]}>
                      <UserAvatar
                        type="user"
                        size={42}
                        avatar={author?.avatar}
                      />
                      <View style={[a.flex_1, a.gap_2xs]}>
                        <View style={[a.flex_row, a.align_center, a.gap_xs]}>
                          <Text
                            style={[a.text_md, a.font_bold, a.flex_shrink]}
                            numberOfLines={1}>
                            {mine ? (
                              <Trans>You → {w.group.name ?? ''}</Trans>
                            ) : (
                              author?.displayName || author?.handle || ''
                            )}
                          </Text>
                          <Text
                            style={[a.text_sm, t.atoms.text_contrast_medium]}>
                            · {getTimeAgo(w.createdAt, new Date())}
                          </Text>
                          {unread && (
                            <View
                              style={[
                                a.rounded_full,
                                {
                                  width: 9,
                                  height: 9,
                                  backgroundColor: '#7C3AED',
                                },
                              ]}
                            />
                          )}
                        </View>
                        <Text
                          style={[a.text_md, a.leading_snug]}
                          numberOfLines={3}>
                          {w.text}
                        </Text>
                        <View
                          style={[
                            a.flex_row,
                            a.align_center,
                            a.gap_xs,
                            a.pt_2xs,
                          ]}>
                          <ShapeBadge shape={w.group.shape} size={20} />
                          <Text
                            style={[a.text_xs, t.atoms.text_contrast_medium]}>
                            <Trans>
                              {opened}/{w.seats.length} opened
                            </Trans>
                            {w.replyCount > 0 ? ` · ${w.replyCount} 💬` : ''}
                          </Text>
                        </View>
                      </View>
                    </View>
                  )}
                </Button>
              )
            })}
            {query.hasNextPage && (
              <Button
                label={l`Load more Whispers`}
                variant="ghost"
                color="secondary"
                style={[a.m_lg]}
                onPress={() => void query.fetchNextPage()}>
                <ButtonText>
                  <Trans>Load more</Trans>
                </ButtonText>
              </Button>
            )}
          </View>
        )}
      </Layout.Content>
    </Layout.Screen>
  )
}
