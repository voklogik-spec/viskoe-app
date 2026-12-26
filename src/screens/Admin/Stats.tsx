import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'
import {useNavigation} from '@react-navigation/native'
import {type NativeStackScreenProps} from '@react-navigation/native-stack'
import {useQuery} from '@tanstack/react-query'

import {useGetTimeAgo} from '#/lib/hooks/useTimeAgo'
import {
  type CommonNavigatorParams,
  type NavigationProp,
} from '#/lib/routes/types'
import {cleanError} from '#/lib/strings/errors'
import {type AdminStats, useWhisperFetch} from '#/lib/whisper/api'
import {useSession} from '#/state/session'
import {atoms as a, useTheme} from '#/alf'
import {Admonition} from '#/components/Admonition'
import {Button, ButtonText} from '#/components/Button'
import * as Layout from '#/components/Layout'
import {Loader} from '#/components/Loader'
import {Text} from '#/components/Typography'

const VIOLET = '#7C3AED'

function Stat({n, label}: {n: number; label: string}) {
  const t = useTheme()
  return (
    <View
      style={[
        a.flex_1,
        a.p_md,
        a.rounded_md,
        a.align_center,
        t.atoms.bg_contrast_25,
      ]}>
      <Text style={[a.text_3xl, a.font_bold, {color: VIOLET}]}>{n}</Text>
      <Text style={[a.text_sm, a.text_center, t.atoms.text_contrast_medium]}>
        {label}
      </Text>
    </View>
  )
}

type Props = NativeStackScreenProps<CommonNavigatorParams, 'AdminStats'>
export function AdminStatsScreen(_props: Props) {
  const {t: l} = useLingui()
  const t = useTheme()
  const navigation = useNavigation<NavigationProp>()
  const call = useWhisperFetch()
  const {currentAccount} = useSession()
  const getTimeAgo = useGetTimeAgo()
  const {data, isLoading, error, refetch, isFetching} = useQuery({
    queryKey: ['admin-stats', currentAccount?.did],
    queryFn: () => call<AdminStats>('GET', '/admin/stats'),
    refetchInterval: 60_000,
  })

  return (
    <Layout.Screen testID="AdminStatsScreen">
      <Layout.Header.Outer>
        <Layout.Header.BackButton />
        <Layout.Header.Content>
          <Layout.Header.TitleText>
            <Trans>Viskoé admin</Trans>
          </Layout.Header.TitleText>
        </Layout.Header.Content>
        <Layout.Header.Slot>
          <Button
            label={l`Refresh`}
            size="small"
            variant="ghost"
            color="secondary"
            disabled={isFetching}
            onPress={() => void refetch()}>
            <ButtonText>
              <Trans>Refresh</Trans>
            </ButtonText>
          </Button>
        </Layout.Header.Slot>
      </Layout.Header.Outer>
      <Layout.Content>
        {isLoading ? (
          <View style={[a.py_5xl, a.align_center]}>
            <Loader size="xl" />
          </View>
        ) : error || !data ? (
          <View style={[a.p_lg]}>
            <Admonition type="error">
              {error ? cleanError(error) : l`Could not load the admin page.`}
            </Admonition>
          </View>
        ) : (
          <View style={[a.p_lg, a.gap_xl]}>
            <Button
              label={l`Open reports`}
              onPress={() => navigation.navigate('AdminReports')}>
              {({hovered, pressed}) => (
                <View
                  style={[
                    a.flex_1,
                    a.flex_row,
                    a.justify_between,
                    a.align_center,
                    a.p_md,
                    a.rounded_md,
                    {
                      backgroundColor: data.openReports ? '#FEF3F2' : undefined,
                      borderWidth: 1,
                      borderColor: data.openReports ? '#FECDCA' : '#E4E2EE',
                    },
                    (hovered || pressed) && {opacity: 0.85},
                  ]}>
                  <Text style={[a.text_md, a.font_bold]}>
                    <Trans>Reports</Trans>
                  </Text>
                  <Text
                    style={[
                      a.text_md,
                      a.font_bold,
                      {
                        color: data.openReports
                          ? '#B42318'
                          : t.atoms.text_contrast_medium.color,
                      },
                    ]}>
                    {data.openReports ? (
                      <Trans>{data.openReports} to review ›</Trans>
                    ) : (
                      <Trans>None to review ›</Trans>
                    )}
                  </Text>
                </View>
              )}
            </Button>
            <Button
              label={l`Business access`}
              color="secondary"
              size="large"
              onPress={() => navigation.navigate('AdminBusiness')}>
              <ButtonText>
                <Trans>Business access ›</Trans>
              </ButtonText>
            </Button>
            <View style={[a.flex_row, a.gap_sm]}>
              <Stat n={data.total} label={l`members`} />
              <Stat n={data.day} label={l`last 24 hours`} />
              <Stat n={data.week} label={l`last 7 days`} />
            </View>

            <View style={[a.gap_sm]}>
              <Text style={[a.text_lg, a.font_bold]}>
                <Trans>Invite codes</Trans>
              </Text>
              {data.codes.map(c => (
                <View key={c.code} style={[a.gap_xs]}>
                  <View style={[a.flex_row, a.justify_between]}>
                    <Text style={[a.text_md, a.font_bold]}>{c.code}</Text>
                    <Text style={[a.text_md, t.atoms.text_contrast_medium]}>
                      {c.used}/{c.places}
                    </Text>
                  </View>
                  <View
                    style={[
                      a.rounded_full,
                      t.atoms.bg_contrast_50,
                      {height: 6},
                    ]}>
                    <View
                      style={[
                        a.rounded_full,
                        {
                          height: 6,
                          width: `${Math.min(100, (c.used / Math.max(1, c.places)) * 100)}%`,
                          backgroundColor: VIOLET,
                        },
                      ]}
                    />
                  </View>
                </View>
              ))}
            </View>

            <View style={[a.gap_xs]}>
              <Text style={[a.text_lg, a.font_bold, a.pb_xs]}>
                <Trans>Newest members</Trans>
              </Text>
              {data.newest.map(m => (
                <Button
                  key={m.did}
                  label={l`Open profile of ${m.handle}`}
                  onPress={() => navigation.navigate('Profile', {name: m.did})}>
                  {({hovered, pressed}) => (
                    <View
                      style={[
                        a.flex_1,
                        a.flex_row,
                        a.justify_between,
                        a.py_sm,
                        a.border_b,
                        t.atoms.border_contrast_low,
                        (hovered || pressed) && t.atoms.bg_contrast_25,
                      ]}>
                      <View style={[a.flex_1]}>
                        <Text style={[a.text_md]} numberOfLines={1}>
                          @{m.handle}
                        </Text>
                        {m.code && (
                          <Text
                            style={[a.text_xs, t.atoms.text_contrast_medium]}>
                            {m.code}
                          </Text>
                        )}
                      </View>
                      <Text style={[a.text_sm, t.atoms.text_contrast_medium]}>
                        {m.joinedAt ? getTimeAgo(m.joinedAt, new Date()) : ''}
                      </Text>
                    </View>
                  )}
                </Button>
              ))}
            </View>
          </View>
        )}
      </Layout.Content>
    </Layout.Screen>
  )
}
