$ErrorActionPreference = "Stop"

$mutex = [System.Threading.Mutex]::new($false, "Local\SanpiPokerPinggy")
if (-not $mutex.WaitOne(0)) {
  exit 0
}

$repoRoot = Split-Path -Parent $PSScriptRoot
$stateDir = Join-Path $env:LOCALAPPDATA "SanpiPoker"
$logDir = Join-Path $stateDir "logs"
$secretFile = Join-Path $stateDir "session-secret.txt"
$hostIssueSecretFile = Join-Path $stateDir "host-issue-secret.txt"
$serverDir = Join-Path $repoRoot "outputs"
$runtimeFile = Join-Path $repoRoot "tunnel.json"
$ntfyTopic = "sanpi-1967e892780a467d91b8d4ae"
$sshExe = Join-Path $env:SystemRoot "System32\OpenSSH\ssh.exe"
$nodeCandidates = @(
  "C:\Users\21802\.local\bin\node.exe",
  "C:\Program Files\nodejs\node.exe"
)

New-Item -ItemType Directory -Path $stateDir -Force | Out-Null
New-Item -ItemType Directory -Path $logDir -Force | Out-Null

function Write-Log([string]$name, [string]$message) {
  Add-Content -LiteralPath (Join-Path $logDir $name) -Value "$(Get-Date -Format o) $message"
}

function New-RandomSecret {
  $bytes = New-Object byte[] 48
  $generator = [System.Security.Cryptography.RandomNumberGenerator]::Create()
  try {
    $generator.GetBytes($bytes)
  } finally {
    $generator.Dispose()
  }
  return (-join ($bytes | ForEach-Object { $_.ToString("x2") }))
}

if (-not (Test-Path $secretFile)) {
  Set-Content -LiteralPath $secretFile -Value (New-RandomSecret) -NoNewline
}
if (-not (Test-Path $hostIssueSecretFile)) {
  Set-Content -LiteralPath $hostIssueSecretFile -Value (New-RandomSecret) -NoNewline
}

$env:SESSION_SECRET = (Get-Content -Raw $secretFile).Trim()
$env:HOST_ISSUE_SECRET = (Get-Content -Raw $hostIssueSecretFile).Trim()
$env:GIT_TERMINAL_PROMPT = "0"

function Resolve-NodeExe {
  $command = Get-Command node.exe -ErrorAction SilentlyContinue
  if ($command -and $command.Source) {
    return $command.Source
  }
  foreach ($candidate in $nodeCandidates) {
    if (Test-Path -LiteralPath $candidate) {
      return $candidate
    }
  }
  throw "找不到 node.exe，无法启动三皮牌局服务。"
}

$nodeExe = Resolve-NodeExe

function Test-LocalServer {
  try {
    $response = Invoke-WebRequest -UseBasicParsing `
      -Uri "http://127.0.0.1:3000/api/health" -TimeoutSec 3
    return $response.StatusCode -eq 200
  } catch {
    return $false
  }
}

function Start-LocalServer {
  if (Test-LocalServer) {
    return
  }
  $stamp = Get-Date -Format "yyyyMMdd-HHmmss"
  $stdout = Join-Path $logDir "server-$stamp.out.log"
  $stderr = Join-Path $logDir "server-$stamp.err.log"
  $server = Start-Process -FilePath $nodeExe `
    -ArgumentList "server.js" `
    -WorkingDirectory $serverDir `
    -WindowStyle Hidden `
    -PassThru `
    -RedirectStandardOutput $stdout `
    -RedirectStandardError $stderr
  for ($attempt = 0; $attempt -lt 40; $attempt += 1) {
    Start-Sleep -Milliseconds 250
    if (Test-LocalServer) {
      return $server
    }
  }
  throw "本地牌桌服务未能在 10 秒内启动。"
}

function Test-PublicTunnel([string]$url) {
  if (-not $url) {
    return $false
  }
  try {
    $response = Invoke-RestMethod -UseBasicParsing `
      -Uri "$url/api/health?t=$([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds())" `
      -Headers @{ "X-Pinggy-No-Screen" = "true" } `
      -TimeoutSec 20
    return $response.ok -eq $true
  } catch {
    return $false
  }
}

function Invoke-GitQuiet([string[]]$arguments) {
  $previous = $ErrorActionPreference
  $ErrorActionPreference = "Continue"
  try {
    & git @arguments 2>$null | Out-Null
    return $LASTEXITCODE
  } finally {
    $ErrorActionPreference = $previous
  }
}

