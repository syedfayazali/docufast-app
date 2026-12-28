// My Documents: the customer's own papers (uploaded with an application or added by hand),
// kept private in their folder so they can view, save, share, print or reuse them later.
import { backend } from "@/api/backend";
import { putSharedFiles } from "@/lib/sharedFiles";

const Core = () => backend.integrations.Core;
const native = (fn) => { try { return !!window.DFNative && typeof window.DFNative[fn] === "function"; } catch { return false; } };

/** Common document names offered when adding one (the customer can type their own). */
export const DOC_TITLES = [
  "Aadhaar card", "PAN card", "Passport", "Voter ID", "Driving licence", "Ration card", "Passport photo",
  "Birth certificate", "10th / SSC memo", "Degree certificate", "Income certificate", "Caste certificate",
  "Bank passbook", "Electricity bill", "Rental agreement", "Signature",
];

/**
 * What My Documents shows: documents the customer saved themselves, and documents DocuFast issued
 * to them (finished translations). Files sent with an application stay with that application.
 */
export async function listMyDocuments() {
  const [mine, issued] = await Promise.all([
    backend.entities.UserDocument.filter({ source: "upload" }, "-created_at", 500),
    backend.entities.Translation.filter({ status: "issued" }, "-issued_at", 200).catch(() => []),
  ]);
  const fromDocuFast = issued.filter((t) => t.file_path).map((t) => ({
    id: `t-${t.id}`, title: `Translation · ${t.doc_type || "document"}`, file_path: t.file_path, file_name: `${t.code || "translation"}.pdf`,
    mime: "application/pdf", size: null, source: "issued", application_id: t.application_id, created_at: t.issued_at || t.created_date,
  }));
  return [...mine, ...fromDocuFast].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
}

/** Upload a file into My Documents. */
export async function addMyDocument(file, title) {
  const { file_uri } = await Core().UploadPrivateFile({ file, folder: "my-documents" });
  return backend.entities.UserDocument.create({
    title: String(title || file.name).trim().slice(0, 120), file_path: file_uri,
    file_name: file.name.slice(0, 200), mime: file.type || null, size: file.size, source: "upload",
  });
}

/** Delete a document the customer saved (issued documents can't be removed here). */
export async function removeMyDocument(doc) {
  if (doc.source !== "upload") throw new Error("Documents issued by DocuFast stay in your account.");
  await backend.entities.UserDocument.delete(doc.id);
  if (doc.source === "upload" && /\/my-documents\//.test(doc.file_path)) {
    // A file picked from My Documents for an application is that order's copy too: keep it,
    // so DocuFast and the shop can still open it. Only the My Documents entry goes.
    const apps = await backend.entities.Application.list("-created_date", 500).catch(() => null);
    if (!apps) return; // can't tell, so keep the file
    const used = apps.some((a) => Object.values(a.form_data?._doc_paths || {}).includes(doc.file_path));
    if (!used) await Core().DeleteMyDocumentFile({ file_uri: doc.file_path }).catch(() => {});
  }
}

export const niceName = (doc) => {
  const ext = (doc.file_name || doc.file_path || "").match(/\.(pdf|jpe?g|png)$/i)?.[0] || (doc.mime === "application/pdf" ? ".pdf" : ".jpg");
  return `${doc.title.replace(/[^\w\- ]+/g, "").trim() || "document"}${ext.toLowerCase()}`;
};

export async function viewUrl(doc) {
  return (await Core().CreateFileSignedUrl({ file_uri: doc.file_path, expires_in: 600 })).signed_url;
}

async function asFile(doc) {
  const blob = await Core().DownloadPrivateFile({ file_uri: doc.file_path });
  return new File([blob], niceName(doc), { type: blob.type || doc.mime || "application/octet-stream" });
}

/** Save a copy on the phone / computer. */
export async function saveDocument(doc) {
  const url = (await Core().CreateFileSignedUrl({ file_uri: doc.file_path, expires_in: 300, download: niceName(doc) })).signed_url;
  // In the Android app the download opens in Chrome, which saves it to Downloads.
  if (native("platform")) { window.location.href = url; return "opened"; }
  const a = document.createElement("a");
  a.href = url; a.download = niceName(doc); a.rel = "noopener";
  document.body.appendChild(a); a.click(); a.remove();
  return "saved";
}

/** Share to WhatsApp, email and so on. */
export async function shareDocuments(docs) {
  if (native("shareFiles")) {
    // DocuFast Android app (next version): the phone's own share sheet with the real files.
    const links = await Promise.all(docs.map(async (d) => ({ url: (await Core().CreateFileSignedUrl({ file_uri: d.file_path, expires_in: 300 })).signed_url, name: niceName(d), mime: d.mime || "" })));
    window.DFNative.shareFiles(JSON.stringify(links));
    return "shared";
  }
  const files = await Promise.all(docs.map(asFile));
  if (navigator.canShare && navigator.canShare({ files })) {
    try { await navigator.share({ files, title: docs.length === 1 ? docs[0].title : "Documents" }); return "shared"; }
    catch (e) { if (e?.name === "AbortError") return "cancelled"; }
  }
  // No share sheet here (current Android app or a computer): save it instead, so it can be sent from the phone.
  for (const d of docs) await saveDocument(d);
  return "saved-instead";
}

/** Print at a DocuFast shop: the files go to "Print near you" ready to order. */
export async function printDocuments(docs, navigate) {
  const files = await Promise.all(docs.map(asFile));
  const n = await putSharedFiles(files);
  if (!n) throw new Error("These files can't be printed here. Save them and print from Print near you.");
  navigate("/print/share");
}
