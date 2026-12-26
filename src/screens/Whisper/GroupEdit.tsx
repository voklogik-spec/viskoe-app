import {useEffect, useMemo, useState} from 'react'
import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'
import {useNavigation} from '@react-navigation/native'
import {type NativeStackScreenProps} from '@react-navigation/native-stack'

import {
  type CommonNavigatorParams,
  type NavigationProp,
} from '#/lib/routes/types'
import {sanitizeHandle} from '#/lib/strings/handles'
import {
  type Shape,
  SHAPE_CAPACITY,
  SHAPE_NAME,
  SHAPES,
  WhisperError,
} from '#/lib/whisper/api'
import {useProfilesQuery} from '#/state/queries/profile'
import {useProfileFollowersQuery} from '#/state/queries/profile-followers'
import {
  useDeleteWhisperGroupMutation,
  useSaveWhisperGroupMutation,
  useWhisperGroupsQuery,
} from '#/state/queries/whisper-groups'
import {useSession} from '#/state/session'
import {UserAvatar} from '#/view/com/util/UserAvatar'
import {atoms as a, useTheme} from '#/alf'
import {Admonition} from '#/components/Admonition'
import {Button, ButtonText} from '#/components/Button'
import {useDialogControl} from '#/components/Dialog'
import * as TextField from '#/components/forms/TextField'
import * as Layout from '#/components/Layout'
import {Loader} from '#/components/Loader'
import * as Prompt from '#/components/Prompt'
import * as Toast from '#/components/Toast'
import {Text} from '#/components/Typography'
import {ShapeBadge, ShapeSeats} from '#/components/whisper/Shapes'

