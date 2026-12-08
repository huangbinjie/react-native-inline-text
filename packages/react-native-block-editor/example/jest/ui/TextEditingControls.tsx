/**
 * @author huangbinjie <7148809+huangbinjie@users.noreply.github.com>
 * @date 2026-12-08
 * @description Test host exposes editor commands through mockable presentation slots.
 */
import React from 'react';
import { useFocusedRegionData } from 'react-native-block-editor/editor/core/context/EditorBlockRegistryContext';
import type { TextControlsProps } from 'react-native-block-editor/controls';
import type { EditorTextBlockData } from 'react-native-block-editor/text';
import { EditorTextToolbar } from './EditorTextToolbar';
import { EditorTypographyDrawer } from './EditorTypographyDrawer';

export function TextEditingControls({
  commands,
  toolbar,
  uniformBlockStyle,
  enrichedStyleState,
  visible,
  onClose,
  onEditColor,
  onIndent,
  onSelectAlign,
}: TextControlsProps) {
  const { focusedData: regionData } = useFocusedRegionData();
  const focusedData = regionData as EditorTextBlockData | null;
  return (
    <>
      <EditorTextToolbar {...toolbar} />
      <EditorTypographyDrawer
        activeHeading={focusedData?.heading ?? null}
        activeListType={focusedData?.listType ?? null}
        activeQuote={focusedData?.blockQuote === true}
        appliedInlineStyle={
          toolbar.fallbackFocusedData?.appliedInlineStyle ??
          focusedData?.appliedInlineStyle
        }
        selectedStyle={focusedData?.style ?? null}
        uniformBlockStyle={uniformBlockStyle}
        enrichedStyleState={enrichedStyleState}
        onClose={onClose}
        onEditColor={onEditColor}
        onIndent={() => onIndent(1)}
        onOutdent={() => onIndent(-1)}
        onSelectAlign={onSelectAlign}
        onSelectFontFamily={commands.handleSelectTypographyFontFamily}
        onSelectFontSize={commands.handleSelectTypographyFontSize}
        onSelectPreset={commands.handleSelectTypographyPreset}
        onToggleBold={commands.handleTypographyToggleBold}
        onToggleItalic={commands.handleTypographyToggleItalic}
        onToggleStrikethrough={commands.handleTypographyToggleStrikethrough}
        onToggleUnderline={commands.handleTypographyToggleUnderline}
        onToggleBulletList={commands.handleToggleTypographyBulletList}
        onToggleNumberList={commands.handleToggleTypographyNumberList}
        onToggleQuote={commands.handleToggleTypographyQuote}
        visible={visible}
      />
    </>
  );
}
