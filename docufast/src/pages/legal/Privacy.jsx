import React from "react";
import { Link } from "react-router-dom";
import LegalLayout, { Section, List } from "@/components/LegalLayout";
import { businessInfo as b } from "@/lib/businessInfo";

export default function Privacy() {
  return (
    <LegalLayout
      title="Privacy Policy"
      intro={`How ${b.brandName} collects, uses and protects your personal information.`}
    >
      <Section title="1. Who is responsible for your data">
        <p>
          {b.legalName}, operating as {b.brandName} ("we"), {b.address}. Contact: {b.email}, {b.phone}.
        </p>
      </Section>

      <Section title="2. What we collect">
        <List items={[
          "Account details: your email address, and your name if you sign in with Google.",
          "Application details you enter: full name, parent/spouse name, date of birth, gender, mobile number, email, address, city, district, state and PIN code.",
          "Documents you upload for an application (for example ID proof, address proof, photograph).",
          "My Documents: documents you choose to save in your account (for example Aadhaar, PAN, photographs, certificates), their names and dates, and documents we issue to you (for example certified translations).",
          "Payment details: the amount, the UPI transaction reference (UTR) and the payment screenshot you submit. We do not receive or store your card numbers or UPI PIN.",
          "Saved delivery addresses. If you tap \"Use my location\", your device location (approximate or precise, as you allow) is read once to fill in the address. It is used only for that, and you can refuse the permission and type the address instead.",
          "Appointment bookings: your name, mobile number, chosen date and time, and the service you need help with.",
          "Messages you send us through the contact or support form.",
          "If you message us on WhatsApp or Instagram: your WhatsApp number or Instagram account ID, the name shown on your profile, the messages, photos and files you send us, and the mobile number you give for an order.",
          "If you turn on notifications: a notification address for your phone or browser, so we can send you alerts.",
          "Basic technical data needed to run the site, such as a login session stored in your browser.",
        ]} />
      </Section>

      <Section title="3. Why we use it">
        <List items={[
          "To create and manage your account and sign you in.",
          "To prepare, submit and track your application with the concerned government authority.",
          "To verify your payment and keep records of it.",
          "To contact you about your application and answer your requests.",
          "To keep the documents you save in My Documents, so you can view, save, share, print or reuse them in a new application.",
          "To send you notifications about your orders and, now and then, about DocuFast services, if you allow notifications. You can turn them off at any time in your phone or browser settings.",
          "To reply to your WhatsApp or Instagram messages, take your order in the chat, and send you payment links and order updates there.",
          "To prevent fraud and misuse, and to meet legal and accounting obligations.",
        ]} />
        <p>We use your information with your consent and as needed to provide the service you asked for.</p>
      </Section>

      <Section title="4. Who we share it with">
        <p>We do not sell your personal information. We share it only:</p>
        <List items={[
          "With the government department or authority that processes your application, to the extent needed for it.",
          "With service providers who help us run the site, under their own security terms: Supabase (database, login and file storage, in Mumbai, India), Cloudflare (website hosting and network security), Razorpay (online payment processing), Meta Platforms (WhatsApp and Instagram, to receive and send your chat messages), Brevo and our email delivery provider (sign-in, appointment and application update emails), and the push-notification service built into your phone or browser (only if you turn on phone alerts; we store a notification address for your device, which you can remove any time by turning alerts off) and Google (if you choose Sign in with Google).",
          "With a print shop, only the files you choose to send to that shop for printing.",
          "With anyone you choose when you use Share on a document (for example on WhatsApp or email). You decide what is shared and with whom.",
          "Where required by law, court order or a lawful request from authorities.",
        ]} />
        <p>
          Our database and file storage are hosted in Mumbai, India. Our hosting, network, email and notification
          providers may process limited data, such as web traffic, in other countries.
        </p>
      </Section>

      <Section title="5. How we protect it">
        <List items={[
          "Encryption: everything travels over HTTPS (TLS 1.2 or newer), and our storage provider Supabase keeps your files and data encrypted at rest with AES-256.",
          "Private folders: your files are kept in a private folder of your own. Every request is checked against your login, so no other customer can open your files, even with a link.",
          "My Documents stays private to you: our staff cannot open a document you saved in My Documents. They can see it only after you attach it to an application, and then only to process that application.",
          "Documents you upload with an application, and payment screenshots, can be opened only by you and authorised DocuFast staff.",
          "Short-lived links: a file is opened through a secure link that stops working within minutes. Documents open inside the app; we do not put them on public web pages.",
          "PDF passwords: if your PDF has a password (like an Aadhaar e-PDF), you type it on your own phone to open it. It is never sent to us or saved.",
          "Limits against misuse: only PDF, JPG and PNG files up to 5 MB, and up to 100 saved documents per account.",
          "Signing out removes any files waiting to be printed from your phone.",
          "If a security incident affects your personal data, we will inform you and the Data Protection Board of India as required by Indian law.",
        ]} />
        <p>No system is perfectly secure, but we work to protect your information and review these safeguards regularly.</p>
      </Section>

      <Section title="6. How long we keep it">
        <p>
          We keep application and payment records for as long as needed to provide the service, resolve disputes
          and meet legal, tax and accounting requirements, and at least one year as Indian data-protection law
          requires. After that we delete or anonymise them. You can ask us
          to delete your account and data at any time (see below), subject to records we must legally retain.
        </p>
        <p>
          Documents you save in My Documents stay until you delete them or your account is deleted. When you
          delete one, it is removed from storage right away; encrypted backups kept by our storage provider are
          overwritten within a short period. Documents we issue to you stay in your account so they can be
          verified.
        </p>
      </Section>

      <Section title="7. Your choices and rights">
        <p>You may ask us to:</p>
        <List items={[
          "Show you the personal information we hold about you.",
          "Correct information that is wrong or incomplete.",
          "Delete your account and personal information.",
          "Delete any document you saved in My Documents. You can do this yourself at any time from the Documents tab.",
          "Stop using your information where you withdraw consent (this may mean we cannot continue your application).",
        ]} />
        <p>
          Use the <Link to="/contact" className="font-semibold text-navy underline">Contact page</Link>, or use
          "Request account deletion" on your Profile page. You can withdraw your consent the same way; this does
          not affect what was done before. We aim to respond within 30 days.
        </p>
      </Section>

      <Section title="8. Children">
        <p>
          The service is meant for adults. Applications for a child must be made by a parent or legal guardian,
          who is responsible for the information given.
        </p>
      </Section>

      <Section title="9. Browser storage">
        <p>
          We store a login session in your browser so you stay signed in. We do not use advertising or
          cross-site tracking cookies.
        </p>
      </Section>

      <Section title="10. Complaints">
        <p>
          If you have a concern about your data, contact our grievance contact: {b.grievanceOfficer}, {b.email},{" "}
          {b.phone}. We will acknowledge your complaint promptly and resolve it within 30 days. If you are not
          satisfied with our answer, you can complain to the Data Protection Board of India.
        </p>
      </Section>

      <Section title="11. Changes">
        <p>
          We may update this policy. The latest version and its "last updated" date are always on this page.
        </p>
      </Section>
    </LegalLayout>
  );
}
