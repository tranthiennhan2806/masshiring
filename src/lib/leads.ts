// src/lib/leads.ts
import { google } from "googleapis";
import { randomUUID } from "crypto";
import { getAuth, getSheetData } from "./google-sheets";
import { STATUS_HEADER } from "./applicant-status";

export const ID_HEADER = "ID";

const SHEETS: Record<string, string> = {
    "doanh-nghiep": "Leads_DN",
    "doi-tac": "Leads_Partner",
    "hr-freelancer": "Leads_HR",
    "ung-vien": "Applicants",
    "lien-he": "Contacts",
};

export type LeadTypeKey = keyof typeof SHEETS;

export interface LeadRow {
    id: string;
    rowNumber: number;
    data: Record<string, string>;
}

export function getSheetName(type: string): string | null {
    return SHEETS[type] || null;
}

export function isValidLeadType(type: string): type is LeadTypeKey {
    return type in SHEETS;
}

async function getSheetsClient() {
    const { auth, spreadsheetId } = getAuth();
    const sheets = google.sheets({ version: "v4", auth });
    return { sheets, spreadsheetId };
}

// ID luôn bắt đầu bằng chữ "L" để không bao giờ bị nhầm với số dòng (chỉ gồm chữ số)
function newId(used: Set<string>): string {
    let id: string;
    do {
        id = "L" + randomUUID().replace(/-/g, "").slice(0, 11);
    } while (used.has(id));
    used.add(id);
    return id;
}

export async function getAllLeads(type: LeadTypeKey): Promise<{
    headers: string[];
    rows: LeadRow[];
}> {
    const sheetName = SHEETS[type];
    const rows = (await getSheetData(sheetName)) as any[][] | undefined;
    if (!rows || rows.length === 0) return { headers: [], rows: [] };

    const headers = (rows[0] as string[]).map((h) => String(h));
    const { sheets, spreadsheetId } = await getSheetsClient();

    // 1. Thêm các cột còn thiếu vào cuối sheet (Trạng thái cho ứng viên, ID cho tất cả)
    const missing: string[] = [];
    if (type === "ung-vien" && !headers.includes(STATUS_HEADER)) {
        missing.push(STATUS_HEADER);
    }
    if (!headers.includes(ID_HEADER)) {
        missing.push(ID_HEADER);
    }
    if (missing.length > 0) {
        const startCol = headers.length + 1;
        headers.push(...missing);
        try {
            await sheets.spreadsheets.values.update({
                spreadsheetId,
                range: `${sheetName}!${columnLetter(startCol)}1`,
                valueInputOption: "USER_ENTERED",
                requestBody: { values: [missing] },
            });
        } catch (err: any) {
            throw new Error(
                `Không thêm được cột ${missing.join(", ")} vào sheet "${sheetName}": ${err?.message}`
            );
        }
    }

    // 2. Gom các ID đã có để tránh trùng
    const idIdx = headers.indexOf(ID_HEADER);
    const used = new Set<string>();
    for (let i = 1; i < rows.length; i++) {
        const existing = String(rows[i]?.[idIdx] ?? "").trim();
        if (existing) used.add(existing);
    }

    // 3. Dựng danh sách lead, hàng nào chưa có ID thì tạo mới
    const idWrites: { range: string; values: string[][] }[] = [];
    const data: LeadRow[] = [];

    for (let i = 1; i < rows.length; i++) {
        const arr = rows[i] as any[];
        if (!arr || arr.length === 0) continue;

        let id = String(arr[idIdx] ?? "").trim();
        if (!id) {
            id = newId(used);
            idWrites.push({
                range: `${sheetName}!${columnLetter(idIdx + 1)}${i + 1}`,
                values: [[id]],
            });
        }

        const record: Record<string, string> = {};
        headers.forEach((h, idx) => {
            record[h] = String(arr[idx] ?? "");
        });
        record[ID_HEADER] = id;

        data.push({ id, rowNumber: i + 1, data: record });
    }

    // 4. Ghi các ID mới vào sheet (1 request duy nhất)
    if (idWrites.length > 0) {
        try {
            await sheets.spreadsheets.values.batchUpdate({
                spreadsheetId,
                requestBody: { valueInputOption: "RAW", data: idWrites },
            });
        } catch (err: any) {
            throw new Error(
                `Không ghi được ID vào sheet "${sheetName}": ${err?.message}`
            );
        }
    }

    data.reverse();
    return { headers, rows: data };
}

