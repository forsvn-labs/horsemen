"""Read the YAML subset that DESIGN.md front matter uses. Standard library only.

Supported: nested maps by space indentation, lists of scalars or maps, plain,
single-quoted and double-quoted scalars, numbers, booleans, null, comments, and
`|` or `>` block scalars. Anything else raises YamlError with its line number,
so a file that this reader cannot read is never half-read.
"""
import json
import re


class YamlError(ValueError):
    pass


def _strip_comment(text):
    out, quote = [], None
    for i, ch in enumerate(text):
        if quote:
            out.append(ch)
            if ch == quote and not (quote == '"' and i and text[i - 1] == "\\"):
                quote = None
        elif ch in "'\"" and (not out or "".join(out).rstrip().endswith((":", "-")) or not "".join(out).strip()):
            quote = ch
            out.append(ch)
        elif ch == "#" and (i == 0 or text[i - 1] in " \t"):
            break
        else:
            out.append(ch)
    return "".join(out).rstrip()


def scalar(text, line):
    text = text.strip()
    if text == "" or text in ("~", "null", "Null", "NULL"):
        return None
    if text[0] == '"':
        if not text.endswith('"') or len(text) < 2:
            raise YamlError(f"line {line}: unclosed double quote")
        try:
            return json.loads(text)
        except ValueError as error:
            raise YamlError(f"line {line}: bad double-quoted string ({error})") from None
    if text[0] == "'":
        if not text.endswith("'") or len(text) < 2:
            raise YamlError(f"line {line}: unclosed single quote")
        return text[1:-1].replace("''", "'")
    if text in ("true", "True", "TRUE"):
        return True
    if text in ("false", "False", "FALSE"):
        return False
    if text == "[]":
        return []
    if text == "{}":
        return {}
    if text[0] in "[&*!%@`" or (text[0] == "{" and not re.fullmatch(r"\{[A-Za-z0-9_.-]+\}", text)):
        raise YamlError(f"line {line}: flow collections, anchors and tags are not supported")
    if re.fullmatch(r"[-+]?\d+", text):
        return int(text)
    if re.fullmatch(r"[-+]?(\d+\.\d*|\.\d+|\d+)([eE][-+]?\d+)?", text):
        return float(text)
    return text


def parse(source):
    lines = []
    for number, raw in enumerate(source.splitlines(), 1):
        indent_part = raw[:len(raw) - len(raw.lstrip(" \t"))]
        if "\t" in indent_part:
            raise YamlError(f"line {number}: tabs are not allowed in indentation")
        lines.append((number, raw))
    pos = 0

    def content(i):
        number, raw = lines[i]
        return number, len(raw) - len(raw.lstrip(" ")), _strip_comment(raw.strip())

    def skip_blank():
        nonlocal pos
        while pos < len(lines) and not content(pos)[2]:
            pos += 1

    def block_scalar(style, parent_indent):
        nonlocal pos
        body, indent = [], None
        while pos < len(lines):
            number, raw = lines[pos]
            if raw.strip() == "":
                body.append("")
                pos += 1
                continue
            width = len(raw) - len(raw.lstrip(" "))
            if width <= parent_indent:
                break
            indent = width if indent is None else indent
            body.append(raw[indent:])
            pos += 1
        while body and body[-1] == "":
            body.pop()
        if style.startswith("|"):
            return "\n".join(body) + "\n"
        return " ".join(part for part in body if part) + "\n"

    def value_after(rest, number, indent):
        nonlocal pos
        if rest in ("|", ">", "|-", ">-"):
            text = block_scalar(rest, indent)
            return text[:-1] if rest.endswith("-") else text
        if rest:
            return scalar(rest, number)
        skip_blank()
        if pos < len(lines) and content(pos)[1] > indent:
            return node(content(pos)[1])
        if pos < len(lines) and content(pos)[1] == indent and content(pos)[2].startswith("- "):
            return node(indent)
        return None

    def node(indent):
        nonlocal pos
        skip_blank()
        number, width, text = content(pos)
        if text.startswith("- ") or text == "-":
            items = []
            while pos < len(lines):
                skip_blank()
                if pos >= len(lines):
                    break
                number, width, text = content(pos)
                if width != indent or not (text.startswith("- ") or text == "-"):
                    if width > indent:
                        raise YamlError(f"line {number}: unexpected indentation")
                    break
                rest = text[1:].strip()
                pos += 1
                if re.match(r"^[^'\"\s][^:]*:(\s|$)", rest):
                    # A map that starts on the dash line.
                    inner = width + 2
                    lines[pos - 1] = (number, " " * inner + rest)
                    pos -= 1
                    items.append(node(inner))
                else:
                    items.append(value_after(rest, number, width))
            return items
        result = {}
        while pos < len(lines):
            skip_blank()
            if pos >= len(lines):
                break
            number, width, text = content(pos)
            if width < indent:
                break
            if width > indent:
                raise YamlError(f"line {number}: unexpected indentation")
            if text.startswith("- "):
                break
            match = re.match(r"^(\"[^\"]*\"|'[^']*'|[^:]+?)\s*:(\s+(.*))?$", text)
            if not match:
                raise YamlError(f"line {number}: expected `key: value`")
            key = scalar(match.group(1), number)
            if key in result:
                raise YamlError(f"line {number}: duplicate key `{key}`")
            pos += 1
            result[str(key)] = value_after((match.group(3) or "").strip(), number, width)
        return result

    skip_blank()
    if pos >= len(lines):
        return {}
    root = node(content(pos)[1])
    skip_blank()
    if pos < len(lines):
        raise YamlError(f"line {content(pos)[0]}: unexpected indentation")
    return root
