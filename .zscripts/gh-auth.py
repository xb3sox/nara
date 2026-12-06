#!/usr/bin/env python3
"""GitHub device-flow auth helper for nara dev sessions (token preservation, #58-era).

Usage:  python3 .zscripts/gh-auth.py
  - If a valid token exists in /home/z/.github-token.json or .zscripts/.gh-token
    (gitignored backup), restores/refreshes both copies and prints TOKEN-OK.
  - Otherwise starts the GitHub device flow: prints the verification URL +
    user code, polls until authorized (code valid 15 min), then saves the
    token to BOTH locations and prints TOKEN-OK.

The token is used for git pushes (x-access-token:) and REST (Bearer).
Never commit .zscripts/.gh-token — it is in .gitignore.
"""
import json, os, sys, time, urllib.request, urllib.parse

CLIENT_ID = "178c6fc778ccc68e1d6a"  # nara device-flow app
HOME_TOKEN = "/home/z/.github-token.json"
BACKUP_TOKEN = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".gh-token")
SCOPES = "repo,workflow"


def post(url, data, headers=None):
    h = {"Accept": "application/json"}
    if headers:
        h.update(headers)
    req = urllib.request.Request(url, data=urllib.parse.urlencode(data).encode(), headers=h)
    with urllib.request.urlopen(req, timeout=15) as r:
        return json.loads(r.read().decode())


def valid(tok):
    try:
        req = urllib.request.Request("https://api.github.com/user",
                                     headers={"Authorization": f"Bearer {tok}"})
        with urllib.request.urlopen(req, timeout=15) as r:
            return r.status == 200
    except Exception:
        return False


def save(tok):
    payload = json.dumps({"token": tok})
    for path in (HOME_TOKEN, BACKUP_TOKEN):
        with open(path, "w") as f:
            f.write(payload)
    os.chmod(HOME_TOKEN, 0o600)
    os.chmod(BACKUP_TOKEN, 0o600)


def load(path):
    try:
        with open(path) as f:
            return json.load(f).get("token")
    except Exception:
        return None


def main():
    # 1) Try existing tokens (home first, then gitignored backup).
    for path in (HOME_TOKEN, BACKUP_TOKEN):
        tok = load(path)
        if tok and valid(tok):
            save(tok)  # mirror to both locations
            print("TOKEN-OK restored from", path)
            return 0

    # 2) Device flow.
    try:
        code = post("https://github.com/login/device/code",
                    {"client_id": CLIENT_ID, "scope": SCOPES})
    except Exception as e:
        print("TOKEN-FAIL device-code request:", e)
        return 1
    print(f"AUTHORIZE: {code['verification_uri']} -> code {code['user_code']} (valid {code['expires_in']//60} min)")
    sys.stdout.flush()
    deadline = time.time() + code["expires_in"]
    interval = code.get("interval", 5)
    while time.time() < deadline:
        time.sleep(interval)
        try:
            r = post("https://github.com/login/oauth/access_token", {
                "client_id": CLIENT_ID,
                "device_code": code["device_code"],
                "grant_type": "urn:ietf:params:oauth:grant-type:device_code"})
        except Exception as e:
            print("poll error:", e)
            continue
        if r.get("access_token"):
            save(r["access_token"])
            print("TOKEN-OK authorized")
            return 0
        err = r.get("error", "")
        if err == "slow_down":
            interval += 5
        elif err != "authorization_pending":
            print("TOKEN-FAIL:", err)
            return 1
    print("TOKEN-FAIL: device code expired")
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
