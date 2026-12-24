import {useState} from 'react'
import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'
import {useNavigation} from '@react-navigation/native'
import {type NativeStackScreenProps} from '@react-navigation/native-stack'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'

import {useGetTimeAgo} from '#/lib/hooks/useTimeAgo'
import {
  type CommonNavigatorParams,
  type NavigationProp,
} from '#/lib/routes/types'
import {cleanError} from '#/lib/strings/errors'
import {type AdminReport, useWhisperFetch} from '#/lib/whisper/api'
import {useSession} from '#/state/session'
import {atoms as a, useTheme} from '#/alf'
import {Admonition} from '#/components/Admonition'
import {Button, ButtonText} from '#/components/Button'
import * as Layout from '#/components/Layout'
import {Loader} from '#/components/Loader'
import * as Prompt from '#/components/Prompt'
import * as Toast from '#/components/Toast'
import {Text} from '#/components/Typography'

type Action = 'dismiss' | 'hide' | 'suspend'

type Props = NativeStackScreenProps<CommonNavigatorParams, 'AdminReports'>
export function AdminReportsScreen(_props: Props) {
  const {t: l} = useLingui()
  const t = useTheme()
  const call = useWhisperFetch()
  const {currentAccount} = useSession()
  const queryClient = useQueryClient()
  const [status, setStatus] = useState<'open' | 'resolved'>('open')
  const key = ['admin-reports', currentAccount?.did, status]
  const {data, isLoading, error, refetch, isFetching} = useQuery({
    queryKey: key,
    queryFn: () =>
      call<{reports: AdminReport[]; open: number}>(
        'GET',
        `/admin/reports?status=${status}`,
      ),
    refetchInterval: 60_000,
  })
  const resolve = useMutation({
    mutationFn: ({id, action}: {id: string; action: Action}) =>
      call<{ok: true; onServer: boolean}>(
        'POST',
        `/admin/reports/${id}/resolve`,
        {action},
      ),
    onSuccess: (_r, {action}) => {
      Toast.show(
        action === 'hide'
          ? l`Visk hidden`
          : action === 'suspend'
            ? l`Account suspended`
            : l`Report dismissed`,
        {type: 'success'},
      )
      void queryClient.invalidateQueries({queryKey: ['admin-reports']})
      void queryClient.invalidateQueries({queryKey: ['admin-stats']})
    },
    onError: e => Toast.show(cleanError(e), {type: 'error'}),
  })

  return (
    <Layout.Screen testID="AdminReportsScreen">
      <Layout.Header.Outer>
        <Layout.Header.BackButton />
        <Layout.Header.Content>
          <Layout.Header.TitleText>
            <Trans>Reports</Trans>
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
        <View style={[a.flex_row, a.gap_sm, a.px_lg, a.pt_lg]}>
          <Button
            label={l`Open reports`}
            size="small"
            color={status === 'open' ? 'primary' : 'secondary'}
            onPress={() => setStatus('open')}>
            <ButtonText>
              <Trans>To review</Trans>
            </ButtonText>
          </Button>
          <Button
            label={l`Resolved reports`}
            size="small"
            color={status === 'resolved' ? 'primary' : 'secondary'}
            onPress={() => setStatus('resolved')}>
            <ButtonText>
              <Trans>Resolved</Trans>
            </ButtonText>
          </Button>
        </View>
        {isLoading ? (
          <View style={[a.py_5xl, a.align_center]}>
            <Loader size="xl" />
          </View>
        ) : error || !data ? (
          <View style={[a.p_lg]}>
            <Admonition type="error">
              {error ? cleanError(error) : l`Could not load the reports.`}
            </Admonition>
          </View>
        ) : !data.reports.length ? (
          <Text
            style={[
              a.p_xl,
              a.text_md,
              a.text_center,
              t.atoms.text_contrast_medium,
            ]}>
            {status === 'open' ? (
              <Trans>No reports to review. All quiet.</Trans>
            ) : (
              <Trans>No resolved reports yet.</Trans>
            )}
          </Text>
        ) : (
          <View style={[a.p_lg, a.gap_md]}>
            {data.reports.map(r => (
              <ReportCard
                key={r.id}
                report={r}
                busy={resolve.isPending}
                onAction={action => resolve.mutate({id: r.id, action})}
              />
            ))}
          </View>
        )}
      </Layout.Content>
    </Layout.Screen>
  )
}

