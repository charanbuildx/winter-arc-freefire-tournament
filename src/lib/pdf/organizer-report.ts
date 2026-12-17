import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import type { TournamentSlotBreakdown } from "@/lib/slots";
import { formatISTDate, formatISTDateTime } from "@/lib/utils";
import type {
  Payment,
  Registration,
  Squad,
  SquadMember,
  Tournament,
} from "@/types/database";

export interface PdfRegistrationRecord extends Registration {
  payment: Payment | null;
  squad: (Squad & { squad_members: SquadMember[] }) | null;
  player_photo_ref?: string | null;
}

export type PhotoDataFetcher = (
  photoRef: string
) => Promise<{ dataUrl: string; mimeType: string } | null>;

const BRAND_NAVY: [number, number, number] = [7, 17, 34];
const ICE_BLUE: [number, number, number] = [56, 189, 248];
const DARK_SLATE: [number, number, number] = [15, 23, 42];
const MUTED_TEXT: [number, number, number] = [100, 116, 139];
const ROW_ALT: [number, number, number] = [241, 247, 254];

function addEsportsHeaderAndFooters(
  doc: jsPDF,
  title: string,
  subtitle: string,
  tournament: Tournament
) {
  const totalPages = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const generatedLabel = formatISTDateTime(new Date().toISOString());

  for (let i = 1; i <= totalPages; i += 1) {
    doc.setPage(i);

    // Top banner
    doc.setFillColor(...BRAND_NAVY);
    doc.rect(0, 0, pageWidth, 26, "F");
    doc.setFillColor(...ICE_BLUE);
    doc.rect(0, 25, pageWidth, 1.4, "F");

    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.text("WINTER ARC — IQOOXLUCKY ESPORTS ARENA", 14, 11);

    doc.setTextColor(...ICE_BLUE);
    doc.setFontSize(9);
    doc.setFont("helvetica", "bold");
    doc.text(title.toUpperCase(), 14, 18.5);

    doc.setTextColor(203, 213, 225);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.text(
      `${subtitle} • Event: ${formatISTDate(tournament.tournament_date)}`,
      pageWidth - 14,
      11,
      { align: "right" }
    );
    doc.text(`Generated: ${generatedLabel}`, pageWidth - 14, 18.5, { align: "right" });

    // Footer with page numbers
    doc.setDrawColor(203, 213, 225);
    doc.line(14, pageHeight - 13, pageWidth - 14, pageHeight - 13);
    doc.setTextColor(...MUTED_TEXT);
    doc.setFontSize(8);
    doc.text(
      "IQOOXLUCKY Organizer Report • Official WINTER ARC Participant Export",
      14,
      pageHeight - 7
    );
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - 14, pageHeight - 7, { align: "right" });
  }
}

function getPaymentLabel(row: PdfRegistrationRecord): string {
  const s = row.payment?.payment_status ?? "unpaid";
  return s === "unpaid" ? "Pending" : s.replace(/_/g, " ").toUpperCase();
}

function getRegLabel(row: PdfRegistrationRecord): string {
  return row.registration_status.replace(/_/g, " ").toUpperCase();
}

function imgFormatFromMime(mime: string): "PNG" | "JPEG" | "WEBP" {
  if (mime.includes("png")) return "PNG";
  if (mime.includes("webp")) return "WEBP";
  return "JPEG";
}

async function resolveSafePhoto(
  ref: string | null | undefined,
  fetcher?: PhotoDataFetcher
): Promise<{ dataUrl: string; format: "PNG" | "JPEG" | "WEBP" } | null> {
  if (!ref || !fetcher) return null;
  try {
    const res = await fetcher(ref);
    if (!res?.dataUrl) return null;
    return { dataUrl: res.dataUrl, format: imgFormatFromMime(res.mimeType) };
  } catch {
    return null;
  }
}

function dedupeRegistrations(rows: PdfRegistrationRecord[]): PdfRegistrationRecord[] {
  const seen = new Set<string>();
  const out: PdfRegistrationRecord[] = [];
  for (const r of rows) {
    if (seen.has(r.id)) continue;
    seen.add(r.id);
    out.push(r);
  }
  return out;
}

