import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { dispatchWebhooks, listWebhooks, registerWebhook } from "@/lib/webhooks";

export const dynamic = "force-dynamic";

const RegisterSchema = z.object({
  action: z.enum(["register", "dispatch_test"]).default("register"),
  url: z.string().url().optional(),
  label: z.string().max(80).optional(),
  footprintFilter: z.array(z.string()).optional(),
  entityId: z.string().optional(),
});

export async function GET() {
  return NextResponse.json(listWebhooks());
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = RegisterSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid webhook request" }, { status: 400 });
    }

    if (parsed.data.action === "dispatch_test") {
      const deliveries = await dispatchWebhooks({
        type: "cascade.reflex.manual_dispatch",
        entityId: parsed.data.entityId || "woolworths",
        footprint: parsed.data.footprintFilter || ["retail", "aws", "federal"],
        summary: "Signed Telegraph Cascade Reflex Webhook dispatched",
        payload: {
          source: "Telegraph Cascade",
          triggeredAt: new Date().toISOString(),
        },
      });
      return NextResponse.json({ ok: true, deliveries, ...listWebhooks() });
    }

    if (!parsed.data.url) {
      return NextResponse.json({ error: "url is required for register" }, { status: 400 });
    }

    const sub = registerWebhook({
      url: parsed.data.url,
      label: parsed.data.label,
      footprintFilter: parsed.data.footprintFilter,
    });
    return NextResponse.json({ ok: true, subscription: sub, ...listWebhooks() }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Webhook operation failed" },
      { status: 400 }
    );
  }
}
