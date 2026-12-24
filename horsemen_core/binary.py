"""Check the v3 asset directory offline or ask an operator-supplied reader for evidence."""
import json
import os
import posixpath
import re
import subprocess
from datetime import date, datetime, timezone
from pathlib import Path
from urllib.parse import parse_qs, quote, unquote, urlsplit

from . import records_v3
from .layout import LINKS, linked, place


RECORDS = (records_v3.REQUIRED.keys() - {"BINARY.md"}) | {"DECISIONS.md"}
REQUIRED = ("title", "kind", "store", "locator", "owner", "account", "access",
            "purpose", "used_by", "verified", "revision")
OPTIONAL = ("open", "derived_from", "pinned")
KINDS = ("doc", "sheet", "deck", "folder", "image", "video", "audio", "canvas", "archive", "file")
ACCESS = ("public", "team", "restricted", "owner")
# Required, optional. Canvas originals use the backing store's own locator.
LOCATORS = {
    "drive": ({"fileId"}, {"driveId", "sheetId"}),
    "figma": ({"fileKey"}, {"nodeId"}),
    "miro": ({"boardId"}, {"itemId"}),
    "dropbox": ({"id"}, set()),
    "onedrive": ({"driveId", "itemId"}, set()),
    "pencil": ({"backing", "source"}, {"elementId"}),
    "excalidraw": ({"backing", "source"}, {"elementId"}),
    "doop": ({"canvasId"}, {"frameId"}),
}
FIELD = re.compile(r"^[-*+] +\*\*([^:*]+):\*\*\s*(.*)")
SLUG = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+)*")


def _markdown(path):
    """Blank comments and fenced samples without shifting source lines."""
    if path.is_symlink() or not path.is_file():
        return None
    return records_v3.visible(path.read_text(encoding="utf-8", errors="replace"))


def _value(text):
    text = text.strip()
    if len(text) >= 2 and text.startswith("`") and text.endswith("`"):
        return text[1:-1].strip()
    return text


def _object(pairs):
    result = dict(pairs)
    if len(result) != len(pairs):
        raise ValueError("duplicate locator key")
    return result


def _inventory(text):
    entries = []
    section, current, empty = None, None, False
    continuation = None
    inside = False
    for i, row in enumerate(text.splitlines()):
        if match := records_v3.HEADING.match(row):
            level, title = len(match[1]), match[2]
            current = continuation = None
            if level <= 2:
                inside = level == 2 and title == "Assets"
                if inside:
                    section = i + 1
            elif inside and level == 3:
                current = {"id": title, "line": i + 1, "lines": {}, "duplicates": []}
                entries.append(current)
        elif inside and current is None and row.strip() == "None":
            empty = True
        elif current is not None and (match := FIELD.match(row)):
            continuation = None
            key = match[1].lower().replace(" ", "_")
            if key not in REQUIRED + OPTIONAL:
                continue
            if key in current:
                current["duplicates"].append((key, i + 1))
                continue
            current["lines"][key] = i + 1
            value = match[2].strip()
            if key in ("title", "owner", "purpose", "used_by"):
                continuation = key
            if key not in ("used_by", "derived_from"):
                value = _value(value)
            if key == "locator" and value:
                try:
                    value = json.loads(value, object_pairs_hook=_object)
                except (ValueError, RecursionError):
                    value = None
            current[key] = value
        elif continuation and re.match(r"^\s+\S", row) and not FIELD.match(row.lstrip()):
            current[continuation] += " " + row.strip()
        else:
            continuation = None
    return entries, section, empty


def parse_binary(path):
    """Return entries in file order with snake_case fields, decoded locator and 1-based lines.

    A malformed JSON locator is None. Keep duplicates for check_binary to report.
    """
    return _inventory(_markdown(Path(path)) or "")[0]


def _known(value):
    return bool(value and value.lower() not in ("unknown", "none") and not re.fullmatch("<.*>", value))


def _valid_locator(store, locator):
    required, optional = LOCATORS[store]
    if not isinstance(locator, dict) or not required <= locator.keys() <= required | optional:
        return False
    for key, value in locator.items():
        if key == "sheetId":
            if type(value) is not int or value < 0:
                return False
        elif key == "source":
            backing = locator["backing"]
            if backing not in ("drive", "dropbox", "onedrive") or not _valid_locator(backing, value):
                return False
        elif (not isinstance(value, str) or not _known(value.strip()) or not value.isprintable() or "://" in value
              or value.startswith(("//", "#")) or value in (".", "..")):
            return False
    return store != "dropbox" or bool(re.fullmatch(r"id:\S+", locator["id"]))


