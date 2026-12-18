import { NextRequest, NextResponse } from "next/server";
import { updateLead, deleteLead, isValidLeadType } from "@/lib/leads";

type Ctx = { params: Promise<{ type: string; row: string }> };

// "row" ở đây là ID của lead (hoặc số dòng nếu frontend cũ vẫn gửi số)
function isValidKey(key: string) {
    const k = key.trim();
    return k !== "" && k !== "undefined" && k !== "null";
}

export async function PATCH(req: NextRequest, { params }: Ctx) {
    console.log("[PATCH] >>> Bắt đầu request");
    try {
        const { type, row: key } = await params;
        console.log("[PATCH] params nhận được:", { type, key });

        if (!isValidLeadType(type)) {
            console.error("[PATCH] Invalid type:", type);
            return NextResponse.json({ error: `Invalid type: ${type}` }, { status: 400 });
        }

        if (!isValidKey(key)) {
            console.error("[PATCH] Invalid key (id):", key);
            return NextResponse.json({ error: `Invalid id: ${key}` }, { status: 400 });
        }

        const patch = await req.json().catch((e) => {
            console.error("[PATCH] Lỗi parse JSON body:", e);
            return null;
        });
        console.log("[PATCH] patch body:", patch);

        if (!patch || typeof patch !== "object" || Object.keys(patch).length === 0) {
            console.error("[PATCH] Empty patch:", patch);
            return NextResponse.json({ error: "Empty patch" }, { status: 400 });
        }

        console.log("[PATCH] Gọi updateLead với:", { type, key, patch });
        const ok = await updateLead(type, key, patch);
        console.log("[PATCH] Kết quả updateLead:", ok);

        if (!ok) {
            console.error("[PATCH] Không tìm thấy lead:", { type, key });
            return NextResponse.json(
                { error: `Lead "${key}" not found in "${type}"` },
                { status: 404 }
            );
        }

        console.log("[PATCH] <<< Thành công");
        return NextResponse.json({ ok: true });
    } catch (error: any) {
        console.error("[PATCH] LỖI NGOẠI LỆ:", {
            message: error?.message,
            stack: error?.stack,
            name: error?.name,
        });
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
    console.log("[DELETE] >>> Bắt đầu request");
    try {
        const { type, row: key } = await params;
        console.log("[DELETE] params nhận được:", { type, key });

        if (!isValidLeadType(type)) {
            console.error("[DELETE] Invalid type:", type);
            return NextResponse.json({ error: `Invalid type: ${type}` }, { status: 400 });
        }

        if (!isValidKey(key)) {
            console.error("[DELETE] Invalid key (id):", key);
            return NextResponse.json({ error: `Invalid id: ${key}` }, { status: 400 });
        }

        console.log("[DELETE] Gọi deleteLead với:", { type, key });
        const ok = await deleteLead(type, key);
        console.log("[DELETE] Kết quả deleteLead:", ok);

        if (!ok) {
            console.error("[DELETE] Không tìm thấy lead:", { type, key });
            return NextResponse.json(
                { error: `Lead "${key}" not found in "${type}"` },
                { status: 404 }
            );
        }

        console.log("[DELETE] <<< Thành công");
        return NextResponse.json({ ok: true });
    } catch (error: any) {
        console.error("[DELETE] LỖI NGOẠI LỆ:", {
            message: error?.message,
            stack: error?.stack,
            name: error?.name,
        });
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}