// Tìm số dòng thật trong sheet từ ID (hoặc từ số dòng nếu key toàn là chữ số)
async function resolveRowNumber(
    type: LeadTypeKey,
    key: string | number
): Promise<number | null> {
    const k = String(key).trim();
    if (!k || k === "undefined" || k === "null") return null;

    // Tương thích cũ: key là số dòng
    if (/^\d+$/.test(k)) {
        const n = Number(k);
        return Number.isInteger(n) && n >= 2 ? n : null;
    }

    const sheetName = SHEETS[type];
    const { sheets, spreadsheetId } = await getSheetsClient();
    const res = await sheets.spreadsheets.values.get({
        spreadsheetId,
        range: sheetName,
    });
    const values = (res.data.values ?? []) as any[][];
    if (values.length === 0) return null;

    const idIdx = values[0].map((h) => String(h)).indexOf(ID_HEADER);
    if (idIdx < 0) return null;

    for (let i = 1; i < values.length; i++) {
        if (String(values[i]?.[idIdx] ?? "").trim() === k) return i + 1;
    }
    return null;
}

export async function updateLead(
    type: LeadTypeKey,
    key: string | number,
    patch: Record<string, unknown>
): Promise<boolean> {
    const sheetName = SHEETS[type];
    if (!sheetName) return false;

    const rowNumber = await resolveRowNumber(type, key);
    if (!rowNumber) return false;

    const { sheets, spreadsheetId } = await getSheetsClient();

    // 1. Đọc header + đúng hàng cần sửa
    const res = await sheets.spreadsheets.values.batchGet({
        spreadsheetId,
        ranges: [`${sheetName}!1:1`, `${sheetName}!${rowNumber}:${rowNumber}`],
    });

    const headers = [
        ...((res.data.valueRanges?.[0]?.values?.[0] as string[] | undefined) ?? []),
    ].map((h) => String(h));
    const currentRow = res.data.valueRanges?.[1]?.values?.[0] as
        | string[]
        | undefined;

    if (headers.length === 0) {
        throw new Error(`Sheet "${sheetName}" không có header`);
    }
    if (!currentRow || currentRow.length === 0) return false;

    // 2. Ứng viên: thêm cột "Trạng thái" nếu chưa có mà patch cần ghi
    if (
        type === "ung-vien" &&
        STATUS_HEADER in patch &&
        !headers.includes(STATUS_HEADER)
    ) {
        headers.push(STATUS_HEADER);
        await sheets.spreadsheets.values.update({
            spreadsheetId,
            range: `${sheetName}!${columnLetter(headers.length)}1`,
            valueInputOption: "USER_ENTERED",
            requestBody: { values: [[STATUS_HEADER]] },
        });
    }

    // 3. Merge patch theo header (không cho sửa cột ID)
    const updated = headers.map((h, i) => {
        const old = String(currentRow[i] ?? "");
        if (h === ID_HEADER) return old;
        return h in patch ? String(patch[h] ?? "") : old;
    });

    // 4. Ghi lại
    await sheets.spreadsheets.values.update({
        spreadsheetId,
        range: `${sheetName}!A${rowNumber}`,
        valueInputOption: "USER_ENTERED",
        requestBody: { values: [updated] },
    });

    return true;
}

export async function deleteLead(
    type: LeadTypeKey,
    key: string | number
): Promise<boolean> {
    const sheetName = SHEETS[type];
    if (!sheetName) return false;

    const rowNumber = await resolveRowNumber(type, key);
    if (!rowNumber) return false;

    const { sheets, spreadsheetId } = await getSheetsClient();

    const meta = await sheets.spreadsheets.get({
        spreadsheetId,
        fields: "sheets.properties",
    });
    const sheetMeta = meta.data.sheets?.find(
        (s) => s.properties?.title === sheetName
    );
    const sheetId = sheetMeta?.properties?.sheetId;
    if (sheetId === undefined || sheetId === null) return false;

    await sheets.spreadsheets.batchUpdate({
        spreadsheetId,
        requestBody: {
            requests: [
                {
                    deleteDimension: {
                        range: {
                            sheetId,
                            dimension: "ROWS",
                            startIndex: rowNumber - 1,
                            endIndex: rowNumber,
                        },
                    },
                },
            ],
        },
    });
    return true;
}

function columnLetter(n: number): string {
    let s = "";
    while (n > 0) {
        const rem = (n - 1) % 26;
        s = String.fromCharCode(65 + rem) + s;
        n = Math.floor((n - 1) / 26);
    }
    return s || "A";
}