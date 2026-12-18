// src/lib/applicant-status.ts
// Dùng chung cho cả server và client (không import thư viện server ở đây)

export const STATUS_HEADER = "Trạng thái";

export const APPLICANT_STATUSES = [
    { value: "Đậu PV", label: "Đậu PV", color: "#2563eb" },
    { value: "Đang làm việc", label: "Đang làm việc", color: "#16a34a" },
    { value: "Không tham gia PV", label: "Không tham gia PV", color: "#f59e0b" },
    { value: "Không nhận việc", label: "Không nhận việc", color: "#dc2626" },
] as const;

export const UNSET_STATUS = { value: "", label: "Chưa cập nhật", color: "#9ca3af" };