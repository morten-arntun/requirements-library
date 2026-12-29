# Static SVG illustrations

This policy applies to every SVG illustration, including drafts, historical revisions and frozen files. Treat every source as untrusted. Use one locally bundled policy for the browser and file validator. Never upload drawings, fetch resources or require a network connection.

## Input and review

1. Accept one uncompressed UTF-8 SVG file or one SVG supplied by a user-initiated paste as `image/svg+xml` or plain XML text. Do not extract drawings from arbitrary HTML or accept a URL. Inspect the actual content, not just the extension or MIME type.
2. Check byte limits before parsing. Use an isolated, non-rendering XML parser with no network, external entity resolution or script execution. Reject malformed XML, DTDs, entity declarations, processing instructions and anything other than a single SVG root in the SVG namespace. Never mount the original in the page, even for preview.
3. Use a maintained, locally bundled sanitizer (for example DOMPurify with explicit allowlists) plus SVG-specific structural, value and resource checks. Rebuild only permitted content. Serialize, reparse and independently validate the exact result before preview or storage. Reject on any failure.
4. **Clean:** show the validated drawing for normal insertion. **Modified:** list what was removed and why, show only the safe result and require explicit approval. **Rejected:** explain the problem and suggest re-exporting as plain static SVG. Never allow an override. Reject rather than guess if a label, line, symbol or other meaningful content could be lost.
5. Only an accepted result can replace a draft illustration. Keep the prior drawing and caption inputs until confirmation. Cancel or failure makes no change. Store only the approved SVG, not the source file, discarded markup or clipboard payload.

## Static profile

- Allow only the SVG root, groups, static paths and basic shapes, text and text spans, titles and descriptions, plus definitions for markers and linear or radial gradients with stops. Preserve engineering labels, arrowheads and line styles. Allow only explicitly listed attributes per element and validate their values, including dimensions, coordinates, viewBox, transforms, path data, text layout, colours, opacity and stroke patterns.
- Permit only local fragment references for paint and markers, resolving to unique IDs of the expected type in this drawing. Reject missing targets, cycles, other URLs (including data URLs), link attributes, external resources and embedded images.
- Reject scripts, event handlers, animation, foreign content (including `foreignObject`), stylesheets, inline CSS, embedded fonts, filters, reusable element instances and unsupported drawing elements. Never evaluate code or CSS. Strip comments, editor metadata and embedded diagram source from non-rendering metadata, with a review notice. Reject unsupported attributes outside removable metadata.
- Define finite, versioned limits for input and output bytes, dimensions, coordinate ranges, element count, nesting, path segments, reference expansion and cumulative work across a file. Enforce limits during parsing and before rendering. Document and test each threshold before enabling import. Reject excess input without truncating it.

## JSON and history

Validate every embedded drawing against the current policy, even when its recorded policy version matches. JSON Schema validation alone is insufficient. On ordinary backup, sharing, package or project input, require compliance without cleaning or rewriting the supplied drawing. If any drawing fails, identify the affected version and block and reject the entire import before writing. The only exception is the explicit restore path below. Do not offer draft cleanup inside a JSON merge.

Recheck before publishing, displaying or exporting. Never silently resanitise stored history or substitute a newer drawing. If a previously accepted drawing no longer passes, preserve the stored bytes and show a labelled placeholder with the reason instead of rendering it. Block affected publication and document export rather than omit a figure. A correction requires an approved replacement in a draft and a new revision. Keep complete archival backups lossless as inert JSON, with a warning if current policy prevents reimport.

## Restore quarantine

Only an explicitly selected restore of a complete, unredacted backup may retain a historical SVG that fails today's display policy. It must belong to an immutable published revision, including any frozen copies. Never extend this exception to draft input, standalone project files, ordinary imports or new drawings. A file's own policy or quarantine flags grant no privileges.

All schema, migration, integrity, resource limit and conflict checks still apply. Reject malformed XML and any other validation failure outside the display policy. If eligibility cannot be established, stop the whole restore. Show the affected items and obtain separate confirmation before the atomic write.

Keep the exact original string as inert data. Track restrictions separately by version and block ID, without changing revision content or snapshot hashes. Recheck on access even if local quarantine records are absent. Show a warning instead of an image in every view. Block publication and all affected document, sharing and project exports; unaffected items remain usable. Only lossless complete backups may carry the quarantined data. Never release it merely on user acknowledgement. Use a newly approved replacement in a new revision to resume use without changing history.

## Policy version svg-static-1

Implemented in `src/core/svg/policy.ts` and used by the app, import validation and `npm run validate:files`. A self-contained XML reader (no DOM, no entity resolution beyond the five XML built-ins and character references, no network) checks stored drawings as they are; nothing is cleaned or rewritten. Failures are classified as `structure` (malformed XML, DTD, entities, processing instructions, CDATA, wrong root or namespace), `limit` or `policy`. Only `policy` failures in published revisions are eligible for [restore quarantine](#restore-quarantine). Comments are rejected in stored drawings; stripping them belongs to the review step in step 10.

| Limit | Value |
| --- | --- |
| UTF-8 bytes per drawing | 262 144 |
| Elements | 5 000 |
| Nesting depth | 32 |
| Attributes per element | 40 |
| Characters per attribute | 65 536 |
| Path, points and transform numbers in total | 100 000 |
| Absolute coordinate or length | 1 000 000 |
| Viewport width or height | 100 000 |
| Text characters | 50 000 |
| IDs | 2 000 |
| Marker instances × marker content elements | 50 000 |

Each limit is covered by `tests/unit/svg-policy.test.ts`. Paste and file selection (step 10) go through `src/core/svg/sanitize.ts`: it removes comments, the XML declaration, editor metadata (`metadata`, `inkscape:*`, `sodipodi:*` and similar), editor attributes, `class` and neutral style settings, converts inline styles of allowed presentation properties to attributes, rejects every other style property, and validates the serialised result with the policy above. Input is limited to 1 MiB of uncompressed UTF-8; compressed SVGZ is rejected.

## Rendering

Use the validated SVG only as an isolated image, for example an `img` with an app-generated SVG data URL. Do not inject inline markup, open the source as a document or use an object, embed or iframe. Keep the existing restrictive content security policy. Show captions separately as plain text. Preview, comparison, print and future document exporters must use the same approved version.