function Publish-TunnelUrl([string]$url) {
  if ($script:lastNtfyUrl -ne $url) {
    try {
      Invoke-WebRequest -UseBasicParsing `
        -Method Post `
        -Uri "https://ntfy.sh/$ntfyTopic" `
        -Body $url `
        -TimeoutSec 15 | Out-Null
      $script:lastNtfyUrl = $url
    } catch {
      Write-Log "watchdog.err.log" "ntfy 发布失败：$($_.Exception.Message)"
    }
  }

  if ($script:publishedUrl -eq $url) {
    return
  }

  Push-Location $repoRoot
  try {
    Invoke-GitQuiet @("pull", "--rebase", "--autostash", "origin", "main") | Out-Null
    $payload = [ordered]@{
      url = $url
      updatedAt = (Get-Date).ToUniversalTime().ToString("o")
    } | ConvertTo-Json
    [System.IO.File]::WriteAllText(
      $runtimeFile,
      $payload,
      (New-Object System.Text.UTF8Encoding($false))
    )
    Invoke-GitQuiet @("add", "--", "tunnel.json") | Out-Null
    $diffCode = Invoke-GitQuiet @("diff", "--cached", "--quiet")
    if ($diffCode -ne 0) {
      $commitCode = Invoke-GitQuiet @("commit", "-m", "Update Sanpi Poker tunnel endpoint")
      if ($commitCode -ne 0) {
        throw "无法提交隧道地址。"
      }
    }
    $pushCode = Invoke-GitQuiet @("push", "origin", "main")
    if ($pushCode -ne 0) {
      Invoke-GitQuiet @("pull", "--rebase", "--autostash", "origin", "main") | Out-Null
      $pushCode = Invoke-GitQuiet @("push", "origin", "main")
      if ($pushCode -ne 0) {
        throw "无法推送隧道地址。"
      }
    }
    $script:publishedUrl = $url
  } finally {
    Pop-Location
  }
}

function Start-PinggyTunnel {
  if (-not (Test-Path -LiteralPath $sshExe)) {
    throw "找不到 ssh.exe。"
  }
  $stamp = Get-Date -Format "yyyyMMdd-HHmmss"
  $stdout = Join-Path $logDir "pinggy-$stamp.out.log"
  $stderr = Join-Path $logDir "pinggy-$stamp.err.log"
  $process = Start-Process -FilePath $sshExe `
    -ArgumentList @(
      "-T",
      "-o", "StrictHostKeyChecking=no",
      "-o", "UserKnownHostsFile=NUL",
      "-o", "ServerAliveInterval=30",
      "-o", "ExitOnForwardFailure=yes",
      "-p", "443",
      "-R0:localhost:3000",
      "a.pinggy.io"
    ) `
    -WindowStyle Hidden `
    -PassThru `
    -RedirectStandardOutput $stdout `
    -RedirectStandardError $stderr

  for ($attempt = 0; $attempt -lt 160; $attempt += 1) {
    Start-Sleep -Milliseconds 250
    foreach ($path in @($stdout, $stderr)) {
      if (-not (Test-Path -LiteralPath $path)) {
        continue
      }
      $text = Get-Content -LiteralPath $path -Raw -ErrorAction SilentlyContinue
      if (-not $text) {
        continue
      }
      $match = [regex]::Match($text, "https://[a-z0-9-]+\.free\.pinggy\.net")
      if ($match.Success) {
        return @{
          Process = $process
          Url = $match.Value
        }
      }
    }
    if ($process.HasExited) {
      throw "Pinggy 在生成公网地址前退出。"
    }
  }
  if (-not $process.HasExited) {
    Stop-Process -Id $process.Id -Force
  }
  throw "Pinggy 未能在 40 秒内生成公网地址。"
}

try {
  while ($true) {
    try {
      Start-LocalServer | Out-Null
      $tunnel = Start-PinggyTunnel
      $tunnelUrl = $tunnel.Url
      $tunnelProcess = $tunnel.Process
      $failures = 0
      Write-Log "watchdog.log" "Pinggy 隧道已创建：$tunnelUrl"

      while (-not $tunnelProcess.HasExited) {
        if (-not (Test-LocalServer)) {
          Start-LocalServer | Out-Null
        }
        try {
          Publish-TunnelUrl $tunnelUrl
        } catch {
          Write-Log "publish.err.log" $_.Exception.Message
        }
        if (Test-PublicTunnel $tunnelUrl) {
          $failures = 0
        } else {
          $failures += 1
          Write-Log "watchdog.err.log" "公网健康检查失败（$failures/3）。"
          if ($failures -ge 3) {
            Write-Log "watchdog.log" "连续三次失败，重建 Pinggy 隧道。"
            if (-not $tunnelProcess.HasExited) {
              Stop-Process -Id $tunnelProcess.Id -Force
            }
            break
          }
        }
        Start-Sleep -Seconds 15
      }
    } catch {
      Write-Log "watchdog.err.log" $_.Exception.Message
      Start-Sleep -Seconds 5
    }
  }
} finally {
  $mutex.ReleaseMutex()
  $mutex.Dispose()
}

