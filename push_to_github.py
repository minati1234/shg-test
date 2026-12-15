#!/usr/bin/env python3
"""
Create a GitHub repository (or reuse an existing one) and push the local
SHG Sakhi project + README.md using only the Python standard library.
"""

from __future__ import annotations

import argparse
import getpass
import json
import os
import subprocess
import sys
import urllib.error
import urllib.request
from pathlib import Path


GITHUB_API = "https://api.github.com"


def api_request(method: str, endpoint: str, token: str, payload: dict | None = None) -> tuple[int, dict]:
    """Send a JSON request to the GitHub REST API."""
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    req = urllib.request.Request(
        f"{GITHUB_API}{endpoint}",
        data=data,
        method=method,
        headers={
            "Accept": "application/vnd.github+json",
            "Authorization": f"Bearer {token}",
            "X-GitHub-Api-Version": "2022-11-28",
            "User-Agent": "shg-sakhi-github-uploader",
            "Content-Type": "application/json",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            body = resp.read().decode("utf-8") or "{}"
            return resp.status, json.loads(body)
    except urllib.error.HTTPError as err:
        body = err.read().decode("utf-8", errors="replace") or "{}"
        try:
            parsed = json.loads(body)
        except json.JSONDecodeError:
            parsed = {"message": body}
        return err.code, parsed


def run_git(args: list[str], cwd: Path, check: bool = True, redact: str = "") -> subprocess.CompletedProcess:
    """Execute a git command in the project directory."""
    proc = subprocess.run(
        ["git", *args],
        cwd=str(cwd),
        text=True,
        capture_output=True,
    )
    if check and proc.returncode != 0:
        stderr = proc.stderr.replace(redact, "***") if redact else proc.stderr
        stdout = proc.stdout.replace(redact, "***") if redact else proc.stdout
        raise RuntimeError(f"git {' '.join(args)} failed:\n{stdout}\n{stderr}".strip())
    return proc


def ensure_git_ready(project_dir: Path, branch: str) -> None:
    """Ensure local git repository exists and has at least one commit."""
    if not (project_dir / ".git").exists():
        run_git(["init", "-b", branch], cwd=project_dir)

    status = run_git(["status", "--porcelain"], cwd=project_dir).stdout.strip()
    if status:
        run_git(["add", "."], cwd=project_dir)
        run_git(["commit", "-m", "Update SHG Sakhi code and README"], cwd=project_dir)


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Create a GitHub repository and push SHG Sakhi code + README.md."
    )
    parser.add_argument(
        "--dir",
        default=str(Path(__file__).resolve().parent),
        help="Path to the project directory (default: directory containing this script).",
    )
    parser.add_argument("--repo", default="", help="GitHub repository name (default: shg-sakhi).")
    parser.add_argument("--branch", default="main", help="Git branch to push (default: main).")
    parser.add_argument("--private", action="store_true", help="Create repository as private.")
    parser.add_argument(
        "--token",
        default=os.environ.get("GITHUB_TOKEN", ""),
        help="GitHub Personal Access Token (or set GITHUB_TOKEN env var).",
    )
    args = parser.parse_args()

    project_dir = Path(args.dir).resolve()
    if not (project_dir / "README.md").exists():
        print(f"Error: README.md not found in {project_dir}", file=sys.stderr)
        return 1

    repo_name = args.repo.strip() or input("GitHub repository name [shg-sakhi]: ").strip() or "shg-sakhi"
    token = args.token.strip()
    if not token:
        print("Enter a GitHub Personal Access Token with 'repo' scope (classic) or Contents+Admin (fine-grained).")
        token = getpass.getpass("GitHub Token (hidden): ").strip()
    if not token:
        print("Error: GitHub token is required.", file=sys.stderr)
        return 1

    # 1. Verify token & get authenticated username
    status, user_data = api_request("GET", "/user", token)
    if status != 200 or "login" not in user_data:
        print(f"GitHub authentication failed (HTTP {status}): {user_data.get('message')}", file=sys.stderr)
        return 1
    username = user_data["login"]
    print(f"Authenticated as GitHub user: {username}")

    # 2. Create repository (or reuse if it already exists)
    create_status, repo_data = api_request(
        "POST",
        "/user/repos",
        token,
        {
            "name": repo_name,
            "description": "Offline-first, mobile-first Self-Help Group (SHG) management app",
            "private": bool(args.private),
            "auto_init": False,
        },
    )

    if create_status == 201:
        print(f"Created repository: {repo_data['html_url']}")
    elif create_status == 422:
        print(f"Repository '{username}/{repo_name}' already exists; pushing to it.")
    else:
        print(
            f"Failed to create repository (HTTP {create_status}): {repo_data.get('message')}",
            file=sys.stderr,
        )
        return 1

    clean_remote_url = f"https://github.com/{username}/{repo_name}.git"
    auth_push_url = f"https://{username}:{token}@github.com/{username}/{repo_name}.git"

    # 3. Ensure local git commit is up to date
    ensure_git_ready(project_dir, args.branch)

    # 4. Configure clean origin remote and push using one-time authenticated URL
    existing_origin = run_git(["remote", "get-url", "origin"], cwd=project_dir, check=False)
    if existing_origin.returncode == 0:
        run_git(["remote", "set-url", "origin", clean_remote_url], cwd=project_dir)
    else:
        run_git(["remote", "add", "origin", clean_remote_url], cwd=project_dir)

    print(f"Pushing branch '{args.branch}' to {clean_remote_url} ...")
    run_git(["push", "-u", auth_push_url, f"{args.branch}:{args.branch}"], cwd=project_dir, redact=token)

    # Set upstream tracking to the clean remote URL (without embedding token in .git/config)
    run_git(["fetch", "origin", args.branch], cwd=project_dir, check=False)
    run_git(["branch", "--set-upstream-to", f"origin/{args.branch}", args.branch], cwd=project_dir, check=False)

    print(f"\nSuccess! Project and README.md pushed to:\n  https://github.com/{username}/{repo_name}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