def _accounts(text):
    inside = False
    aliases = set()
    for row in text.splitlines():
        if re.match(r"^#{1,2}\s", row):
            inside = row.strip() == "## Accounts"
        elif inside and "|" in row:
            cells = row.strip().strip("|").split("|")
            alias = _value(cells[0])
            if len(cells) >= 2 and _known(alias) and alias.lower() != "alias" and not re.fullmatch(r":?-+:?", alias):
                aliases.add(alias)
    return aliases


def _links(text):
    prose = re.sub(r"`[^`]*`", "code", text)
    return [target for image, _, target in records_v3.LINK.findall(prose) if not image]


def _record_link(link, anchors, home=""):
    path, _, anchor = unquote(link).partition("#")
    path = posixpath.normpath(posixpath.join(home, path)) if path else ""
    return path in anchors and (not anchor or anchor.lower() in anchors[path])


def _https(url):
    if re.search(r"[\s\\\x00-\x1f\x7f]", url):
        return None
    try:
        parts = urlsplit(url)
        if parts.scheme != "https" or not parts.hostname or parts.username is not None or parts.port == 0:
            return None
    except ValueError:
        return None
    return parts


def open_url(url):
    """Extract an HTTPS Open target from a URL or Markdown link, or None if unsafe."""
    links = _links(url)
    url = links[0] if links else url.strip("<>")
    parts = _https(url)
    if not parts or re.search(r"(token|signature|secret|password|authkey|api[-_]?key|sig|rlkey)=",
                              unquote(parts.query + "&" + parts.fragment), re.I):
        return None
    return url


def external_target(url):
    """Return (store, ID, selector) for an asset URL, or None for an ordinary link.

    IDs and selectors are strings when present, including a Sheets gid of "0".
    OneDrive uses (store, itemId, driveId). Opaque shares have neither ID nor
    selector and need an exact Open link.
    """
    parts = _https(url)
    if not parts:
        return None
    host = (parts.hostname or "").removeprefix("www.")
    path = unquote(parts.path)
    query = {k.lower(): v[0] for k, v in parse_qs(parts.query + "&" + parts.fragment).items()}
    if host in ("drive.google.com", "docs.google.com"):
        match = re.search(r"/(?:d|folders)/([^/]+)", path)
        file_id = match[1] if match else query.get("id")
        if file_id:
            return "drive", file_id, query.get("gid")
    if host == "figma.com" and (match := re.match(r"/(?:design|file|board|proto|slides|make)/([^/]+)", path)):
        return "figma", match[1], query.get("node-id", "").replace("-", ":") or None
    if host == "miro.com" and (match := re.match(r"/app/(?:board|live-embed)/([^/]+)", path)):
        return "miro", match[1], query.get("movetowidget")
    if host == "doop.design" and (match := re.match(r"/c/([^/]+)", path)):
        return "doop", match[1], query.get("frame")
    if host in ("dropbox.com", "dl.dropboxusercontent.com", "db.tt"):
        if host == "db.tt" or re.match(r"/(?:s|sh|scl|home|request|preview)/", path):
            return "dropbox", None, None
    if host == "onedrive.live.com":
        item = query.get("resid") or query.get("id")
        if item or path.strip("/"):
            return "onedrive", item, query.get("cid")
    if host == "1drv.ms" or (host.endswith(".sharepoint.com") and
                             re.search(r"/(?::\w:|personal|sites|teams)/", path)):
        return "onedrive", None, None
    return None


def _check_external(records, entries, add):
    targets, opened = set(), set()
    for entry in entries:
        store, loc = entry.get("store"), entry.get("locator")
        if store not in LOCATORS or not _valid_locator(store, loc):
            continue
        if url := open_url(entry.get("open", "")):
            opened.add(url)
        if store in ("pencil", "excalidraw"):
            store, loc = loc["backing"], loc["source"]
        key, selector = {
            "drive": ("fileId", "sheetId"), "figma": ("fileKey", "nodeId"),
            "miro": ("boardId", "itemId"), "doop": ("canvasId", "frameId"),
            "onedrive": ("itemId", "driveId"), "dropbox": ("id", None),
        }[store]
        targets.add((store, loc[key], None))
        if selector in loc:
            value = str(loc[selector])
            targets.add((store, loc[key], value.replace("-", ":") if store == "figma" else value))
    for name, text in records.items():
        for n, row in enumerate(text.splitlines(), 1):
            row = re.sub(r"`[^`]*`", "", row)
            for url in re.findall(r'https?://[^\s<>"`)]+', row, re.I):
                url = url.rstrip(".,;:!?]")
                target = external_target(url)
                if target and url not in opened and target not in targets:
                    add(name, n, "ASSET_UNLISTED", f"Unlisted {target[0]} original.",
                        "Register the original in BINARY.md and link to BINARY.md#asset-id.")


