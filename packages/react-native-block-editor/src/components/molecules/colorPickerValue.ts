/**
 * @author zhengzhu
 * @date 2026-10-24
 * @description 颜色输入统一六位 RGB；兼容载入已有 #RGB / #RRGGBBAA，不提交 alpha。
 * 输入中的不足六位草稿不带 #，固定井号由 UI 展示；完整颜色始终带 #。
 */
export const normalizeHexInput = (value: string) => {
  const trimmed = value.trim();
  if (!trimmed) return '';
  const hasHash = trimmed.startsWith('#');
  let digits = trimmed.replace(/^#/, '').toUpperCase();
  if (hasHash && /^[\dA-F]{3}$/.test(digits)) {
    digits = digits
      .split('')
      .map(char => char + char)
      .join('');
  } else if (hasHash && /^[\dA-F]{8}$/.test(digits)) {
    digits = digits.slice(0, 6);
  }
  return `#${digits}`;
};

/** 外部短 Hex/alpha 载入时可归一化；输入中间态需凑齐六位才允许 Save/Copy。 */
export const isValidHexColor = (value: string) => {
  const trimmed = value.trim();
  if (trimmed.startsWith('#'))
    return /^#[\dA-F]{6}$/i.test(normalizeHexInput(trimmed));
  return /^[\dA-F]{6}$/i.test(trimmed);
};

/** 允许粘贴 #RRGGBB；过滤非十六进制字符，输入区最多六位，不包含固定 #。 */
export const toHexColorDraft = (value: string) => {
  const digits = value
    .replace(/[^\da-f]/gi, '')
    .slice(0, 6)
    .toUpperCase();
  return digits.length === 6 ? `#${digits}` : digits;
};