export async function downloadSingleIndividualPdf(
  row: PdfRegistrationRecord,
  tournament: Tournament,
  fetchPhotoData?: PhotoDataFetcher
) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const photo = await resolveSafePhoto(row.player_photo_ref, fetchPhotoData);

  let startY = 36;
  if (photo) {
    try {
      doc.addImage(photo.dataUrl, photo.format, 152, 35, 42, 42);
    } catch {
      // skip corrupted image format cleanly
    }
  }

  doc.setTextColor(...DARK_SLATE);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text(`INDIVIDUAL PLAYER DOSSIER — ${row.registration_code}`, 14, startY);
  startY += 8;

  const detailsRows = [
    ["Registration ID", row.registration_code],
    ["Category", "Individual (Solo)"],
    ["Full Name", row.player_name],
    ["Free Fire IGN", row.free_fire_name],
    ["Free Fire UID", row.player_uid],
    ["Email", row.email],
    ["Phone", row.phone],
    ["Location", [row.city, row.state].filter(Boolean).join(", ") || "Not specified"],
    ["Entry Fee", `INR ${row.amount}`],
    ["Registration Status", getRegLabel(row)],
    ["Payment Status", getPaymentLabel(row)],
    ["Registered At", formatISTDateTime(row.created_at)],
    ["Profile Photo", photo ? "Attached (top right)" : "Not uploaded"],
  ];

  autoTable(doc, {
    startY,
    margin: { top: 32, bottom: 18, left: 14, right: photo ? 64 : 14 },
    head: [["Field", "Participant Detail"]],
    body: detailsRows,
    showHead: "everyPage",
    styles: { fontSize: 9, cellPadding: 3, overflow: "linebreak" },
    headStyles: { fillColor: BRAND_NAVY, textColor: [255, 255, 255], fontStyle: "bold" },
    alternateRowStyles: { fillColor: ROW_ALT },
    columnStyles: {
      0: { cellWidth: 42, fontStyle: "bold", textColor: DARK_SLATE },
      1: { cellWidth: "auto" },
    },
  });

  addEsportsHeaderAndFooters(
    doc,
    "Individual Player Registration",
    row.registration_code,
    tournament
  );
  doc.save(`winter-arc-${row.registration_code}-player.pdf`);
}

export async function downloadSingleSquadPdf(
  row: PdfRegistrationRecord,
  tournament: Tournament,
  fetchPhotoData?: PhotoDataFetcher
) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const photo = await resolveSafePhoto(row.player_photo_ref, fetchPhotoData);

  if (photo) {
    try {
      doc.addImage(photo.dataUrl, photo.format, 158, 35, 36, 36);
    } catch {
      // ignore invalid image
    }
  }

  doc.setTextColor(...DARK_SLATE);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text(`SQUAD ROSTER DOSSIER — ${row.squad?.squad_name || row.player_name}`, 14, 36);

  autoTable(doc, {
    startY: 43,
    margin: { top: 32, bottom: 18, left: 14, right: photo ? 58 : 14 },
    head: [["Squad Metadata", "Value"]],
    body: [
      ["Registration ID", row.registration_code],
      ["Squad Name", row.squad?.squad_name || "Unnamed Squad"],
      ["Team Leader (Captain)", row.squad?.captain_name || row.player_name],
      ["Captain Email", row.squad?.captain_email || row.email],
      ["Captain Phone", row.squad?.captain_phone || row.phone],
      ["Entry Fee", `INR ${row.amount}`],
      ["Registration Status", getRegLabel(row)],
      ["Payment Status", getPaymentLabel(row)],
      ["Registered At", formatISTDateTime(row.created_at)],
    ],
    showHead: "everyPage",
    styles: { fontSize: 9, cellPadding: 2.8, overflow: "linebreak" },
    headStyles: { fillColor: BRAND_NAVY, textColor: [255, 255, 255], fontStyle: "bold" },
    alternateRowStyles: { fillColor: ROW_ALT },
    columnStyles: { 0: { cellWidth: 44, fontStyle: "bold" } },
  });

  const members = (row.squad?.squad_members ?? [])
    .slice()
    .sort((a, b) => a.slot_number - b.slot_number);

  const memberBody =
    members.length > 0
      ? members.map((m) => [
          `#${m.slot_number}${m.is_captain ? " (LEADER)" : ""}`,
          m.full_name || "—",
          m.free_fire_name,
          m.free_fire_uid,
          m.phone || "—",
        ])
      : [["#", "Squad member rows not recorded", row.free_fire_name, row.player_uid, row.phone]];

  const afterSummaryY =
    ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 110) + 8;

  autoTable(doc, {
    startY: afterSummaryY,
    margin: { top: 32, bottom: 18, left: 14, right: 14 },
    head: [["Slot", "Full Name", "Free Fire IGN", "Free Fire UID", "Phone"]],
    body: memberBody,
    showHead: "everyPage",
    styles: { fontSize: 9, cellPadding: 3, overflow: "linebreak" },
    headStyles: { fillColor: [14, 116, 144], textColor: [255, 255, 255], fontStyle: "bold" },
    alternateRowStyles: { fillColor: ROW_ALT },
    columnStyles: {
      0: { cellWidth: 26, fontStyle: "bold" },
      1: { cellWidth: 42 },
      2: { cellWidth: 42 },
      3: { cellWidth: 38 },
      4: { cellWidth: 34 },
    },
  });

  addEsportsHeaderAndFooters(
    doc,
    "Squad Roster Details",
    `${row.registration_code} • ${row.squad?.squad_name || "Squad"}`,
    tournament
  );
  doc.save(`winter-arc-${row.registration_code}-squad.pdf`);
}

