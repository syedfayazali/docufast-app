// "Share -> DocuFast" normally never reaches the server: the app's service worker catches the
// shared files on the phone. Only if the service worker isn't installed yet (very first open)
// does the share land here. The files are NOT read or kept; the customer is asked to share again.
export const config = { api: { bodyParser: false } };
export default function handler(req, res) {
  req.resume();                                   // drop the upload without reading it
  res.statusCode = 303;
  res.setHeader("Location", "/print/share?first=1");
  res.end();
}
