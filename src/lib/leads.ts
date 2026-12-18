// src/lib/leads.ts
import { google } from "googleapis";
import { getAuth, getSheetData } from "./google-sheets";
import { STATUS_HEADER } from "./applicant-status";

const SHEETS: Record<string, string> = {
    "doanh-nghiep": "Leads_DN",
    "doi-tac": "Leads_Partner",
    "hr-freelancer": "Leads_HR",
    "ung-vien": "Applicants",
    "lien-he": "Contacts",
};

export type LeadTypeKey = keyof typeof SHEETS;

export interface LeadRow {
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

export async function getAllLeads(type: LeadTypeKey): Promise<{
    headers: string[];
    rows: LeadRow[];
}> {
    const sheetName = SHEETS[type];
    const rows = await getSheetData(sheetName);
    if (!rows || rows.length === 0) return { headers: [], rows: [] };

    const headers = (rows[0] as string[]).map((h) => String(h));

    // Ứng viên: tự thêm cột "Trạng thái" vào cuối sheet nếu chưa có
    if (type === "ung-vien" && !headers.includes(STATUS_HEADER)) {
        headers.push(STATUS_HEADER);
        try {
            const { sheets, spreadsheetId } = await getSheetsClient();
            await sheets.spreadsheets.values.update({
                spreadsheetId,
                range: `${sheetName}!${columnLetter(headers.length)}1`,
                valueInputOption: "USER_ENTERED",
                requestBody: { values: [[STATUS_HEADER]] },
            });
        } catch (err) {
            console.warn("Không thêm được cột Trạng thái:", err);
        }
    }

    const data: LeadRow[] = [];
    for (let i = 1; i < rows.length; i++) {
        const arr = rows[i] as any[];
        if (!arr || arr.length === 0) continue;
        const record: Record<string, string> = {};
        headers.forEach((h, idx) => {
            record[h] = String(arr[idx] ?? "");
        });
        data.push({ rowNumber: i + 1, data: record });
    }
    data.reverse();
    return { headers, rows: data };
}

export async function updateLead(
    type: LeadTypeKey,
    rowNumber: number,
    patch: Record<string, unknown>
): Promise<boolean> {
    const sheetName = SHEETS[type];
    if (!sheetName) return false;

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

    console.log("updateLead debug:", {
        type,
        sheetName,
        rowNumber,
        headers,
        currentRow,
        patchKeys: Object.keys(patch),
    });

    if (headers.length === 0) {
        throw new Error(`Sheet "${sheetName}" không có header`);
    }

    // Hàng không tồn tại hoặc trống hoàn toàn => 404
    if (!currentRow || currentRow.length === 0) return false;

    // 2. Ứng viên: cột "Trạng thái" có thể chưa được thêm vào sheet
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

    // 3. Cảnh báo nếu có key trong patch không khớp header nào
    const unknownKeys = Object.keys(patch).filter((k) => !headers.includes(k));
    if (unknownKeys.length > 0) {
        console.warn("updateLead: key không khớp header:", unknownKeys);
    }

    // 4. Merge patch vào hàng hiện tại theo header
    const updated = headers.map((h, i) =>
        h in patch ? String(patch[h] ?? "") : String(currentRow[i] ?? "")
    );

    // 5. Ghi lại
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
    rowNumber: number
): Promise<boolean> {
    const sheetName = SHEETS[type];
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