/**
 * 通用事件发射器
 * 轻量级 (~200b) 函数式事件发射器 / 发布订阅系统
 * 可用于任何需要事件处理的场景，不局限于存储
 */

export type EventType = string | symbol;

// 事件处理器可以接受可选的事件参数
// 并且不应该返回值
export type Handler<T = unknown> = (event: T) => void;
export type WildcardHandler<T = Record<string, unknown>> = (
  type: keyof T,
  event: T[keyof T],
) => void;

// 特定类型的所有已注册事件处理器数组
export type EventHandlerList<T = unknown> = Array<Handler<T>>;
export type WildCardEventHandlerList<T = Record<string, unknown>> = Array<
  WildcardHandler<T>
>;

// 事件类型和对应事件处理器的映射
export type EventHandlerMap<Events extends Record<EventType, unknown>> = Map<
  keyof Events | '*',
  EventHandlerList<Events[keyof Events]> | WildCardEventHandlerList<Events>
>;

export interface Emitter<Events extends Record<EventType, unknown>> {
  /**
   * 事件名称到已注册处理器函数的映射
   */
  all: EventHandlerMap<Events>;

  /**
   * 为指定类型注册事件处理器
   * @param type 要监听的事件类型，或使用 `'*'` 监听所有事件
   * @param handler 响应给定事件时要调用的函数
   */
  on<Key extends keyof Events>(
    type: Key,
    handler: Handler<Events[Key]>,
  ): () => void;
  on(type: '*', handler: WildcardHandler<Events>): () => void;

  /**
   * 一次订阅多个事件 key，handler 按 type 分流；返回 unsubscribe。
   * 避免多次 on/off，简化 effect cleanup。
   */
  onMany<Key extends keyof Events>(
    keys: readonly Key[],
    handler: (event: Events[keyof Events], type: Key) => void,
  ): () => void;

  /**
   * 移除指定类型的事件处理器
   */
  off<Key extends keyof Events>(
    type: Key,
    handler?: Handler<Events[Key]>,
  ): void;
  off(type: '*', handler: WildcardHandler<Events>): void;

  /**
   * 触发指定类型的所有处理器
   */
  emit<Key extends keyof Events>(type: Key, event: Events[Key]): void;
  emit<Key extends keyof Events>(
    type: undefined extends Events[Key] ? Key : never,
  ): void;
}

/**
 * 创建轻量级事件发射器
 * @name createEmitter
 * @returns {Emitter}
 */
export default function createEmitter<
  Events extends Record<EventType, unknown>,
>(all?: EventHandlerMap<Events>): Emitter<Events> {
  type GenericEventHandler =
    | Handler<Events[keyof Events]>
    | WildcardHandler<Events>;
  all = all || new Map();

  // handler 数组的入队 / 出队：list 维护的唯一真理源，on / off / onMany 共用
  const addHandler = (
    type: keyof Events | '*',
    handler: GenericEventHandler,
  ) => {
    const handlers: Array<GenericEventHandler> | undefined = all!.get(type);
    if (handlers) {
      handlers.push(handler);
    } else {
      all!.set(type, [handler] as EventHandlerList<Events[keyof Events]>);
    }
  };

  const removeHandler = (
    type: keyof Events | '*',
    handler?: GenericEventHandler,
  ) => {
    const handlers: Array<GenericEventHandler> | undefined = all!.get(type);
    if (handlers) {
      if (handler) {
        handlers.splice(handlers.indexOf(handler) >>> 0, 1);
      } else {
        all!.delete(type);
      }
    }
  };

  return {
    /**
     * 事件名称到已注册处理器函数的映射
     */
    all,

    /**
     * 为指定类型注册事件处理器，返回 unsubscribe
     */
    on<Key extends keyof Events>(type: Key, handler: GenericEventHandler) {
      addHandler(type, handler);
      return () => removeHandler(type, handler);
    },

    /**
     * 一次订阅多个事件 key（handler 按 type 分流）；返回 unsubscribe。
     * 复用 addHandler / removeHandler，避免重复实现 list 维护。
     */
    onMany<Key extends keyof Events>(
      keys: readonly Key[],
      handler: (event: Events[keyof Events], type: Key) => void,
    ): () => void {
      const offs: Array<() => void> = keys.map(key => {
        const wrapped = ((e: Events[keyof Events]) =>
          handler(e, key)) as GenericEventHandler;
        addHandler(key, wrapped);
        return () => removeHandler(key, wrapped);
      });
      return () => offs.forEach(off => off());
    },

    /**
     * 移除指定类型的事件处理器
     */
    off<Key extends keyof Events>(type: Key, handler?: GenericEventHandler) {
      removeHandler(type, handler);
    },

    /**
     * 触发指定类型的所有处理器
     */
    emit<Key extends keyof Events>(type: Key, event?: Events[Key]) {
      let handlers = all!.get(type);
      if (handlers) {
        (handlers as EventHandlerList<Events[keyof Events]>)
          .slice()
          .forEach(handler => handler(event!));
      }

      handlers = all!.get('*');
      if (handlers) {
        (handlers as WildCardEventHandlerList<Events>)
          .slice()
          .forEach(handler => handler(type, event!));
      }
    },
  };
}
