-- 034: counter bills get a separate (hidden) agent fee; the counter price list is renamed professionally
-- and gains the full DocuFast service catalogue. Additive: nothing is deleted, prices of existing services kept.
alter table public.biz_invoices add column if not exists agent_fees numeric(12,2) not null default 0;
comment on column public.biz_invoices.agent_fees is 'Internal: agent fee, taken off for profit, never printed';
comment on column public.biz_invoices.govt_fees is 'Government fees paid on the customer''s behalf, shown on the invoice as included (old-CRM bills: govt + agent combined, not shown)';

-- Renames (old name [+ price] -> professional name, group)
with r(old, p, new, cat, unit) as (values
 ('ADHAAR Update', null, 'Aadhaar Update (Name, Address, DOB, Mobile)', 'id_cards', 'service'),
 ('Aadhaar Card Print', 50, 'Aadhaar Card Print – Black & White', 'id_cards', 'piece'),
 ('ADHAAR CARD PRINT', 100, 'Aadhaar Card Print – Colour', 'id_cards', 'piece'),
 ('Aadhaar card PVC', null, 'Aadhaar PVC Card', 'id_cards', 'card'),
 ('PAN Card Application', null, 'PAN Card – New Application', 'id_cards', 'service'),
 ('PANCARD Correction', null, 'PAN Card – Correction / Reprint', 'id_cards', 'service'),
 ('Voter ID (New Application)', null, 'Voter ID – New Registration (Form 6)', 'id_cards', 'service'),
 ('VOTER ID APPLICATION (NEW/CORRECTION)', null, 'Voter ID – Correction / Shifting (Form 8)', 'id_cards', 'service'),
 ('PVC Voter ID', null, 'Voter ID PVC Card', 'id_cards', 'card'),
 ('PVC RATION CARD', null, 'Ration Card PVC Card', 'id_cards', 'card'),
 ('OTHER PVC CARDS', null, 'PVC Card Printing – Other IDs', 'id_cards', 'card'),
 ('SIR DRAFT ROLL CHECK', null, 'Electoral Roll Name Check (SIR)', 'id_cards', 'service'),
 ('Passport Application Form', null, 'Passport Application – Fresh / Re-issue', 'passport', 'service'),
 ('POLICE CLEARANCE CERTIFICATE', null, 'Police Clearance Certificate (PCC)', 'passport', 'service'),
 ('PASSPORT SIZE PHOTOS', null, 'Passport-size Photos', 'print_scan', 'set'),
 ('BIRTH CERTIFICATE', null, 'Birth Certificate – Application', 'certificates', 'service'),
 ('CASTE CERTIFICATE', null, 'Caste Certificate', 'certificates', 'service'),
 ('Income Certificate', null, 'Income Certificate', 'certificates', 'service'),
 ('Telangana Family Register Certificate', null, 'Family Register Certificate (Telangana)', 'certificates', 'service'),
 ('WHITE RATION CARD', null, 'Ration Card – New Application (FSC)', 'certificates', 'service'),
 ('FSC NAME DELETION', null, 'Ration Card (FSC) – Member Deletion', 'certificates', 'service'),
 ('PF BANK UPDATE', null, 'PF (EPFO) – Bank Account Update', 'certificates', 'service'),
 ('MSME UDYAM REGISTRATION', null, 'Udyam (MSME) Registration', 'business', 'service'),
 ('FSSAI-FOOD LICENCE', null, 'FSSAI Food Licence / Registration', 'business', 'service'),
 ('TRADE LICENCE', null, 'Trade Licence (Municipal)', 'business', 'service'),
 ('LABOUR LICENCE', null, 'Labour Licence (Shops & Establishments)', 'business', 'service'),
 ('LICENCE FRAMES', null, 'Licence / Certificate Framing', 'print_scan', 'piece'),
 ('AFFIDAVIT', null, 'Affidavit – Drafting & Notary', 'legal', 'service'),
 ('DOCUMENTS ATTESTATION', null, 'Document Attestation (MEA / Embassy)', 'abroad', 'service'),
 ('XEROX', null, 'Photocopy (per page)', 'print_scan', 'page'),
 ('B&W Print (per page)', null, 'Black & White Print (per page)', 'print_scan', 'page'),
 ('Color Print (per page)', null, 'Colour Print (per page)', 'print_scan', 'page'),
 ('Scan Document', null, 'Document Scanning (per page)', 'print_scan', 'page'),
 ('OMR SHEET', null, 'OMR Sheet Printing', 'print_scan', 'piece'),
 ('QUESTION PAPER MAKING', null, 'Question Paper Typesetting', 'design', 'piece'),
 ('FORM FILLING', null, 'Online Form Filling', 'design', 'service'),
 ('DESKTOP PUBLISHING', null, 'Desktop Publishing (DTP) / Typing', 'design', 'page'),
 ('RESUME MAKING', null, 'Resume / CV Preparation', 'design', 'piece'),
 ('LETTER HEAD DESIGNING', null, 'Letterhead Design', 'design', 'piece'),
 ('PDF Conversion', null, 'PDF Conversion', 'design', 'piece'),
 ('PDF Editing', null, 'PDF Editing', 'design', 'piece'),
 ('TRAIN TICKET', null, 'Train Ticket Booking (IRCTC)', 'digital', 'ticket'),
 ('COURIER SERVICE', null, 'Courier Booking', 'digital', 'parcel'),
 ('WEBSITE DESIGNING', null, 'Website Design & Development', 'digital', 'project'),
 ('SOFTWARE DEVOLOPMENT', null, 'Custom Software Development', 'digital', 'project'),
 ('A4 Paper Ream', null, 'A4 Paper Ream (500 sheets)', 'supplies', 'ream'),
 ('Ink Cartridge', null, 'Printer Ink Cartridge', 'supplies', 'cartridge')
)
update public.biz_products p set name = r.new, category = r.cat, unit = r.unit
from r where p.name = r.old and (r.p is null or p.price = r.p);