def _freshness(entry, today, report):
    for key in ("revision", "pinned"):
        if key in entry and not _known(entry[key]):
            report(key, "ASSET_REVISION", f"Unknown {key}.", "Record the exact provider revision or hash.")
    verified = entry.get("verified")
    if not verified:
        return
    fix = "Resolve the original and record its UTC date and revision."
    if verified == "never":
        report("verified", "ASSET_NEVER", "Never verified.", fix)
        return
    try:
        when = date.fromisoformat(verified)
        if when.isoformat() != verified:
            raise ValueError
    except ValueError:
        report("verified", "ASSET_VERIFIED", "Invalid verification date.", "Use YYYY-MM-DD in UTC.")
        return
    age = (today - when).days
    if age < 0:
        report("verified", "ASSET_FUTURE", "Verification is in the future.", fix)
    elif age >= 24 and not _known(entry.get("pinned")):
        report("verified", "ASSET_STALE" if age > 30 else "ASSET_DUE",
               f"Verified {age} days ago.", fix, "error" if age > 30 else "warning")


def _check_entry(entry, ids, seen, aliases, anchors, today, add, home=""):
    asset = entry["id"]
    alias = entry.get("account") or "no account"

    def report(key, code, message, fix, severity="error", line=None):
        add("BINARY.md", line or entry["lines"].get(key, entry["line"]), code,
            f"{asset} ({alias}): {message}", fix, severity)

    if not SLUG.fullmatch(asset):
        report("id", "ASSET_ID", "Invalid ID.", "Use a permanent lowercase hyphenated slug.")
    if asset in seen:
        report("id", "ASSET_ID_DUPLICATE", "Duplicate ID.", "Give each original a unique ID.")
    seen.add(asset)
    for key, line in entry["duplicates"]:
        report(key, "ASSET_FIELD_DUPLICATE", f"Repeated {key}.", "Keep one value per field.", line=line)
    for key in REQUIRED:
        if (key not in entry or entry[key] == "" or
                (key in ("title", "owner", "purpose") and not _known(entry[key]))):
            label = key.replace("_", " ").capitalize()
            report(key, "ASSET_FIELD_MISSING", f"Missing {label}.", f"Add - **{label}:** with a known value.")
    for key, allowed in (("kind", KINDS), ("store", LOCATORS), ("access", ACCESS)):
        if entry.get(key) and entry[key] not in allowed:
            report(key, f"ASSET_{key.upper()}", f"Invalid {key}.", "Use one of: " + ", ".join(allowed))
    store = entry.get("store")
    if store in LOCATORS and "locator" in entry and not _valid_locator(store, entry["locator"]):
        required, optional = LOCATORS[store]
        report("locator", "ASSET_LOCATOR", f"Invalid {store} locator.",
               "Use JSON with stable IDs: " + ", ".join(sorted(required)) +
               ("; optional: " + ", ".join(sorted(optional)) if optional else " (include id: prefix)"))
    if entry.get("account") and alias not in aliases:
        report("account", "ASSET_ACCOUNT", "Unresolved alias.", "Use an alias from ANATOMY.md#accounts.")
    if entry.get("used_by"):
        links = _links(entry["used_by"])
        if not links or not all(_record_link(link, anchors, home) for link in links):
            report("used_by", "ASSET_USED_BY", "Unresolved Used by.", "Link an existing record or feature heading.")
    if "derived_from" in entry:
        links = _links(entry["derived_from"])
        source = links[0].removeprefix("./").removeprefix("BINARY.md") if len(links) == 1 else ""
        if not source.startswith("#") or source[1:] not in ids - {asset}:
            report("derived_from", "ASSET_DERIVED_FROM", "Missing source.", "Link the source BINARY entry.")
    if "open" in entry and not open_url(entry["open"]):
        report("open", "ASSET_OPEN", "Invalid Open link.", "Use a canonical HTTPS URL without credentials.")
    _freshness(entry, today, report)


