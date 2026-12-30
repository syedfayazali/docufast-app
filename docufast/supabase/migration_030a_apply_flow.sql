-- 030 PART A (safe any time): kinds of requirement, Telugu requirement lines, official fees. requirements is jsonb.
alter table public.services add column if not exists details_needed text[] not null default '{}', add column if not exists bring_items text[] not null default '{}', add column if not exists pay_after_review boolean not null default false;
update public.services set details_needed='{}'::text[], bring_items=array[requirements->>0]::text[] where id='362f20e8-57b3-4a24-8110-b138cae2acf2';
update public.services set details_needed='{}'::text[], bring_items=array[requirements->>0,requirements->>3]::text[] where id='721352ff-8db0-477b-8b42-c6e0fead970b';
update public.services set details_needed='{}'::text[], bring_items=array[requirements->>0,requirements->>3]::text[] where id='bf95416c-52f9-42d8-81eb-e3cc87c04502';
update public.services set details_needed=array[requirements->>2]::text[], bring_items=array[requirements->>0]::text[] where id='1b930da5-1f3b-4b7e-825f-d0b247f64174';
update public.services set details_needed=array[requirements->>2]::text[], bring_items=array[requirements->>0]::text[] where id='f3297e97-3351-4a17-a976-03fce4dfa218';
update public.services set details_needed='{}'::text[], bring_items=array[requirements->>0]::text[] where id='eda8a04f-8242-4eb1-915f-ab5908f39acb';
update public.services set details_needed=array[requirements->>3]::text[], bring_items=array[requirements->>0]::text[] where id='0464b637-a5f8-44a0-9478-cb16003840dc';
update public.services set details_needed=array[requirements->>2,requirements->>3,requirements->>4,requirements->>5]::text[], bring_items='{}'::text[] where id='cca76c8c-f23d-40a9-8526-3cee8d155999';
update public.services set details_needed=array[requirements->>0]::text[], bring_items='{}'::text[] where id='ae33f70e-bd76-4cc8-9794-7845bba59585';
update public.services set details_needed=array[requirements->>4]::text[], bring_items='{}'::text[] where id='d1a3fac4-8425-4604-99e6-c653b427066b';
update public.services set details_needed=array[requirements->>4]::text[], bring_items='{}'::text[] where id='e3c52d49-f933-4094-9dab-0c654b09e133';
update public.services set details_needed=array[requirements->>3]::text[], bring_items='{}'::text[] where id='c32a049f-c06a-41ef-85ba-a6efff19dd5f';
update public.services set details_needed=array[requirements->>1]::text[], bring_items='{}'::text[] where id='67cc8f6a-f774-41ac-9b7d-5953ec3fa339';
update public.services set details_needed=array[requirements->>4,requirements->>5]::text[], bring_items='{}'::text[] where id='4e6163d9-85ef-4a05-9a0d-7ae1c75cd395';
update public.services set details_needed=array[requirements->>4]::text[], bring_items='{}'::text[] where id='e746a4c6-8267-48a1-a35b-6335b102f23a';
update public.services set details_needed=array[requirements->>4]::text[], bring_items='{}'::text[] where id='25220dcd-b221-4fb9-829a-a9f7334bd89d';
update public.services set details_needed=array[requirements->>4]::text[], bring_items='{}'::text[] where id='a70382ca-c3e6-4630-b5be-e67b956d94dd';
update public.services set details_needed='{}'::text[], bring_items=array[requirements->>2]::text[] where id='6a99a3625cee4eafc7da75d3';
update public.services set details_needed='{}'::text[], bring_items=array[requirements->>3]::text[] where id='3897e205-67a6-4649-a58b-19e292d44a60';
update public.services set details_needed=array[requirements->>4]::text[], bring_items='{}'::text[] where id='6a99a3625cee4eafc7da75d2';
update public.services set details_needed='{}'::text[], bring_items=array[requirements->>3]::text[] where id='6a99a3625cee4eafc7da75d5';
update public.services set details_needed=array[requirements->>1]::text[], bring_items='{}'::text[] where id='376b2f7d-b368-4aab-8a42-a8d64df1edc0';
update public.services set details_needed=array[requirements->>1,requirements->>2]::text[], bring_items='{}'::text[] where id='13978040-6d43-4521-96f0-8a691fee8cb0';
update public.services set details_needed=array[requirements->>2]::text[], bring_items='{}'::text[] where id='ee1fe7ee-8226-4888-9a78-c349abda06b7';
update public.services set details_needed=array[requirements->>1,requirements->>2]::text[], bring_items='{}'::text[] where id='e766f395-2303-4086-b2ac-2579e3cf6f21';
update public.services set details_needed=array[requirements->>1]::text[], bring_items='{}'::text[] where id='0ba9dfab-068a-4f3b-b351-33dd67b5d9e5';
update public.services set details_needed=array[requirements->>1,requirements->>2]::text[], bring_items='{}'::text[] where id='2091f397-b57a-4d0e-89f6-9f031e4089ba';
update public.services set details_needed=array[requirements->>1,requirements->>2]::text[], bring_items='{}'::text[] where id='71efc190-b0a2-4d80-9e02-8e5757297111';
update public.services set details_needed=array[requirements->>1,requirements->>2]::text[], bring_items='{}'::text[] where id='17dbe1ae-7187-4790-bb0e-d6481c464d5c';
update public.services set details_needed=array[requirements->>1,requirements->>2]::text[], bring_items=array[requirements->>3]::text[] where id='22399341-255d-496a-91ad-a7563b91358a';
update public.services set details_needed=array[requirements->>2]::text[], bring_items=array[requirements->>3]::text[] where id='80e386ce-4d5f-4614-8d9d-85019f63ca46';
update public.services set details_needed=array[requirements->>1,requirements->>2]::text[], bring_items=array[requirements->>3]::text[] where id='e22a5bb9-54fb-4652-adad-be097dde9acd';
update public.services set details_needed=array[requirements->>1]::text[], bring_items=array[requirements->>3]::text[] where id='4d7c9b01-28f1-40f6-a5fa-21c8c2f13833';
update public.services set details_needed=array[requirements->>1]::text[], bring_items=array[requirements->>2]::text[] where id='d587f9dc-351e-4028-9939-9f6f97384f05';
update public.services set details_needed=array[requirements->>1,requirements->>2,requirements->>3]::text[], bring_items=array[requirements->>4]::text[] where id='2563bd76-ab13-4381-805c-63e93067e5cb';
update public.services set details_needed=array[requirements->>1]::text[], bring_items='{}'::text[] where id='6aa2413589963d05902a81ed';
update public.services set details_needed=array[requirements->>2]::text[], bring_items='{}'::text[] where id='774e5d04-0a93-4a80-af91-caeee233092c';
update public.services set details_needed=array[requirements->>2]::text[], bring_items='{}'::text[] where id='74cb5bc5-dfa1-4a92-8ab5-7b5d901643fc';
update public.services set details_needed=array[requirements->>2]::text[], bring_items='{}'::text[] where id='678d73a6-304e-485e-9057-c6421f4f0eed';
update public.services set details_needed=array[requirements->>1]::text[], bring_items='{}'::text[] where id='6aa24842a2d44750d840d3b9';
update public.services set details_needed=array[requirements->>1]::text[], bring_items='{}'::text[] where id='6aa3c6f623febc151e5fa9a4';
update public.services set details_needed=array[requirements->>3]::text[], bring_items='{}'::text[] where id='44ab91ee-4e0e-43c7-b2e2-e7dc7d709531';
update public.services set details_needed=array[requirements->>0]::text[], bring_items='{}'::text[] where id='862e7880-ddb0-4156-9d1b-3c64f668bbea';
update public.services set details_needed=array[requirements->>1,requirements->>2]::text[], bring_items='{}'::text[] where id='6aa3c7d5c884ea881185326d';
update public.services set details_needed=array[requirements->>4]::text[], bring_items='{}'::text[] where id='6a99a3625cee4eafc7da75d6';
update public.services set details_needed=array[requirements->>4]::text[], bring_items='{}'::text[] where id='6a99a3625cee4eafc7da75d7';
update public.services set details_needed='{}'::text[], bring_items=array[requirements->>0]::text[] where id='6a99a3625cee4eafc7da75d8';
update public.services set details_needed='{}'::text[], bring_items=array[requirements->>4]::text[] where id='6a99a3625cee4eafc7da75d9';
update public.services set details_needed='{}'::text[], bring_items=array[requirements->>4]::text[] where id='6a99a3625cee4eafc7da75da';
update public.services set details_needed='{}'::text[], bring_items=array[requirements->>0]::text[] where id='84b7bd6c-ef8a-436a-9944-b1c7d3baa9f5';
update public.services set details_needed='{}'::text[], bring_items=array[requirements->>5]::text[] where id='6a99a3625cee4eafc7da75db';
update public.services set details_needed='{}'::text[], bring_items=array[requirements->>5]::text[] where id='6a99a3625cee4eafc7da75dc';
update public.services set details_needed='{}'::text[], bring_items=array[requirements->>4]::text[] where id='6a99a3625cee4eafc7da75dd';
update public.services set details_needed='{}'::text[], bring_items=array[requirements->>4]::text[] where id='6a99a3625cee4eafc7da75de';
update public.services set details_needed='{}'::text[], bring_items=array[requirements->>4]::text[] where id='6a99a3625cee4eafc7da75df';
update public.services set details_needed='{}'::text[], bring_items=array[requirements->>5]::text[] where id='6a99a3625cee4eafc7da75e0';
update public.services set details_needed=array[requirements->>0,requirements->>1,requirements->>2]::text[], bring_items='{}'::text[] where id='b9fa67f4-5235-46e6-beac-71bc5e08cdc7';
update public.services set details_needed=array[requirements->>0]::text[], bring_items='{}'::text[] where id='05e46474-b111-40d4-b39e-45dca696828d';
update public.services set government_fee=1500 where id='6a99a3625cee4eafc7da75d6';
update public.services set government_fee=3500 where id='6a99a3625cee4eafc7da75d7';
update public.services set government_fee=1500 where id='6a99a3625cee4eafc7da75d8';
update public.services set government_fee=1000 where id='6a99a3625cee4eafc7da75d9';
update public.services set government_fee=3000 where id='6a99a3625cee4eafc7da75da';
update public.services set government_fee=500 where id='84b7bd6c-ef8a-436a-9944-b1c7d3baa9f5';
update public.services set government_fee=107 where id='6aa2413589963d05902a81ed';
update public.services set government_fee=50 where id='74cb5bc5-dfa1-4a92-8ab5-7b5d901643fc';
update public.services set government_fee=1000 where id='678d73a6-304e-485e-9057-c6421f4f0eed';
update public.services set government_fee=500 where id='a70382ca-c3e6-4630-b5be-e67b956d94dd';
update public.services set government_fee=100 where id='e746a4c6-8267-48a1-a35b-6335b102f23a';
with m(en,te) as (values
('Original documents','ఒరిజినల్ పత్రాలు'),
('Clear photocopies of each document','ప్రతి పత్రం స్పష్టమైన జిరాక్స్ కాపీలు'),
('Aadhaar card','ఆధార్ కార్డ్'),
('Original certificates (SSC, intermediate, degree, marks memos)','ఒరిజినల్ సర్టిఫికెట్లు (SSC, ఇంటర్, డిగ్రీ, మార్కుల మెమోలు)'),
('Copy of passport (first and last pages)','పాస్‌పోర్ట్ కాపీ (మొదటి, చివరి పేజీలు)'),
('Authorisation letter (we prepare it)','అధికార లేఖ (మేమే తయారు చేస్తాం)'),
('Original document (birth, marriage, death certificate or other)','ఒరిజినల్ పత్రం (జనన, వివాహ, మరణ సర్టిఫికెట్ లేదా ఇతర)'),
('State-verified original document (or we arrange the state verification)','రాష్ట్ర ధృవీకరణ పొందిన ఒరిజినల్ పత్రం (లేదా రాష్ట్ర ధృవీకరణ మేమే చేయిస్తాం)'),
('Destination country','వెళ్లే దేశం పేరు'),
('MEA-attested original document','MEA అటెస్టేషన్ పొందిన ఒరిజినల్ పత్రం'),
('Visa copy or offer letter, if the embassy asks for it','వీసా కాపీ లేదా ఆఫర్ లెటర్, ఎంబసీ అడిగితే'),
('Original commercial documents (invoice, POA, certificate of incorporation or other)','ఒరిజినల్ వాణిజ్య పత్రాలు (ఇన్‌వాయిస్, POA, ఇన్‌కార్పొరేషన్ సర్టిఫికెట్ లేదా ఇతర)'),
('Company letterhead authorisation','కంపెనీ లెటర్‌హెడ్‌పై అధికార లేఖ'),
('PAN and GST details of the business','వ్యాపారం పాన్, GST వివరాలు'),
('Iqama front side (clear photo or scan)','ఇఖామా ముందు వైపు (స్పష్టమైన ఫోటో లేదా స్కాన్)'),
('Iqama back side (clear photo or scan)','ఇఖామా వెనుక వైపు (స్పష్టమైన ఫోటో లేదా స్కాన్)'),
('Aadhaar card of the owner (or authorised partner/director)','యజమాని ఆధార్ కార్డ్ (లేదా అధికారం ఉన్న భాగస్వామి/డైరెక్టర్)'),
('PAN card (business PAN for firms and companies)','పాన్ కార్డ్ (ఫర్మ్‌లు, కంపెనీలకు వ్యాపార పాన్)'),
('GSTIN, if registered','GSTIN, నమోదై ఉంటే'),
('Business name, address and start date','వ్యాపారం పేరు, చిరునామా, ప్రారంభ తేదీ'),
('Bank account number and IFSC','బ్యాంక్ ఖాతా నంబర్, IFSC'),
('Number of employees and investment details','ఉద్యోగుల సంఖ్య, పెట్టుబడి వివరాలు'),
('PAN card of the business or owner','వ్యాపారం లేదా యజమాని పాన్ కార్డ్'),
('Aadhaar card of the owner, partners or directors','యజమాని, భాగస్వాములు లేదా డైరెక్టర్ల ఆధార్ కార్డ్'),
('Passport-size photograph','పాస్‌పోర్ట్ సైజ్ ఫోటో'),
('Address proof of the business (electricity bill or property tax receipt)','వ్యాపార చిరునామా రుజువు (కరెంట్ బిల్లు లేదా ఆస్తి పన్ను రసీదు)'),
('Rent agreement or consent letter from the owner (if rented)','అద్దె ఒప్పందం లేదా యజమాని అంగీకార లేఖ (అద్దెకు అయితే)'),
('Bank statement or cancelled cheque','బ్యాంక్ స్టేట్‌మెంట్ లేదా రద్దు చేసిన చెక్'),
('Partnership deed or incorporation certificate (for firms and companies)','భాగస్వామ్య ఒప్పందం లేదా ఇన్‌కార్పొరేషన్ సర్టిఫికెట్ (ఫర్మ్‌లు, కంపెనీలకు)'),
('GSTIN and GST portal login','GSTIN, GST పోర్టల్ లాగిన్'),
('Sales invoices for the period','ఆ కాలానికి అమ్మకాల ఇన్‌వాయిస్‌లు'),
('Purchase invoices for the period','ఆ కాలానికి కొనుగోలు ఇన్‌వాయిస్‌లు'),
('Bank statement (if needed for reconciliation)','బ్యాంక్ స్టేట్‌మెంట్ (సరిచూడటానికి అవసరమైతే)'),
('Aadhaar and PAN card of the owner','యజమాని ఆధార్, పాన్ కార్డ్'),
('Property tax receipt of the premises','ఆ ప్రాంగణం ఆస్తి పన్ను రసీదు'),
('Rent agreement or owner''s consent letter (if rented)','అద్దె ఒప్పందం లేదా యజమాని అంగీకార లేఖ (అద్దెకు అయితే)'),
('Photographs of the shop with the name board','పేరు బోర్డుతో షాపు ఫోటోలు'),
('Business name, type of trade and floor area','వ్యాపారం పేరు, వ్యాపార రకం, నేల విస్తీర్ణం'),
('Previous licence (for renewal)','పాత లైసెన్స్ (రెన్యువల్ కోసం)'),
('Address proof of the establishment','సంస్థ చిరునామా రుజువు'),
('Rent agreement or ownership proof','అద్దె ఒప్పందం లేదా యాజమాన్య రుజువు'),
('Photograph of the shop with the name board','పేరు బోర్డుతో షాపు ఫోటో'),
('Number of employees with names and wages','ఉద్యోగుల సంఖ్య, వారి పేర్లు, జీతాలు'),
('Partnership deed, incorporation certificate or trust/society registration','భాగస్వామ్య ఒప్పందం, ఇన్‌కార్పొరేషన్ సర్టిఫికెట్ లేదా ట్రస్ట్/సొసైటీ రిజిస్ట్రేషన్'),
('Address proof of the business','వ్యాపార చిరునామా రుజువు'),
('PAN and Aadhaar of the authorised partner, director or trustee','అధికారం ఉన్న భాగస్వామి, డైరెక్టర్ లేదా ట్రస్టీ పాన్, ఆధార్'),
('Authorised signatory details','అధికార సంతకందారు వివరాలు'),
('PAN of the business or owner','వ్యాపారం లేదా యజమాని పాన్'),
('Business name and address','వ్యాపారం పేరు, చిరునామా'),
('Authorised person''s details and Aadhaar','అధికారం ఉన్న వ్యక్తి వివరాలు, ఆధార్'),
('PAN of the business or person','వ్యాపారం లేదా వ్యక్తి పాన్'),
('Employee and salary details (for employers)','ఉద్యోగులు, జీతాల వివరాలు (యజమానులకు)'),
('Bank details','బ్యాంక్ వివరాలు'),
('Aadhaar and PAN of the owner','యజమాని ఆధార్, పాన్'),
('Address proof of the premises','ప్రాంగణం చిరునామా రుజువు'),
('List of food products','ఆహార ఉత్పత్తుల జాబితా'),
('Water test report and layout plan (for a state licence)','నీటి పరీక్ష రిపోర్ట్, లేఅవుట్ ప్లాన్ (రాష్ట్ర లైసెన్స్ కోసం)'),
('Aadhaar and PAN of all partners','భాగస్వాములందరి ఆధార్, పాన్'),
('Passport-size photographs of all partners','భాగస్వాములందరి పాస్‌పోర్ట్ సైజ్ ఫోటోలు'),
('Business name and address proof','వ్యాపారం పేరు, చిరునామా రుజువు'),
('Rent agreement or owner''s consent letter','అద్దె ఒప్పందం లేదా యజమాని అంగీకార లేఖ'),
('Capital and profit-sharing ratio agreed by partners','భాగస్వాములు అంగీకరించిన పెట్టుబడి, లాభాల పంపకం నిష్పత్తి'),
('Cancelled cheque or bank certificate','రద్దు చేసిన చెక్ లేదా బ్యాంక్ సర్టిఫికెట్'),
('Mobile number and e-mail ID','మొబైల్ నంబర్, ఈ-మెయిల్ ఐడీ'),
('Ration card (Food Security Card)','రేషన్ కార్డ్ (ఆహార భద్రత కార్డ్)'),
('Self-declaration of income (we help you fill it in)','ఆదాయ స్వీయ ప్రకటన (నింపడంలో మేము సహాయం చేస్తాం)'),
('Salary certificate or Form 16, if employed','ఉద్యోగి అయితే జీతం సర్టిఫికెట్ లేదా ఫారం 16'),
('Ration card','రేషన్ కార్డ్'),
('Proof of stay (electricity bill, house tax receipt or rent agreement)','నివాస రుజువు (కరెంట్ బిల్లు, ఇంటి పన్ను రసీదు లేదా అద్దె ఒప్పందం)'),
('Study certificates, if needed for admissions','అడ్మిషన్లకు అవసరమైతే చదువు సర్టిఫికెట్లు'),
('Study or transfer certificate showing caste, if available','కులం ఉన్న చదువు లేదా TC సర్టిఫికెట్, ఉంటే'),
('Caste certificate of a parent or sibling, if available','తల్లిదండ్రులు లేదా తోబుట్టువుల కుల సర్టిఫికెట్, ఉంటే'),
('Study certificates (class 1 to 7, or bonafide certificates)','చదువు సర్టిఫికెట్లు (1 నుంచి 7వ తరగతి, లేదా బోనఫైడ్ సర్టిఫికెట్లు)'),
('Parent''s caste certificate, if available','తల్లిదండ్రుల కుల సర్టిఫికెట్, ఉంటే'),
('Income proof of the family','కుటుంబ ఆదాయ రుజువు'),
('Land and property details declaration (we help you fill it in)','భూమి, ఆస్తి వివరాల ప్రకటన (నింపడంలో మేము సహాయం చేస్తాం)'),
('Hospital discharge summary or birth report','హాస్పిటల్ డిశ్చార్జ్ సమ్మరీ లేదా జనన రిపోర్ట్'),
('Parents'' Aadhaar cards','తల్లిదండ్రుల ఆధార్ కార్డులు'),
('Parents'' address proof','తల్లిదండ్రుల చిరునామా రుజువు'),
('For late registration: affidavit and school or other date-of-birth proof','ఆలస్య నమోదుకు: అఫిడవిట్, స్కూల్ లేదా ఇతర పుట్టిన తేదీ రుజువు'),
('Child''s name details (to add the name)','బిడ్డ పేరు వివరాలు (పేరు చేర్చడానికి)'),
('Hospital or doctor''s certificate of death, if available','హాస్పిటల్ లేదా డాక్టర్ మరణ సర్టిఫికెట్, ఉంటే'),
('Aadhaar card of the deceased','మరణించిన వ్యక్తి ఆధార్ కార్డ్'),
('Aadhaar card of the applicant','దరఖాస్తుదారు ఆధార్ కార్డ్'),
('Cremation or burial ground receipt','శ్మశాన వాటిక రసీదు'),
('For late registration: affidavit and other proof','ఆలస్య నమోదుకు: అఫిడవిట్, ఇతర రుజువు'),
('Aadhaar cards of all family members','కుటుంబ సభ్యులందరి ఆధార్ కార్డులు'),
('Death certificate (if the certificate is for a deceased person''s family)','మరణ సర్టిఫికెట్ (మరణించిన వ్యక్తి కుటుంబం కోసం అయితే)'),
('Self-declaration of family members (we help you fill it in)','కుటుంబ సభ్యుల స్వీయ ప్రకటన (నింపడంలో మేము సహాయం చేస్తాం)'),
('Aadhaar card of the deponent (the person giving the affidavit)','అఫిడవిట్ ఇచ్చే వ్యక్తి ఆధార్ కార్డ్'),
('What the affidavit should say and where it will be submitted','అఫిడవిట్‌లో ఏమి ఉండాలి, ఎక్కడ ఇస్తారు'),
('Any supporting document mentioned in the affidavit','అఫిడవిట్‌లో పేర్కొన్న సహాయక పత్రం ఏదైనా'),
('Documents showing both versions of the name','పేరు రెండు రకాలుగా ఉన్న పత్రాలు'),
('Marriage certificate (for a change after marriage)','వివాహ సర్టిఫికెట్ (పెళ్లి తర్వాత మార్పుకు)'),
('Current address and how long you have lived there','ప్రస్తుత చిరునామా, అక్కడ ఎంత కాలంగా ఉంటున్నారు'),
('Name of the office where it will be submitted','ఏ ఆఫీసులో ఇస్తారో దాని పేరు'),
('Aadhaar card of the deponent','అఫిడవిట్ ఇచ్చే వ్యక్తి ఆధార్ కార్డ్'),
('Any document showing the date of birth (school record, hospital record)','పుట్టిన తేదీ ఉన్న ఏదైనా పత్రం (స్కూల్ రికార్డ్, హాస్పిటల్ రికార్డ్)'),
('Parent''s details (if a parent is the deponent)','తల్లిదండ్రుల వివరాలు (తల్లిదండ్రులు అఫిడవిట్ ఇస్తే)'),
('Annual family income and its sources','కుటుంబ వార్షిక ఆదాయం, దాని మూలాలు'),
('Name of the scheme or office','పథకం లేదా ఆఫీసు పేరు'),
('Details of the lost document (number, issue date, issuing office)','పోయిన పత్రం వివరాలు (నంబర్, జారీ తేదీ, జారీ చేసిన ఆఫీసు)'),
('Police report or FIR copy, if you have one','పోలీస్ రిపోర్ట్ లేదా FIR కాపీ, ఉంటే'),
('Last qualification and year of passing','చివరి విద్యార్హత, పాసైన సంవత్సరం'),
('Period of the gap and the reason','గ్యాప్ కాలం, కారణం'),
('Exact purpose and the format or wording asked for, if any','ఖచ్చితమైన ఉద్దేశం, అడిగిన ఫార్మాట్ లేదా వాక్యాలు ఏవైనా ఉంటే'),
('Details of the sureties or witnesses, if needed','హామీదారులు లేదా సాక్షుల వివరాలు, అవసరమైతే'),
('Aadhaar card of the person giving the NOC','NOC ఇచ్చే వ్యక్తి ఆధార్ కార్డ్'),
('Purpose of the NOC and where it will be submitted','NOC ఉద్దేశం, ఎక్కడ ఇస్తారు'),
('Property or other details mentioned in the NOC','NOCలో పేర్కొనే ఆస్తి లేదా ఇతర వివరాలు'),
('Aadhaar cards of owner and tenant','యజమాని, అద్దెదారు ఆధార్ కార్డులు'),
('Property address','ఆస్తి చిరునామా'),
('Rent, deposit, period and other agreed terms','అద్దె, డిపాజిట్, కాలం, ఇతర ఒప్పంద షరతులు'),
('Two witnesses with Aadhaar cards','ఆధార్ కార్డులతో ఇద్దరు సాక్షులు'),
('Aadhaar and PAN of buyer and seller','కొనేవారు, అమ్మేవారి ఆధార్, పాన్'),
('Property details and title documents','ఆస్తి వివరాలు, టైటిల్ పత్రాలు'),
('Sale price, advance amount and payment schedule','అమ్మకం ధర, అడ్వాన్స్ మొత్తం, చెల్లింపు షెడ్యూల్'),
('Business name, address and nature of business','వ్యాపారం పేరు, చిరునామా, వ్యాపార స్వభావం'),
('Capital and profit-sharing ratio','పెట్టుబడి, లాభాల పంపకం నిష్పత్తి'),
('Two witnesses','ఇద్దరు సాక్షులు'),
('Aadhaar and PAN of the person giving the power and the person receiving it','అధికారం ఇచ్చే వ్యక్తి, పొందే వ్యక్తి ఆధార్, పాన్'),
('The exact powers to give and any property details','ఇచ్చే ఖచ్చితమైన అధికారాలు, ఆస్తి వివరాలు ఏవైనా'),
('Passport-size photographs','పాస్‌పోర్ట్ సైజ్ ఫోటోలు'),
('Aadhaar and PAN of lender and borrower','అప్పు ఇచ్చేవారు, తీసుకునేవారి ఆధార్, పాన్'),
('Loan amount, interest and repayment schedule','అప్పు మొత్తం, వడ్డీ, తిరిగి చెల్లింపు షెడ్యూల్'),
('List of property, bank accounts and other assets','ఆస్తులు, బ్యాంక్ ఖాతాలు, ఇతర ఆస్తుల జాబితా'),
('Names and details of beneficiaries','లబ్ధిదారుల పేర్లు, వివరాలు'),
('Executor''s details (optional)','ఎగ్జిక్యూటర్ వివరాలు (ఐచ్ఛికం)'),
('Two witnesses (not beneficiaries)','ఇద్దరు సాక్షులు (లబ్ధిదారులు కాకూడదు)'),
('Mobile number linked with Aadhaar (for OTP)','ఆధార్‌కు లింక్ అయిన మొబైల్ నంబర్ (OTP కోసం)'),
('Passport-size photograph and signature (only for paper applications)','పాస్‌పోర్ట్ సైజ్ ఫోటో, సంతకం (పేపర్ దరఖాస్తులకు మాత్రమే)'),
('Parent''s details and Aadhaar (for a minor)','తల్లిదండ్రుల వివరాలు, ఆధార్ (మైనర్ కోసం)'),
('PAN card copy','పాన్ కార్డ్ కాపీ'),
('Aadhaar card (as proof of the correct details)','ఆధార్ కార్డ్ (సరైన వివరాల రుజువుగా)'),
('Mobile number linked with Aadhaar','ఆధార్‌కు లింక్ అయిన మొబైల్ నంబర్'),
('Proof for the change (for example a marriage certificate for a change of name)','మార్పుకు రుజువు (ఉదాహరణకు పేరు మార్పుకు వివాహ సర్టిఫికెట్)'),
('PAN number (or a copy of the old card)','పాన్ నంబర్ (లేదా పాత కార్డ్ కాపీ)'),
('PAN card','పాన్ కార్డ్'),
('Aadhaar number or Aadhaar card copy','ఆధార్ నంబర్ లేదా ఆధార్ కార్డ్ కాపీ'),
('Mobile number for the OTP (any mobile number can be used)','OTP కోసం మొబైల్ నంబర్ (ఏ నంబర్ అయినా సరే)'),
('EPIC (voter ID) number or a copy of your voter ID','EPIC (ఓటర్ ఐడీ) నంబర్ లేదా ఓటర్ ఐడీ కాపీ'),
('Mobile number registered with the Election Commission (for e-EPIC download)','ఎన్నికల సంఘంలో నమోదైన మొబైల్ నంబర్ (e-EPIC డౌన్‌లోడ్ కోసం)'),
('Age proof (birth certificate, 10th class memo or Aadhaar)','వయసు రుజువు (జనన సర్టిఫికెట్, 10వ తరగతి మెమో లేదా ఆధార్)'),
('Address proof (Aadhaar, bank passbook or utility bill)','చిరునామా రుజువు (ఆధార్, బ్యాంక్ పాస్‌బుక్ లేదా బిల్లు)'),
('Recent passport-size photograph','ఇటీవలి పాస్‌పోర్ట్ సైజ్ ఫోటో'),
('A family member''s EPIC number, if available','కుటుంబ సభ్యుని EPIC నంబర్, ఉంటే'),
('EPIC (voter ID) number','EPIC (ఓటర్ ఐడీ) నంబర్'),
('Proof for the change (Aadhaar, birth certificate or address proof)','మార్పుకు రుజువు (ఆధార్, జనన సర్టిఫికెట్ లేదా చిరునామా రుజువు)'),
('Recent passport-size photograph (for a photo change)','ఇటీవలి పాస్‌పోర్ట్ సైజ్ ఫోటో (ఫోటో మార్పుకు)'),
('Driving licence number or a copy of your licence','డ్రైవింగ్ లైసెన్స్ నంబర్ లేదా లైసెన్స్ కాపీ'),
('Date of birth (as on the licence)','పుట్టిన తేదీ (లైసెన్స్‌లో ఉన్నట్లు)'),
('Mobile number linked with the licence','లైసెన్స్‌కు లింక్ అయిన మొబైల్ నంబర్'),
('Ration card number or a copy of the ration card','రేషన్ కార్డ్ నంబర్ లేదా రేషన్ కార్డ్ కాపీ'),
('Aadhaar card of the head of the family','కుటుంబ పెద్ద ఆధార్ కార్డ్'),
('Proof of date of birth (birth certificate, 10th class memo or PAN card)','పుట్టిన తేదీ రుజువు (జనన సర్టిఫికెట్, 10వ తరగతి మెమో లేదా పాన్ కార్డ్)'),
('Proof of present address (Aadhaar, bank passbook, or electricity, water or gas bill)','ప్రస్తుత చిరునామా రుజువు (ఆధార్, బ్యాంక్ పాస్‌బుక్, లేదా కరెంట్, నీటి లేదా గ్యాస్ బిల్లు)'),
('Educational certificate (10th class or higher) for non-ECR category, if available','నాన్-ECR కోసం విద్యా సర్టిఫికెట్ (10వ తరగతి లేదా పైన), ఉంటే'),
('Mobile number and e-mail ID for updates','అప్‌డేట్ల కోసం మొబైల్ నంబర్, ఈ-మెయిల్ ఐడీ'),
('One more photo ID (PAN card, voter ID or driving licence)','మరో ఫోటో ఐడీ (పాన్ కార్డ్, ఓటర్ ఐడీ లేదా డ్రైవింగ్ లైసెన్స్)'),
('Proof of present address','ప్రస్తుత చిరునామా రుజువు'),
('Original old passport','ఒరిజినల్ పాత పాస్‌పోర్ట్'),
('Copy of the first and last pages of the old passport','పాత పాస్‌పోర్ట్ మొదటి, చివరి పేజీల కాపీ'),
('Proof of present address (if the address has changed)','ప్రస్తుత చిరునామా రుజువు (చిరునామా మారితే)'),
('Marriage certificate or gazette notification (only for a change of name)','వివాహ సర్టిఫికెట్ లేదా గెజిట్ నోటిఫికేషన్ (పేరు మార్పుకు మాత్రమే)'),
('Child''s birth certificate','బిడ్డ జనన సర్టిఫికెట్'),
('Parents'' passports (if available)','తల్లిదండ్రుల పాస్‌పోర్ట్‌లు (ఉంటే)'),
('Parents'' address proof (Aadhaar or bank passbook)','తల్లిదండ్రుల చిరునామా రుజువు (ఆధార్ లేదా బ్యాంక్ పాస్‌బుక్)'),
('Consent form signed by both parents (Annexure D, we prepare it)','తల్లిదండ్రులిద్దరూ సంతకం చేసిన అంగీకార పత్రం (అనెక్స్చర్ D, మేమే తయారు చేస్తాం)'),
('Police report (FIR) for a lost or stolen passport','పోయిన లేదా దొంగిలించిన పాస్‌పోర్ట్‌కు పోలీస్ రిపోర్ట్ (FIR)'),
('Damaged passport (if damaged)','పాడైన పాస్‌పోర్ట్ (పాడైతే)'),
('Copy of the old passport, if you have one','పాత పాస్‌పోర్ట్ కాపీ, ఉంటే'),
('Aadhaar card and proof of present address','ఆధార్ కార్డ్, ప్రస్తుత చిరునామా రుజువు'),
('Affidavit on how the passport was lost (Annexure L, we prepare it)','పాస్‌పోర్ట్ ఎలా పోయిందో అఫిడవిట్ (అనెక్స్చర్ L, మేమే తయారు చేస్తాం)'),
('Original passport','ఒరిజినల్ పాస్‌పోర్ట్'),
('Proof of present address, if different from the passport','ప్రస్తుత చిరునామా రుజువు, పాస్‌పోర్ట్‌లో ఉన్నది కాకపోతే'),
('Job offer or visa letter, if the embassy asks for it','ఉద్యోగ ఆఫర్ లేదా వీసా లేఖ, ఎంబసీ అడిగితే'),
('Aadhaar and PAN cards of seller and buyer','అమ్మేవారు, కొనేవారి ఆధార్, పాన్ కార్డులు'),
('Link documents and title deed of the property','ఆస్తి లింక్ డాక్యుమెంట్లు, టైటిల్ డీడ్'),
('Encumbrance certificate','ఎన్‌కంబ్రెన్స్ సర్టిఫికెట్ (EC)'),
('Latest property tax or land revenue receipt','తాజా ఆస్తి పన్ను లేదా భూమి శిస్తు రసీదు'),
('Passport-size photographs of both parties','ఇరు పక్షాల పాస్‌పోర్ట్ సైజ్ ఫోటోలు'),
('Aadhaar and PAN cards of the giver and receiver','ఇచ్చేవారు, తీసుకునేవారి ఆధార్, పాన్ కార్డులు'),
('Title deed and link documents','టైటిల్ డీడ్, లింక్ డాక్యుమెంట్లు'),
('Property tax receipt','ఆస్తి పన్ను రసీదు'),
('Proof of relationship (for family concession)','బంధుత్వ రుజువు (కుటుంబ రాయితీ కోసం)'),
('Aadhaar and PAN cards of all parties','అన్ని పక్షాల ఆధార్, పాన్ కార్డులు'),
('Aadhaar and PAN cards of borrower and lender','అప్పు తీసుకునేవారు, ఇచ్చేవారి ఆధార్, పాన్ కార్డులు'),
('Loan sanction letter or agreement terms','లోన్ మంజూరు లేఖ లేదా ఒప్పంద షరతులు'),
('Aadhaar and PAN cards of both parties','ఇరు పక్షాల ఆధార్, పాన్ కార్డులు'),
('Title deeds of both properties','రెండు ఆస్తుల టైటిల్ డీడ్‌లు'),
('Encumbrance certificates','ఎన్‌కంబ్రెన్స్ సర్టిఫికెట్లు (EC)'),
('Property tax receipts','ఆస్తి పన్ను రసీదులు'),
('Aadhaar and PAN cards of all co-owners','సహ యజమానులందరి ఆధార్, పాన్ కార్డులు'),
('Sketch or plan showing each share','ప్రతి వాటా చూపే స్కెచ్ లేదా ప్లాన్'),
('Property details (survey or house number, village or locality)','ఆస్తి వివరాలు (సర్వే లేదా ఇంటి నంబర్, గ్రామం లేదా ప్రాంతం)'),
('Document number and year, if known','డాక్యుమెంట్ నంబర్, సంవత్సరం, తెలిస్తే'),
('Period to search (for example the last 30 years)','వెతకాల్సిన కాలం (ఉదాహరణకు గత 30 సంవత్సరాలు)'),
('Document number, year and Sub-Registrar office','డాక్యుమెంట్ నంబర్, సంవత్సరం, సబ్-రిజిస్ట్రార్ ఆఫీసు'))
update public.services s set requirements_te = (select array_agg(coalesce(m.te, r.x) order by r.i) from jsonb_array_elements_text(s.requirements) with ordinality r(x,i) left join m on m.en = r.x) where jsonb_typeof(s.requirements) = 'array' and jsonb_array_length(s.requirements) > 0;
