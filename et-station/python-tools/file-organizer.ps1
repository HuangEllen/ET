# 下載自動分類器 (Electron 整合版)
# 輸出結構化 JSON 格式供前端 Terminal 解析
param(
    [string]$MonitorPaths = "$env:USERPROFILE\Downloads",
    [string]$BasePath = "$env:USERPROFILE\Downloads\Organized",
    [int]$CheckInterval = 2,
    [string]$NamingStyle = "counter",
    [string]$ExcludeExtensions = "tmp,crdownload,part,download",
    [string]$ExcludeFolders = "Organized,Temp,Cache",
    [switch]$ShowDetailedLog = $false,
    [string]$LogFile = ""
)

# --- Log File 寫入函數 ---
function Write-FileLog {
    param(
        [string]$Action,
        [string]$Source,
        [string]$Destination,
        [string]$FileName,
        [string]$RenamedTo = "",
        [string]$Status = "success",
        [string]$ErrorMsg = ""
    )
    if (-not $LogFile) { return }
    $entry = @{
        timestamp   = (Get-Date -Format "yyyy-MM-dd HH:mm:ss")
        action      = $Action
        source      = $Source
        destination = $Destination
        fileName    = $FileName
        status      = $Status
    }
    if ($RenamedTo) { $entry.renamedTo = $RenamedTo }
    if ($ErrorMsg)  { $entry.error = $ErrorMsg }
    $json = $entry | ConvertTo-Json -Compress
    try {
        [System.IO.File]::AppendAllText($LogFile, "$json`n", [System.Text.Encoding]::UTF8)
    } catch {
        # 寫入失敗不中斷主流程
    }
}

# --- 強制 UTF-8 輸出 ---
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

# --- 防重複執行檢查（與外部 DownloadOrganizer 共用互斥鎖） ---
$lockFile = Join-Path $env:TEMP "DownloadOrganizer.lock"
$lockAcquired = $false
if (Test-Path $lockFile) {
    $existingPID = (Get-Content $lockFile -ErrorAction SilentlyContinue | Select-Object -First 1)
    if ($existingPID) {
        $existingPID = $existingPID.Trim()
    }
    if ($existingPID -and ($existingPID -match '^\d+$') -and (Get-Process -Id ([int]$existingPID) -ErrorAction SilentlyContinue)) {
        $warnJson = @{
            type      = "WARNING"
            message   = "偵測到已有其他下載自動分類器正在執行 (PID: $existingPID)，為避免衝突已略過啟動"
            timestamp = (Get-Date -Format "HH:mm:ss")
        } | ConvertTo-Json -Compress
        [Console]::Out.WriteLine($warnJson)
        [Console]::Out.Flush()
        exit 1
    }
}
try {
    $PID | Out-File -FilePath $lockFile -Force
    $lockAcquired = $true
} catch {
    # 無法寫入鎖檔案時仍繼續執行，避免阻斷功能
}

function Remove-OrganizerLock {
    if (-not $script:lockAcquired) { return }
    try {
        if (Test-Path $lockFile) {
            $currentLockPID = (Get-Content $lockFile -ErrorAction SilentlyContinue | Select-Object -First 1)
            if ($currentLockPID -and $currentLockPID.Trim() -eq "$PID") {
                Remove-Item -Path $lockFile -Force -ErrorAction SilentlyContinue
            }
        }
    } catch {
        # 忽略清理錯誤
    }
}

Register-EngineEvent -SourceIdentifier PowerShell.Exiting -Action {
    Remove-OrganizerLock
} | Out-Null

# --- 將逗號分隔字串轉為陣列 ---
$MonitorPathList = @($MonitorPaths -split ',' | ForEach-Object { $_.Trim() } | Where-Object { $_ -ne '' })
$ExcludeExtList = @($ExcludeExtensions -split ',' | ForEach-Object { $_.Trim() } | Where-Object { $_ -ne '' })
$ExcludeFolderList = @($ExcludeFolders -split ',' | ForEach-Object { $_.Trim() } | Where-Object { $_ -ne '' })

# --- JSON 輸出函數 ---
function Write-JsonLog {
    param(
        [string]$Type,     # SUCCESS, INFO, WARNING, ERROR, SKIP
        [string]$Message,
        [hashtable]$Extra = @{}
    )
    $timestamp = Get-Date -Format "HH:mm:ss"
    $obj = @{
        type      = $Type
        message   = $Message
        timestamp = $timestamp
    }
    foreach ($key in $Extra.Keys) {
        $obj[$key] = $Extra[$key]
    }
    $json = $obj | ConvertTo-Json -Compress
    [Console]::Out.WriteLine($json)
    [Console]::Out.Flush()
}

# --- 輔助函數 ---

function Get-UniqueFileName {
    param([string]$TargetDir, [string]$FileName, [string]$Style)
    $originalPath = Join-Path $TargetDir $FileName
    if (!(Test-Path $originalPath)) { return $originalPath }

    $nameWithoutExt = [System.IO.Path]::GetFileNameWithoutExtension($FileName)
    $extension = [System.IO.Path]::GetExtension($FileName)
    $counter = 1
    $timestamp = Get-Date -Format "yyyyMMdd_HHmmss"

    switch ($Style) {
        "counter"   { do { $newPath = Join-Path $TargetDir "$nameWithoutExt ($counter)$extension"; $counter++ } while (Test-Path $newPath) }
        "timestamp" { $newPath = Join-Path $TargetDir "$nameWithoutExt`_$timestamp$extension" }
        "both"      { $newPath = Join-Path $TargetDir "$nameWithoutExt ($counter)_$timestamp$extension" }
    }
    return $newPath
}

