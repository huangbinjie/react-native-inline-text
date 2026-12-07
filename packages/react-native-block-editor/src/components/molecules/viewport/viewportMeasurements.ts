/**
 * @author zhengzhu
 * @date 2026-11-03
 * @description One shared, event-triggered measurement batch; never a polling loop.
 */
const pendingMeasurements = new Set<() => void>();
let scheduledFrame: number | null = null;

export const scheduleViewportMeasurement = (measure: () => void): void => {
  pendingMeasurements.add(measure);
  if (scheduledFrame !== null) return;
  scheduledFrame = requestAnimationFrame(() => {
    scheduledFrame = null;
    const measurements = [...pendingMeasurements];
    pendingMeasurements.clear();
    measurements.forEach(run => run());
  });
};

export const cancelViewportMeasurement = (measure: () => void): void => {
  pendingMeasurements.delete(measure);
  if (pendingMeasurements.size === 0 && scheduledFrame !== null) {
    cancelAnimationFrame(scheduledFrame);
    scheduledFrame = null;
  }
};