def check_binary(repo, today=None):
    """Return sorted findings. today is a UTC date, ISO date or datetime."""
    repo = Path(repo).resolve()
    if today is None:
        today = datetime.now(timezone.utc).date()
    elif isinstance(today, datetime):
        today = today.astimezone(timezone.utc).date() if today.tzinfo else today.date()
    elif isinstance(today, str):
        today = date.fromisoformat(today)
    findings = []

    def add(path, line, code, message, fix, severity="error"):
        findings.append(dict(repo=repo.name, path=place(repo, path), line=line, code=code,
                             severity=severity, message=message, fix=fix))

    entries, section, empty = _inventory(_markdown(repo / place(repo, "BINARY.md")) or "")
    if section is None or bool(entries) == empty:
        add("BINARY.md", section or 1, "ASSET_INVENTORY", "Missing or ambiguous inventory.",
            "Use ## Assets with ### entries or None for an empty inventory.")
    records = {name: text for name in RECORDS if (text := _markdown(repo / place(repo, name))) is not None}
    aliases = _accounts(records.get("ANATOMY.md", ""))
    anchors = {place(repo, name): records_v3.anchors(text) for name, text in records.items()}
    anchors.update({name: anchors[path] for name, path in LINKS.items() if path in anchors and linked(repo, name)})
    home = posixpath.dirname(place(repo, "BINARY.md"))
    ids = {entry["id"] for entry in entries}
    seen = set()
    for entry in entries:
        _check_entry(entry, ids, seen, aliases, anchors, today, add, home)
    _check_external(records, entries, add)
    return sorted(findings, key=lambda item: (item["path"], item["line"], item["code"]))


def _encode(value):
    return quote(value, safe="")


def verify_assets(repo):
    """Request metadata only. Never run a command or choose an endpoint from a record."""
    root = Path(repo)
    reader = os.environ.get("HORSEMEN_ASSET_READER", "")
    findings = []
    record = place(root, "BINARY.md")
    for entry in parse_binary(root / record):
        identity = {k: entry.get(k) for k in ("account", "store", "locator", "kind")}
        label = f"{entry['id']} ({identity['account']})"
        if identity["store"] == "doop" and entry.get("revision", "").startswith("manual:"):
            # Offline checks still enforce expiry, fields, identity and account.
            if entry.get("pinned", entry["revision"]) == entry["revision"]:
                continue
        try:
            if not Path(reader).is_absolute():
                raise ValueError
            request = dict(identity, open=open_url(entry.get("open", "")), plan=fetch_plan(entry))
            result = subprocess.run([reader], input=json.dumps(request), text=True, cwd=Path.home(),
                                    capture_output=True, timeout=20, check=True)
            observation = json.loads(result.stdout)
            if (not isinstance(observation, dict) or observation.get("verified") is not True
                    or any(observation.get(k) != v for k, v in identity.items())
                    or observation.get("open") != request["open"]
                    or not isinstance(observation.get("revision"), str)
                    or not _known(observation["revision"])):
                raise ValueError
        except (OSError, ValueError, subprocess.SubprocessError):
            findings.append(records_v3.finding(root, record, entry["line"], "ASSET_UNVERIFIED",
                            f"{label}: access or identity unverified.",
                            "Check the account and HORSEMEN_ASSET_READER, or confirm the original manually."))
            continue
        revision = observation["revision"]
        if revision != entry.get("pinned", entry.get("revision")):
            pinned = "pinned" in entry
            issue = records_v3.finding(root, record, entry["line"],
                                      "ASSET_PIN_CHANGED" if pinned else "ASSET_CHANGED",
                                      f"{label}: revision changed to {revision}.",
                                      "Restore the pinned original." if pinned else "Review before updating BINARY.md.")
            if not pinned:
                issue["severity"] = "warning"
            findings.append(issue)
    return findings


def _drive_plan(loc, kind):
    api = "Drive v3"
    path = "/files/" + _encode(loc["fileId"])
    metadata = path + "?supportsAllDrives=true&fields=id,name,mimeType,trashed,version,modifiedTime,webViewLink,driveId"
    steps = [dict(api=api, method="GET", path=metadata,
                  action="Check identity, drive, MIME type, trash status and version.")]
    if "sheetId" in loc:
        steps.extend([
            dict(api="Sheets v4", action="spreadsheets.get", spreadsheetId=loc["fileId"], sheetId=loc["sheetId"]),
            dict(api="Sheets v4", action="values.get", spreadsheetId=loc["fileId"],
                 range="Use the quoted tab name and requested range."),
        ])
    elif kind == "folder":
        parent = loc["fileId"].replace("\\", "\\\\").replace("'", "\\'")
        params = {"q": f"'{parent}' in parents and trashed=false"}
        if "driveId" in loc:
            params.update(driveId=loc["driveId"], corpora="drive", supportsAllDrives=True,
                          includeItemsFromAllDrives=True)
        steps.append(dict(api=api, action="files.list", params=params, paginate="nextPageToken"))
    else:
        steps.append(dict(api=api, method="GET", path=path + "?supportsAllDrives=true&alt=media",
                          when="media or Office"))
        native = {"doc": "wordprocessingml.document", "sheet": "spreadsheetml.sheet",
                  "deck": "presentationml.presentation"}
        if kind in native:
            office = "application/vnd.openxmlformats-officedocument." + native[kind]
            for mime in (office, "application/pdf"):
                steps.append(dict(api=api, method="GET", path=path + "/export?mimeType=" + _encode(mime),
                                  when=f"native {kind} and target is {mime}"))
    return steps