export async function downloadRegisteredPlayersPdf(
  rows: PdfRegistrationRecord[],
  tournament: Tournament,
  fetchPhotoData?: PhotoDataFetcher
) {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const uniqueRows = dedupeRegistrations(rows);

  const photoCache = new Map<string, { dataUrl: string; format: "PNG" | "JPEG" | "WEBP" }>();
  if (fetchPhotoData) {
    const refs = Array.from(
      new Set(uniqueRows.map((r) => r.player_photo_ref).filter(Boolean) as string[])
    ).slice(0, 40);
    await Promise.all(
      refs.map(async (ref) => {
        const img = await resolveSafePhoto(ref, fetchPhotoData);
        if (img) photoCache.set(ref, img);
      })
    );
  }

  const body = uniqueRows.map((r) => {
    const teamLabel =
      r.registration_type === "squad"
        ? `${r.squad?.squad_name || "Squad"} (Capt: ${r.squad?.captain_name || r.player_name})`
        : r.player_name;
    return [
      r.registration_code,
      r.registration_type.toUpperCase(),
      teamLabel,
      r.free_fire_name,
      r.player_uid,
      r.phone,
      r.email,
      getRegLabel(r),
      getPaymentLabel(r),
      r.player_photo_ref && photoCache.has(r.player_photo_ref) ? "" : "None",
    ];
  });

  autoTable(doc, {
    startY: 32,
    margin: { top: 32, bottom: 18, left: 12, right: 12 },
    head: [
      [
        "Reg ID",
        "Type",
        "Player / Squad",
        "FF IGN",
        "UID",
        "Phone",
        "Email",
        "Reg Status",
        "Pay Status",
        "Photo",
      ],
    ],
    body,
    showHead: "everyPage",
    styles: { fontSize: 8, cellPadding: 2.5, overflow: "linebreak", minCellHeight: 11 },
    headStyles: { fillColor: BRAND_NAVY, textColor: [255, 255, 255], fontStyle: "bold" },
    alternateRowStyles: { fillColor: ROW_ALT },
    columnStyles: {
      0: { cellWidth: 26, fontStyle: "bold" },
      1: { cellWidth: 18 },
      2: { cellWidth: 40 },
      3: { cellWidth: 30 },
      4: { cellWidth: 26 },
      5: { cellWidth: 26 },
      6: { cellWidth: 42 },
      7: { cellWidth: 24 },
      8: { cellWidth: 23 },
      9: { cellWidth: 18, halign: "center" },
    },
    didDrawCell: (data) => {
      if (data.section === "body" && data.column.index === 9) {
        const reg = uniqueRows[data.row.index];
        const cached = reg?.player_photo_ref ? photoCache.get(reg.player_photo_ref) : null;
        if (cached) {
          try {
            doc.addImage(
              cached.dataUrl,
              cached.format,
              data.cell.x + 4,
              data.cell.y + 1,
              9,
              9
            );
          } catch {
            // fallback cleanly
          }
        }
      }
    },
  });

  addEsportsHeaderAndFooters(
    doc,
    "Complete Registered Players List",
    `Total Entries: ${uniqueRows.length}`,
    tournament
  );
  doc.save(`winter-arc-registered-players-${tournament.slug}.pdf`);
}

