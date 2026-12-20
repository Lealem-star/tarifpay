import { Response } from 'express';

export type DriverEventType =
  | 'connected'
  | 'fare_paid'
  | 'next_stop'
  | 'trip_updated';

interface DriverSubscriber {
  id: string;
  res: Response;
}

const subscribersByDriver = new Map<string, Map<string, DriverSubscriber>>();

export function subscribeDriverEvents(
  driverId: string,
  subscriberId: string,
  res: Response,
): () => void {
  let driverMap = subscribersByDriver.get(driverId);
  if (!driverMap) {
    driverMap = new Map();
    subscribersByDriver.set(driverId, driverMap);
  }
  driverMap.set(subscriberId, { id: subscriberId, res });

  return () => {
    const map = subscribersByDriver.get(driverId);
    if (!map) return;
    map.delete(subscriberId);
    if (map.size === 0) {
      subscribersByDriver.delete(driverId);
    }
  };
}

export function emitDriverEvent(
  driverId: string,
  event: DriverEventType,
  data: unknown,
): void {
  const map = subscribersByDriver.get(driverId);
  if (!map || map.size === 0) return;

  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const sub of map.values()) {
    try {
      sub.res.write(payload);
    } catch {
      map.delete(sub.id);
    }
  }
}
