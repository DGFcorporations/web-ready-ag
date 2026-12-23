# Third-Party Notices

## OpenSEO

The classic SEO audit engine in `api/lib/seo-audit/` is ported from OpenSEO:
https://github.com/alexsilver8/open-seo

Copyright (c) 2026 Alexander Silver

Files ported or adapted: the audit engine (`index.ts`, `context.ts`, `scoring.ts`,
`parse.ts`, `http.ts`, `network.ts`, `robots.ts`, `keywords.ts`, `tech.ts`,
`social-meta.ts`, `previews.ts`, `sharing.ts`, `image-size.ts`, `url.ts`,
`fetch-page.ts`, `gather.ts`, `pagespeed.ts`), the seven check modules in
`api/lib/seo-audit/checks/`, the shared rules in `grades.ts`, `types.ts`,
`format.ts`, and `compare.ts`, and the four ported test suites (`checks.test.ts`,
`compare.test.ts`, `grades.test.ts`, `scoring.test.ts`).

Modifications for WebReady AG: relative imports, WebReady AG naming and safe genericized
error messages, WebReady AG's SSRF URL guard and linear-time RFC 9309 wildcard matcher
in place of OpenSEO's SSRF and regex wildcard matchers, per-client rate limiting and
concurrency guards, admin-gated PageSpeed access, 23-crawler Zero-Penalty AI policy,
7-layer and 4-engine (SEO/AEO/GEO/AIO) combined scoring, honest error-state warnings on
HTTPS redirect probes, offline HTML audit entry point, and trimmed types.

## HTML Parsing Runtime Dependencies (`cheerio` & Transitive BSD-2-Clause Packages)

WebReady AG uses `cheerio` (`MIT License`, Copyright (c) The Cheerio Contributors) and its
transitive `BSD-2-Clause` HTML/CSS parsing libraries (`boolbase`, `css-select`, `css-what`,
`dom-serializer`, `domelementtype`, `domhandler`, `domutils`, `entities`, `htmlparser2`,
`nth-check`, Copyright (c) Felix Böhm and contributors) under their respective MIT and
BSD-2-Clause license terms (redistribution in source and binary forms permitted with
copyright notice and disclaimer intact).

MIT License

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
