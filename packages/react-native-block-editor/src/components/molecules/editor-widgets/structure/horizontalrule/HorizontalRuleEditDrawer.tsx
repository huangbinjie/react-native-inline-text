/**
 * @author 黄斌杰
 * @date 2026-11-12
 * @description Open the shared color picker for a divider.
 */
import { Suspense, lazy, useState } from 'react';

const ColorPickerDrawer = lazy(async () => ({
  default: (await import("../../../ColorPickerDrawer"))
    .ColorPickerDrawer,
}));
const EMPTY_RECENT_COLORS: string[] = [];

export function HorizontalRuleEditDrawer({
  visible,
  onClose,
  color: initialColor,
  onSave,
}: {
  visible: boolean;
  onClose: () => void;
  color: string | null;
  onSave: (color: string | undefined) => void;
}) {
  const [color, setColor] = useState(initialColor ?? '');
  const apply = (value?: string) => {
    onSave(value);
    onClose();
  };

  return (
    <Suspense fallback={null}>
      <ColorPickerDrawer
        visible={visible}
        title="Divider color"
        color={color}
        existingColor={initialColor}
        recentColors={EMPTY_RECENT_COLORS}
        onChangeColor={setColor}
        onClose={onClose}
        onSubmit={apply}
        onRemove={() => apply()}
      />
    </Suspense>
  );
}
