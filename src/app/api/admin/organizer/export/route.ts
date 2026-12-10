import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { createAdminSupabaseClient } from "@/lib/supabase/server";
import { isServiceRoleConfigured } from "@/lib/supabase/config";
import { AuthGuardError, logActivity, requireRole } from "@/lib/auth/guards";
import { escapeCsvCell } from "@/lib/utils";

export async function GET(request: Request) {
  if (!isServiceRoleConfigured()) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  try {
    const auth = await requireRole(["organizer", "super_admin"]);
    const { searchParams } = new URL(request.url);
    const format = searchParams.get("format") === "xlsx" ? "xlsx" : "csv";

    const adminDb = createAdminSupabaseClient()!;
    const { data: rows, error } = await adminDb
      .from("registrations")
      .select(
        "registration_code, registration_type, player_name, free_fire_name, player_uid, email, phone, state, city, amount, registration_status, created_at, payments(utr_number, payment_status, verified_at), squads(squad_name)"
      )
      .order("created_at", { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    await logActivity({
      userId: auth.userId,
      action: `export_${format}`,
      entityType: "report",
      metadata: { count: rows?.length ?? 0 },
    });

    const headers = [
      "Registration ID",
      "Type",
      "Player / Captain Name",
      "Squad Name",
      "Free Fire Name",
      "Free Fire UID",
      "Email",
      "Phone",
      "State",
      "City",
      "Fee (INR)",
      "Registration Status",
      "Payment Status",
      "UTR Number",
      "Created At",
    ];

    const normalized = (rows ?? []).map((r) => {
      const pay = Array.isArray(r.payments) ? r.payments[0] : r.payments;
      const squad = Array.isArray(r.squads) ? r.squads[0] : r.squads;
      return [
        r.registration_code,
        r.registration_type,
        r.player_name,
        squad?.squad_name ?? "",
        r.free_fire_name,
        r.player_uid,
        r.email,
        r.phone,
        r.state ?? "",
        r.city ?? "",
        r.amount,
        r.registration_status,
        pay?.payment_status ?? "unpaid",
        pay?.utr_number ?? "",
        r.created_at,
      ];
    });

    if (format === "xlsx") {
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet("Registrations");
      sheet.addRow(headers);
      sheet.getRow(1).font = { bold: true };
      for (const row of normalized) {
        sheet.addRow(row);
      }
      const buffer = await workbook.xlsx.writeBuffer();
      return new NextResponse(Buffer.from(buffer), {
        status: 200,
        headers: {
          "Content-Type":
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": 'attachment; filename="winter-arc-registrations.xlsx"',
        },
      });
    }

    const csvLines = [
      headers.map(escapeCsvCell).join(","),
      ...normalized.map((row) => row.map(escapeCsvCell).join(",")),
    ];

    return new NextResponse(csvLines.join("\r\n"), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="winter-arc-registrations.csv"',
      },
    });
  } catch (err) {
    if (err instanceof AuthGuardError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: "Export failed" }, { status: 500 });
  }
}