def fetch_plan(entry):
    """Return ordered, JSON-ready provider instructions, never executed here.

    Use the entry's ANATOMY account with a read-only client. Paths are relative
    to the named API. Check metadata before continuing; `when` marks alternatives.
    """
    store, loc = entry.get("store"), entry.get("locator")
    if store not in LOCATORS or not _valid_locator(store, loc):
        raise ValueError("A supported store and a valid stable locator are required.")
    kind = entry.get("kind")
    if store == "drive":
        return _drive_plan(loc, kind)
    if store == "figma":
        api = "Figma v1"
        key = _encode(loc["fileKey"])
        path = "/files/" + key
        steps = [dict(api=api, method="GET", path=path + "?depth=1", action="Check version.")]
        if "nodeId" in loc:
            node = _encode(loc["nodeId"])
            steps.extend([
                dict(api=api, method="GET", path=path + "/nodes?ids=" + node, action="Check the node is non-null."),
                dict(api=api, method="GET", path=f"/images/{key}?ids={node}&format=png",
                     action="Consume the temporary URL immediately."),
            ])
        else:
            steps.append(dict(api=api, method="GET", path=path))
        return steps
    if store == "miro":
        api = "Miro v2"
        path = "/boards/" + _encode(loc["boardId"])
        steps = [dict(api=api, method="GET", path=path)]
        if "itemId" in loc:
            steps.append(dict(api=api, method="GET", path=path + "/items/" + _encode(loc["itemId"])))
        else:
            steps.append(dict(api=api, method="GET", path=path + "/items", paginate="cursor"))
        steps.append(dict(api="Miro", action="Open the board in Miro for the editable original."))
        return steps
    if store == "dropbox":
        api = "Dropbox API v2"
        body = {"path": loc["id"]}
        steps = [dict(api=api, method="POST", path="/files/get_metadata", body=body,
                      action="Check identity and type. Read rev for files.")]
        if kind == "folder":
            steps.extend([
                dict(api=api, method="POST", path="/files/list_folder", body=body),
                dict(api=api, method="POST", path="/files/list_folder/continue",
                     body={"cursor": "{cursor}"}, paginate="while has_more"),
            ])
        else:
            steps.append(dict(api=api, method="POST", path="/files/download", host="content",
                              headers={"Dropbox-API-Arg": json.dumps(body)}))
        return steps
    if store == "onedrive":
        api = "Microsoft Graph v1.0"
        path = "/drives/" + _encode(loc["driveId"]) + "/items/" + _encode(loc["itemId"])
        steps = [dict(api=api, method="GET", path=path, action="Check metadata and eTag.")]
        if kind == "folder":
            steps.append(dict(api=api, method="GET", path=path + "/children", paginate="@odata.nextLink"))
        else:
            steps.append(dict(api=api, method="GET", path=path + "/content",
                              action="Follow the temporary redirect without forwarding credentials."))
        return steps
    if store in ("pencil", "excalidraw"):
        steps = fetch_plan(dict(store=loc["backing"], locator=loc["source"], kind="file"))
        if store == "pencil":
            steps.extend([dict(api="Pencil", action="open_document", source=".pen original"),
                          dict(api="Pencil", action="batch_get")])
        else:
            steps.append(dict(api="Excalidraw", action="Import the .excalidraw JSON original."))
        if "elementId" in loc:
            steps.append(dict(api=steps[-1]["api"], action="Verify the selected element.", elementId=loc["elementId"]))
        return steps
    url = "https://doop.design/c/" + _encode(loc["canvasId"])
    if "frameId" in loc:
        url += "?frame=" + _encode(loc["frameId"])
    return [
        dict(api="Doop", url=url, action="Open in the authorized account and confirm the named frame if selected."),
        dict(api="Doop", action="Record manual verification and the observed revision or export hash."),
    ]
