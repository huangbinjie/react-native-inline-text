import { makeMutable } from 'react-native-reanimated';

/**
 * 全局拖拽门控（模块级单例，UI 线程直读直写）：
 * 拖拽手势触摸把手按下置 true（SortableItem 的 onTouchesDown worklet 直写）、
 * 手势结束复位 false。抽屉 pull-to-close pan 的激活判定读它让位——
 * 与「scrollY 滚动位置优先」共同构成抽屉下拉的让位判定链（滚动 + 拖拽均优先）。
 * 单例语义：同一时刻只有顶层抽屉的一个拖拽在进行。
 */
export const dragActiveGate = makeMutable(false);
