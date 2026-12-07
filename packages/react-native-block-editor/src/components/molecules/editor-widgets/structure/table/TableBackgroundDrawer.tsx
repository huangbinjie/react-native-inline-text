/**
 * @author 黄斌杰
 * @date 2026-11-11
 * @description Shared color picker for table and cell background actions.
 */
import { Suspense, lazy, useState } from 'react';

const ColorPickerDrawer = lazy(async () => ({
  default: (await import("../../../ColorPickerDrawer"))
    .ColorPickerDrawer,
}));
const EMPTY_RECENT_COLORS: string[] = [];

export function TableBackgroundDrawer({
  visible,
  onClose,
  initialColor,
  update,
}: {
  visible: boolean;
  onClose(): void;
  initialColor: string | null;
  update(color: string | null): void;
}) {
  const [color, setColor] = useState(initialColor ?? '');
  const apply = (value: string | null) => {
    update(value);
    onClose();
  };

  return (
    <Suspense fallback={null}>
      <ColorPickerDrawer
        visible={visible}
        title="Cell background color"
        color={color}
        existingColor={initialColor}
        recentColors={EMPTY_RECENT_COLORS}
        onChangeColor={setColor}
        onClose={onClose}
        onSubmit={apply}
        onRemove={() => apply(null)}
      />
    </Suspense>
  );
}