-- New services from the DocuFast catalogue (price = service charge + government fee + other charges;
-- the government fee and other charges are kept as the service's own fees, taken off for profit)
insert into public.biz_products (name, category, price, unit, status, description, application_fees)
select s.name,
  case s.category when 'Abroad & NRI Services' then 'abroad' when 'Business Registrations' then 'business'
    when 'Certificates' then 'certificates' when 'Legal Documents' then 'legal' when 'PAN & ID Cards' then 'id_cards'
    when 'Passport' then 'passport' when 'Property Documents' then 'property' else 'other' end,
  coalesce(s.service_charge,0) + coalesce(s.government_fee,0) + coalesce(s.other_charges,0),
  'service', 'active', s.short_description,
  (case when coalesce(s.government_fee,0) > 0 then jsonb_build_array(jsonb_build_object('name','Government fee','amount',s.government_fee)) else '[]'::jsonb end)
  || (case when coalesce(s.other_charges,0) > 0 then jsonb_build_array(jsonb_build_object('name',coalesce(nullif(s.other_charges_note,''),'Other charges'),'amount',s.other_charges)) else '[]'::jsonb end)
from public.services s
where s.active and s.name not in (
  'Udyam Registration (MSME)','Trade Licence (Telangana) – New or Renewal','Labour Licence (Shops & Establishments Registration)',
  'FSSAI Food Licence / Registration','Income Certificate','Caste Certificate','Birth Certificate','Family Member Certificate',
  'PAN Card – New','PAN Card – Correction / Update','Aadhaar PVC Card','Voter ID PVC Card','Voter ID – New Registration',
  'Voter ID – Correction / Address Change','Ration Card PVC Card','Police Clearance Certificate (PCC)','Passport – New (Normal)','Passport – Renewal / Re-issue')
and not exists (select 1 from public.biz_products b where lower(b.name) = lower(s.name));

-- A few counter extras
insert into public.biz_products (name, category, price, unit, status)
select v.n, v.c, v.p, v.u, 'active' from (values
  ('Lamination (A4)', 'print_scan', 30, 'piece'), ('Lamination (ID / Card size)', 'print_scan', 20, 'piece'),
  ('Spiral Binding', 'print_scan', 50, 'book'), ('Photo Print (4×6)', 'print_scan', 20, 'piece'),
  ('Email / Document Sending', 'digital', 20, 'service'), ('Online Payment / Fee Remittance', 'digital', 30, 'service')
) v(n, c, p, u)
where not exists (select 1 from public.biz_products b where lower(b.name) = lower(v.n));
