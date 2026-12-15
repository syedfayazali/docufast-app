// Stand-ins for npm packages the bot imports (no npm install).
export default { setVapidDetails() {}, sendNotification: async () => ({}) };
export const createClient = () => { throw new Error('use fake db'); };
export const PDFDocument = { load: async (b) => { if (String(b).includes('Encrypt')) throw new Error('NEEDS PASSWORD'); return { getPageCount: () => 1, save: async () => new Uint8Array(1) }; } };
export const put = async (p) => ({ url: `https://blob.test/${p}` });
export const getVercelOidcToken = async () => 'oidc';
