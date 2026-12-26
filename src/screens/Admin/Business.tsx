import {useEffect, useState} from 'react'
import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'
import {type NativeStackScreenProps} from '@react-navigation/native-stack'

import {type CommonNavigatorParams} from '#/lib/routes/types'
import {cleanError} from '#/lib/strings/errors'
import {
  type BusinessGrant,
  type BusinessPlan,
  SHAPE_NAME,
} from '#/lib/whisper/api'
import {
  useAdminBusinessQuery,
  useGrantBusinessMutation,
  useRemoveBusinessMutation,
  useSavePaymentInfoMutation,
} from '#/state/queries/business'
import {atoms as a, useTheme} from '#/alf'
import {Admonition} from '#/components/Admonition'
import {Button, ButtonText} from '#/components/Button'
import * as TextField from '#/components/forms/TextField'
import * as Layout from '#/components/Layout'
import {Loader} from '#/components/Loader'
import * as Prompt from '#/components/Prompt'
import * as Toast from '#/components/Toast'
import {Text} from '#/components/Typography'

const MONTHS = [1, 6, 12]

function addMonths(from: Date, months: number) {
  const d = new Date(from)
  d.setMonth(d.getMonth() + months)
  return d
}

type Props = NativeStackScreenProps<CommonNavigatorParams, 'AdminBusiness'>
export function AdminBusinessScreen(_props: Props) {
  const {t: l} = useLingui()
  const {data, isLoading, error} = useAdminBusinessQuery()

  return (
    <Layout.Screen testID="AdminBusinessScreen">
      <Layout.Header.Outer>
        <Layout.Header.BackButton />
        <Layout.Header.Content>
          <Layout.Header.TitleText>
            <Trans>Business access</Trans>
          </Layout.Header.TitleText>
        </Layout.Header.Content>
        <Layout.Header.Slot />
      </Layout.Header.Outer>
      <Layout.Content>
        {isLoading ? (
          <View style={[a.py_5xl, a.align_center]}>
            <Loader size="xl" />
          </View>
        ) : error || !data ? (
          <View style={[a.p_lg]}>
            <Admonition type="error">
              {error ? cleanError(error) : l`Something went wrong`}
            </Admonition>
          </View>
        ) : (
          <View style={[a.p_lg, a.gap_xl]}>
            <GrantForm />
            <View style={[a.gap_sm]}>
              <Text style={[a.text_lg, a.font_bold]}>
                <Trans>Members with a plan</Trans>
              </Text>
              {data.grants.length ? (
                data.grants.map(g => <GrantRow key={g.did} grant={g} />)
              ) : (
                <Text style={[a.text_sm]}>
                  <Trans>No business plans yet.</Trans>
                </Text>
              )}
            </View>
            <PaymentForm initial={data.payment} />
          </View>
        )}
      </Layout.Content>
    </Layout.Screen>
  )
}

function GrantForm() {
  const {t: l, i18n} = useLingui()
  const t = useTheme()
  const grant = useGrantBusinessMutation()
  const [member, setMember] = useState('')
  const [plan, setPlan] = useState<BusinessPlan>('decagon')
  const [months, setMonths] = useState(1)
  const [note, setNote] = useState('')
  const until = addMonths(new Date(), months)

  const onGrant = () => {
    grant.mutate(
      {
        member: member.trim(),
        plan,
        until: until.toISOString(),
        note: note.trim(),
      },
      {
        onSuccess: () => {
          Toast.show(l`Plan given to @${member.trim().replace(/^@/, '')}`, {
            type: 'success',
          })
          setMember('')
          setNote('')
        },
        onError: e => Toast.show(cleanError(e), {type: 'error'}),
      },
    )
  }

  return (
    <View
      style={[
        a.gap_sm,
        a.p_md,
        a.rounded_md,
        a.border,
        t.atoms.border_contrast_low,
      ]}>
      <Text style={[a.text_lg, a.font_bold]}>
        <Trans>Give a plan</Trans>
      </Text>
      <TextField.Root>
        <TextField.Input
          label={l`Member's username`}
          placeholder="japhet.viskoe.com"
          value={member}
          onChangeText={setMember}
          autoCapitalize="none"
          autoCorrect={false}
        />
      </TextField.Root>
      <View style={[a.flex_row, a.gap_sm]}>
        {(['decagon', 'triacontagon'] as BusinessPlan[]).map(p => (
          <Button
            key={p}
            label={SHAPE_NAME[p]}
            size="small"
            color={plan === p ? 'primary' : 'secondary'}
            onPress={() => setPlan(p)}>
            <ButtonText>{SHAPE_NAME[p]}</ButtonText>
          </Button>
        ))}
      </View>
      <View style={[a.flex_row, a.gap_sm]}>
        {MONTHS.map(m => (
          <Button
            key={m}
            label={l`${m} months`}
            size="small"
            color={months === m ? 'primary' : 'secondary'}
            onPress={() => setMonths(m)}>
            <ButtonText>
              {m === 12 ? l`1 year` : m === 1 ? l`1 month` : l`${m} months`}
            </ButtonText>
          </Button>
        ))}
      </View>
      <TextField.Root>
        <TextField.Input
          label={l`Note (optional)`}
          placeholder={l`Paid by M-Pesa, or: founding partner`}
          value={note}
          onChangeText={setNote}
        />
      </TextField.Root>
      <Text style={[a.text_sm, t.atoms.text_contrast_medium]}>
        <Trans>
          Until{' '}
          {until.toLocaleDateString(i18n.locale, {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
          })}
        </Trans>
      </Text>
      <Button
        label={l`Give the plan`}
        color="primary"
        size="large"
        disabled={grant.isPending || !member.trim()}
        onPress={onGrant}>
        <ButtonText>
          <Trans>Give the plan</Trans>
        </ButtonText>
      </Button>
    </View>
  )
}

