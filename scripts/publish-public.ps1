# Run from the private checkout. -ValidateOnly rewrites and checks a local clone.
[CmdletBinding()]
param([switch]$ValidateOnly)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$source = 'https://github.com/nhyiramante1/calvin-ballers.git'
$destination = 'https://github.com/nhyiramante1/ballers-hq.git'
$replacements = Join-Path $env:USERPROFILE '.ballers-public\replacements.txt'
$parent = Join-Path $env:USERPROFILE 'Experiments\worktrees\calvin-ballers'

function Invoke-CheckedGit {
    param([Parameter(Mandatory)][string[]]$Arguments)
    $output = & git @Arguments
    if ($LASTEXITCODE -ne 0) { throw "Git failed during $($Arguments[0])." }
    return $output
}

if (!(Test-Path -LiteralPath $replacements -PathType Leaf)) {
    throw 'The private replacements.txt file is missing.'
}
if ((Invoke-CheckedGit @('remote', 'get-url', 'origin')) -ne $source) {
    throw 'Run this script from the private Ballers checkout.'
}

$verify = @'
from pathlib import Path
import re
import subprocess
import sys
from urllib.parse import urlsplit

repo, replacements = sys.argv[1:]
needles = []
for number, line in enumerate(Path(replacements).read_bytes().split(b"\n"), 1):
    if not line.rstrip(b"\r"):
        continue
    literal, separator, replacement = line.rstrip(b"\r").rpartition(b"==>")
    if not separator or not literal.startswith(b"literal:") or len(literal) <= 8:
        sys.exit(f"Replacement line {number} must use literal:old==>new.")
    needles.append(literal[8:])
if not needles:
    sys.exit("The replacement list is empty.")
if repo == "-":
    sys.exit(0)

rules = (
    ("provider token", rb"\b(?:sk-ant-[A-Za-z0-9_-]{16,}|sk_live_[A-Za-z0-9]{16,}|sk-[A-Za-z0-9_-]{20,}|(?:AKIA|ASIA)[A-Z0-9]{16}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{30,}|xox[baprs]-[A-Za-z0-9-]{10,}|npg_[A-Za-z0-9]{8,}|re_[A-Za-z0-9]{6,}_[A-Za-z0-9_-]{8,}|AIza[0-9A-Za-z_-]{35})\b"),
    ("PEM key material", rb"-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY(?: BLOCK)?-----[ \t]*(?:\\r|\\n|[\r\n])+[A-Za-z0-9+/]{32,}"),
    ("JWT", rb"\beyJ[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{12,}\b"),
)
rules = tuple((name, re.compile(pattern)) for name, pattern in rules)
possible_token = re.compile(rb"sk[ _-]|AKIA|ASIA|gh[pousr]_|github_pat_|xox[abprs]-|npg_|re_|AIza|-----BEGIN |eyJ")
database = re.compile(rb'\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis(?:s)?|mssql)://[^:/@\s"<>]+:[^/@\s"<>]+@[^/\s"<>]+')
variables = re.compile(rb'\b(APNS_PRIVATE_KEY_BASE64|FCM_SERVER_KEY|FCM_PRIVATE_KEY|FIREBASE_PRIVATE_KEY|QSTASH_(?:TOKEN|CURRENT_SIGNING_KEY|NEXT_SIGNING_KEY)|(?:GOOGLE|GITHUB|APPLE)_CLIENT_SECRET|BETTER_AUTH_SECRET|JWT_[A-Z0-9_]*SECRET|EXPO_TOKEN|EAS_ACCESS_TOKEN|RESEND_API_KEY|CRON_SECRET)["\x27]?\s*[:=]\s*["\x27]?([A-Za-z0-9_/.+@=-]{8,})')
variable_prefixes = (b"APNS_", b"FCM_", b"FIREBASE_", b"QSTASH_", b"CLIENT_SECRET", b"BETTER_AUTH_SECRET", b"JWT_", b"EXPO_TOKEN", b"EAS_ACCESS_TOKEN", b"RESEND_API_KEY", b"CRON_SECRET")

def local_or_example_url(raw, path):
    url = urlsplit(raw.decode("ascii", "ignore"))
    host = url.hostname or ""
    if host in {"localhost", "127.0.0.1", "db", "postgres", "test"}:
        return True
    return path == b".env.example" and (
        host.startswith("ep-xxx") or (url.password or "").lower()
        in {"password", "pass", "your_password", "your-password", "yourpassword", "replace_me", "replace-me"}
    )

def synthetic_assignment(name, value, path):
    return value in {b"process.env", b"undefined", b"readonly"} or (
        path == b"apps/web/src/server/qstash/client.test.ts"
        and name in {b"QSTASH_CURRENT_SIGNING_KEY", b"QSTASH_NEXT_SIGNING_KEY"}
        and len(value) <= 11
    )