export async function downloadIndividualPlayersOnlyPdf(
  rows: PdfRegistrationRecord[],
  tournament: Tournament,
  fetchPhotoData?: PhotoDataFetcher
) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const individuals = dedupeRegistrations(rows).filter(
    (r) => r.registration_type === "individual"
  );

  const photoCache = new Map<string, { dataUrl: string; format: "PNG" | "JPEG" | "WEBP" }>();
  if (fetchPhotoData) {
    const refs = Array.from(
      new Set(individuals.map((r) => r.player_photo_ref).filter(Boolean) as string[])
    ).slice(0, 30);
    await Promise.all(
      refs.map(async (ref) => {
        const img = await resolveSafePhoto(ref, fetchPhotoData);
        if (img) photoCache.set(ref, img);
      })
    );
  }

  autoTable(doc, {
    startY: 32,
    margin: { top: 32, bottom: 18, left: 14, right: 14 },
    head: [["Reg ID", "Full Name", "Free Fire IGN", "UID", "Contact", "Reg / Pay", "Photo"]],
    body:
      individuals.length > 0
        ? individuals.map((r) => [
            r.registration_code,
            r.player_name,
            r.free_fire_name,
            r.player_uid,
            `${r.phone}\n${r.email}`,
            `${getRegLabel(r)}\nPay: ${getPaymentLabel(r)}`,
            r.player_photo_ref && photoCache.has(r.player_photo_ref) ? "" : "None",
          ])
        : [["—", "No individual registrations recorded yet.", "—", "—", "—", "—", "—"]],
    showHead: "everyPage",
    styles: { fontSize: 8, cellPadding: 2.3, overflow: "linebreak", minCellHeight: 10 },
    headStyles: { fillColor: BRAND_NAVY, textColor: [255, 255, 255] },
    alternateRowStyles: { fillColor: ROW_ALT },
    columnStyles: {
      0: { cellWidth: 25, fontStyle: "bold" },
      1: { cellWidth: 28 },
      2: { cellWidth: 27 },
      3: { cellWidth: 24 },
      4: { cellWidth: 37 },
      5: { cellWidth: 27 },
      6: { cellWidth: 14, halign: "center" },
    },
    didDrawCell: (data) => {
      if (data.section === "body" && data.column.index === 6 && individuals[data.row.index]) {
        const reg = individuals[data.row.index];
        const cached = reg?.player_photo_ref ? photoCache.get(reg.player_photo_ref) : null;
        if (cached) {
          try {
            doc.addImage(cached.dataUrl, cached.format, data.cell.x + 2.5, data.cell.y + 1, 8.5, 8.5);
          } catch {
            // ignore
          }
        }
      }
    },
  });

  addEsportsHeaderAndFooters(
    doc,
    "Individual Players Report",
    `Solo Competitors: ${individuals.length}`,
    tournament
  );
  doc.save(`winter-arc-individual-players-${tournament.slug}.pdf`);
}

