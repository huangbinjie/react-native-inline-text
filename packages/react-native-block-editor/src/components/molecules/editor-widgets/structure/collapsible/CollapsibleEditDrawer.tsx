/**
 * @author 黄斌杰
 * @date 2026-11-11
 * @description Collapsible settings form. Only Update commits the draft to the widget.
 */
import { useBoolean } from 'ahooks';
import { Suspense, lazy, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';

import { PencilLineIcon } from "../../../../atoms/icons/PencilLineIcon";
import { Column, Row } from "../../../../atoms/layout/index";
import { AppPressable } from "../../../../atoms/ui/AppPressable";
import { AppSwitch } from "../../../../atoms/ui/AppSwitch";
import { Typography } from "../../../../atoms/ui/Typography";
import { DropdownContainer } from "../../../DropdownContainer";
import { AppDrawer } from "../../../app-drawer/AppDrawer";
import { normalizeHexInput } from "../../../colorPickerValue";
import { FooterButtons } from "../../../footer/FooterButtons";
import { colors, sizes } from "../../../../../themes/appTheme";

import { useDefaultWidgetStyles } from '../../shared/defaultWidgetStyles';
import { CollapsibleToggleIcon } from './CollapsibleToggleIcon';

export interface CollapsibleEditSession {
  buttonType?: string | null;
  showDivider: boolean;
  dividerColor?: string;
  update(
    buttonType: CollapsibleButtonType,
    showDivider: boolean,
    dividerColor: string | undefined,
  ): void;
}

const BUTTON_OPTIONS = ['Plus', 'Arrow'] as const;
type CollapsibleButtonType = (typeof BUTTON_OPTIONS)[number];

// Web origin/release: apps/web-common/components-ui/lexical/components/drawer/
// RichTextConfigurationDrawer.tsx:55–76; plugin/collapsible/form/
// CollapsibleSectionConfigurationForm.tsx:222–237.
const DRAWER_WIDTH = 500;
const DRAWER_HEIGHT = 420;
const DIVIDER_COLOR_LABEL = 'Divider color';
const EMPTY_RECENT_COLORS: string[] = [];
const ColorPickerDrawer = lazy(async () => ({
  default: (await import("../../../ColorPickerDrawer"))
    .ColorPickerDrawer,
}));

export function CollapsibleEditDrawer({
  visible,
  onClose,
  session,
}: {
  visible: boolean;
  onClose: () => void;
  session: CollapsibleEditSession;
}) {
  const { t } = useTranslation();
  const widgetStyles = useDefaultWidgetStyles();
  const defaultDividerColor = widgetStyles.dividerColor ?? colors.shades[300];
  const [buttonType, setButtonType] = useState<CollapsibleButtonType>(
    session.buttonType === 'Arrow' ? 'Arrow' : 'Plus',
  );
  const [showDivider, setShowDivider] = useState(session.showDivider);
  const [dividerColor, setDividerColor] = useState(session.dividerColor);
  const [pickerColor, setPickerColor] = useState<string>();
  const [pickerOpen, { set: setPickerOpen }] = useBoolean(false);
  const swatchColor = dividerColor ?? defaultDividerColor;

  return (
    <>
      <AppDrawer
        visible={visible}
        onClose={onClose}
        title={t('event:EditCollapsible')}
        width={DRAWER_WIDTH}
        height={DRAWER_HEIGHT}
        container={ScrollView}
        footer={
          <FooterButtons
            onPress={() => {
              session.update(buttonType, showDivider, dividerColor);
              onClose();
            }}
          >
            {t('Update')}
          </FooterButtons>
        }
      >
        <Column gap={sizes.md}>
          <Column gap={sizes.sm}>
            <Typography variant="body2" weight={700}>
              Collapse buttons
            </Typography>
            <DropdownContainer
              matchTriggerWidth
              containerStyle={styles.selectContainer}
              triggerStyle={styles.select}
              label={<ButtonOption buttonType={buttonType} />}
              items={BUTTON_OPTIONS.map(option => ({
                id: option,
                title: option,
                content: <ButtonOption buttonType={option} />,
                selected: option === buttonType,
                onPress: () => setButtonType(option),
              }))}
            />
          </Column>
          <Row
            crossAxisAlignment="center"
            mainAxisAlignment="end"
            gap={sizes.sm}
          >
            <Typography variant="body2" weight={700}>
              Show divider
            </Typography>
            <AppSwitch
              accessibilityLabel="Show divider"
              value={showDivider}
              onValueChange={setShowDivider}
            />
          </Row>
          {/* Web: plugin/collapsible/form/CollapsibleSectionDividerColorPicker.tsx:5–13. */}
          {showDivider && (
            <Column gap={sizes.sm}>
              <Typography variant="body2" weight={700}>
                {DIVIDER_COLOR_LABEL}
              </Typography>
              <AppPressable
                accessibilityRole="button"
                accessibilityLabel={DIVIDER_COLOR_LABEL}
                onPress={() => {
                  setPickerColor(swatchColor);
                  setPickerOpen(true);
                }}
                style={[styles.swatch, { backgroundColor: swatchColor }]}
              >
                <View style={styles.editIcon}>
                  <PencilLineIcon size={12} />
                </View>
              </AppPressable>
            </Column>
          )}
        </Column>
      </AppDrawer>
      {pickerColor !== undefined && (
        <Suspense fallback={null}>
          <ColorPickerDrawer
            visible={visible && pickerOpen}
            title={DIVIDER_COLOR_LABEL}
            color={pickerColor}
            existingColor={dividerColor ?? null}
            recentColors={EMPTY_RECENT_COLORS}
            onChangeColor={setPickerColor}
            onClose={() => setPickerOpen(false)}
            onSubmit={color => {
              // Web: plugin/collapsible/CollapsibleSectionConfigurationDrawer.tsx:29–39.
              setDividerColor(
                color === normalizeHexInput(defaultDividerColor)
                  ? undefined
                  : color,
              );
              setPickerOpen(false);
            }}
            onRemove={() => {
              setDividerColor(undefined);
              setPickerOpen(false);
            }}
          />
        </Suspense>
      )}
    </>
  );
}

function ButtonOption({ buttonType }: { buttonType: CollapsibleButtonType }) {
  return (
    <Row crossAxisAlignment="center" gap={sizes.sm}>
      <View style={styles.iconPair}>
        <CollapsibleToggleIcon buttonType={buttonType} open={false} size={16} />
        <CollapsibleToggleIcon buttonType={buttonType} open size={16} />
      </View>
      <Typography variant="body2" weight={600}>
        {buttonType}
      </Typography>
    </Row>
  );
}

const styles = StyleSheet.create({
  selectContainer: { alignSelf: 'stretch' },
  select: { minHeight: 44 },
  iconPair: {
    backgroundColor: colors.shades[100],
    borderRadius: 6,
    flexDirection: 'row',
    gap: sizes.xs,
    padding: sizes.xs,
  },
  swatch: {
    width: sizes.xxl,
    height: sizes.xxl,
    borderRadius: sizes.sm,
    borderWidth: 1,
    borderColor: colors.shades[200],
    overflow: 'hidden',
  },
  editIcon: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 19,
    height: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white.a100,
    borderTopLeftRadius: sizes.sm,
    borderWidth: 1,
    borderColor: colors.shades[200],
  },
});
