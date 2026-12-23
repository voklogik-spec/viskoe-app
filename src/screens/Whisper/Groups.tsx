import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'
import {useNavigation} from '@react-navigation/native'
import {type NativeStackScreenProps} from '@react-navigation/native-stack'

import {
  type CommonNavigatorParams,
  type NavigationProp,
} from '#/lib/routes/types'
import {cleanError} from '#/lib/strings/errors'
import {SHAPE_NAME} from '#/lib/whisper/api'
import {useWhisperGroupsQuery} from '#/state/queries/whisper-groups'
import {atoms as a, useTheme} from '#/alf'
import {Admonition} from '#/components/Admonition'
import {Button, ButtonIcon, ButtonText} from '#/components/Button'
import {PlusLarge_Stroke2_Corner0_Rounded as PlusIcon} from '#/components/icons/Plus'
import * as Layout from '#/components/Layout'
import {Loader} from '#/components/Loader'
import {Text} from '#/components/Typography'
import {ShapeBadge} from '#/components/whisper/Shapes'

type Props = NativeStackScreenProps<CommonNavigatorParams, 'WhisperGroups'>
export function WhisperGroupsScreen({}: Props) {
  const {t: l} = useLingui()
  const t = useTheme()
  const navigation = useNavigation<NavigationProp>()
  const {data: groups, isLoading, error} = useWhisperGroupsQuery()

  return (
    <Layout.Screen testID="WhisperGroupsScreen">
      <Layout.Header.Outer>
        <Layout.Header.BackButton />
        <Layout.Header.Content>
          <Layout.Header.TitleText>
            <Trans>Whisper groups</Trans>
          </Layout.Header.TitleText>
        </Layout.Header.Content>
        <Layout.Header.Slot />
      </Layout.Header.Outer>
      <Layout.Content>
        <View style={[a.p_lg, a.gap_lg]}>
          <Text
            style={[a.text_md, a.leading_snug, t.atoms.text_contrast_medium]}>
            <Trans>
              Whisper to a group instead of everyone. A Losange holds 4 of your
              Viskers, a Decagon 10 and a Triacontagon 30.
            </Trans>
          </Text>
          <Button
            label={l`New group`}
            color="primary"
            size="large"
            onPress={() =>
              navigation.navigate('WhisperGroupEdit', {id: 'new'})
            }>
            <ButtonIcon icon={PlusIcon} />
            <ButtonText>
              <Trans>New group</Trans>
            </ButtonText>
          </Button>

          {isLoading ? (
            <View style={[a.py_xl, a.align_center]}>
              <Loader size="xl" />
            </View>
          ) : error ? (
            <Admonition type="error">{cleanError(error)}</Admonition>
          ) : !groups?.length ? (
            <Text
              style={[
                a.text_md,
                a.text_center,
                a.py_xl,
                t.atoms.text_contrast_medium,
              ]}>
              <Trans>You don't have any groups yet.</Trans>
            </Text>
          ) : (
            <View style={[a.gap_sm]}>
              {groups.map(g => (
                <Button
                  key={g.id}
                  label={l`Edit ${g.name}`}
                  onPress={() =>
                    navigation.navigate('WhisperGroupEdit', {id: g.id})
                  }>
                  {({hovered, pressed}) => (
                    <View
                      style={[
                        a.flex_1,
                        a.flex_row,
                        a.align_center,
                        a.gap_md,
                        a.p_md,
                        a.rounded_md,
                        a.border,
                        t.atoms.border_contrast_low,
                        (hovered || pressed) && t.atoms.bg_contrast_25,
                      ]}>
                      <ShapeBadge shape={g.shape} size={44} />
                      <View style={[a.flex_1]}>
                        <Text
                          style={[a.text_md, a.font_bold]}
                          numberOfLines={1}>
                          {g.name}
                        </Text>
                        <Text style={[a.text_sm, t.atoms.text_contrast_medium]}>
                          {SHAPE_NAME[g.shape]} · {g.members.length}/
                          {g.capacity}
                        </Text>
                      </View>
                    </View>
                  )}
                </Button>
              ))}
            </View>
          )}
        </View>
      </Layout.Content>
    </Layout.Screen>
  )
}
