import { NextRequest, NextResponse } from "next/server";
import { updateLead, deleteLead, isValidLeadType } from "@/lib/leads";

type Ctx = { params: Promise<{ type: string; row: string }> };

export async function PATCH(req: NextRequest, { params }: Ctx) {
  try {
    const { type, row } = await params;

    if (!isValidLeadType(type)) {
      return NextResponse.json({ error: `Invalid type: ${type}` }, { status: 400 });
    }

    const rowNumber = Number(row);
    if (!Number.isInteger(rowNumber) || rowNumber < 2) {
      return NextResponse.json({ error: `Invalid row: ${row}` }, { status: 400 });
    }

    const patch = await req.json().catch(() => null);
    if (!patch || typeof patch !== "object" || Object.keys(patch).length === 0) {
      return NextResponse.json({ error: "Empty patch" }, { status: 400 });
    }

    const ok = await updateLead(type, rowNumber, patch);
    if (!ok) {
      console.warn("Lead PATCH not found:", { type, rowNumber });
      return NextResponse.json(
        { error: `Row ${rowNumber} not found in "${type}"` },
        { status: 404 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch (error: any) {
    console.error("Lead PATCH error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  try {
    const { type, row } = await params;

    if (!isValidLeadType(type)) {
      return NextResponse.json({ error: `Invalid type: ${type}` }, { status: 400 });
    }

    const rowNumber = Number(row);
    if (!Number.isInteger(rowNumber) || rowNumber < 2) {
      return NextResponse.json({ error: `Invalid row: ${row}` }, { status: 400 });
    }

    const ok = await deleteLead(type, rowNumber);
    if (!ok) {
      return NextResponse.json(
        { error: `Row ${rowNumber} not found in "${type}"` },
        { status: 404 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch (error: any) {
    console.error("Lead DELETE error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}