import http from "http";
import { WebSocketServer, WebSocket } from "ws";

export interface WsPayload {
  type: "CHAIN_EVENT" | "NOTIFICATION" | "ALERT" | "DEMO_PROGRESS" | "INDEXER_STATUS";
  timestamp: string;
  data: unknown;
}

class LiveWebSocketHub {
  private wss: WebSocketServer | null = null;

  attach(server: http.Server) {
    this.wss = new WebSocketServer({ server, path: "/ws" });
    this.wss.on("connection", (ws) => {
      ws.send(
        JSON.stringify({
          type: "INDEXER_STATUS",
          timestamp: new Date().toISOString(),
          data: { connected: true },
        } satisfies WsPayload),
      );
    });
  }

  broadcast(type: WsPayload["type"], data: unknown) {
    if (!this.wss) return;
    const message = JSON.stringify({
      type,
      timestamp: new Date().toISOString(),
      data,
    } satisfies WsPayload);

    for (const client of this.wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(message);
      }
    }
  }
}

export const wsHub = new LiveWebSocketHub();
