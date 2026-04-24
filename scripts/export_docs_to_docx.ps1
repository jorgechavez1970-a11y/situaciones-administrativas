param(
  [string]$ProjectRoot = (Get-Location).Path
)

$docsDir = Join-Path $ProjectRoot "docs"

function Write-Utf8File {
  param(
    [string]$Path,
    [string]$Content
  )

  $utf8 = New-Object System.Text.UTF8Encoding($false)
  [System.IO.File]::WriteAllText($Path, $Content, $utf8)
}

function Escape-XmlText {
  param([string]$Text)
  if ($null -eq $Text) { return "" }
  $escaped = $Text.Replace('&', '&amp;').Replace('<', '&lt;').Replace('>', '&gt;')
  $escaped = $escaped.Replace('"', '&quot;').Replace("'", '&apos;')
  return $escaped
}

function New-ParagraphXml {
  param(
    [string]$Text,
    [string]$Style = "Normal"
  )

  $safeText = Escape-XmlText $Text
  return @"
<w:p>
  <w:pPr><w:pStyle w:val="$Style"/></w:pPr>
  <w:r><w:t xml:space="preserve">$safeText</w:t></w:r>
</w:p>
"@
}

function Convert-MarkdownToDocx {
  param(
    [string]$MarkdownPath,
    [string]$DocxPath
  )

  Add-Type -AssemblyName System.IO.Compression.FileSystem

  $tempDir = Join-Path ([System.IO.Path]::GetTempPath()) ("docx_" + [System.Guid]::NewGuid().ToString("N"))
  New-Item -ItemType Directory -Force -Path $tempDir | Out-Null
  New-Item -ItemType Directory -Force -Path (Join-Path $tempDir "_rels") | Out-Null
  New-Item -ItemType Directory -Force -Path (Join-Path $tempDir "docProps") | Out-Null
  New-Item -ItemType Directory -Force -Path (Join-Path $tempDir "word") | Out-Null
  New-Item -ItemType Directory -Force -Path (Join-Path $tempDir "word\_rels") | Out-Null

  $contentTypes = @"
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
  <Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
</Types>
"@
  Write-Utf8File -Path (Join-Path $tempDir "[Content_Types].xml") -Content $contentTypes

  $rels = @"
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
</Relationships>
"@
  Write-Utf8File -Path (Join-Path $tempDir "_rels\.rels") -Content $rels

  $docRels = @"
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>
"@
  Write-Utf8File -Path (Join-Path $tempDir "word\_rels\document.xml.rels") -Content $docRels

  $core = @"
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties"
 xmlns:dc="http://purl.org/dc/elements/1.1/"
 xmlns:dcterms="http://purl.org/dc/terms/"
 xmlns:dcmitype="http://purl.org/dc/dcmitype/"
 xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <dc:title>Documento técnico STATUS</dc:title>
  <dc:creator>Equipo de desarrollo</dc:creator>
  <cp:lastModifiedBy>Equipo de desarrollo</cp:lastModifiedBy>
  <dcterms:created xsi:type="dcterms:W3CDTF">2026-04-21T00:00:00Z</dcterms:created>
  <dcterms:modified xsi:type="dcterms:W3CDTF">2026-04-21T00:00:00Z</dcterms:modified>
</cp:coreProperties>
"@
  Write-Utf8File -Path (Join-Path $tempDir "docProps\core.xml") -Content $core

  $app = @"
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"
 xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">
  <Application>Microsoft Office Word</Application>
</Properties>
"@
  Write-Utf8File -Path (Join-Path $tempDir "docProps\app.xml") -Content $app

  $styles = @"
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
    <w:qFormat/>
    <w:rPr>
      <w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/>
      <w:sz w:val="22"/>
    </w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Title">
    <w:name w:val="Title"/>
    <w:basedOn w:val="Normal"/>
    <w:qFormat/>
    <w:pPr><w:spacing w:before="160" w:after="120"/></w:pPr>
    <w:rPr>
      <w:b/>
      <w:sz w:val="34"/>
    </w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading1">
    <w:name w:val="heading 1"/>
    <w:basedOn w:val="Normal"/>
    <w:qFormat/>
    <w:pPr><w:spacing w:before="220" w:after="100"/></w:pPr>
    <w:rPr>
      <w:b/>
      <w:sz w:val="28"/>
    </w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading2">
    <w:name w:val="heading 2"/>
    <w:basedOn w:val="Normal"/>
    <w:qFormat/>
    <w:pPr><w:spacing w:before="180" w:after="80"/></w:pPr>
    <w:rPr>
      <w:b/>
      <w:sz w:val="24"/>
    </w:rPr>
  </w:style>
</w:styles>
"@
  Write-Utf8File -Path (Join-Path $tempDir "word\styles.xml") -Content $styles

  $lines = [System.IO.File]::ReadAllLines($MarkdownPath, [System.Text.Encoding]::UTF8)
  $paragraphs = New-Object System.Collections.Generic.List[string]

  foreach ($line in $lines) {
    $trimmed = $line.TrimEnd()
    if ($trimmed -match '^# (.+)$') {
      $paragraphs.Add((New-ParagraphXml -Text $matches[1] -Style "Title"))
      continue
    }
    if ($trimmed -match '^## (.+)$') {
      $paragraphs.Add((New-ParagraphXml -Text $matches[1] -Style "Heading1"))
      continue
    }
    if ($trimmed -match '^### (.+)$') {
      $paragraphs.Add((New-ParagraphXml -Text $matches[1] -Style "Heading2"))
      continue
    }
    if ($trimmed -eq '---') {
      $paragraphs.Add((New-ParagraphXml -Text " "))
      continue
    }
    if ($trimmed -match '^\|') {
      $paragraphs.Add((New-ParagraphXml -Text $trimmed))
      continue
    }
    if ($trimmed -match '^- ') {
      $paragraphs.Add((New-ParagraphXml -Text ("• " + $trimmed.Substring(2))))
      continue
    }
    if ($trimmed -match '^\d+\. ') {
      $paragraphs.Add((New-ParagraphXml -Text $trimmed))
      continue
    }
    if ($trimmed -eq '') {
      $paragraphs.Add((New-ParagraphXml -Text " "))
      continue
    }
    $paragraphs.Add((New-ParagraphXml -Text $trimmed))
  }

  $documentXml = @"
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:wpc="http://schemas.microsoft.com/office/word/2010/wordprocessingCanvas"
 xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
 xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"
 xmlns:v="urn:schemas-microsoft-com:vml"
 xmlns:wp14="http://schemas.microsoft.com/office/word/2010/wordprocessingDrawing"
 xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"
 xmlns:w10="urn:schemas-microsoft-com:office:word"
 xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
 xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml"
 xmlns:wpg="http://schemas.microsoft.com/office/word/2010/wordprocessingGroup"
 xmlns:wpi="http://schemas.microsoft.com/office/word/2010/wordprocessingInk"
 xmlns:wne="http://schemas.microsoft.com/office/word/2006/wordml"
 xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape"
 mc:Ignorable="w14 wp14">
  <w:body>
    $($paragraphs -join "`r`n")
    <w:sectPr>
      <w:pgSz w:w="12240" w:h="15840"/>
      <w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>
"@
  Write-Utf8File -Path (Join-Path $tempDir "word\document.xml") -Content $documentXml

  if (Test-Path $DocxPath) {
    Remove-Item -LiteralPath $DocxPath -Force
  }

  [System.IO.Compression.ZipFile]::CreateFromDirectory($tempDir, $DocxPath)
  Remove-Item -LiteralPath $tempDir -Recurse -Force
}

$mainMd = Join-Path $docsDir "ENTREGA_TECNICA_STATUS.md"
$mainDocx = Join-Path $docsDir "ENTREGA_TECNICA_STATUS.docx"
$annexMd = Join-Path $docsDir "ANEXO_TECNICO_CODIGO_COMENTADO.md"
$annexDocx = Join-Path $docsDir "ANEXO_TECNICO_CODIGO_COMENTADO.docx"

Convert-MarkdownToDocx -MarkdownPath $mainMd -DocxPath $mainDocx
Convert-MarkdownToDocx -MarkdownPath $annexMd -DocxPath $annexDocx

Write-Output "Generados:"
Write-Output $mainDocx
Write-Output $annexDocx
