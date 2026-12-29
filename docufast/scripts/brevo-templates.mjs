// Writes each Brevo template's HTML to brevo-templates/<key>.html (paste into Brevo › Templates › code editor)
// and brevo-templates/index.json (name, subject, preview text for each).
import fs from 'node:fs';
import { TEMPLATES, templateHtml } from '../api/_lib/mailTemplates.js';
fs.mkdirSync('brevo-templates', { recursive: true });
const index = {};
for (const key of Object.keys(TEMPLATES)) {
  const t = TEMPLATES[key];
  fs.writeFileSync(`brevo-templates/${key}.html`, templateHtml(key));
  index[key] = { name: `DocuFast – ${t.name}`, subject: t.subject, preview: t.preheader || '{{ params.preheader }}' };
}
fs.writeFileSync('brevo-templates/index.json', JSON.stringify(index, null, 2));
console.log(Object.keys(index).length, 'templates written');