git = ["git", "-C", repo]
objects = subprocess.check_output(git + ["rev-list", "--objects", "refs/heads/main"]).splitlines()
reader = subprocess.Popen(git + ["cat-file", "--batch"], stdin=subprocess.PIPE, stdout=subprocess.PIPE)
failures = 0
try:
    for record in objects:
        oid, _, path = record.partition(b" ")
        reader.stdin.write(oid + b"\n")
        reader.stdin.flush()
        header = reader.stdout.readline().split()
        if len(header) != 3:
            sys.exit("Could not read a rewritten object.")
        size = int(header[2])
        data = reader.stdout.read(size)
        if len(data) != size or reader.stdout.read(1) != b"\n":
            sys.exit("The rewritten object read was truncated.")
        findings = []
        if any(needle in data or needle in path for needle in needles):
            findings.append("private replacement literal")
        if header[1] in (b"blob", b"commit"):
            if possible_token.search(data):
                findings.extend(label for label, regex in rules if regex.search(data))
            if b"://" in data and any(not local_or_example_url(hit[0], path) for hit in database.finditer(data)):
                findings.append("database password")
            if any(prefix in data for prefix in variable_prefixes) and any(
                not synthetic_assignment(name, value, path) for name, value in variables.findall(data)
            ):
                findings.append("credential assignment")
        if findings:
            failures += 1
            if failures <= 20:
                print(oid.decode() + " " + ", ".join(findings), file=sys.stderr)
finally:
    reader.stdin.close()
    if reader.wait():
        sys.exit("Git failed while reading the rewritten objects.")
if failures:
    sys.exit(f"{failures} object(s) need review. No matched values were printed.")
print(f"Verified {len(objects)} rewritten objects.")
'@

$verify | & py -3 - '-' $replacements
if ($LASTEXITCODE -ne 0) { throw 'Replacement syntax verification failed.' }
$hash = (Get-FileHash -LiteralPath $replacements -Algorithm SHA256).Hash

New-Item -ItemType Directory -Path $parent -Force | Out-Null
$mirror = Join-Path $parent ('public-sync-' + [guid]::NewGuid().ToString('N'))
try {
    $null = Invoke-CheckedGit @('clone', '--quiet', '--bare', '--single-branch', '--no-tags', '--branch', 'main', $source, $mirror)
    $sourceTip = Invoke-CheckedGit @('-C', $mirror, 'rev-parse', 'refs/heads/main')
    $sourceCount = Invoke-CheckedGit @('-C', $mirror, 'rev-list', '--count', 'refs/heads/main')
    if ((@(Invoke-CheckedGit @('-C', $mirror, 'for-each-ref', '--format=%(refname)')) -join ',') -ne 'refs/heads/main') {
        throw 'Unexpected refs in the isolated private clone.'
    }
    Push-Location -LiteralPath $mirror
    try {
        & py -3 -m git_filter_repo --quiet --replace-text $replacements --replace-message $replacements --prune-empty never --prune-degenerate never
        if ($LASTEXITCODE -ne 0) { throw 'The isolated history rewrite failed.' }
    } finally {
        Pop-Location
    }

    $newTip = Invoke-CheckedGit @('-C', $mirror, 'rev-parse', 'refs/heads/main')
    $newCount = Invoke-CheckedGit @('-C', $mirror, 'rev-list', '--count', 'refs/heads/main')
    if ($sourceCount -ne $newCount) { throw 'The rewrite changed the commit count.' }
    if ((@(Invoke-CheckedGit @('-C', $mirror, 'for-each-ref', '--format=%(refname)')) -join ',') -ne 'refs/heads/main') {
        throw 'Unexpected refs after the rewrite.'
    }
    $verify | & py -3 - $mirror $replacements
    if ($LASTEXITCODE -ne 0) { throw 'The rewritten history failed verification.' }
    if ((Get-FileHash -LiteralPath $replacements -Algorithm SHA256).Hash -ne $hash) {
        throw 'The replacement file changed during the run.'
    }
    "Private main $sourceTip -> mirror main $newTip ($newCount commits)."
    if ($ValidateOnly) { return }

    $refs = @(Invoke-CheckedGit @('ls-remote', '--refs', $destination))
    $main = @($refs | Where-Object { $_ -match '^[0-9a-f]+[\t ]+refs/heads/main$' })
    if ($main.Count -eq 0 -and $refs.Count -gt 0) {
        throw 'The target has other refs but no main. Verify the target before initializing main.'
    }
    if ($main.Count -eq 1) {
        $oldTip = ($main[0] -split '\s+')[0]
        & git -C $mirror merge-base --is-ancestor $oldTip $newTip
        if ($LASTEXITCODE -ne 0) {
            throw 'The published tip is not an ancestor of the candidate. No push was attempted.'
        }
    }
    $null = Invoke-CheckedGit @('-C', $mirror, 'push', $destination, 'refs/heads/main:refs/heads/main')
    $confirmed = Invoke-CheckedGit @('ls-remote', '--refs', $destination, 'refs/heads/main')
    if (($confirmed -split '\s+')[0] -ne $newTip) { throw 'Could not confirm the pushed tip.' }
    "Verified mirror main at $newTip."
} finally {
    if (Test-Path -LiteralPath $mirror -PathType Container) {
        $actual = (Resolve-Path -LiteralPath $mirror).ProviderPath
        $expectedParent = (Resolve-Path -LiteralPath $parent).ProviderPath
        if ([IO.Path]::GetDirectoryName($actual) -eq $expectedParent -and
            [IO.Path]::GetFileName($actual) -match '^public-sync-[0-9a-f]{32}$') {
            Remove-Item -LiteralPath $actual -Recurse -Force
        } else {
            Write-Warning 'Temporary directory cleanup skipped because the path could not be verified.'
        }
    }
}
