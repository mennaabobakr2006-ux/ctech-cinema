import type { Server as HttpServer } from "http";
import { WebSocket, WebSocketServer } from "ws";

export interface SeatHoldEntry {
  key: string; // movie|time|branch|experience
  seatId: number;
  userId: number;
  expiresAt: number;
}

// Temporary seat holds expire after 2 minutes if the user doesn't complete checkout
export const activeSeatHolds = new Map<string, SeatHoldEntry>();
export const revokedRefreshJtis = new Set<string>();

let wsBroadcaster: ((event: string, payload: unknown) => void) | null = null;

export function attachWebSocketServer(httpServer: HttpServer): WebSocketServer {
  const wss = new WebSocketServer({ server: httpServer, path: "/ws" });

  wss.on("connection", (ws) => {
    ws.send(JSON.stringify({ event: "ws:connected", payload: { connected: true } }));
  });

  wsBroadcaster = (event: string, payload: unknown) => {
    const message = JSON.stringify({ event, payload });
    wss.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(message);
      }
    });
  };

  return wss;
}

export function broadcastEvent(event: string, payload: unknown): void {
  if (wsBroadcaster) {
    wsBroadcaster(event, payload);
  }
}
