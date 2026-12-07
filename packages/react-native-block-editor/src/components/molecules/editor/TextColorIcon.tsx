/**
 * TextColorIcon — 彩色圆环 + 中心显示当前颜色的色块图标。
 *
 * 外圈用 HSL 插值生成 60 段平滑渐变色轮，中心圆填充当前选中颜色。
 * 模块级预计算缓存，避免每次渲染重复计算。
 */
import React, { memo, useMemo } from 'react';
import Svg, { Path } from 'react-native-svg';

import { colors } from "../../../themes/appTheme";

// ── HSL → Hex 转换 ──────────────────────────────────────────────────────────

function hslToHex(h: number, s: number, l: number): string {
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const color = l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
    return Math.round(255 * color)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

// ── 色轮颜色预计算（模块级缓存） ───────────────────────────────────────────

const HUE_STOPS = [0, 30, 60, 120, 210, 255, 285, 360] as const;
const SMOOTH_SEGMENTS = 60;

const COLOR_WHEEL_COLORS: string[] = [];
for (let i = 0; i < SMOOTH_SEGMENTS; i++) {
  const t = (i / SMOOTH_SEGMENTS) * 360;
  let lo = 0;
  for (let j = 0; j < HUE_STOPS.length - 1; j++) {
    if (t >= HUE_STOPS[j] && t < HUE_STOPS[j + 1]) {
      lo = j;
      break;
    }
  }
  const hue0 = HUE_STOPS[lo];
  const hue1 = HUE_STOPS[lo + 1];
  const frac = (t - hue0) / (hue1 - hue0);
  const hue = hue0 + frac * (hue1 - hue0);
  COLOR_WHEEL_COLORS.push(hslToHex(hue, 1, 0.5));
}

const N = COLOR_WHEEL_COLORS.length;
const PI2 = 2 * Math.PI;
const NEG_HALF_PI = -Math.PI / 2;

// ── Props ────────────────────────────────────────────────────────────────────

interface TextColorIconProps {
  /** 中心色块颜色。未传时显示默认文本色（shades[900]）。 */
  color?: string;
  /** true 时中心色块走 disabled 色（shades[400]）。 */
  disabled?: boolean;
  disabledColor?: string;
  /** 图标渲染尺寸（px）。viewBox 固定 24×24，按此值等比缩放。 */
  size: number;
}

// ── 组件 ──────────────────────────────────────────────────────────────────────

const TextColorIcon = memo(function TextColorIcon({
  color,
  disabled = false,
  disabledColor = colors.shades[400],
  size,
}: TextColorIconProps) {
  const centerColor = disabled ? disabledColor : (color ?? colors.shades[900]);

  // 预计算弧线路径（仅 centerColor 变化时重算，实际 size/几何不变，memo 即可）
  const ringPaths = useMemo(() => {
    const cx = 12;
    const cy = 12;
    const outerR = 10.5;
    const innerR = 7;
    return COLOR_WHEEL_COLORS.map((c, i) => {
      const startAngle = (i / N) * PI2 + NEG_HALF_PI;
      const endAngle = ((i + 1) / N) * PI2 + NEG_HALF_PI;
      const cosS = Math.cos(startAngle);
      const sinS = Math.sin(startAngle);
      const cosE = Math.cos(endAngle);
      const sinE = Math.sin(endAngle);
      return {
        d: [
          `M ${cx + outerR * cosS} ${cy + outerR * sinS}`,
          `A ${outerR} ${outerR} 0 0 1 ${cx + outerR * cosE} ${cy + outerR * sinE}`,
          `L ${cx + innerR * cosE} ${cy + innerR * sinE}`,
          `A ${innerR} ${innerR} 0 0 0 ${cx + innerR * cosS} ${cy + innerR * sinS}`,
          'Z',
        ].join(' '),
        fill: c,
      };
    });
  }, []);

  const centerCircleD = useMemo(() => {
    const cx = 12;
    const cy = 12;
    const r = 6; // innerR - 1
    return `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx} ${cy + r} A ${r} ${r} 0 1 1 ${cx} ${cy - r} Z`;
  }, []);

  return (
    <Svg height={size} viewBox="0 0 24 24" width={size}>
      {ringPaths.map((seg, i) => (
        <Path key={i} d={seg.d} fill={seg.fill} />
      ))}
      <Path d={centerCircleD} fill={centerColor} />
    </Svg>
  );
});

export default TextColorIcon;
