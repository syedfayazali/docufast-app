import React, { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Check, Upload, FileText, MapPin, PenLine, Building2 } from "lucide-react";
import Header from "@/components/Header";
import BottomNav from "@/components/BottomNav";
import { backend } from "@/api/backend";
import { useAuth } from "@/lib/AuthContext";
import AddressPicker, { addressToFormFields } from "@/components/AddressPicker";
import { listMyDocuments } from "@/lib/myDocuments";
import useBackClose from "@/lib/useBackClose";
import { ButtonLoader, SavingOverlay } from "@/components/loaders";
import { splitRequirements, paysAfterReview } from "@/lib/requirements";

const steps = ["Details", "Documents", "Review"];

// A reference like DFI-2027-483920: the current year and six random digits (the database keeps them unique).
const newReference = () => {
  const n = new Uint32Array(1);
  (globalThis.crypto || window.crypto).getRandomValues(n);
  return `DFI-${new Date().getFullYear()}-${String(100000 + (n[0] % 900000))}`;
};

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
  const [details, setDetails] = useState("");
  const [detailsError, setDetailsError] = useState("");
  const [noDocsWarned, setNoDocsWarned] = useState(false);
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
  const pickSaved = (label, doc) => {
    setDocError("");
    setDocs((d) => ({ ...d, [label]: `${doc.title} · from My Documents` }));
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
    setDocs((d) => ({ ...d, [label]: `${file.name} · uploaded` }));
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
    if (step === 2) {
      if (parts.type.length && details.trim().length < 3) {
        setDetailsError("Please type the details listed above, so we can start without calling you.");
        return;
      }
      setDetailsError("");
      // No documents yet: say so once, then let the customer continue (we can ask for them later).
      if (uploadNeeded && !Object.values(docs).some(Boolean) && !noDocsWarned) {
        setNoDocsWarned(true);
        setDocError("You have not added any documents yet. Tap Continue again to go on without them; our team will ask you for them, which can take longer.");
        return;
      }
    }
    setDocError("");
    setStep((s) => Math.min(s + 1, steps.length));
    window.scrollTo(0, 0);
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
    const docNames = Object.entries(docs).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`);
    try {
      // Tidy up: remove this customer's earlier unpaid drafts for the same service
      // (only ones where no payment was ever attempted).
      try {
        const old = await backend.entities.Application.filter({ created_by_id: user.id, service_id: serviceId, status: "Draft" });
        // One query for all their payments (not one per draft), then the deletes side by side.
        const allPays = old.length ? await backend.entities.Payment.filter({ application_id: old.map((o) => o.id) }) : [];
        await Promise.all(old.map(async (o) => {
          const pays = allPays.filter((p) => p.application_id === o.id);
          if (o.form_data?._checked) return; // already checked by our team and waiting for payment: keep it
          if (pays.some((p) => p.razorpay_order_id || p.utr || p.payment_proof_uri || p.status !== "Pending")) return;
          await Promise.all(pays.map((p) => backend.entities.Payment.delete(p.id)));
          await backend.entities.Application.delete(o.id);
        }));
      } catch {
        /* not critical */
      }

      // Upload the real files to private storage; keep only their paths in the record.
      const docPaths = {};
      for (const [label, file] of Object.entries(files)) {
        if (!file || !docs[label]) continue;
        if (file.saved) { docPaths[label] = file.saved.file_path; continue; } // already in My Documents
        const up = await backend.integrations.Core.UploadPrivateFile({ file, folder: "documents" });
        docPaths[label] = up.file_uri;
      }
      const fields = {
        service_id: serviceId,
        service_name: service?.name || "",
        category: service?.category || "",
        customer_name: form.fullName || "",
        customer_mobile: form.mobile || "",
        customer_email: form.email || "",
        status: "Draft",
        form_data: { ...form, ...(details.trim() ? { details: details.trim() } : {}), _doc_paths: docPaths },
        documents: docNames,
        government_fee: govt,
        service_charge: charge,
        other_charges: other,
        total,
        appointment_required: !!service?.appointment_required,
      };
      // A reference number that is already taken (very rare) is retried with a new one.
      let app = null; let ref = "";
      for (let tries = 0; !app; tries++) {
        ref = newReference();
        try { app = await backend.entities.Application.create({ reference: ref, ...fields }); }
        catch (e) { if (tries >= 2 || !/duplicate|unique|reference/i.test(e?.message || "")) throw e; }
      }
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
      // High-value services: our team checks first, and asks for payment once everything is in order.
      if (app.status === "Checking") {
        navigate(`/apply/${serviceId}/success`, { replace: true, state: { id: app.id, ref, service: service?.name, check: true } });
        return;
      }
      navigate(`/pay?app=${app.id}`, { replace: true });
    } catch (e) {
      setSubmitError("Could not save your application. Please try again.");
      setSubmitting(false);
    }
  };

  const needsAddress = !!service?.needs_address;
  const addressText = [form.address, form.city, form.state, form.pin].filter(Boolean).join(", ");

  // Requirements come in three kinds: documents to upload, details to type, and things for the office.
  // Services saved without any list (empty []) still get a sensible default document list.
  const hasList = Array.isArray(service?.requirements) && service.requirements.length > 0;
  const parts = hasList ? splitRequirements(service) : { upload: ["Applicant ID proof", "Address proof", "Photograph"].map((k) => ({ key: k, label: k })), type: [], office: [] };
  const requirements = parts.upload.map((r) => r.key);
  const labelOf = Object.fromEntries(parts.upload.map((r) => [r.key, r.label]));
  const uploadNeeded = requirements.length > 0;
  const payLater = paysAfterReview(service);
  const OTHER_DOC = "Other supporting document (optional)";
  const uploadRows = [...requirements, OTHER_DOC];
  const uploadedRequired = requirements.filter((r) => docs[r]).length;

  return (
    <div className="min-h-screen bg-secondary/40">
      <SavingOverlay open={submitting} message="Sending to DocuFast…" note="Uploading your documents. Keep this page open." />
      <Header back={step > 1 ? () => { setStep((x) => x - 1); window.scrollTo(0, 0); } : true} title={service?.name || "Start a service"} />
      <main className="mx-auto max-w-3xl px-4 pb-48 pt-4">
        {/* Stepper: Details — Documents — Review */}
        <ol className="flex items-center gap-2 px-0.5" aria-label="Steps">
          {steps.map((s, i) => {
            const idx = i + 1;
            const done = idx < step;
            const current = idx === step;
            return (
              <React.Fragment key={s}>
                <li className="flex shrink-0 items-center gap-1.5" aria-current={current ? "step" : undefined}>
                  <span className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold ${done ? "bg-emerald-600 text-white" : current ? "bg-gold text-navy" : "bg-slate-200 text-slate-500"}`}>
                    {done ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : idx}
                  </span>
                  <span className={`text-[12px] font-semibold ${current ? "text-navy" : "text-muted-foreground"}`}>{s}</span>
                </li>
                {i < steps.length - 1 && <li aria-hidden="true" className={`h-0.5 flex-1 rounded ${done ? "bg-emerald-600" : "bg-slate-200"}`} />}
              </React.Fragment>
            );
          })}
        </ol>

          {/* Step 1: your details */}
          {step === 1 && (
            <>
              <section className="mt-3.5 rounded-2xl border border-border bg-white p-4 shadow-card">
                <h2 className="mb-3 font-heading text-[16px] font-extrabold text-navy">Your details</h2>
                {prefilled && form.fullName && form.mobile && !editPersonal ? (
                  <div className="flex items-start justify-between gap-3 rounded-xl bg-secondary/60 p-3">
                    <div className="min-w-0 text-sm">
                      <p className="font-semibold text-navy">{form.fullName}</p>
                      <p className="text-xs text-muted-foreground">{[form.mobile, form.email].filter(Boolean).join(" · ")}</p>
                      <p className="mt-1 text-[11px] text-emerald-700">Saved from your last application</p>
                    </div>
                    <button onClick={() => setEditPersonal(true)} className="shrink-0 text-xs font-semibold text-navy underline">Edit</button>
                  </div>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input label="Full name (as on your documents)" value={form.fullName} onChange={(v) => setField("fullName", v)} error={errors.fullName} required />
                    <Input label="Mobile" type="tel" value={form.mobile} onChange={(v) => setField("mobile", v)} error={errors.mobile} required />
                    <Input label="Email (optional)" type="email" value={form.email} onChange={(v) => setField("email", v)} />
                    {moreDetails || form.parentName || form.dob || form.gender ? (
                      <>
                        <Input label="Father/Mother/Spouse Name (optional)" value={form.parentName} onChange={(v) => setField("parentName", v)} />
                        <Input label="Date of Birth (optional)" type="date" value={form.dob} onChange={(v) => setField("dob", v)} />
                        <Select label="Gender (optional)" value={form.gender} onChange={(v) => setField("gender", v)} options={["", "Male", "Female", "Other"]} />
                      </>
                    ) : (
                      <button type="button" onClick={() => setMoreDetails(true)} className="self-end pb-1 text-left text-xs font-semibold text-navy underline">
                        + Add father's name, date of birth (optional)
                      </button>
                    )}
                  </div>
                )}
              </section>

              {needsAddress || showAddress ? (
                <section className="mt-3 space-y-2 rounded-2xl border border-border bg-white p-4 shadow-card">
                  <h2 className="font-heading text-[16px] font-extrabold text-navy">{needsAddress ? "Delivery address" : "Your address (optional)"}</h2>
                  {needsAddress && <p className="text-xs text-muted-foreground">We post this to you, so we need the address to send it to.</p>}
                  <AddressPicker selectedId={addressId} onSelect={chooseAddress} />
                  {errors.address && <p className="text-[11px] text-red-500">{errors.address}</p>}
                </section>
              ) : (
                <div className="mt-3 flex items-center gap-2.5 rounded-2xl border border-border bg-white px-4 py-3 shadow-card">
                  <MapPin className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <p className="flex-1 text-[12.5px] text-muted-foreground">No address needed for this service.</p>
                  <button type="button" onClick={() => setShowAddress(true)} className="shrink-0 text-[12.5px] font-bold text-navy underline">Add one</button>
                </div>
              )}
            </>
          )}

          {/* Step 2: documents, details to type, and what happens at the office */}
          {step === 2 && (
            <>
            <section className="mt-3.5 rounded-2xl border border-border bg-white px-4 pb-1 pt-4 shadow-card">
              <h2 className="font-heading text-[16px] font-extrabold text-navy">Your documents</h2>
              <p className="mt-0.5 text-[12.5px] text-muted-foreground">{uploadNeeded ? <>Photos or PDFs. {myDocs?.length ? "Pick from My Documents or upload new ones." : "Upload a photo or PDF of each one."}</> : "No documents to upload for this service. Add one below only if you want to."}</p>
              {docError && <p className="mt-2 rounded-lg bg-amber-50 px-2.5 py-2 text-xs font-medium text-amber-800">{docError}</p>}
              <ul className="mt-2 divide-y divide-border">
                {uploadRows.map((r) => (
                  <li key={r} className="flex items-center gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-[13.5px] font-bold leading-snug text-navy">{r === OTHER_DOC ? "Other document (optional)" : labelOf[r] || r}</p>
                      {docs[r] && <p className="mt-0.5 truncate text-[11px] font-semibold text-emerald-700">{docs[r]}</p>}
                    </div>
                    {shrinking === r ? (
                      <span className="text-xs font-semibold text-muted-foreground">Preparing photo…</span>
                    ) : docs[r] ? (
                      <span className="flex shrink-0 flex-col items-end gap-1">
                        <span className="flex items-center gap-1 text-[12.5px] font-bold text-emerald-700"><Check className="h-4 w-4" strokeWidth={2.6} />Added</span>
                        <button onClick={() => removeFile(r)} className="text-[11px] font-semibold text-red-500">Remove</button>
                      </span>
                    ) : (
                      <span className="flex shrink-0 items-center gap-1.5">
                        {myDocs?.length > 0 && (
                          <button type="button" onClick={() => setChoosingFor(r)} className="h-10 rounded-xl border border-border bg-white px-3 text-[12.5px] font-bold text-navy">My Docs</button>
                        )}
                        <label className="flex h-10 cursor-pointer items-center gap-1 rounded-xl bg-gold px-3 text-[12.5px] font-bold text-navy">
                          <Upload className="h-3.5 w-3.5" strokeWidth={2.6} />Upload
                          <input type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" className="hidden" onChange={(e) => { pickFile(r, e.target.files[0]); e.target.value = ""; }} />
                        </label>
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </section>

            <section className="mt-3 rounded-2xl border border-border bg-white p-4 shadow-card">
              <h2 className="flex items-center gap-2 font-heading text-[16px] font-extrabold text-navy"><PenLine className="h-4 w-4" />{parts.type.length ? "Details we need" : "Anything we should know? (optional)"}</h2>
              {parts.type.length > 0 ? (
                <>
                  <p className="mt-0.5 text-[12.5px] text-muted-foreground">Type these here, in English or Telugu:</p>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-[13px] text-navy">
                    {parts.type.map((r) => <li key={r.key}>{r.label}</li>)}
                  </ul>
                </>
              ) : (
                <p className="mt-0.5 text-[12.5px] text-muted-foreground">For example what you need it for, or a time to call you.</p>
              )}
              <textarea value={details} onChange={(e) => { setDetails(e.target.value.slice(0, 2000)); setDetailsError(""); }} rows={parts.type.length ? 5 : 3}
                placeholder={parts.type.length ? "Type the details here" : "Optional"}
                className={`mt-3 w-full rounded-xl border bg-white px-3 py-2.5 text-[14px] outline-none focus:border-navy ${detailsError ? "border-red-400" : "border-border"}`} />
              {detailsError && <p className="mt-1 text-[11.5px] font-medium text-red-600">{detailsError}</p>}
              <p className="mt-1 text-[11px] text-muted-foreground">Please do not type passwords or bank PINs here.</p>
            </section>

            {parts.office.length > 0 && (
              <section className="mt-3 rounded-2xl border border-blue-100 bg-blue-50/70 p-4">
                <h2 className="flex items-center gap-2 font-heading text-[15px] font-extrabold text-navy"><Building2 className="h-4 w-4" />At the office, nothing to upload</h2>
                <p className="mt-0.5 text-[12.5px] text-blue-900/80">We will tell you when and where. Items marked "we prepare it" are made by us.</p>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-[13px] text-navy">
                  {parts.office.map((r) => <li key={r.key}>{r.label}</li>)}
                </ul>
              </section>
            )}
            </>
          )}

          {/* Step 3: check and submit */}
          {step === 3 && (
            <>
              <section className="mt-3.5 rounded-2xl border border-border bg-white p-4 shadow-card">
                <h2 className="mb-2 font-heading text-[16px] font-extrabold text-navy">Check and submit</h2>
                <div className="space-y-2 text-[13.5px]">
                  <Row label="Name" value={form.fullName || "—"} />
                  <Row label="Mobile" value={form.mobile || "—"} />
                  {(needsAddress || addressText) && <Row label="Address" value={addressText || "—"} />}
                  {uploadNeeded && <Row label="Documents" value={`${uploadedRequired} of ${requirements.length} added`} />}
                  {(parts.type.length > 0 || details.trim()) && <Row label="Details" value={details.trim() ? "Typed" : "—"} />}
                </div>
                {uploadNeeded && uploadedRequired < requirements.length && (
                  <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-[11.5px] font-medium text-amber-800">
                    {requirements.length - uploadedRequired} document{requirements.length - uploadedRequired > 1 ? "s" : ""} not added yet. Tap the back button to add {requirements.length - uploadedRequired > 1 ? "them" : "it"}; missing documents can delay your application.
                  </p>
                )}
              </section>
              {service && (
                <section className="mt-3 space-y-2 rounded-2xl border border-border bg-white p-4 text-[13.5px] shadow-card">
                  <Row label="DocuFast charge" value={`₹${service.service_charge || 0}`} />
                  {(service.other_charges || 0) > 0 && <Row label={service.other_charges_note || "Other charges"} value={`₹${service.other_charges}`} />}
                  <div className="flex items-center justify-between pt-1 text-[15px] font-extrabold text-navy">
                    <span>{payLater ? "You pay DocuFast later" : "You pay DocuFast"}</span>
                    <span className="text-[#9A5B00]">₹{(service.service_charge || 0) + (service.other_charges || 0)}</span>
                  </div>
                  <p className="text-[11.5px] text-amber-800">
                    {(service.government_fee || 0) > 0 ? `Official fee about ₹${Number(service.government_fee).toLocaleString("en-IN")} is not part of this payment. You pay it directly to the department.` : "Any official fee is extra and is paid by you to the department. We tell you the exact amount before you pay it."}
                  </p>
                  {payLater && <p className="rounded-xl bg-emerald-50 px-3 py-2 text-[12px] font-medium text-emerald-800">No payment now. Our team checks your documents and details first, then asks you to pay here in the app.</p>}
                </section>
              )}
              <label className="mt-3.5 flex cursor-pointer items-start gap-2.5 px-1 text-left text-[12px] leading-relaxed text-muted-foreground">
                <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-navy" />
                <span>
                  My details and documents are correct. I agree to the{" "}
                  <a href="/terms" target="_blank" rel="noreferrer" className="font-semibold text-navy underline">Terms</a>,{" "}
                  <a href="/privacy" target="_blank" rel="noreferrer" className="font-semibold text-navy underline">Privacy</a> and{" "}
                  <a href="/refund-policy" target="_blank" rel="noreferrer" className="font-semibold text-navy underline">Refund</a> policies.
                  DocuFast is a private service, not a government office, and cannot guarantee approval.
                </span>
              </label>
            </>
          )}

          {step === steps.length && !agreed && !submitting && (
            <p className="mt-3 text-center text-[11px] font-medium text-amber-700">{payLater ? "Tick the box above to submit." : "Tick the box above to continue to payment."}</p>
          )}
          {submitError && <p className="mt-3 text-center text-xs font-medium text-red-600">{submitError}</p>}
      </main>

      {/* One big button, always above the tab bar */}
      <div className="fixed inset-x-0 bottom-[calc(86px+env(safe-area-inset-bottom))] z-20 px-4">
        {step < steps.length ? (
          <button onClick={next} className="mx-auto flex h-[52px] w-full max-w-3xl items-center justify-center rounded-[14px] bg-navy text-[15px] font-bold text-white shadow-navy">
            Continue
          </button>
        ) : (
          <button onClick={submit} disabled={submitting || !agreed} title={agreed ? "" : "Tick the box above first"} className="mx-auto flex h-[52px] w-full max-w-3xl items-center justify-center rounded-[14px] bg-gold text-[15px] font-bold text-navy shadow-navy disabled:bg-amber-200 disabled:text-navy/60 disabled:shadow-none">
            {submitting ? <ButtonLoader>Saving…</ButtonLoader> : payLater ? "Submit for checking · pay later" : `Pay ₹${(service?.service_charge || 0) + (service?.other_charges || 0)} & Submit to DocuFast`}
          </button>
        )}
      </div>
      {choosingFor && (
        <ChooseSaved label={choosingFor} docs={myDocs || []} onPick={(d) => pickSaved(choosingFor, d)} onClose={() => setChoosingFor(null)} />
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
  return <div className="flex justify-between gap-4"><span className="shrink-0 text-muted-foreground">{label}</span><span className="text-right font-bold text-navy">{value}</span></div>;
}

function Input({ label, value, onChange, type = "text", error, required, full }) {
  return (
    <div className={full ? "sm:col-span-2" : ""}>
      <label className="mb-1.5 block text-[12px] font-bold text-navy">{label}{required && <span className="text-gold"> *</span>}</label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`h-12 w-full rounded-xl border bg-white px-3.5 text-[15px] outline-none focus:border-gold ${error ? "border-red-400" : "border-input"}`}
      />
      {error && <p className="mt-1 text-[11px] text-red-500">{error}</p>}
    </div>
  );
}

// Few choices → tap chips instead of the phone's plain picker.
function Select({ label, value, onChange, options }) {
  const opts = options.filter(Boolean);
  return (
    <div>
      <span className="mb-1.5 block text-[12px] font-bold text-navy">{label}</span>
      <div className="flex gap-2" role="radiogroup" aria-label={label}>
        {opts.map((o) => (
          <button key={o} type="button" role="radio" aria-checked={value === o} onClick={() => onChange(value === o ? "" : o)}
            className={`h-12 flex-1 rounded-xl border text-[14px] font-bold ${value === o ? "border-navy bg-navy text-white" : "border-input bg-white text-navy"}`}>{o}</button>
        ))}
      </div>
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
