#!/usr/bin/env python3
"""Refresh an M3U playlist from an authorized direct feed."""

from __future__ import annotations

import os
import sys
import urllib.request
from pathlib import Path

SOURCE_URL = os.environ.get("M3U_SOURCE_URL", "").strip()
HEADER_NAME = os.environ.get("M3U_AUTH_HEADER_NAME", "").strip()
HEADER_VALUE = os.environ.get("M3U_AUTH_HEADER_VALUE", "")
OUTPUT = Path(os.environ.get("M3U_OUTPUT_FILE", "playlist.m3u"))
VLC_OPTION = "#EXTVLCOPT:http-user-agent=Mozilla/5.0"


def main() -> int:
    if not SOURCE_URL:
        print("ERROR: Missing GitHub secret M3U_SOURCE_URL.")
        return 2

    headers = {
        "User-Agent": "Mozilla/5.0 (compatible; M3U-Auto-Updater/1.0)",
        "Accept": "*/*",
    }

    # Optional authorization header. Store its name and value in GitHub Secrets,
    # never directly in this repository.
    if HEADER_NAME and HEADER_VALUE:
        headers[HEADER_NAME] = HEADER_VALUE
    elif HEADER_NAME or HEADER_VALUE:
        print("ERROR: Set both M3U_AUTH_HEADER_NAME and M3U_AUTH_HEADER_VALUE, or neither.")
        return 2

    request = urllib.request.Request(SOURCE_URL, headers=headers, method="GET")

    try:
        with urllib.request.urlopen(request, timeout=90) as response:
            raw = response.read()
    except Exception as exc:
        print(f"ERROR: Feed request failed: {type(exc).__name__}: {exc}")
        return 1

    text = raw.decode("utf-8-sig", errors="replace")
    lines = text.replace("\r\n", "\n").replace("\r", "\n").split("\n")
    first = next((line.strip() for line in lines if line.strip()), "")

    # Do not overwrite the last good playlist with an HTML page or error response.
    if not first.startswith("#EXTM3U"):
        print("ERROR: Response is not an M3U playlist (missing #EXTM3U header).")
        return 1

    output_lines: list[str] = []
    stream_count = 0

    for line in lines:
        stripped = line.strip()

        # Normalize away any existing copies of the requested VLC option.
        if stripped == VLC_OPTION:
            continue

        # In M3U, stream locations are non-empty lines that do not begin with '#'.
        if stripped and not stripped.startswith("#"):
            output_lines.append(VLC_OPTION)
            stream_count += 1

        output_lines.append(line)

    if stream_count == 0:
        print("ERROR: No stream URL lines found; keeping the previous playlist.")
        return 1

    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text("\n".join(output_lines).rstrip() + "\n", encoding="utf-8")

    print(f"SUCCESS: Wrote {OUTPUT} with {stream_count} stream entries.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
