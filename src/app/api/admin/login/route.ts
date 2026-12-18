// src/app/api/admin/login/route.ts
import { NextRequest, NextResponse } from "next/server";
import { findAdminByUsername, verifyPassword } from "@/lib/admins";
import { createSession, COOKIE_NAME } from "@/lib/auth";
import type { AdminRole } from "@/lib/auth";

function sessionResponse(token: string, user: { username: string; name: string; role: AdminRole }) {
  const res = NextResponse.json({ ok: true, user });
  res.cookies.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 2,
  });
  return res;
}

export async function POST(req: NextRequest) {
  try {
    const { username, password } = await req.json();
    if (!username || !password) {
      return NextResponse.json({ error: "Missing credentials" }, { status: 400 });
    }

    // 1. Super Admin từ env — ưu tiên cao nhất
    const superUser = process.env.SUPER_ADMIN_USERNAME;
    const superPass = process.env.SUPER_ADMIN_PASSWORD;
    if (superUser && superPass && username === superUser && password === superPass) {
      const token = await createSession(superUser, "Super Admin", "super_admin");
      return sessionResponse(token, { username: superUser, name: "Super Admin", role: "super_admin" });
    }

    // 2. Admin thường từ env (fallback)
    const envUser = process.env.ADMIN_USERNAME || "admin";
    const envPass = process.env.ADMIN_PASSWORD || "masshiring2026";
    if (username === envUser && password === envPass) {
      const token = await createSession(envUser, "Admin", "admin");
      return sessionResponse(token, { username: envUser, name: "Admin", role: "admin" });
    }

    // 3. User từ Google Sheet
    const user = await findAdminByUsername(username);
    if (!user) {
      return NextResponse.json({ error: "Sai tài khoản hoặc mật khẩu" }, { status: 401 });
    }
    const ok = await verifyPassword(user, password);
    if (!ok) {
      return NextResponse.json({ error: "Sai tài khoản hoặc mật khẩu" }, { status: 401 });
    }

    const token = await createSession(user.username, user.name, user.role);
    return sessionResponse(token, { username: user.username, name: user.name, role: user.role });
  } catch (err: any) {
    console.error("login error:", err);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}