export async function downloadSquadsDetailedPdf(
  rows: PdfRegistrationRecord[],
  tournament: Tournament
) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const squads = dedupeRegistrations(rows).filter((r) => r.registration_type === "squad");

  doc.setTextColor(...DARK_SLATE);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text(`REGISTERED SQUADS SUMMARY (${squads.length})`, 14, 35);

  autoTable(doc, {
    startY: 39,
    margin: { top: 32, bottom: 18, left: 14, right: 14 },
    head: [["Reg ID", "Squad Name", "Team Leader", "Members", "Reg Status", "Pay Status"]],
    body:
      squads.length > 0
        ? squads.map((sq) => [
            sq.registration_code,
            sq.squad?.squad_name || "Unnamed Squad",
            sq.squad?.captain_name || sq.player_name,
            String(sq.squad?.squad_members?.length ?? 0),
            getRegLabel(sq),
            getPaymentLabel(sq),
          ])
        : [["—", "No squads registered yet.", "—", "—", "—", "—"]],
    showHead: "everyPage",
    styles: { fontSize: 8.5, cellPadding: 2.5, overflow: "linebreak" },
    headStyles: { fillColor: BRAND_NAVY, textColor: [255, 255, 255] },
    alternateRowStyles: { fillColor: ROW_ALT },
  });

  let nextY =
    ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 90) + 10;
  if (nextY > 245) {
    doc.addPage();
    nextY = 36;
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(...DARK_SLATE);
  doc.text("SQUAD CAPTAINS & TEAMMATES ROSTER", 14, nextY);

  const memberBody: string[][] = [];
  if (squads.length === 0) {
    memberBody.push(["—", "No squad members recorded.", "—", "—", "—"]);
  } else {
    for (const sq of squads) {
      const members = (sq.squad?.squad_members ?? [])
        .slice()
        .sort((a, b) => a.slot_number - b.slot_number);
      const leader = members.find((m) => m.is_captain) ?? members[0];
      const teammates = members.filter((m) => m.id !== leader?.id);

      memberBody.push([
        sq.registration_code,
        sq.squad?.squad_name || sq.player_name,
        leader
          ? `${leader.free_fire_name} (${leader.full_name})\nUID: ${leader.free_fire_uid}`
          : `${sq.free_fire_name} (${sq.player_name})\nUID: ${sq.player_uid}`,
        teammates.length > 0
          ? teammates
              .map(
                (m, idx) =>
                  `${idx + 1}. ${m.free_fire_name} — UID: ${m.free_fire_uid}`
              )
              .join("\n")
          : "No teammate entries saved",
        `${getRegLabel(sq)}\nPay: ${getPaymentLabel(sq)}`,
      ]);
    }
  }

  autoTable(doc, {
    startY: nextY + 4,
    margin: { top: 32, bottom: 18, left: 14, right: 14 },
    head: [["Reg ID", "Squad", "Team Leader (Captain)", "Three Teammates (IGN & UID)", "Status"]],
    body: memberBody,
    showHead: "everyPage",
    styles: { fontSize: 8, cellPadding: 2.5, overflow: "linebreak" },
    headStyles: { fillColor: [14, 116, 144], textColor: [255, 255, 255] },
    alternateRowStyles: { fillColor: ROW_ALT },
    columnStyles: {
      0: { cellWidth: 25, fontStyle: "bold" },
      1: { cellWidth: 30, fontStyle: "bold" },
      2: { cellWidth: 42 },
      3: { cellWidth: 60 },
      4: { cellWidth: 25 },
    },
  });

  addEsportsHeaderAndFooters(
    doc,
    "Squads, Captains & Teammates Report",
    `Total Squads: ${squads.length}`,
    tournament
  );
  doc.save(`winter-arc-squads-rosters-${tournament.slug}.pdf`);
}

