$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$out = Join-Path (Get-Location) 'docs/modelo_er.png'
$bmp = New-Object System.Drawing.Bitmap 1800,1200
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.Clear([System.Drawing.Color]::White)

$fontTitle = New-Object System.Drawing.Font('Segoe UI',16,[System.Drawing.FontStyle]::Bold)
$font = New-Object System.Drawing.Font('Segoe UI',10)
$pen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(60,60,60),2)
$brushBox = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(245,248,255))
$brushHeader = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(225,235,255))
$brushText = [System.Drawing.Brushes]::Black

function Draw-Entity {
    param(
        [int]$x,
        [int]$y,
        [int]$w,
        [int]$h,
        [string]$name,
        [string[]]$fields
    )

    $rect = New-Object System.Drawing.Rectangle $x,$y,$w,$h
    $g.FillRectangle($brushBox,$rect)
    $g.DrawRectangle($pen,$rect)
    $g.FillRectangle($brushHeader,$x,$y,$w,34)
    $g.DrawRectangle($pen,$x,$y,$w,34)
    $g.DrawString($name,$fontTitle,$brushText,$x+8,$y+4)

    $yy = $y + 42
    foreach($f in $fields){
        $g.DrawString($f,$font,$brushText,$x+10,$yy)
        $yy += 20
    }
}

function Connect {
    param(
        [int]$x1,
        [int]$y1,
        [int]$x2,
        [int]$y2,
        [string]$label
    )

    $g.DrawLine($pen,$x1,$y1,$x2,$y2)
    if($label){
        $g.DrawString($label,$font,[System.Drawing.Brushes]::DimGray,[int](($x1+$x2)/2)+4,[int](($y1+$y2)/2)-16)
    }
}

Draw-Entity 70 90 330 190 'roles' @(
    'id (PK)',
    'name (UK)'
)

Draw-Entity 500 70 390 230 'users' @(
    'id (PK)',
    'username (UK)',
    'password_hash',
    'role_id (FK -> roles.id)',
    'is_active',
    'created_at'
)

Draw-Entity 1030 70 430 230 'audit_logs' @(
    'id (PK)',
    'actor_user_id (FK -> users.id)',
    'action',
    'entity',
    'entity_id',
    'detail',
    'created_at'
)

Draw-Entity 70 420 380 190 'situaciones_catalogo' @(
    'id (PK)',
    'nombre (UK)'
)

Draw-Entity 520 390 480 270 'user_situation_permissions' @(
    'id (PK)',
    'user_id (FK -> users.id)',
    'situacion_id (FK -> situaciones_catalogo.id)',
    'can_view',
    'can_create',
    'can_update',
    'can_delete',
    'UNIQUE(user_id, situacion_id)'
)

Draw-Entity 1080 390 620 270 'situaciones_administrativas' @(
    'id (PK)',
    'Cédula',
    'Primer Apellido',
    'Segundo Apellido',
    'Nombres',
    'Fecha de Solicitud',
    'Fecha de Terminación',
    'Situación Administrativa Especial (FK -> situaciones_catalogo.nombre)',
    'Observaciones',
    'Soportes Faltantes',
    'Seguimiento'
)

Connect 400 180 500 180 '1:N'
Connect 890 180 1030 180 '1:N'
Connect 450 520 520 520 '1:N'
Connect 260 610 1080 520 '1:N'
Connect 260 520 520 520 '1:N'

$g.DrawString('Modelo Entidad-Relación - Situaciones Administrativas',$fontTitle,[System.Drawing.Brushes]::Black,560,20)

$bmp.Save($out,[System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose()
$bmp.Dispose()

Write-Output "PNG generado: $out"
Get-Item $out | Select-Object FullName,Length
