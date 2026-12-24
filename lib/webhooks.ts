import crypto from "node:crypto";
import { WebhookDeliveryLog, WebhookSubscription } from "./types";

const defaultWebhooks: WebhookSubscription[] = [
  {
    id: "wh-statseeker-default",
    url: "local://reflex-bus/statseeker-mcp",
    label: "Cascade Reflex Bus (Local Audit Sink)",
    footprintFilter: ["retail", "aws", "banking", "federal", "logistics", "yotpo"],
    createdAt: "2026-12-21T08:00:00Z",
  },
];

const subscriptions: WebhookSubscription[] = [...defaultWebhooks];
const deliveryLogs: WebhookDeliveryLog[] = [];

export function listWebhooks() {
  return {
    subscriptions: [...subscriptions],
    recentDeliveries: [...deliveryLogs].slice(0, 25),
  };
}

export function registerWebhook(input: {
  url: string;
  label?: string;
  footprintFilter?: string[];
}): WebhookSubscription {
  const parsed = new URL(input.url);
  if (!["http:", "https:"].includes(parsed.protocol)) {
    throw new Error("Webhook URL must use http:// or https://");
  }
  const sub: WebhookSubscription = {
    id: `wh-${crypto.randomBytes(4).toString("hex")}`,
    url: input.url,
    label: input.label?.trim() || parsed.hostname,
    footprintFilter: input.footprintFilter?.length
      ? input.footprintFilter
      : ["retail", "aws", "banking", "federal", "logistics", "yotpo"],
    createdAt: new Date().toISOString(),
  };
  subscriptions.unshift(sub);
  return sub;
}

export async function dispatchWebhooks(event: {
  type: string;
  entityId: string;
  footprint: string[];
  summary: string;
  payload: Record<string, unknown>;
}): Promise<WebhookDeliveryLog[]> {
  const matching = subscriptions.filter(
    (s) =>
      s.footprintFilter.length === 0 ||
      event.footprint.some((tag) => s.footprintFilter.includes(tag))
  );

  const logs: WebhookDeliveryLog[] = [];

  await Promise.all(
    matching.map(async (sub) => {
      const deliveredAt = new Date().toISOString();
      if (sub.url.startsWith("local://")) {
        sub.lastTriggeredAt = deliveredAt;
        sub.lastStatus = 200;
        const entry: WebhookDeliveryLog = {
          id: `dlv-${crypto.randomBytes(4).toString("hex")}`,
          subscriptionId: sub.id,
          url: sub.url,
          event: event.type,
          deliveredAt,
          ok: true,
          statusCode: 200,
          payloadSummary: event.summary,
        };
        deliveryLogs.unshift(entry);
        logs.push(entry);
        return;
      }

      try {
        const res = await fetch(sub.url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Cascade-Event": event.type,
          },
          body: JSON.stringify({
            event: event.type,
            timestamp: deliveredAt,
            entityId: event.entityId,
            summary: event.summary,
            data: event.payload,
          }),
          signal: AbortSignal.timeout(4000),
        });
        sub.lastTriggeredAt = deliveredAt;
        sub.lastStatus = res.status;
        const entry: WebhookDeliveryLog = {
          id: `dlv-${crypto.randomBytes(4).toString("hex")}`,
          subscriptionId: sub.id,
          url: sub.url,
          event: event.type,
          deliveredAt,
          ok: res.ok,
          statusCode: res.status,
          payloadSummary: event.summary,
        };
        deliveryLogs.unshift(entry);
        logs.push(entry);
      } catch {
        sub.lastTriggeredAt = deliveredAt;
        sub.lastStatus = 0;
        const entry: WebhookDeliveryLog = {
          id: `dlv-${crypto.randomBytes(4).toString("hex")}`,
          subscriptionId: sub.id,
          url: sub.url,
          event: event.type,
          deliveredAt,
          ok: false,
          statusCode: 0,
          payloadSummary: `${event.summary} (delivery failed / unreachable)`,
        };
        deliveryLogs.unshift(entry);
        logs.push(entry);
      }
    })
  );

  if (deliveryLogs.length > 50) deliveryLogs.length = 50;
  return logs;
}
