#!/usr/bin/env python3
"""Publish a widget and enqueue one notification when its display text changes."""
import argparse
import fcntl
import hashlib
import json
import os
from pathlib import Path
import tempfile
import urllib.error
import urllib.parse
import urllib.request
import uuid


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *_args, **_kwargs):
        return None


def save_state(path, value):
    with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=path.parent, delete=False) as file:
        temp = Path(file.name)
        try:
            json.dump(value, file, ensure_ascii=False)
            file.flush()
            os.fsync(file.fileno())
            temp.replace(path)
        finally:
            temp.unlink(missing_ok=True)


def send(endpoint, token, payload):
    request = urllib.request.Request(
        endpoint,
        data=json.dumps(payload, ensure_ascii=False).encode(),
        method="POST",
        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
    )
    with urllib.request.build_opener(NoRedirect()).open(request, timeout=15) as response:
        result = json.load(response)
    if result.get("notification") not in {"queued", "duplicate"}:
        raise ValueError("Unexpected publish response.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--endpoint", required=True, help="The /v1/publish URL from settings.")
    parser.add_argument("--state", required=True, type=Path, help="A private state file for this connection.")
    parser.add_argument("--title", default="Widget Bridge")
    parser.add_argument("--item", required=True, action="append", help="Repeat for up to four items.")
    args = parser.parse_args()

    endpoint = urllib.parse.urlsplit(args.endpoint)
    if (endpoint.scheme != "https" or not endpoint.hostname or endpoint.path != "/v1/publish"
            or endpoint.username or endpoint.password or endpoint.query or endpoint.fragment):
        parser.error("Use the HTTPS publish endpoint copied from settings.")
    token = os.environ.get("WIDGET_BRIDGE_WRITE_TOKEN")
    if not token:
        parser.error("Set WIDGET_BRIDGE_WRITE_TOKEN in the agent's secret environment.")
    if len(args.item) > 4 or any(not item.strip() for item in args.item):
        parser.error("Supply one to four nonempty items.")

    os.umask(0o077)
    path = args.state.expanduser()
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.with_name(path.name + ".lock").open("a", encoding="utf-8") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        state = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
        if state.get("endpoint", args.endpoint) != args.endpoint:
            parser.error("Use a separate state file for each endpoint and connection.")
        state["endpoint"] = args.endpoint
        widget = {"title": args.title.strip(), "items": [item.strip() for item in args.item]}
        fingerprint = hashlib.sha256(json.dumps(widget, ensure_ascii=False).encode()).hexdigest()
        pending = state.get("pending")
        if pending and pending["fingerprint"] != fingerprint:
            parser.error("Retry the previous input first. Its publication is still unconfirmed.")
        if not pending and state.get("last_sent") == fingerprint:
            print("Unchanged. No request sent.")
            return
        if not pending:
            payload = {
                "widget": widget,
                "notification": {
                    "id": str(uuid.uuid4()),
                    "title": (widget["title"] or "Widget Bridge")[:100],
                    "description": "\n".join(widget["items"])[:1000],
                },
            }
            pending = {"fingerprint": fingerprint, "payload": payload}
            state["pending"] = pending
            save_state(path, state)
        send(args.endpoint, token, pending["payload"])
        del state["pending"]
        state["last_sent"] = fingerprint
        save_state(path, state)
        print("Widget published and notification accepted.")


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError) as error:
        raise SystemExit(f"Publish failed: {error}") from None