function ReportCard({
  report: r,
  busy,
  onAction,
}: {
  report: AdminReport
  busy: boolean
  onAction: (a: Action) => void
}) {
  const {t: l} = useLingui()
  const t = useTheme()
  const navigation = useNavigation<NavigationProp>()
  const getTimeAgo = useGetTimeAgo()
  const hidePrompt = Prompt.usePromptControl()
  const suspendPrompt = Prompt.usePromptControl()

  const openSubject = () => {
    if (r.subject.uri) {
      const rkey = r.subject.uri.split('/').pop() || ''
      navigation.navigate('PostThread', {name: r.subject.did, rkey})
    } else {
      navigation.navigate('Profile', {name: r.subject.did})
    }
  }

  return (
    <View
      style={[
        a.p_md,
        a.gap_sm,
        a.rounded_md,
        a.border,
        t.atoms.border_contrast_low,
      ]}>
      <View style={[a.flex_row, a.justify_between, a.align_center]}>
        <Text style={[a.text_md, a.font_bold, {color: '#B42318'}]}>
          {r.reason}
        </Text>
        <Text style={[a.text_xs, t.atoms.text_contrast_medium]}>
          {getTimeAgo(r.createdAt, new Date())}
        </Text>
      </View>
      <Button label={l`Open what was reported`} onPress={openSubject}>
        <View
          style={[
            a.flex_1,
            a.p_sm,
            a.rounded_sm,
            t.atoms.bg_contrast_25,
            a.gap_2xs,
          ]}>
          <Text style={[a.text_sm, a.font_bold]}>
            @{r.subject.handle}
            {!r.subject.hostedHere && (
              <Text
                style={[
                  a.text_xs,
                  a.font_normal,
                  t.atoms.text_contrast_medium,
                ]}>
                {' '}
                <Trans>(not on Viskoé’s server)</Trans>
              </Text>
            )}
          </Text>
          {r.subject.uri ? (
            <Text style={[a.text_sm, a.leading_snug]} numberOfLines={6}>
              {r.subject.text ?? l`(this Visk could not be loaded)`}
            </Text>
          ) : (
            <Text style={[a.text_sm, t.atoms.text_contrast_medium]}>
              <Trans>The whole account was reported.</Trans>
            </Text>
          )}
        </View>
      </Button>
      {!!r.details && (
        <Text style={[a.text_sm, a.leading_snug, t.atoms.text_contrast_high]}>
          “{r.details}”
        </Text>
      )}
      <Text style={[a.text_xs, t.atoms.text_contrast_medium]}>
        <Trans>Reported by @{r.reporter.handle}</Trans>
      </Text>
      {r.status === 'open' ? (
        <View style={[a.flex_row, a.flex_wrap, a.gap_sm, a.pt_xs]}>
          {!!r.subject.uri && (
            <Button
              label={l`Hide this Visk`}
              size="small"
              color="primary"
              disabled={busy}
              onPress={hidePrompt.open}>
              <ButtonText>
                <Trans>Hide Visk</Trans>
              </ButtonText>
            </Button>
          )}
          <Button
            label={l`Suspend this account`}
            size="small"
            color="negative"
            disabled={busy}
            onPress={suspendPrompt.open}>
            <ButtonText>
              <Trans>Suspend account</Trans>
            </ButtonText>
          </Button>
          <Button
            label={l`Dismiss this report`}
            size="small"
            color="secondary"
            disabled={busy}
            onPress={() => onAction('dismiss')}>
            <ButtonText>
              <Trans>Dismiss</Trans>
            </ButtonText>
          </Button>
        </View>
      ) : (
        <Text style={[a.text_sm, a.font_bold, t.atoms.text_contrast_medium]}>
          {r.action === 'hide' ? (
            <Trans>Visk hidden</Trans>
          ) : r.action === 'suspend' ? (
            <Trans>Account suspended</Trans>
          ) : (
            <Trans>Dismissed</Trans>
          )}
        </Text>
      )}
      <Prompt.Basic
        control={hidePrompt}
        title={l`Hide this Visk?`}
        description={l`It will no longer appear in Viskoé for anyone.`}
        confirmButtonCta={l`Hide Visk`}
        onConfirm={() => onAction('hide')}
      />
      <Prompt.Basic
        control={suspendPrompt}
        title={l`Suspend @${r.subject.handle}?`}
        description={
          r.subject.hostedHere
            ? l`They will no longer be able to sign in, and their Visks disappear from Viskoé.`
            : l`This account is hosted elsewhere (for example Bluesky), so Viskoé can’t close it. The reported Visk is hidden, and the account is put on Viskoé’s blocked list.`
        }
        confirmButtonCta={l`Suspend`}
        confirmButtonColor="negative"
        onConfirm={() => onAction('suspend')}
      />
    </View>
  )
}