export async function downloadTournamentParticipantReportPdf(
  rows: PdfRegistrationRecord[],
  tournament: Tournament,
  slotBreakdown: TournamentSlotBreakdown,
  fetchPhotoData?: PhotoDataFetcher
) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const uniqueRows = dedupeRegistrations(rows);
  const individuals = uniqueRows.filter((r) => r.registration_type === "individual");
  const squads = uniqueRows.filter((r) => r.registration_type === "squad");

  const photoCache = new Map<string, { dataUrl: string; format: "PNG" | "JPEG" | "WEBP" }>();
  if (fetchPhotoData) {
    const refs = Array.from(
      new Set(individuals.map((r) => r.player_photo_ref).filter(Boolean) as string[])
    ).slice(0, 30);
    await Promise.all(
      refs.map(async (ref) => {
        const img = await resolveSafePhoto(ref, fetchPhotoData);
        if (img) photoCache.set(ref, img);
      })
    );
  }

  // Section 1: Individual Players
  doc.setTextColor(...DARK_SLATE);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text(`1. INDIVIDUAL PLAYERS (${individuals.length})`, 14, 35);

  autoTable(doc, {
    startY: 39,
    margin: { top: 32, bottom: 18, left: 14, right: 14 },
    head: [["Reg ID", "Full Name", "Free Fire IGN", "UID", "Contact", "Reg / Pay", "Photo"]],
    body:
      individuals.length > 0
        ? individuals.map((r) => [
            r.registration_code,
            r.player_name,
            r.free_fire_name,
            r.player_uid,
            `${r.phone}\n${r.email}`,
            `${getRegLabel(r)}\nPay: ${getPaymentLabel(r)}`,
            r.player_photo_ref && photoCache.has(r.player_photo_ref) ? "" : "None",
          ])
        : [["—", "No individual registrations recorded yet.", "—", "—", "—", "—", "—"]],
    showHead: "everyPage",
    styles: { fontSize: 8, cellPadding: 2.3, overflow: "linebreak", minCellHeight: 10 },
    headStyles: { fillColor: BRAND_NAVY, textColor: [255, 255, 255] },
    alternateRowStyles: { fillColor: ROW_ALT },
    columnStyles: {
      0: { cellWidth: 25, fontStyle: "bold" },
      1: { cellWidth: 28 },
      2: { cellWidth: 27 },
      3: { cellWidth: 24 },
      4: { cellWidth: 37 },
      5: { cellWidth: 27 },
      6: { cellWidth: 14, halign: "center" },
    },
    didDrawCell: (data) => {
      if (data.section === "body" && data.column.index === 6 && individuals[data.row.index]) {
        const reg = individuals[data.row.index];
        const cached = reg?.player_photo_ref ? photoCache.get(reg.player_photo_ref) : null;
        if (cached) {
          try {
            doc.addImage(
              cached.dataUrl,
              cached.format,
              data.cell.x + 2.5,
              data.cell.y + 1,
              8.5,
              8.5
            );
          } catch {
            // ignore
          }
        }
      }
    },
  });

  // Section 2: Registered Squads Summary
  let nextY =
    ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 85) + 10;
  if (nextY > 245) {
    doc.addPage();
    nextY = 36;
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(...DARK_SLATE);
  doc.text(`2. REGISTERED SQUADS (${squads.length})`, 14, nextY);

  autoTable(doc, {
    startY: nextY + 4,
    margin: { top: 32, bottom: 18, left: 14, right: 14 },
    head: [["Reg ID", "Squad Name", "Team Leader", "Fee (INR)", "Reg Status", "Pay Status"]],
    body:
      squads.length > 0
        ? squads.map((sq) => [
            sq.registration_code,
            sq.squad?.squad_name || "Unnamed Squad",
            sq.squad?.captain_name || sq.player_name,
            `INR ${sq.amount}`,
            getRegLabel(sq),
            getPaymentLabel(sq),
          ])
        : [["—", "No squad registrations recorded yet.", "—", "—", "—", "—"]],
    showHead: "everyPage",
    styles: { fontSize: 8.5, cellPadding: 2.5, overflow: "linebreak" },
    headStyles: { fillColor: [14, 116, 144], textColor: [255, 255, 255] },
    alternateRowStyles: { fillColor: ROW_ALT },
  });

  // Section 3: Squad Captains and Teammates
  nextY =
    ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 140) + 10;
  if (nextY > 245) {
    doc.addPage();
    nextY = 36;
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(...DARK_SLATE);
  doc.text("3. SQUAD CAPTAINS AND TEAMMATES", 14, nextY);

  const squadTableBody: string[][] = [];
  if (squads.length === 0) {
    squadTableBody.push(["—", "No squad registrations recorded yet.", "—", "—"]);
  } else {
    for (const sq of squads) {
      const members = (sq.squad?.squad_members ?? [])
        .slice()
        .sort((a, b) => a.slot_number - b.slot_number);
      const leader = members.find((m) => m.is_captain) ?? members[0];
      const teammates = members.filter((m) => m.id !== leader?.id);

      squadTableBody.push([
        sq.registration_code,
        sq.squad?.squad_name || sq.player_name,
        leader
          ? `${leader.free_fire_name} (${leader.full_name})\nUID: ${leader.free_fire_uid}`
          : `${sq.free_fire_name} (${sq.player_name})\nUID: ${sq.player_uid}`,
        teammates.length > 0
          ? teammates
              .map((m, idx) => `${idx + 1}. ${m.free_fire_name} — UID: ${m.free_fire_uid}`)
              .join("\n")
          : "No teammate rows recorded",
      ]);
    }
  }

  autoTable(doc, {
    startY: nextY + 4,
    margin: { top: 32, bottom: 18, left: 14, right: 14 },
    head: [["Reg ID", "Squad Name", "Team Leader (Captain)", "Teammates (IGN & UID)"]],
    body: squadTableBody,
    showHead: "everyPage",
    styles: { fontSize: 8, cellPadding: 2.5, overflow: "linebreak" },
    headStyles: { fillColor: BRAND_NAVY, textColor: [255, 255, 255] },
    alternateRowStyles: { fillColor: ROW_ALT },
    columnStyles: {
      0: { cellWidth: 26, fontStyle: "bold" },
      1: { cellWidth: 34, fontStyle: "bold" },
      2: { cellWidth: 50 },
      3: { cellWidth: 72 },
    },
  });

  // Section 4: Payment Summary (Restricted Organizer Report — no payment screenshots included)
  nextY =
    ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 180) + 10;
  if (nextY > 240) {
    doc.addPage();
    nextY = 36;
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(...DARK_SLATE);
  doc.text("4. PAYMENT SUMMARY (ORGANIZER RESTRICTED)", 14, nextY);

  const approvedTotal = uniqueRows
    .filter((r) => r.payment?.payment_status === "approved" && r.registration_status !== "cancelled")
    .reduce((sum, r) => sum + (r.payment?.amount ?? r.amount), 0);

  autoTable(doc, {
    startY: nextY + 4,
    margin: { top: 32, bottom: 18, left: 14, right: 14 },
    head: [["Reg ID", "Category", "Amount", "Payment Status", "Verification Mode", "Reference / UTR"]],
    body:
      uniqueRows.length > 0
        ? [
            ...uniqueRows.map((r) => [
              r.registration_code,
              r.registration_type.toUpperCase(),
              `INR ${r.payment?.amount ?? r.amount}`,
              getPaymentLabel(r),
              (r.payment?.verification_mode || r.payment?.payment_method || "upi_qr")
                .replace(/_/g, " ")
                .toUpperCase(),
              r.payment?.utr_number || r.payment?.manual_confirmation_reason || "—",
            ]),
            [
              "SUMMARY",
              `Solo ${slotBreakdown.solo.occupied}/${slotBreakdown.solo.limit} | Squad ${slotBreakdown.squad.occupied}/${slotBreakdown.squad.limit}`,
              `Approved: INR ${approvedTotal}`,
              `Appr: ${slotBreakdown.approvedCount}`,
              `Pend: ${slotBreakdown.pendingCount}`,
              `Canc/Rej: ${slotBreakdown.expiredOrCancelledCount + slotBreakdown.rejectedCount}`,
            ],
          ]
        : [["—", "No payment rows recorded.", "—", "—", "—", "—"]],
    showHead: "everyPage",
    styles: { fontSize: 8, cellPadding: 2.3, overflow: "linebreak" },
    headStyles: { fillColor: [14, 116, 144], textColor: [255, 255, 255] },
    alternateRowStyles: { fillColor: ROW_ALT },
  });

  addEsportsHeaderAndFooters(
    doc,
    "Complete Tournament Participant & Payment Report",
    `${individuals.length} Solo • ${squads.length} Squads`,
    tournament
  );
  doc.save(`winter-arc-tournament-participant-report-${tournament.slug}.pdf`);
}
