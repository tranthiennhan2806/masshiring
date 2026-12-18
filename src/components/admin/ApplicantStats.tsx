"use client";

import { APPLICANT_STATUSES, STATUS_HEADER, UNSET_STATUS } from "@/lib/applicant-status";

type Row = { rowNumber: number; data: Record<string, string> };

export default function ApplicantStats({
    rows,
    activeStatus = "",
    onSelect,
}: {
    rows: Row[];
    activeStatus?: string;
    onSelect?: (status: string) => void; // bỏ trống = chỉ xem, không bấm lọc
}) {
    const total = rows.length;
    const items = [...APPLICANT_STATUSES, UNSET_STATUS].map((s) => {
        const count = rows.filter((r) => (r.data[STATUS_HEADER] || "").trim() === s.value).length;
        const pct = total ? (count / total) * 100 : 0;
        return { ...s, count, pct };
    });

    // Donut
    const R = 70;
    const C = 2 * Math.PI * R;
    let acc = 0;
    const segments = items
        .filter((i) => i.count > 0)
        .map((i) => {
            const len = (i.count / total) * C;
            const seg = { ...i, len, offset: -acc };
            acc += len;
            return seg;
        });

    const main = items.slice(0, 4);
    const maxCount = Math.max(1, ...items.map((i) => i.count));

    return (
        <div className="mt-6 rounded-2xl bg-white p-5 ring-1 ring-gray-200">
            <div className="flex items-baseline justify-between">
                <h2 className="text-base font-semibold text-gray-900">Thống kê ứng viên</h2>
                <span className="text-xs text-gray-500">Tổng: {total} bạn{onSelect ? " · bấm vào thẻ để lọc" : ""}</span>
            </div>

            {/* 4 thẻ số liệu */}
            <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
                {main.map((s) => {
                    const active = activeStatus === s.value;
                    return (
                        <button
                            key={s.value}
                            type="button"
                            disabled={!onSelect}
                            onClick={() => onSelect?.(active ? "" : s.value)}
                            className={`rounded-xl p-4 text-left ring-1 transition ${onSelect ? "hover:shadow-sm" : "cursor-default"
                                } ${active ? "ring-2" : "ring-gray-200"}`}
                            style={active ? { borderColor: s.color, boxShadow: `0 0 0 2px ${s.color}` } : undefined}
                        >
                            <div className="flex items-center gap-2 text-xs font-medium text-gray-600">
                                <span className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />
                                {s.label}
                            </div>
                            <div className="mt-2 flex items-end gap-2">
                                <span className="text-3xl font-bold text-gray-900">{s.count}</span>
                                <span className="mb-1 text-sm text-gray-500">bạn</span>
                            </div>
                            <div className="mt-1 text-sm font-semibold" style={{ color: s.color }}>
                                {s.pct.toFixed(1)}%
                            </div>
                        </button>
                    );
                })}
            </div>

            <div className="mt-6 grid gap-6 lg:grid-cols-2">
                {/* Biểu đồ tròn */}
                <div className="flex flex-col items-center gap-4 sm:flex-row sm:justify-center">
                    <svg viewBox="0 0 200 200" className="h-48 w-48 shrink-0" role="img" aria-label="Biểu đồ tròn trạng thái ứng viên">
                        <g transform="rotate(-90 100 100)">
                            <circle cx="100" cy="100" r={R} fill="none" stroke="#f3f4f6" strokeWidth="28" />
                            {segments.map((s) => (
                                <circle
                                    key={s.value || "unset"}
                                    cx="100"
                                    cy="100"
                                    r={R}
                                    fill="none"
                                    stroke={s.color}
                                    strokeWidth="28"
                                    strokeDasharray={`${s.len} ${C - s.len}`}
                                    strokeDashoffset={s.offset}
                                />
                            ))}
                        </g>
                        <text x="100" y="98" textAnchor="middle" className="fill-gray-900" style={{ fontSize: 28, fontWeight: 700 }}>
                            {total}
                        </text>
                        <text x="100" y="118" textAnchor="middle" className="fill-gray-500" style={{ fontSize: 12 }}>
                            ứng viên
                        </text>
                    </svg>
                    <ul className="space-y-1.5 text-sm">
                        {items.map((i) => (
                            <li key={i.value || "unset"} className="flex items-center gap-2 text-gray-700">
                                <span className="h-2.5 w-2.5 rounded-full" style={{ background: i.color }} />
                                <span>{i.label}</span>
                                <span className="text-gray-400">
                                    {i.count} ({i.pct.toFixed(1)}%)
                                </span>
                            </li>
                        ))}
                    </ul>
                </div>

                {/* Biểu đồ cột ngang */}
                <div className="space-y-3">
                    {items.map((i) => (
                        <div key={i.value || "unset"}>
                            <div className="flex justify-between text-xs text-gray-600">
                                <span>{i.label}</span>
                                <span className="font-medium text-gray-800">
                                    {i.count} bạn · {i.pct.toFixed(1)}%
                                </span>
                            </div>
                            <div className="mt-1 h-3 w-full overflow-hidden rounded-full bg-gray-100">
                                <div
                                    className="h-full rounded-full transition-all"
                                    style={{ width: `${(i.count / maxCount) * 100}%`, background: i.color }}
                                />
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}