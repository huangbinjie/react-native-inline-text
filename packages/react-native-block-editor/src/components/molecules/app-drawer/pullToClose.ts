/**
 * pullToClose — 下拉关闭释放判定 + coast 惯性参数
 *
 * @author zhengzhu-1m
 * @date 2026-08-27
 * @description 从 AppDrawer.tsx 抽出的纯函数模块（带 'worklet' 指令，可在 UI 线程
 *   直接调用，Jest 零 mock 可测）。释放时双条件判定：速度达标或距离达标任一成立
 *   即关；否则按释放速度惯性延续（withDecay），滑行中越距离阈值无缝接关闭动画，
 *   行程不足则平滑回弹。
 */

/** 关闭距离阈值（px）：释放时位移或惯性滑行位移达到该值即关闭 */
export const PULL_TO_CLOSE_THRESHOLD = 160;

/** 快速释放阈值（px/s）：向下速度达到该值不等距离、不等滑行，直接关闭 */
export const PULL_TO_CLOSE_FAST_VELOCITY = 1200;

/**
 * coast 最低速度（px/s）：低于该速度无惯性行程可言，直接回弹（含静止松手与上甩负值）。
 * 避免极低速（如 20px/s）启动一个挂数百 ms 只走几 px 的 decay 再回弹。
 */
export const COAST_MIN_VELOCITY = 50;

/**
 * coast 减速系数。Reanimated 4 衰减公式 v(t) = v0·exp(-(1-d)·t·0.1)（t 单位 ms），
 * 时间常数 τ = 10/(1-d) ms，总行程 = v0·τ = v0/(100·(1-d)) px：
 * 0.94 → τ≈167ms、行程 = v0/6（300px/s→50px 轻滑不误关、800→133px、1100→183px）。
 * ⚠️ 误调成 0.99 会让行程放大 6 倍（v0/1），中速轻放即越阈误关——调参先看
 * pullToClose.test.ts 的 coastDistance 锚点。
 */
export const COAST_DECELERATION = 0.94;

export type PullReleaseAction = 'close' | 'coast' | 'return';

/**
 * 释放瞬间判定：双条件（速度 / 距离）独立成立任一即关，其余先惯性延续。
 * 已越阈时负速度（上甩）不救回（既有语义）。
 */
export function resolvePullReleaseAction(
  pulled: number,
  velocityY: number,
): PullReleaseAction {
  'worklet';
  if (velocityY >= PULL_TO_CLOSE_FAST_VELOCITY) return 'close';
  if (pulled >= PULL_TO_CLOSE_THRESHOLD) return 'close';
  if (velocityY < COAST_MIN_VELOCITY) return 'return';
  return 'coast';
}

/**
 * coast 总行程预测（px）：v0·10/(1-d)/1000 = v0/(100·(1-d))。
 * 仅用于测试/文档锁定参数语义，运行时越阈判定由 withDecay 的 clamp 完成。
 */
export function coastDistance(
  velocity: number,
  deceleration: number = COAST_DECELERATION,
): number {
  'worklet';
  return (velocity * 10) / (1 - deceleration) / 1000;
}
