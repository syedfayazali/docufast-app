import React, { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, Check, Upload, X, FileText } from "lucide-react";
import Header from "@/components/Header";
import BottomNav from "@/components/BottomNav";
import { backend } from "@/api/backend";
import { useAuth } from "@/lib/AuthContext";
import AddressPicker, { addressToFormFields } from "@/components/AddressPicker";
import { listMyDocuments, rememberApplicationDocs } from "@/lib/myDocuments";
import useBackClose from "@/lib/useBackClose";
import { ButtonLoader, SavingOverlay } from "@/components/loaders";

const steps = ["Details", "Documents", "Review & Pay"];

// Applicant details remembered from the customer's previous application, so the
// form only has to be filled in once.
const SAVED_FIELDS = ["fullName", "parentName", "dob", "gender", "mobile", "email", "address", "city", "district", "state", "pin"];

const ADDRESS_FIELDS = ["address", "city", "district", "state", "pin"];

function pickSavedDetails(app) {
  const saved = app?.form_data || {};
  const fallback = { fullName: app?.customer_name, mobile: app?.customer_mobile, email: app?.customer_email };
  return SAVED_FIELDS.reduce((acc, key) => {
    const value = saved[key] || fallback[key];
    return value ? { ...acc, [key]: value } : acc;
  }, {});
}

