[CmdletBinding()]
param(
    [string]$ModelPath = $env:LOCAL_MODEL_PATH,
    [switch]$Check,
    [switch]$SmokeTest
)

$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$backendDirectory = Join-Path $root 'backend'
$pythonDirectory = Join-Path $root 'python'
$services = @()

function Start-ChatbotService($Name, $Executable, $Arguments, $Directory, $HealthUrl, $TimeoutSeconds) {
    $stdout = Join-Path $logDirectory "$Name.log"
    $stderr = Join-Path $logDirectory "$Name.error.log"
    $process = Start-Process -FilePath $Executable -ArgumentList $Arguments -WorkingDirectory $Directory `
        -WindowStyle Hidden -RedirectStandardOutput $stdout -RedirectStandardError $stderr -PassThru
    $script:services += [pscustomobject]@{ Name = $Name; Process = $process; ErrorLog = $stderr }
    $deadline = [DateTime]::UtcNow.AddSeconds($TimeoutSeconds)
    do {
        if ($process.HasExited) { throw "$Name exited during startup. See $stderr." }
        try {
            $health = Invoke-RestMethod -Uri $HealthUrl -TimeoutSec 2
            if ($Name -ne 'llm' -or $health.ready -eq $true) { return $health }
        } catch {
            # A starting worker may not be listening yet.
        }
        Start-Sleep -Milliseconds 400
    } while ([DateTime]::UtcNow -lt $deadline)
    throw "$Name did not become ready at $HealthUrl. See $stderr."
}

Push-Location $root
try {
    $node = (Get-Command node.exe).Source
    $npm = (Get-Command npm.cmd).Source
    $python = @('python/.venv/Scripts/python.exe', '.venv/Scripts/python.exe') |
        ForEach-Object { Join-Path $root $_ } |
        Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } |
        Select-Object -First 1
    if (-not $python) { $python = (Get-Command python.exe).Source }

    foreach ($directory in @('backend', 'frontend')) {
        if (-not (Test-Path -LiteralPath (Join-Path $root "$directory/node_modules"))) {
            if ($Check) { throw "Install $directory packages with npm.cmd ci --prefix $directory." }
            & $npm ci --prefix $directory
            if ($LASTEXITCODE -ne 0) { throw "Could not install $directory packages." }
        }
    }
    $settingsJson = & $node -e @'
const config = require('./backend/node_modules/dotenv').config({path:'backend/.env', quiet:true}).parsed || {};
const settings = {...config,...process.env};
const [access, refresh, encryption] = ['JWT_SECRET','JWT_REFRESH_SECRET','ENCRYPTION_KEY'].map(key => settings[key] || '');
console.log(JSON.stringify({
  databaseConfigured: Boolean(settings.MONGODB_URI),
  secretsConfigured: [access, refresh, encryption].every(value => value.trim().length >= 32) && access !== refresh,
  port: settings.PORT || '8000',
  modelPath: settings.LOCAL_MODEL_PATH || ''
}));
'@
    if ($LASTEXITCODE -ne 0) { throw 'Could not read backend configuration.' }
    $settings = $settingsJson | ConvertFrom-Json
    if (-not $settings.databaseConfigured -or -not $settings.secretsConfigured) {
        throw 'Configure MONGODB_URI and the three secrets in backend/.env. See backend/.env.example.'
    }
    $port = 0
    if (-not [int]::TryParse($settings.port, [ref]$port) -or $port -lt 1 -or $port -gt 65535) {
        throw 'Set PORT to a number between 1 and 65535.'
    }
    if ($port -in @(8001, 8002)) { throw 'Choose a backend port other than 8001 or 8002.' }
    & $python -c 'import uvicorn, fastapi, nltk, sklearn, symspellpy, multipart'
    if ($LASTEXITCODE -ne 0) { throw 'Install python/requirements.txt for the selected Python interpreter.' }

    if (-not $ModelPath) { $ModelPath = $settings.modelPath }
    if ($ModelPath) {
        $env:LOCAL_MODEL_PATH = (Resolve-Path -LiteralPath $ModelPath).Path
        if (-not (Test-Path -LiteralPath (Join-Path $env:LOCAL_MODEL_PATH 'config.json') -PathType Leaf)) {
            throw 'The local checkpoint must contain config.json.'
        }
        & $python -c 'import torch, transformers, safetensors'
        if ($LASTEXITCODE -ne 0) { throw 'Install python/requirements-local.txt for the selected Python interpreter.' }
    } else {
        Write-Warning 'No LOCAL_MODEL_PATH configured. NLP, database answers, and retrieval are available. Generated answers require the local model.'
    }

    if ($Check) {
        Write-Host "Configuration and dependencies checked. Website port $port."
        return
    }

    $env:VITE_API_BASE_URL = '/'
    & $npm run build --prefix frontend
    if ($LASTEXITCODE -ne 0) { throw 'Frontend build failed.' }

    $logDirectory = Join-Path ([IO.Path]::GetTempPath()) "universal-chatbot-$PID"
    New-Item -ItemType Directory -Path $logDirectory -Force | Out-Null
    Write-Host "Service logs are in $logDirectory"
    $env:HOST = '127.0.0.1'
    $env:PORT = [string]$port
    $env:HF_HUB_OFFLINE = '1'
    $env:TRANSFORMERS_OFFLINE = '1'
    $env:LOCAL_LLM_WARMUP = '1'
    Start-ChatbotService nlp $python '-m uvicorn main:app --host 127.0.0.1 --port 8001' $pythonDirectory 'http://127.0.0.1:8001/health' 45 | Out-Null
    if ($ModelPath) {
        Start-ChatbotService llm $python '-m uvicorn local_llm:app --host 127.0.0.1 --port 8002' $pythonDirectory 'http://127.0.0.1:8002/health' 180 | Out-Null
    }
    $origin = "http://127.0.0.1:$port"
    $health = Start-ChatbotService backend $node 'server.js' $backendDirectory "$origin/api/health" 30
    if (-not $health.database_ready) {
        Write-Warning 'MongoDB is still connecting. Check /api/health and the backend log if sign-in fails.'
    }
    Write-Host "Chatbot website and API: $origin"
    if ($SmokeTest) {
        $page = Invoke-WebRequest -Uri "$origin/" -UseBasicParsing -TimeoutSec 5
        if ($page.Content -notmatch 'src="(/assets/[^"]+\.js)"') {
            throw 'The website is missing its built JavaScript entry.'
        }
        Invoke-WebRequest -Uri "$origin$($Matches[1])" -UseBasicParsing -TimeoutSec 5 | Out-Null
        Write-Host 'Smoke test passed for the website, JavaScript, API, and configured Python services.'
        return
    }
    Write-Host 'Keep this window open. Press Ctrl+C to stop the services.'
    while ($true) {
        foreach ($service in $services) {
            if ($service.Process.HasExited) { throw "$($service.Name) stopped. See $($service.ErrorLog)." }
        }
        Start-Sleep -Seconds 1
    }
} finally {
    foreach ($service in $services) {
        if (-not $service.Process.HasExited) {
            Stop-Process -InputObject $service.Process -ErrorAction SilentlyContinue
        }
    }
    Pop-Location
}
