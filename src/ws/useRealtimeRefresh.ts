import { useCallback, useEffect, useRef } from 'react';
import { stompService } from './stompService';
import { DomainChangedEvent } from '../types/realtime';

/**
 * Lắng nghe một hoặc nhiều topic STOMP WebSocket và tự động gọi callback `onRefresh`
 * (kèm debounce 300ms) để làm mới dữ liệu giao diện mà không cần nhấn F5.
 */
export function useRealtimeRefresh(
  destinations: string | string[] | null | undefined,
  onRefresh: (event?: DomainChangedEvent) => void,
  enabled = true,
  debounceMs = 300
): void {
  const onRefreshRef = useRef(onRefresh);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    onRefreshRef.current = onRefresh;
  }, [onRefresh]);

  const scheduleRefresh = useCallback(
    (event?: DomainChangedEvent) => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        onRefreshRef.current(event);
      }, debounceMs);
    },
    [debounceMs]
  );

  const topicList = Array.isArray(destinations)
    ? destinations
    : destinations
      ? [destinations]
      : [];
  const topicKey = topicList.join('|');

  useEffect(() => {
    if (!enabled || topicList.length === 0) return undefined;

    const unsubscribers = topicList.map((topic) =>
      stompService.subscribe<DomainChangedEvent>(topic, (event) => {
        scheduleRefresh(event);
      })
    );

    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      unsubscribers.forEach((unsub) => unsub());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topicKey, enabled, scheduleRefresh]);
}
