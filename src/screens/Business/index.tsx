import {Linking, View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'
import {type NativeStackScreenProps} from '@react-navigation/native-stack'

import {VISKOE_SUPPORT_EMAIL} from '#/lib/constants'
import {type CommonNavigatorParams} from '#/lib/routes/types'
import {cleanError} from '#/lib/strings/errors'
import {type BusinessPlan, type Shape, SHAPE_NAME} from '#/lib/whisper/api'
import {useBusinessQuery} from '#/state/queries/business'
import {useSession} from '#/state/session'
import {atoms as a, useTheme} from '#/alf'
import {Admonition} from '#/components/Admonition'
import {Button, ButtonText} from '#/components/Button'
import * as Layout from '#/components/Layout'
import {Loader} from '#/components/Loader'
import {Text} from '#/components/Typography'
import {ShapeBadge} from '#/components/whisper/Shapes'

const VIOLET = '#7C3AED'

function Plan({
  shape,
  title,
  price,
  lines,
}: {
  shape: Shape
  title: string
  price: string
  lines: string[]
}) {
  const t = useTheme()
  return (
    <View
      style={[
        a.flex_row,
        a.gap_md,
        a.p_md,
        a.rounded_md,
        a.border,
        t.atoms.border_contrast_low,
      ]}>
      <ShapeBadge shape={shape} size={44} />
      <View style={[a.flex_1, a.gap_2xs]}>
        <View style={[a.flex_row, a.justify_between, a.align_center]}>
          <Text style={[a.text_lg, a.font_bold]}>{title}</Text>
          <Text style={[a.text_md, a.font_bold, {color: VIOLET}]}>{price}</Text>
        </View>
        {lines.map(line => (
          <Text
            key={line}
            style={[a.text_sm, a.leading_snug, t.atoms.text_contrast_medium]}>
            {line}
          </Text>
        ))}
      </View>
    </View>
  )
}

type Props = NativeStackScreenProps<CommonNavigatorParams, 'Business'>
export function BusinessScreen(_props: Props) {
  const {t: l, i18n} = useLingui()
  const t = useTheme()
  const {currentAccount} = useSession()
  const {data, isLoading, error} = useBusinessQuery()
  const fc = (usd: number) =>
    data?.payment?.fcPerDollar
      ? ` · ${Math.round(usd * data.payment.fcPerDollar).toLocaleString(i18n.locale)} FC`
      : ''
  const date = (iso: string) =>
    new Date(iso).toLocaleDateString(i18n.locale, {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })

  const contact = () => {
    const subject = encodeURIComponent('Viskoé Business')
    const body = encodeURIComponent(`@${currentAccount?.handle ?? ''}\n\n`)
    void Linking.openURL(
      `mailto:${VISKOE_SUPPORT_EMAIL}?subject=${subject}&body=${body}`,
    )
  }

  const planName = (p: BusinessPlan) => SHAPE_NAME[p]

  return (
    <Layout.Screen testID="BusinessScreen">
      <Layout.Header.Outer>
        <Layout.Header.BackButton />
        <Layout.Header.Content>
          <Layout.Header.TitleText>
            <Trans>Viskoé Business</Trans>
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
          <View style={[a.p_lg, a.gap_lg]}>
            <Text
              style={[a.text_md, a.leading_snug, t.atoms.text_contrast_high]}>
              <Trans>
                Bring your customers, team or community together in larger
                private groups, to share news, products and promotions with the
                people who follow you.
              </Trans>
            </Text>

            {data.plan && (
              <View
                style={[
                  a.p_md,
                  a.rounded_md,
                  {
                    backgroundColor: '#F5F3FF',
                    borderWidth: 1,
                    borderColor: '#DDD6FE',
                  },
                ]}>
                <Text style={[a.text_md, a.font_bold, {color: '#4C1D95'}]}>
                  {data.plan.admin ? (
                    <Trans>Admin: every shape is open to you.</Trans>
                  ) : data.plan.until ? (
                    <Trans>
                      Your plan: {planName(data.plan.plan)}, until{' '}
                      {date(data.plan.until)}
                    </Trans>
                  ) : (
                    <Trans>Your plan: {planName(data.plan.plan)}</Trans>
                  )}
                </Text>
              </View>
            )}

            <View style={[a.gap_sm]}>
              <Plan
                shape="losange"
                title="Losange"
                price={l`Free`}
                lines={[
                  l`Groups of up to 4 Viskers.`,
                  l`For everyone, always.`,
                ]}
              />
              <Plan
                shape="decagon"
                title={SHAPE_NAME.decagon}
                price={l`$${data.prices.decagon.monthly} / month`}
                lines={[
                  l`Groups of up to 10 Viskers, up to ${data.groupLimit} groups.`,
                  l`$${data.prices.decagon.yearly} / year (2 months free)` +
                    fc(data.prices.decagon.monthly),
                ]}
              />
              <Plan
                shape="triacontagon"
                title={SHAPE_NAME.triacontagon}
                price={l`$${data.prices.triacontagon.monthly} / month`}
                lines={[
                  l`Groups of up to 30 Viskers, plus Décagones, up to ${data.groupLimit} groups.`,
                  l`$${data.prices.triacontagon.yearly} / year (2 months free)` +
                    fc(data.prices.triacontagon.monthly),
                ]}
              />
            </View>

            <View style={[a.gap_sm]}>
              <Text style={[a.text_lg, a.font_bold]}>
                <Trans>How to subscribe</Trans>
              </Text>
              {data.payment?.number ? (
                <View style={[a.gap_xs]}>
                  <Text style={[a.text_md, a.leading_snug]}>
                    <Trans>
                      1. Send the amount by mobile money ({data.payment.network}
                      ) to {data.payment.number}
                      {data.payment.name ? ` (${data.payment.name})` : ''}.
                    </Trans>
                  </Text>
                  <Text style={[a.text_md, a.leading_snug]}>
                    <Trans>
                      2. In the payment message, write your username: @
                      {currentAccount?.handle ?? ''}
                    </Trans>
                  </Text>
                  <Text style={[a.text_md, a.leading_snug]}>
                    <Trans>3. Your plan is switched on within 24 hours.</Trans>
                  </Text>
                  {!!data.payment.note && (
                    <Text
                      style={[
                        a.text_sm,
                        a.leading_snug,
                        t.atoms.text_contrast_medium,
                      ]}>
                      {data.payment.note}
                    </Text>
                  )}
                </View>
              ) : (
                <Text
                  style={[
                    a.text_md,
                    a.leading_snug,
                    t.atoms.text_contrast_medium,
                  ]}>
                  <Trans>
                    Mobile money payments are opening soon. Write to us and we
                    will set up your plan.
                  </Trans>
                </Text>
              )}
              <Button
                label={l`Write to Viskoé about a business plan`}
                color="secondary"
                size="large"
                onPress={contact}>
                <ButtonText>
                  <Trans>Questions? Write to us</Trans>
                </ButtonText>
              </Button>
            </View>
          </View>
        )}
      </Layout.Content>
    </Layout.Screen>
  )
}