function GrantRow({grant: g}: {grant: BusinessGrant}) {
  const {t: l, i18n} = useLingui()
  const t = useTheme()
  const extend = useGrantBusinessMutation()
  const remove = useRemoveBusinessMutation()
  const removePrompt = Prompt.usePromptControl()
  const until = new Date(g.until)
  const date = until.toLocaleDateString(i18n.locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })

  const onExtend = () => {
    const base = g.active ? until : new Date()
    extend.mutate(
      {
        member: g.did,
        plan: g.plan,
        until: addMonths(base, 1).toISOString(),
        note: g.note,
      },
      {
        onSuccess: () => Toast.show(l`Extended by 1 month`, {type: 'success'}),
        onError: e => Toast.show(cleanError(e), {type: 'error'}),
      },
    )
  }

  return (
    <View style={[a.gap_xs, a.py_sm, a.border_b, t.atoms.border_contrast_low]}>
      <View style={[a.flex_row, a.justify_between]}>
        <Text style={[a.text_md, a.font_bold, a.flex_1]} numberOfLines={1}>
          @{g.handle}
        </Text>
        <Text style={[a.text_sm, {color: g.active ? '#067647' : '#B42318'}]}>
          {g.active ? <Trans>until {date}</Trans> : <Trans>ended {date}</Trans>}
        </Text>
      </View>
      <Text style={[a.text_sm, t.atoms.text_contrast_medium]}>
        {SHAPE_NAME[g.plan]} · <Trans>{g.groups} business groups</Trans>
        {g.note ? ` · ${g.note}` : ''}
      </Text>
      <View style={[a.flex_row, a.gap_sm]}>
        <Button
          label={l`Extend by 1 month`}
          size="tiny"
          color="secondary"
          disabled={extend.isPending}
          onPress={onExtend}>
          <ButtonText>
            <Trans>+1 month</Trans>
          </ButtonText>
        </Button>
        <Button
          label={l`Remove the plan`}
          size="tiny"
          variant="ghost"
          color="negative"
          onPress={removePrompt.open}>
          <ButtonText>
            <Trans>Remove</Trans>
          </ButtonText>
        </Button>
      </View>
      <Prompt.Basic
        control={removePrompt}
        title={l`Remove @${g.handle}'s plan?`}
        description={l`Their business groups keep working, but they can't create new ones.`}
        confirmButtonCta={l`Remove`}
        confirmButtonColor="negative"
        onConfirm={() => remove.mutate(g.did)}
      />
    </View>
  )
}

function PaymentForm({
  initial,
}: {
  initial: {
    network: string
    number: string
    name: string
    fcPerDollar: number | null
    note: string
  } | null
}) {
  const {t: l} = useLingui()
  const t = useTheme()
  const save = useSavePaymentInfoMutation()
  const [network, setNetwork] = useState(initial?.network ?? 'M-Pesa')
  const [number, setNumber] = useState(initial?.number ?? '')
  const [name, setName] = useState(initial?.name ?? '')
  const [rate, setRate] = useState(
    initial?.fcPerDollar ? String(initial.fcPerDollar) : '',
  )
  const [note, setNote] = useState(initial?.note ?? '')
  useEffect(() => {
    if (initial) {
      setNetwork(initial.network)
      setNumber(initial.number)
      setName(initial.name)
      setRate(initial.fcPerDollar ? String(initial.fcPerDollar) : '')
      setNote(initial.note)
    }
  }, [initial])

  return (
    <View
      style={[
        a.gap_sm,
        a.p_md,
        a.rounded_md,
        a.border,
        t.atoms.border_contrast_low,
      ]}>
      <Text style={[a.text_lg, a.font_bold]}>
        <Trans>How businesses pay</Trans>
      </Text>
      <Text style={[a.text_sm, t.atoms.text_contrast_medium]}>
        <Trans>
          Shown to everyone on the Viskoé Business screen. Leave the number
          empty until it is ready.
        </Trans>
      </Text>
      <TextField.Root>
        <TextField.Input
          label={l`Network (e.g. M-Pesa, Orange Money)`}
          value={network}
          onChangeText={setNetwork}
        />
      </TextField.Root>
      <TextField.Root>
        <TextField.Input
          label={l`Mobile money number`}
          value={number}
          onChangeText={setNumber}
          keyboardType="phone-pad"
        />
      </TextField.Root>
      <TextField.Root>
        <TextField.Input
          label={l`Name on the account`}
          value={name}
          onChangeText={setName}
        />
      </TextField.Root>
      <TextField.Root>
        <TextField.Input
          label={l`Congolese francs per dollar (optional)`}
          value={rate}
          onChangeText={setRate}
          keyboardType="numeric"
        />
      </TextField.Root>
      <TextField.Root>
        <TextField.Input
          label={l`Note for businesses (optional)`}
          value={note}
          onChangeText={setNote}
        />
      </TextField.Root>
      <Button
        label={l`Save how businesses pay`}
        color="secondary"
        size="large"
        disabled={save.isPending}
        onPress={() =>
          save.mutate(
            {
              network: network.trim(),
              number: number.trim(),
              name: name.trim(),
              fcPerDollar: Number(rate) || null,
              note: note.trim(),
            },
            {
              onSuccess: () => Toast.show(l`Saved`, {type: 'success'}),
              onError: e => Toast.show(cleanError(e), {type: 'error'}),
            },
          )
        }>
        <ButtonText>
          <Trans>Save</Trans>
        </ButtonText>
      </Button>
    </View>
  )
}
