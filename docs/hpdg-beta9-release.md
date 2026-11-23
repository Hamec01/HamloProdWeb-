# HPDG Beta 9 — 23 November 2026

Source checkout: `/home/deploy/projects/hamloprod-web-worktrees/hpdg-beta9`, branch
`release/hpdg-beta9`. The release is based on the actual production application
commit `49f84af612db2af87a7890864ae654a8eab1753c`, preserving the account redesign
and other already published work. Application commit: `e6f8fcc`.

Both localized VST catalogue cards and HPDG product pages identify Beta 9 and
1478 factory audio samples. The release block contains the supplied readiness
statement and eight updates. Boom Bap lists Classic, Dusty, Jazz, Underground and
LofiRap; Gold is removed and the total is 27 styles. Beta 8 remains in the archive.
Existing price, checkout, gallery videos and the explicitly labelled Beta 8 PDF
are preserved. Long section headings wrap on narrow screens.

The owner-provided video https://www.youtube.com/watch?v=g5xFBu4FbEY is featured
in the Beta 9 release block and first in the gallery. YouTube oEmbed returned
200, title `HPDG Beta 9 Full Tour`. Players use youtube-nocookie.com, lazy loading,
visible controls and `autoplay=0`, without autoplay permission.

## Installer

Version: `0.1.0-beta.9`. Size: `188439914` bytes.
SHA-256: `03ce7607ae50e0dac500a08c48d31a122dc96f0478d3454ae4cd1274ba69a8dd`.
Private object: `hpdg/HPDG_VST3_Setup_0.1.0-beta.9.exe`.
Release record: `25da023c-e565-4853-ae4a-296997d0cbc7`.

Every entry in the package checksum manifest passed. The separately supplied EXE
and SHA-256 file match the archive. The existing publication script verified a
complete storage download before registering the release. Beta 9 was made current
after a production-configured Beta 9 site build was READY. The Beta 8 record and
private installer were retained.

Only customer release notes, changelog and installer checksum are public under
`/hpdg/releases/beta9/`. The installer, archive, sample hashes and internal handoff
and verification records are excluded from public files and deployment source.

The previous live Vercel deployment, retained for rollback, is
`dpl_8JE9E9tooCaADWz2Fn2PRygpFzxB`. The previous current release record is
`fb30fcc1-9b91-44d0-8c09-39ac5a04c195` (`0.1.0-beta.8`).

## Verification limits

The Linux website environment cannot run the Windows installer or verify the
Beta 8 → Beta 9 update inside FL Studio. DAW audition and installer launch remain
owner checks. This task does not send email or start a buyer campaign.

## Publication and checks

Published application `e6f8fcc` as READY production deployment
`dpl_9n9pe1E1w9xRTG5ryttfuxc9gNBi`
(`https://hamlo-prod-2r4d6cvub-inkeritm-4372s-projects.vercel.app`). The remote
production build succeeded. Native Vercel promotion completed; the deployment
alias list confirms `hamloprod.org` and `hamlo-prod-web.vercel.app`.

- TypeScript passed; all 18 focused existing HPDG download, key and release tests
  passed with no failures or skips.
- Chromium verified RU/EN catalogue and product pages, eight release cards,
  archived Beta 8, working local anchors, the supplied YouTube player with no
  autoplay, 320/390/1366 px widths and no JavaScript errors. No horizontal page
  overflow remains at those widths.
- The production-configured stage returned Beta 9 metadata exactly matching
  release.json, without storage fields. Its manual download page showed Beta 9.
  A temporary manual test key received a signed download of 188439914 bytes whose
  SHA-256 matched. Unsigned storage access returned 401, an unknown key returned
  401, and the revoked test key returned 403. The temporary key and its download
  ticket were deleted after verification.
- The final staged build returned 200 for both localized catalogue/product pages,
  with Beta 9, 1478 samples, 27 styles and the owner's new video.
- After promotion, authenticated canonical-domain checks returned 200 for all
  four localized catalogue/product pages and the unmodified `/api/hpdg/latest`
  URL, which returned `0.1.0-beta.9` and only its four public metadata fields.

No schema migrations, project environment changes, actual payments or email
sends were needed. The temporary local preview server was stopped.
