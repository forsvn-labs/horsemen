# BINARY: find and verify an original

Keep the map in Git and the bytes and access rights with the provider.
Include off-Git originals and independently used exports, not customer
files, credentials or reproducible build output.

## Register an asset

Use the [BINARY template](templates.md#binarymd). Under Assets give each
job an immutable, unique `### slug` and one flat list. Use every required
field once. Use inline JSON only for Locator. Each ID is a nonempty string
except numeric `sheetId`, which can be zero. A share URL is not a locator.
Optional Open is a canonical HTTPS URL without secrets.

- Name the steward role, ANATOMY account alias and intended audience.
  Access never grants permission. Kind describes the file, not its store:
  an XLSX file is a `sheet`.
- State when to use this original. Link Used by to the consuming tasks or
  records. Link back to `BINARY.md#slug` from each. For a folder describe
  its scope and give any referenced member a separate entry.
- Give a published derivative its own ID. Link Derived from to the source.
  Repeat the same store, locator and selector in each consuming child.
  A replacement for the same job resets verification; a new job gets a new ID.

## Fetch recipes

Resolve the alias in ANATOMY. Use that account's authorized read-only
client. Encode each path segment and query value. Use only the provider's
API. Check metadata, identity, kind, selector and any Open target first.
Fetch only what the task needs. Never commit fetched bytes, tokens or
temporary links. Never send credentials to a URL supplied by a record.

### drive

Use `fileId`, optional `driveId` and `sheetId`. Drive v3:
`GET /files/{fileId}?supportsAllDrives=true&fields=id,name,mimeType,trashed,version,modifiedTime,webViewLink,driveId`.
Reject trash and mismatched IDs. Record `version`.

- Media or Office file: repeat the file request with `alt=media`.
- Native Docs, Sheets or Slides: `GET /files/{fileId}/export?mimeType=…`
  with the target DOCX, XLSX, PPTX or PDF MIME type.
- One tab: use Sheets v4 `spreadsheets.get` to match the exact `sheetId`.
  Call `values.get` with the quoted tab title and range.
- Folder: paginate `files.list` with `'<fileId>' in parents and trashed=false`.
  For shared drives use `supportsAllDrives=true`, `includeItemsFromAllDrives=true`,
  `corpora=drive` and the `driveId`.

### figma

Use `fileKey` and optional `nodeId`. Figma v1:
`GET /files/{fileKey}?depth=1` for version. For a frame,
`GET /files/{fileKey}/nodes?ids={nodeId}` and confirm a non-null node.
Render with `GET /images/{fileKey}?ids={nodeId}&format=png` and use the
temporary URL immediately. For the whole original, `GET /files/{fileKey}`.

### miro

Use `boardId` and optional `itemId`. Miro v2: `GET /boards/{boardId}`.
Read `GET /boards/{boardId}/items/{itemId}` for a single item or paginate
`GET /boards/{boardId}/items` by cursor. Open the editable board in Miro.

### dropbox

Keep the `id:` prefix in `id`. Dropbox v2: `POST /files/get_metadata`
with `{"path":"id:…"}`. Read `rev` for a file. On the content host use
`POST /files/download` with the same JSON in `Dropbox-API-Arg`. For folders
use `POST /files/list_folder`, then `/files/list_folder/continue` by cursor.

### onedrive

Use `driveId` and `itemId`. Microsoft Graph v1.0:
`GET /drives/{driveId}/items/{itemId}` for metadata and `eTag`. Append
`/content` and follow the temporary redirect without forwarding credentials.
For folders append `/children` and follow `@odata.nextLink`.

### pencil and excalidraw

Use `backing` (`drive`, `dropbox` or `onedrive`), `source` (that store's
locator) and optional `elementId`. Example:
`{"backing":"onedrive","source":{"driveId":"d1","itemId":"i7"},"elementId":"n2"}`.
Download the original by ID with the backing recipe. Open `.pen` in Pencil
with `open_document`, then `batch_get`. Import `.excalidraw` JSON into
Excalidraw. Confirm the selected element. For encrypted shares ask for a
retrievable original file. Never record a decryption fragment.

### doop

Use `canvasId` and optional `frameId`. In the named account open
`https://doop.design/c/{canvasId}`. Append `?frame={frameId}` when given.
Confirm the named page and frame. Record manual confirmation with the
observed revision or export hash.

## Verification

From master, `horsemen check PATH` checks offline. Verified is the UTC date
the authorized reader resolved the exact target, or `never`. Revision is
the version, ETag, modification time or hash, or `unknown` until verified.
For unversioned folders hash sorted immediate member IDs and revisions.
Unknown revisions, missing verification and future dates fail. Refresh at
24 days; evidence older than 30 days fails. A release's Pinned revision
does not expire, but must still resolve exactly.

`horsemen check PATH --online` also checks access and selectors. A login
page or HTTP 200 alone proves nothing. Confirmed deletion, trash, wrong
identity and a broken pin fail. Denied access, a concealed 404, missing
credentials, overdue manual checks, throttling and timeouts mean
**unverified**, not deleted. They also fail. Report ID, alias, reason and
next step, never response bodies. Restore access or ask for the durable
original. Never widen sharing.

Checks never write. Use `horsemen update PATH --verify-assets` for a
review of successful observations, including changed revisions. Record
only confirmed results. Label operator evidence **manual** with its date
and revision. Never advance the date after failure.
