// The old legal addresses of this site and where each one now lives in the one legal document on the home site.
export function legalRedirects() {
// One legal document (owner, 1 Nov 2026): the separate legal pages answer a permanent redirect to their section of the document on home.corporatetambola.com (nothing is deleted without a redirect). Both spellings, as for the headers.
const DOC = "https://home.corporatetambola.com/terms", MOVED = { "/terms": "terms", "/legal": "terms", "/legal-position": "acceptable-use", "/privacy": "privacy", "/refund-policy": "payments", "/dpa": "processors", "/subprocessors": "processors" }; // /trust and /partner-terms stay on this site: the one document does not carry them
let redirects = ""; for (const [p, sec] of Object.entries(MOVED)) redirects += `${p}.html ${DOC}#${sec} 301
${p} ${DOC}#${sec} 301
`;
return redirects;
}