function Should-ExcludeFile {
    param([System.IO.FileInfo]$File)
    $fileExt = $File.Extension.TrimStart('.')
    if ($ExcludeExtList -contains $fileExt) { return $true, "排除副檔名: .$fileExt" }
    foreach ($folder in $ExcludeFolderList) { if ($File.FullName -like "*\$folder\*") { return $true, "排除資料夾: $folder" } }
    if ($File.Length -eq 0) { return $true, "空檔案" }
    return $false, ""
}

# --- 初始化 ---

# 確保基礎目錄存在
if (!(Test-Path $BasePath)) {
    New-Item -ItemType Directory -Path $BasePath -Force | Out-Null
}

# 確保 LogFile 目錄存在
if ($LogFile) {
    $logDir = Split-Path $LogFile -Parent
    if ($logDir -and !(Test-Path $logDir)) {
        New-Item -ItemType Directory -Path $logDir -Force | Out-Null
    }
}

$startTime = Get-Date
$stats = @{ ProcessedFiles = 0; SkippedFiles = 0; ErrorFiles = 0; RenamedFiles = 0 }

Write-JsonLog -Type "INFO" -Message "開始監控檔案分類器"
foreach ($p in $MonitorPathList) {
    Write-JsonLog -Type "INFO" -Message "監控路徑: $p"
}
Write-JsonLog -Type "INFO" -Message "輸出資料夾: $BasePath"
Write-JsonLog -Type "INFO" -Message "檢查間隔: ${CheckInterval}秒 | 命名方式: $NamingStyle"

# --- 主迴圈 ---
try {
    while ($true) {
        foreach ($path in $MonitorPathList) {
            if (-not (Test-Path $path)) {
                if ($ShowDetailedLog) {
                    Write-JsonLog -Type "WARNING" -Message "路徑不存在: $path"
                }
                continue
            }

            $allFiles = Get-ChildItem -Path $path -File -ErrorAction SilentlyContinue | Where-Object {
                ($_.CreationTime -gt $startTime -or $_.LastWriteTime -gt $startTime)
            }

            foreach ($file in $allFiles) {
                try {
                    $shouldExclude, $reason = Should-ExcludeFile -File $file
                    if ($shouldExclude) {
                        $stats.SkippedFiles++
                        if ($ShowDetailedLog) {
                            Write-JsonLog -Type "SKIP" -Message "略過: $($file.Name) ($reason)"
                        }
                        continue
                    }

                    # 檢查檔案是否佔用中
                    $fileReady = $false
                    try {
                        $stream = [System.IO.File]::Open($file.FullName, 'Open', 'Read', 'None')
                        $stream.Close()
                        $fileReady = $true
                    } catch {
                        Start-Sleep -Milliseconds 500
                    }

                    if ($fileReady) {
                        $todayDir = Join-Path $BasePath (Get-Date -Format "yyyy-MM-dd")
                        if (!(Test-Path $todayDir)) {
                            New-Item -ItemType Directory -Path $todayDir -Force | Out-Null
                        }

                        $targetPath = Get-UniqueFileName -TargetDir $todayDir -FileName $file.Name -Style $NamingStyle
                        $wasRenamed = (Split-Path $targetPath -Leaf) -ne $file.Name

                        Move-Item -Path $file.FullName -Destination $targetPath -Force
                        $stats.ProcessedFiles++
                        if ($wasRenamed) { $stats.RenamedFiles++ }

                        $sourceFolderName = Split-Path $path -Leaf
                        $targetFileName = Split-Path $targetPath -Leaf
                        $extra = @{
                            source = $sourceFolderName
                            file   = $file.Name
                        }
                        if ($wasRenamed) {
                            $extra.renamedTo = $targetFileName
                        }
                        Write-JsonLog -Type "SUCCESS" -Message "已分類: $($file.Name)" -Extra $extra
                        Write-FileLog -Action "move" -Source $file.FullName -Destination $targetPath -FileName $file.Name -RenamedTo $(if ($wasRenamed) { $targetFileName } else { "" })
                    }
                } catch {
                    $stats.ErrorFiles++
                    Write-JsonLog -Type "ERROR" -Message "處理失敗: $($file.Name) - $($_.Exception.Message)"
                    Write-FileLog -Action "move" -Source $file.FullName -Destination "" -FileName $file.Name -Status "error" -ErrorMsg $_.Exception.Message
                }
            }
        }
        Start-Sleep -Seconds $CheckInterval
    }
} finally {
    Remove-OrganizerLock
    Write-JsonLog -Type "INFO" -Message "監控停止" -Extra @{
        stats = @{
            processed = $stats.ProcessedFiles
            skipped   = $stats.SkippedFiles
            errors    = $stats.ErrorFiles
            renamed   = $stats.RenamedFiles
        }
    }
}
