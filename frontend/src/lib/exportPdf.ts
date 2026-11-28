import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { formatDate, formatDateTime, truncateHash } from "./utils";

export function exportAuditLogPdf(logs: any[]) {
  const doc = new jsPDF({ orientation: "landscape" });
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.setTextColor(11, 110, 117);
  doc.text("PharmaChain — Immutable On-Chain Audit Report", 14, 18);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(80, 95, 110);
  doc.text(`Generated: ${new Date().toISOString()}  |  Total Records: ${logs.length}`, 14, 25);

  autoTable(doc, {
    startY: 31,
    head: [["Block", "Timestamp", "Contract", "Event", "Actor", "Summary", "Tx Hash"]],
    body: logs.map((l) => [
      String(l.blockNumber),
      formatDateTime(l.timestamp),
      l.contractName,
      l.eventName,
      truncateHash(l.actor, 8, 6),
      l.summary,
      truncateHash(l.txHash, 10, 8),
    ]),
    styles: { fontSize: 8, cellPadding: 2.5 },
    headStyles: { fillColor: [11, 110, 117] },
  });

  doc.save(`pharmachain-audit-report-${Date.now()}.pdf`);
}

export function exportBatchQrPdf(params: {
  batchId: number;
  drugName: string;
  manufacturerName: string;
  expiryDate: string | number;
  merkleRoot: string;
  serials: string[];
  qrDataUrl?: string;
}) {
  const doc = new jsPDF();
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.setTextColor(11, 110, 117);
  doc.text(`PharmaChain Batch #${params.batchId} — Verification & Unit Labels`, 14, 18);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(30, 41, 59);
  doc.text(`Medicine: ${params.drugName}`, 14, 28);
  doc.text(`Manufacturer: ${params.manufacturerName}`, 14, 34);
  doc.text(`Expiry Date: ${formatDate(params.expiryDate)}`, 14, 40);
  doc.text(`Units Merkle Root: ${params.merkleRoot}`, 14, 46);

  if (params.qrDataUrl) {
    doc.addImage(params.qrDataUrl, "PNG", 155, 14, 40, 40);
  }

  autoTable(doc, {
    startY: 58,
    head: [["#", "Unit Serial Number", "Batch ID", "Verification URL"]],
    body: params.serials.map((serial, idx) => [
      String(idx + 1),
      serial,
      `#${params.batchId}`,
      `${window.location.origin}/verify?batchId=${params.batchId}&serial=${encodeURIComponent(serial)}`,
    ]),
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    headStyles: { fillColor: [11, 110, 117] },
  });

  doc.save(`pharmachain-batch-${params.batchId}-labels.pdf`);
}
