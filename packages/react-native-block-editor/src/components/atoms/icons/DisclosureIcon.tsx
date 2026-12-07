/**
 * @author zhengzhu-1m
 * @date 2026-12-03
 * @description Chevron or triangle that indicates the next expand or collapse action.
 */
import type { AppIconProps } from '../ui/AppIcon';
import { DownLineIcon } from './DownLineIcon';
import { DownSmallFillIcon } from './DownSmallFillIcon';
import { UpLineIcon } from './UpLineIcon';
import { UpSmallFillIcon } from './UpSmallFillIcon';

const disclosureIcons = {
  line: { collapsed: DownLineIcon, expanded: UpLineIcon },
  triangle: { collapsed: DownSmallFillIcon, expanded: UpSmallFillIcon },
} as const;

export type DisclosureIconVariant = keyof typeof disclosureIcons;

interface DisclosureIconProps extends AppIconProps {
  expanded: boolean;
  variant?: DisclosureIconVariant;
}

// For icon slots that accept a component type rather than an element.
export const getDisclosureIcon = (
  expanded: boolean,
  variant: DisclosureIconVariant = 'line',
) => disclosureIcons[variant][expanded ? 'expanded' : 'collapsed'];

export const DisclosureIcon = ({
  expanded,
  variant = 'line',
  ...restProps
}: DisclosureIconProps) => {
  const Icon = disclosureIcons[variant][expanded ? 'expanded' : 'collapsed'];
  return <Icon {...restProps} />;
};
