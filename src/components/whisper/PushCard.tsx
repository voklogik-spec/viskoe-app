import {useState} from 'react'
import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {useWhisperPush} from '#/lib/whisper/push'
import {atoms as a, useTheme} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import {Text} from '#/components/Typography'

/** Asks to turn on "You've been Visked" notifications on this device. */
export function WhisperPushCard() {
  const {t: l} = useLingui()
  const t = useTheme()
  const {state, enable} = useWhisperPush()
  const [busy, setBusy] = useState(false)

  if (state === 'granted' || state === 'unsupported') return null

  return (
    <View
      style={[
        a.m_lg,
        a.p_md,
        a.rounded_md,
        a.gap_sm,
        {backgroundColor: '#F5F3FF', borderWidth: 1, borderColor: '#DDD6FE'},
      ]}>
      <Text style={[a.text_md, a.font_bold, {color: '#4C1D95'}]}>
        <Trans>Know when you've been Visked</Trans>
      </Text>
      {state === 'default' && (
        <>
          <Text style={[a.text_sm, a.leading_snug, t.atoms.text_contrast_high]}>
            <Trans>
              Get a notification when someone Whispers to you. It shows who it's
              from, never what it says.
            </Trans>
          </Text>
          <Button
            label={l`Turn on notifications`}
            size="small"
            color="primary"
            style={[a.self_start]}
            disabled={busy}
            onPress={() => {
              setBusy(true)
              void enable().finally(() => setBusy(false))
            }}>
            <ButtonText>
              <Trans>Turn on</Trans>
            </ButtonText>
          </Button>
        </>
      )}
      {state === 'needs-install' && (
        <Text style={[a.text_sm, a.leading_snug, t.atoms.text_contrast_high]}>
          <Trans>
            On iPhone, add Viskoé to your home screen first: tap Share, then
            “Add to Home Screen”, and open Viskoé from there.
          </Trans>
        </Text>
      )}
      {state === 'denied' && (
        <Text style={[a.text_sm, a.leading_snug, t.atoms.text_contrast_high]}>
          <Trans>
            Notifications are off for Viskoé on this device. You can turn them
            on in your phone's settings.
          </Trans>
        </Text>
      )}
    </View>
  )
}
