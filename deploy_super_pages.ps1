#!/usr/bin/env pwsh
# Deploy super_pages.js with inactivity timeout to production

$sshHost = "172.16.9.215"
$sshUser = "novedades"
$sshPassword = "novedades2026"
$localFile = ".\frontend\super_pages.js"
$remoteDir = "/home/novedades/situaciones/frontend"
$remoteComposePath = "/home/novedades/situaciones/deploy/linux"

Write-Host "=== Deploy super_pages.js to Production ===" -ForegroundColor Cyan

# 1. Transfer file via SCP (using plink SSH)
Write-Host "`n1. Transferring super_pages.js..." -ForegroundColor Yellow
$scpResult = & plink.exe -batch -pw $sshPassword $sshUser@$sshHost scp -r ${localFile} ${remoteDir}/super_pages.js 2>&1
if ($LASTEXITCODE -eq 0) {
    Write-Host "File transferred successfully" -ForegroundColor Green
} else {
    Write-Host "File transfer via plink failed, trying scp directly..." -ForegroundColor Yellow
    # Alternative: Use scp with pipe
    $env:SSHPASS = $sshPassword
    & sshpass -e scp -o StrictHostKeyChecking=no ${localFile} ${sshUser}@${sshHost}:${remoteDir}/super_pages.js
}

# 2. Start Docker Compose and deploy
Write-Host "`n2. Starting Docker Compose services..." -ForegroundColor Yellow

# Crear archivo temporal index.html
$statusIndexFile = "$env:TEMP\status_index.html"
Set-Content -Path $statusIndexFile -Value '<!DOCTYPE html><html><head><meta charset="utf-8"><title>Status</title></head><body><h2>Sitio en línea</h2></body></html>'

$deployCmd = @"
cd $remoteComposePath
docker compose -f docker-compose.prod.yml up -d
sleep 5
docker compose -f docker-compose.prod.yml exec frontend mkdir -p /usr/share/nginx/html/status
docker compose -f docker-compose.prod.yml cp ../frontend/super_pages.js frontend:/usr/share/nginx/html/super_pages.js 2>/dev/null
docker compose -f docker-compose.prod.yml cp $statusIndexFile frontend:/usr/share/nginx/html/status/index.html 2>/dev/null
docker compose -f docker-compose.prod.yml exec frontend nginx -s reload 2>/dev/null
docker compose -f docker-compose.prod.yml ps
"@

$env:SSHPASS = $sshPassword
$output = & sshpass -e ssh -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null ${sshUser}@${sshHost} $deployCmd 2>&1
Write-Host $output

# Elimina archivo temporal
Remove-Item $statusIndexFile -ErrorAction SilentlyContinue

Write-Host "`nDeployment complete!" -ForegroundColor Green
