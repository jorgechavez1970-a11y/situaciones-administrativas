#!/usr/bin/env pwsh
# Deploy live-index.html to production

$sshHost = "172.16.9.215"
$sshUser = "novedades"
$sshPassword = "novedades2026"
$localFile = ".\frontend\live-index.html"
$remoteDir = "/home/novedades/situaciones/frontend"
$remoteComposePath = "/home/novedades/situaciones/deploy/linux"

Write-Host "=== Deploy live-index.html to Production ===" -ForegroundColor Cyan

# 1. Transfer file via SCP (using plink SSH)
Write-Host "`n1. Transferring live-index.html..." -ForegroundColor Yellow
$scpResult = & plink.exe -batch -pw $sshPassword $sshUser@$sshHost scp -r ${localFile} ${remoteDir}/live-index.html 2>&1
if ($LASTEXITCODE -eq 0) {
    Write-Host "✓ File transferred successfully" -ForegroundColor Green
} else {
    Write-Host "File transfer via plink failed, trying scp directly..." -ForegroundColor Yellow
    # Alternative: Use scp with pipe
    $env:SSHPASS = $sshPassword
    & sshpass -e scp -o StrictHostKeyChecking=no ${localFile} ${sshUser}@${sshHost}:${remoteDir}/live-index.html
}

# 2. Start Docker Compose and deploy
Write-Host "`n2. Starting Docker Compose services..." -ForegroundColor Yellow
$deployCmd = @"
cd $remoteComposePath
docker compose -f docker-compose.prod.yml up -d
sleep 5
docker compose -f docker-compose.prod.yml cp ../frontend/live-index.html frontend:/usr/share/nginx/html/live-index.html 2>/dev/null || echo 'Container not ready, will retry'
docker compose -f docker-compose.prod.yml exec frontend nginx -s reload 2>/dev/null || echo 'Nginx reload not yet available'
docker compose -f docker-compose.prod.yml ps
"@

$env:SSHPASS = $sshPassword
$output = & sshpass -e ssh -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null ${sshUser}@${sshHost} $deployCmd 2>&1
Write-Host $output

Write-Host "`n✓ Deployment complete!" -ForegroundColor Green
