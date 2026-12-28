import type { Response } from 'express';

export interface SseClient {
  id: string;
  userId: number;
  role: 'citizen' | 'officer' | 'commissioner';
  departmentId: number | null;
  res: Response;
}

const clients = new Set<SseClient>();

export function addSseClient(client: SseClient): void {
  clients.add(client);
}

export function removeSseClient(client: SseClient): void {
  clients.delete(client);
}

export function broadcastEvent(
  eventName: string,
  payload: Record<string, unknown>,
  predicate?: (client: SseClient) => boolean,
): void {
  const data = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of clients) {
    if (predicate && !predicate(client)) continue;
    try {
      client.res.write(data);
    } catch {
      clients.delete(client);
    }
  }
}
