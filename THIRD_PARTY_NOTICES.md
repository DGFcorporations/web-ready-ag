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

## HTML Parsing Runtime Dependencies (`cheerio` & Transitive Packages)

WebReady AG uses the following HTML/CSS parsing libraries under their respective
licenses as recorded in `package-lock.json`:

- **MIT License:** `cheerio` (Copyright (c) The Cheerio Contributors), `dom-serializer`,
  `htmlparser2` (Copyright (c) Felix Böhm and contributors)
- **BSD-2-Clause License:** `cheerio-select`, `css-select`, `css-what`, `domelementtype`,
  `domhandler`, `domutils`, `entities`, `nth-check` (Copyright (c) Felix Böhm and contributors)
- **ISC License:** `boolbase` (Copyright (c) Felix Böhm)

### MIT License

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

### BSD-2-Clause License

Copyright (c) Felix Böhm and contributors
All rights reserved.

Redistribution and use in source and binary forms, with or without modification,
are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this
   list of conditions and the following disclaimer.
2. Redistributions in binary form must reproduce the above copyright notice,
   this list of conditions and the following disclaimer in the documentation
   and/or other materials provided with the distribution.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND
ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED
WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR
ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES
(INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES;
LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON
ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.

### ISC License

Copyright (c) Felix Böhm

Permission to use, copy, modify, and/or distribute this software for any purpose
with or without fee is hereby granted, provided that the above copyright notice
and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH
REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND
FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS
OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER
TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF
THIS SOFTWARE.