export default function Apply() {
  const { serviceId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [step, setStep] = useState(1);
  const [service, setService] = useState(null);
  const [form, setForm] = useState({
    fullName: "", parentName: "", dob: "", gender: "", mobile: "", email: "",
    address: "", city: "", district: "", state: "", pin: "",
  });
  const [docs, setDocs] = useState({});
  const [files, setFiles] = useState({});
  const [docError, setDocError] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [prefilled, setPrefilled] = useState(false);
  const [editPersonal, setEditPersonal] = useState(false);
  const [addressId, setAddressId] = useState(null);
  const [showAddress, setShowAddress] = useState(false);
  const [moreDetails, setMoreDetails] = useState(false);
  const [myDocs, setMyDocs] = useState(null);
  const [choosingFor, setChoosingFor] = useState(null);
  React.useEffect(() => { if (user) listMyDocuments().then(setMyDocs).catch(() => setMyDocs([])); }, [user]);
  const useSaved = (label, doc) => {
    setDocError("");
    setDocs((d) => ({ ...d, [label]: `${doc.title} (from My Documents)` }));
    setFiles((f) => ({ ...f, [label]: { saved: doc } }));
    setChoosingFor(null);
  };
  const addressChosen = React.useRef(false);

  React.useEffect(() => {
    backend.entities.Service.get(serviceId).then(setService).catch(() => {});
  }, [serviceId]);

  React.useEffect(() => {
    if (!user) return;
    backend.entities.Application.filter({ created_by_id: user.id }, "-created_date", 1)
      .then((rows) => {
        const prev = (Array.isArray(rows) ? rows[0] : rows?.items?.[0]) || null;
        const saved = pickSavedDetails(prev);
        // First application: start from the account's name, email and phone.
        if (!prev) {
          setForm((f) => ({
            ...f,
            fullName: f.fullName || user.full_name || "",
            email: f.email || user.email || "",
            mobile: f.mobile || String(user.phone || "").replace(/\D/g, "").slice(-10),
          }));
          return;
        }
        // A saved address (chosen in the picker) always wins over the old free-text address.
        if (addressChosen.current) ADDRESS_FIELDS.forEach((k) => delete saved[k]);
        if (!Object.keys(saved).length) return;
        setForm((f) => ({ ...f, ...saved }));
        setPrefilled(true);
      })
      .catch(() => {});
  }, [user]);

  const setField = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const chooseAddress = (a) => {
    addressChosen.current = !!a;
    setAddressId(a?.id || (a ? "once" : null));
    setForm((f) => ({
      ...f,
      ...(a ? addressToFormFields(a) : { address: "", city: "", district: "", state: "", pin: "" }),
    }));
    setErrors((e) => ({ ...e, address: undefined }));
  };

  const ALLOWED_TYPES = ["application/pdf", "image/jpeg", "image/png"];
  const [shrinking, setShrinking] = useState("");
  const pickFile = async (label, file) => {
    setDocError("");
    if (!file) return;
    if (!ALLOWED_TYPES.includes(file.type)) {
      setDocError("Only PDF, JPG or PNG files are accepted.");
      return;
    }
    // Phone camera photos are often bigger than 5 MB: shrink them instead of refusing them.
    if (file.type !== "application/pdf" && file.size > 1.5 * 1024 * 1024) {
      setShrinking(label);
      file = await shrinkImage(file).catch(() => file);
      setShrinking("");
    }
    if (file.size > 5 * 1024 * 1024) {
      setDocError(file.type === "application/pdf" ? "This PDF is larger than 5 MB. Please send a smaller PDF, or photos of the pages." : "This photo is too large. Please take it again or send a smaller one.");
      return;
    }
    setDocs((d) => ({ ...d, [label]: file.name }));
    setFiles((f) => ({ ...f, [label]: file }));
  };
  const removeFile = (label) => {
    setDocs((d) => ({ ...d, [label]: null }));
    setFiles((f) => ({ ...f, [label]: null }));
  };

  const validatePersonal = () => {
    const e = {};
    const mobile = String(form.mobile || "").replace(/[\s-]/g, "").replace(/^(\+91|91|0)(?=\d{10}$)/, "");
    if (!form.fullName || form.fullName.trim().length < 2) e.fullName = "Please enter your name";
    if (!/^[6-9]\d{9}$/.test(mobile)) e.mobile = "Enter a 10-digit mobile number";
    else if (mobile !== form.mobile) setField("mobile", mobile);
    if (needsAddress && !form.address) e.address = "We post this to you, so please choose or add your address";
    setErrors(e);
    // Name or mobile wrong while the saved card is shown: open the fields so the customer can fix them.
    if (e.fullName || e.mobile) setEditPersonal(true);
    return Object.keys(e).length === 0;
  };

  const next = () => {
    if (step === 1 && !validatePersonal()) return;
    if (step === 2 && !Object.values(docs).some(Boolean)) {
      setDocError("Please upload at least one document to continue.");
      return;
    }
    setDocError("");
    setStep((s) => Math.min(s + 1, steps.length));
  };

  // Creates the application as an unpaid draft, then sends the customer straight to payment.
  // It only becomes "Under Review" once the payment is confirmed on the server.
  const submit = async () => {
    setSubmitting(true);
    setSubmitError("");
    const govt = service?.government_fee || 0;
    const charge = service?.service_charge || 0;
    const other = service?.other_charges || 0;
    const total = charge + other; // only our fee is collected; the official fee is paid by the customer to the department
    const ref = `DFI-2026-${String(Math.floor(100000 + Math.random() * 899999))}`;
    const docNames = Object.entries(docs).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`);
    try {
      // Tidy up: remove this customer's earlier unpaid drafts for the same service
      // (only ones where no payment was ever attempted).
      try {
        const old = await backend.entities.Application.filter({ created_by_id: user.id, service_id: serviceId, status: "Draft" });
        for (const o of old) {
          const pays = await backend.entities.Payment.filter({ application_id: o.id });
          if (pays.some((p) => p.razorpay_order_id || p.utr || p.payment_proof_uri || p.status !== "Pending")) continue;
          for (const p of pays) await backend.entities.Payment.delete(p.id);
          await backend.entities.Application.delete(o.id);
        }
      } catch {
        /* not critical */
      }

      // Upload the real files to private storage; keep only their paths in the record.
      const docPaths = {};
      const fresh = [];
      for (const [label, file] of Object.entries(files)) {
        if (!file || !docs[label]) continue;
        if (file.saved) { docPaths[label] = file.saved.file_path; continue; } // already in My Documents
        const up = await backend.integrations.Core.UploadPrivateFile({ file, folder: "documents" });
        docPaths[label] = up.file_uri;
        fresh.push({ title: label, path: up.file_uri, file });
      }
      const app = await backend.entities.Application.create({
        reference: ref,
        service_id: serviceId,
        service_name: service?.name || "",
        category: service?.category || "",
        customer_name: form.fullName || "",
        customer_mobile: form.mobile || "",
        customer_email: form.email || "",
        status: "Draft",
        form_data: { ...form, _doc_paths: docPaths },
        documents: docNames,
        government_fee: govt,
        service_charge: charge,
        other_charges: other,
        total,
        appointment_required: !!service?.appointment_required,
      });
      await backend.entities.Payment.create({
        reference: `PAY-${Date.now().toString().slice(-6)}`,
        application_id: app.id,
        application_ref: ref,
        customer_name: form.fullName || "",
        customer_email: form.email || "",
        service_name: service?.name || "",
        government_fee: govt,
        service_charge: charge,
        other_charges: other,
        total,
        status: "Pending",
      });
      // Keep the new files in My Documents for next time (never blocks the order).
      await rememberApplicationDocs(app.id, fresh);
      navigate(`/pay?app=${app.id}`, { replace: true });
    } catch (e) {
      setSubmitError("Could not save your application. Please try again.");
      setSubmitting(false);
    }
  };

  const needsAddress = !!service?.needs_address;
  const addressText = [form.address, form.city, form.state, form.pin].filter(Boolean).join(", ");

  // Services saved without a document list (empty []) still get a sensible default list.
  const requirements =
    Array.isArray(service?.requirements) && service.requirements.length > 0
      ? service.requirements
      : ["Applicant ID proof", "Address proof", "Photograph"];
  const OTHER_DOC = "Other supporting document (optional)";
  const uploadRows = [...requirements, OTHER_DOC];
  const uploadedRequired = requirements.filter((r) => docs[r]).length;

  return (
    <div className="min-h-screen bg-secondary/40">
      <SavingOverlay open={submitting} message="Sending to DocuFast…" note="Uploading your documents. Keep this page open." />
      <Header />
      <main className="mx-auto max-w-5xl px-4 pb-24 pt-4">
        <button onClick={() => navigate(-1)} className="mb-3 inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> Back
        </button>

        {/* Stepper */}
        <div className="flex items-center justify-between rounded-2xl border border-border bg-white p-4 shadow-card">
          {steps.map((s, i) => {
            const idx = i + 1;
            const done = idx < step;
            const current = idx === step;
            return (
              <React.Fragment key={s}>
                <div className="flex flex-col items-center gap-1">
                  <div className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold ${
                    done ? "bg-emerald-500 text-white" : current ? "bg-gold text-navy" : "bg-secondary text-muted-foreground"
                  }`}>
                    {done ? <Check className="h-4 w-4" /> : idx}
                  </div>
                  <span className={`text-[10px] font-medium ${current ? "text-navy" : "text-muted-foreground"}`}>{s}</span>
                </div>
                {i < steps.length - 1 && <div className={`h-0.5 flex-1 ${done ? "bg-emerald-500" : "bg-border"}`} />}
              </React.Fragment>
            );
          })}
        </div>

        <div className="mt-4 rounded-2xl border border-border bg-white p-5 shadow-card">
          {service && (
            <div className="mb-4 flex items-center gap-2 rounded-xl bg-navy/5 px-3 py-2.5">
              <FileText className="h-4 w-4 text-navy" />
              <span className="text-sm font-semibold text-navy">{service.name}</span>
            </div>
          )}

          {/* Step 1: Applicant details + address */}
          {step === 1 && (
            <div className="space-y-4">
              <div className="space-y-3">
                <h2 className="font-heading text-base font-bold text-navy">Applicant Details</h2>
                {prefilled && form.fullName && form.mobile && !editPersonal ? (
                  <div className="flex items-start justify-between gap-3 rounded-xl bg-secondary/60 p-3">
                    <div className="min-w-0 text-sm">
                      <p className="font-semibold text-navy">{form.fullName}</p>
                      <p className="text-xs text-muted-foreground">
                        {[form.mobile, form.email].filter(Boolean).join(" · ")}
                      </p>
                      <p className="mt-1 text-[11px] text-emerald-700">Saved from your last application</p>
                    </div>
                    <button onClick={() => setEditPersonal(true)} className="shrink-0 text-xs font-semibold text-navy underline">
                      Edit
                    </button>
                  </div>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input label="Full Name (as on your documents)" value={form.fullName} onChange={(v) => setField("fullName", v)} error={errors.fullName} required />
                    <Input label="Mobile" type="tel" value={form.mobile} onChange={(v) => setField("mobile", v)} error={errors.mobile} required />
                    <Input label="Email (optional)" type="email" value={form.email} onChange={(v) => setField("email", v)} />
                    {moreDetails || form.parentName || form.dob || form.gender ? (
                      <>
                        <Input label="Father/Mother/Spouse Name (optional)" value={form.parentName} onChange={(v) => setField("parentName", v)} />
                        <Input label="Date of Birth (optional)" type="date" value={form.dob} onChange={(v) => setField("dob", v)} />
                        <Select label="Gender (optional)" value={form.gender} onChange={(v) => setField("gender", v)} options={["", "Male", "Female", "Other"]} />
                      </>
                    ) : (
                      <button type="button" onClick={() => setMoreDetails(true)} className="self-end pb-3 text-left text-xs font-semibold text-navy underline">
                        + Add father's name, date of birth (optional)
                      </button>
                    )}
                  </div>
                )}
              </div>

              {needsAddress || showAddress ? (
                <div className="space-y-2">
                  <h2 className="font-heading text-base font-bold text-navy">{needsAddress ? "Delivery address" : "Your address (optional)"}</h2>
                  {needsAddress && <p className="text-xs text-muted-foreground">We post this to you, so we need the address to send it to.</p>}
                  <AddressPicker selectedId={addressId} onSelect={chooseAddress} />
                  {errors.address && <p className="text-[11px] text-red-500">{errors.address}</p>}
                </div>
              ) : (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-border px-3 py-2.5">
                  <p className="text-xs text-muted-foreground">No address needed for this service.</p>
                  <button type="button" onClick={() => setShowAddress(true)} className="shrink-0 text-xs font-semibold text-navy underline">Add one anyway</button>
                </div>
              )}
            </div>
          )}

          {/* Step 2: Documents */}
          {step === 2 && (
            <div>
              <h2 className="font-heading text-base font-bold text-navy">Upload Documents</h2>
              <p className="mt-1 text-xs text-muted-foreground">Photos or PDFs. {myDocs?.length ? "Pick from My Documents or upload new ones. " : ""}New files are kept in My Documents for next time.</p>
              {docError && <p className="mt-2 text-xs font-medium text-red-600">{docError}</p>}
              <div className="mt-3 space-y-3">
                {uploadRows.map((r) => (
                  <div key={r} className="rounded-xl border border-border p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-foreground">{r}</span>
                      {shrinking === r ? (
                        <span className="text-xs font-semibold text-muted-foreground">Preparing photo…</span>
                      ) : docs[r] ? (
                        <button onClick={() => removeFile(r)} className="text-xs font-semibold text-red-500">Remove</button>
                      ) : (
                        <span className="flex shrink-0 items-center gap-3">
                          {myDocs?.length > 0 && (
                            <button type="button" onClick={() => setChoosingFor(r)} className="text-xs font-semibold text-navy underline">My Documents</button>
                          )}
                          <label className="cursor-pointer text-xs font-semibold text-gold">
                            <Upload className="mr-1 inline h-3.5 w-3.5" />Upload
                            <input type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" className="hidden" onChange={(e) => { pickFile(r, e.target.files[0]); e.target.value = ""; }} />
                          </label>
                        </span>
                      )}
                    </div>
                    {docs[r] && (
                      <div className="mt-2 flex items-center gap-2 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs text-emerald-700">
                        <Check className="h-3.5 w-3.5" /> {docs[r]}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Step 3: Review & Pay */}
          {step === 3 && (
            <div>
              <h2 className="font-heading text-base font-bold text-navy">Review &amp; Pay</h2>
              <div className="mt-3 space-y-1.5 rounded-xl bg-secondary/60 p-3 text-sm">
                <Row label="Name" value={form.fullName || "—"} />
                <Row label="Mobile" value={form.mobile || "—"} />
                {(needsAddress || addressText) && <Row label="Address" value={addressText || "—"} />}
                <Row label="Documents" value={`${uploadedRequired} of ${requirements.length} required uploaded`} />
              </div>
              {uploadedRequired < requirements.length && (
                <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-800">
                  Missing: {requirements.filter((r) => !docs[r]).join(", ")}. You can go back to add them — missing documents can delay your application.
                </p>
              )}
              {service && (
                <div className="mt-3 space-y-1.5 rounded-xl bg-secondary/60 p-3 text-sm">
                  <Row label="DocuFast Service Charge" value={`₹${service.service_charge || 0}`} />
                  {(service.other_charges || 0) > 0 && <Row label={service.other_charges_note || "Other Charges"} value={`₹${service.other_charges}`} />}
                  <div className="flex justify-between border-t border-border pt-1.5 font-semibold">
                    <span>You pay DocuFast</span>
                    <span className="text-gold">₹{(service.service_charge || 0) + (service.other_charges || 0)}</span>
                  </div>
                  {(service.government_fee || 0) > 0 && (
                    <p className="pt-1 text-[11px] text-amber-800">Official fee ₹{service.government_fee} is not part of this payment. You pay it directly to the department.</p>
                  )}
                </div>
              )}
              <label className="mt-4 flex cursor-pointer items-start gap-2 rounded-xl bg-secondary/60 p-3 text-left text-xs text-muted-foreground">
                <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  I confirm the information and documents are correct. I have read and agree to the{" "}
                  <a href="/terms" target="_blank" rel="noreferrer" className="font-semibold text-navy underline">Terms</a>,{" "}
                  <a href="/privacy" target="_blank" rel="noreferrer" className="font-semibold text-navy underline">Privacy Policy</a> and{" "}
                  <a href="/refund-policy" target="_blank" rel="noreferrer" className="font-semibold text-navy underline">Refund Policy</a>, and I understand
                  DocuFast is an independent private service, not a government office, and cannot guarantee approval.
                </span>
              </label>
              <p className="mt-2 text-[11px] text-muted-foreground">
                Your request reaches the DocuFast team as soon as your payment is confirmed.
              </p>
            </div>
          )}

          {step === steps.length && !agreed && !submitting && (
            <p className="mt-3 text-center text-[11px] font-medium text-amber-700">Tick the box above to continue to payment.</p>
          )}
          {submitError && (
            <p className="mt-3 text-center text-xs font-medium text-red-600">{submitError}</p>
          )}

          {/* Nav buttons */}
          <div className="mt-6 flex gap-3">
            {step > 1 && (
              <button onClick={() => setStep((s) => s - 1)} className="flex-1 rounded-xl border border-border py-3 text-sm font-semibold text-foreground">
                Back
              </button>
            )}
            {step < steps.length ? (
              <button onClick={next} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-navy py-3 text-sm font-semibold text-white">
                Continue <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <button onClick={submit} disabled={submitting || !agreed} title={agreed ? "" : "Tick the box above first"} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gold py-3 text-sm font-bold text-navy disabled:opacity-60">
                {submitting ? <ButtonLoader>Saving…</ButtonLoader> : `Pay ₹${(service?.service_charge || 0) + (service?.other_charges || 0)} & Submit`}
              </button>
            )}
          </div>
        </div>
      </main>
      {choosingFor && (
        <ChooseSaved label={choosingFor} docs={myDocs || []} onPick={(d) => useSaved(choosingFor, d)} onClose={() => setChoosingFor(null)} />
      )}
      <BottomNav />
    </div>
  );
}

/** Pick a document already in My Documents; the closest names come first. */
function ChooseSaved({ label, docs, onPick, onClose }) {
  useBackClose(true, onClose);
  // Words that say what the paper is (Aadhaar, PAN, birth), not generic ones (card, certificate, proof).
  const COMMON = new Set(["card", "cards", "certificate", "proof", "copy", "copies", "document", "documents", "self", "attested", "original", "the", "and", "for", "with", "class", "memo", "any", "one"]);
  const words = label.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !COMMON.has(w));
  const score = (d) => words.filter((w) => d.title.toLowerCase().includes(w)).length;
  const list = [...docs].sort((a, b) => score(b) - score(a));
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/55 sm:items-center" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Choose from My Documents" onClick={(e) => e.stopPropagation()} className="max-h-[80vh] w-full max-w-md overflow-y-auto rounded-t-[26px] bg-white px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 sm:rounded-[26px]">
        <span className="mx-auto mb-3 block h-[5px] w-11 rounded-full bg-slate-200 sm:hidden" />
        <h2 className="px-1 text-lg font-extrabold text-navy">My Documents</h2>
        <p className="mb-2 px-1 text-xs text-muted-foreground">For: {label}</p>
        {list.map((d) => (
          <button key={d.id} type="button" onClick={() => onPick(d)} className="flex w-full items-center gap-3 rounded-2xl px-2 py-2.5 text-left hover:bg-secondary">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-navy/5 text-navy"><FileText className="h-5 w-5" /></span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-bold text-navy">{d.title}</span>
              <span className="block truncate text-[11px] text-muted-foreground">{new Date(d.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</span>
            </span>
            {score(d) > 0 && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">Match</span>}
          </button>
        ))}
      </div>
    </div>
  );
}

function Row({ label, value }) {
  return <div className="flex justify-between"><span className="text-muted-foreground">{label}</span><span className="font-medium">{value}</span></div>;
}

function Input({ label, value, onChange, type = "text", error, required, full }) {
  return (
    <div className={full ? "sm:col-span-2" : ""}>
      <label className="mb-1 block text-xs font-semibold text-foreground">{label}{required && <span className="text-gold">*</span>}</label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`w-full rounded-xl border bg-white px-3 py-2.5 text-sm outline-none focus:border-gold ${error ? "border-red-400" : "border-input"}`}
      />
      {error && <p className="mt-1 text-[11px] text-red-500">{error}</p>}
    </div>
  );
}

function Select({ label, value, onChange, options }) {
  return (
    <div>
      <label className="mb-1 block text-xs font-semibold text-foreground">{label}</label>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="w-full rounded-xl border border-input bg-white px-3 py-2.5 text-sm outline-none focus:border-gold">
        {options.map((o) => <option key={o} value={o}>{o || "Select"}</option>)}
      </select>
    </div>
  );
}
/** Shrink a large photo to at most 2000 px on its long side, as a JPEG. */
function shrinkImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 2000 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob((b) => (b ? resolve(new File([b], file.name.replace(/\.(png|jpe?g)$/i, "") + ".jpg", { type: "image/jpeg" })) : reject(new Error("shrink"))), "image/jpeg", 0.85);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("image")); };
    img.src = url;
  });
}