type Props = NativeStackScreenProps<CommonNavigatorParams, 'WhisperGroupEdit'>
export function WhisperGroupEditScreen({route}: Props) {
  const {t: l} = useLingui()
  const t = useTheme()
  const navigation = useNavigation<NavigationProp>()
  const {currentAccount} = useSession()
  const isNew = !route.params?.id || route.params.id === 'new'
  const {data: groups} = useWhisperGroupsQuery()
  const existing = isNew
    ? undefined
    : groups?.find(g => g.id === route.params.id)

  const [shape, setShape] = useState<Shape>(route.params?.shape ?? 'losange')
  const [name, setName] = useState('')
  const [members, setMembers] = useState<string[]>([])
  const [loaded, setLoaded] = useState(isNew)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (existing && !loaded) {
      setShape(existing.shape)
      setName(existing.name)
      setMembers(existing.members.map(m => m.did))
      setLoaded(true)
    }
  }, [existing, loaded])

  const capacity = SHAPE_CAPACITY[shape]
  const followersQuery = useProfileFollowersQuery(currentAccount?.did)
  const followers = useMemo(
    () => followersQuery.data?.pages.flatMap(p => p.followers) ?? [],
    [followersQuery.data],
  )
  const {data: memberProfiles} = useProfilesQuery({
    handles: members,
    maintainData: true,
  })
  const profileByDid = useMemo(() => {
    const map = new Map<
      string,
      {did: string; avatar?: string; handle: string; displayName?: string}
    >()
    for (const p of followers) map.set(p.did, p)
    for (const p of memberProfiles?.profiles ?? []) map.set(p.did, p)
    return map
  }, [followers, memberProfiles])

  const save = useSaveWhisperGroupMutation()
  const del = useDeleteWhisperGroupMutation()
  const deleteControl = useDialogControl()

  const toggle = (did: string) => {
    setError(null)
    setMembers(m =>
      m.includes(did)
        ? m.filter(x => x !== did)
        : m.length >= capacity
          ? m
          : [...m, did],
    )
  }

  const onSave = async () => {
    setError(null)
    try {
      const res = await save.mutateAsync({
        id: isNew ? undefined : route.params.id,
        shape,
        name: name.trim() || SHAPE_NAME[shape],
        members,
      })
      const others = res.alsoInOtherGroups
        .map(d => profileByDid.get(d)?.handle)
        .filter(Boolean)
      if (others.length) {
        Toast.show(
          l`Saved. Also in another of your groups: ${others.map(h => '@' + h).join(', ')}`,
        )
      } else {
        Toast.show(l`Group saved`, {type: 'success'})
      }
      navigation.goBack()
    } catch (e) {
      if (e instanceof WhisperError && e.code === 'NotAVisker') {
        const who = (e.dids ?? []).map(d => profileByDid.get(d)?.handle ?? d)
        setError(
          l`Only your Viskers can join your groups. Not your Viskers: ${who.join(', ')}`,
        )
      } else if (e instanceof WhisperError && e.code === 'PlanRequired') {
        navigation.navigate('Business')
      } else if (e instanceof WhisperError && e.code === 'GroupLimit') {
        setError(
          l`You have reached the limit of business groups for your plan. Delete a group, or write to us to talk about more.`,
        )
      } else {
        setError(e instanceof Error ? e.message : l`Something went wrong`)
      }
    }
  }

  const onDelete = async () => {
    if (isNew) return
    await del.mutateAsync(route.params.id)
    Toast.show(l`Group deleted`)
    navigation.goBack()
  }

  if (!loaded) {
    return (
      <Layout.Screen>
        <Layout.Center style={[a.py_5xl, a.align_center]}>
          <Loader size="xl" />
        </Layout.Center>
      </Layout.Screen>
    )
  }

  return (
    <Layout.Screen testID="WhisperGroupEditScreen">
      <Layout.Header.Outer>
        <Layout.Header.BackButton />
        <Layout.Header.Content>
          <Layout.Header.TitleText>
            {isNew ? <Trans>New group</Trans> : <Trans>Edit group</Trans>}
          </Layout.Header.TitleText>
        </Layout.Header.Content>
        <Layout.Header.Slot />
      </Layout.Header.Outer>
      <Layout.Content>
        <View style={[a.p_lg, a.gap_xl]}>
          {isNew && (
            <View style={[a.gap_sm]}>
              <Text style={[a.text_md, a.font_bold]}>
                <Trans>Shape</Trans>
              </Text>
              <View style={[a.flex_row, a.gap_sm]}>
                {SHAPES.map(s => (
                  <Button
                    key={s}
                    label={SHAPE_NAME[s]}
                    style={[a.flex_1]}
                    onPress={() => {
                      setShape(s)
                      setMembers(m => m.slice(0, SHAPE_CAPACITY[s]))
                    }}>
                    <View
                      style={[
                        a.flex_1,
                        a.align_center,
                        a.gap_xs,
                        a.py_md,
                        a.rounded_md,
                        a.border,
                        shape === s
                          ? {borderColor: '#7C3AED', borderWidth: 2}
                          : t.atoms.border_contrast_low,
                      ]}>
                      <ShapeBadge shape={s} size={40} />
                      <Text style={[a.text_sm, a.font_bold]}>
                        {SHAPE_NAME[s]}
                      </Text>
                    </View>
                  </Button>
                ))}
              </View>
            </View>
          )}

          <View style={[a.gap_sm]}>
            <Text style={[a.text_md, a.font_bold]}>
              <Trans>Name</Trans>
            </Text>
            <TextField.Root>
              <TextField.Input
                label={l`Group name`}
                placeholder={l`Family, Work, Best friends…`}
                value={name}
                onChangeText={setName}
                maxLength={64}
              />
            </TextField.Root>
          </View>

          <ShapeSeats
            shape={shape}
            size={shape === 'triacontagon' ? 280 : 240}
            seats={members.map(did => ({
              did,
              avatar: profileByDid.get(did)?.avatar,
            }))}
          />

          <View style={[a.gap_sm]}>
            <Text style={[a.text_md, a.font_bold]}>
              <Trans>Choose from your Viskers</Trans>
            </Text>
            <Text style={[a.text_sm, t.atoms.text_contrast_medium]}>
              {shape === 'losange' ? (
                <Trans>Seats fill top, right, left, then bottom.</Trans>
              ) : (
                <Trans>Seats fill clockwise from the top.</Trans>
              )}
            </Text>
            {followersQuery.isLoading ? (
              <Loader />
            ) : !followers.length ? (
              <Text style={[a.text_sm, t.atoms.text_contrast_medium]}>
                <Trans>
                  Nobody follows you yet. When people follow you, they become
                  your Viskers and you can add them here.
                </Trans>
              </Text>
            ) : (
              followers.map(p => {
                const seat = members.indexOf(p.did)
                const full = seat < 0 && members.length >= capacity
                return (
                  <Button
                    key={p.did}
                    label={p.displayName || p.handle}
                    disabled={full}
                    onPress={() => toggle(p.did)}>
                    <View
                      style={[
                        a.flex_1,
                        a.flex_row,
                        a.align_center,
                        a.gap_md,
                        a.py_sm,
                        full && {opacity: 0.4},
                      ]}>
                      <UserAvatar type="user" size={40} avatar={p.avatar} />
                      <View style={[a.flex_1]}>
                        <Text
                          style={[a.text_md, a.font_bold]}
                          numberOfLines={1}>
                          {p.displayName || p.handle}
                        </Text>
                        <Text
                          style={[a.text_sm, t.atoms.text_contrast_medium]}
                          numberOfLines={1}>
                          {sanitizeHandle(p.handle, '@')}
                        </Text>
                      </View>
                      <View
                        style={[
                          a.rounded_full,
                          a.align_center,
                          a.justify_center,
                          {
                            width: 28,
                            height: 28,
                            backgroundColor:
                              seat >= 0 ? '#7C3AED' : 'transparent',
                            borderWidth: seat >= 0 ? 0 : 1.5,
                            borderColor: '#C4B5FD',
                          },
                        ]}>
                        {seat >= 0 && (
                          <Text
                            style={[
                              a.text_sm,
                              a.font_bold,
                              {color: '#FFFFFF'},
                            ]}>
                            {seat + 1}
                          </Text>
                        )}
                      </View>
                    </View>
                  </Button>
                )
              })
            )}
            {followersQuery.hasNextPage && (
              <Button
                label={l`Show more Viskers`}
                variant="ghost"
                color="secondary"
                onPress={() => void followersQuery.fetchNextPage()}>
                <ButtonText>
                  <Trans>Show more Viskers</Trans>
                </ButtonText>
              </Button>
            )}
          </View>

          {error && <Admonition type="error">{error}</Admonition>}

          <Button
            label={l`Save group`}
            color="primary"
            size="large"
            disabled={save.isPending}
            onPress={() => void onSave()}>
            <ButtonText>
              {save.isPending ? (
                <Trans>Saving…</Trans>
              ) : (
                <Trans>Save group</Trans>
              )}
            </ButtonText>
          </Button>

          {!isNew && (
            <Button
              label={l`Delete group`}
              color="negative"
              variant="ghost"
              size="large"
              onPress={() => deleteControl.open()}>
              <ButtonText>
                <Trans>Delete group</Trans>
              </ButtonText>
            </Button>
          )}
        </View>
      </Layout.Content>
      <Prompt.Basic
        control={deleteControl}
        title={l`Delete this group?`}
        description={l`Whispers sent to this group will be deleted too. This can't be undone.`}
        onConfirm={() => void onDelete()}
        confirmButtonCta={l`Delete`}
        confirmButtonColor="negative"
      />
    </Layout.Screen>
  )
}
