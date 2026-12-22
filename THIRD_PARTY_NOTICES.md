# Third-Party Notices

## OpenSEO

The classic SEO audit engine in `api/lib/seo-audit/` is ported from OpenSEO:
https://github.com/alexsilver8/open-seo

Copyright (c) 2026 Alexander Silver

Files ported or adapted: the audit engine (`index.ts`, `context.ts`, `scoring.ts`,
`parse.ts`, `http.ts`, `network.ts`, `robots.ts`, `keywords.ts`, `tech.ts`,
`social-meta.ts`, `previews.ts`, `sharing.ts`, `image-size.ts`, `url.ts`,
`fetch-page.ts`, `gather.ts`, `pagespeed.ts`), the seven check modules in
`api/lib/seo-audit/checks/`, and the shared rules in `grades.ts`, `types.ts`,
`format.ts`, and `compare.ts`.

Modifications for WebReady AG: relative imports, WebReady AG naming and error
messages, WebReady AG's SSRF URL guard in place of the OpenSEO SSRF check,
optional PageSpeed settings, offline HTML audit entry point, and trimmed types.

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
