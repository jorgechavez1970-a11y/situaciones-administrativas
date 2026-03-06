$payload = @{ username = 'iamado@procuraduria.gov.co'; password = 'Admin1234' } | ConvertTo-Json
$login = Invoke-RestMethod -Method Post -Uri 'http://127.0.0.1:8000/api/auth/login' -ContentType 'application/json' -Body $payload
$token = $login.access_token
$headers = @{ Authorization = ('Bearer ' + $token) }
$me = Invoke-RestMethod -Method Get -Uri 'http://127.0.0.1:8000/api/permissions/me' -Headers $headers
$catalog = Invoke-RestMethod -Method Get -Uri 'http://127.0.0.1:8000/api/catalog/situaciones' -Headers $headers
Write-Output ('role=' + $login.role)
Write-Output ('me_count=' + @($me).Count)
Write-Output ('catalog_count=' + @($catalog).Count)
Write-Output ('catalog_names=' + ((@($catalog) | ForEach-Object { $_.nombre }) -join '|'))