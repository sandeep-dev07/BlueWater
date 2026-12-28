# Run locally on Windows. Keep host names, serials and device IDs out of the report.
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Windows.Forms
$power = [System.Windows.Forms.SystemInformation]::PowerStatus
$cpu = Get-CimInstance -ClassName Win32_Processor
$ram = (Get-CimInstance -ClassName Win32_ComputerSystem).TotalPhysicalMemory
$display = Get-CimInstance -ClassName Win32_VideoController | Where-Object CurrentHorizontalResolution |
    Select-Object Name, DriverVersion, CurrentHorizontalResolution, CurrentVerticalResolution, CurrentRefreshRate
$os = Get-CimInstance -ClassName Win32_OperatingSystem
[ordered]@{
    Windows = $os.Caption
    Build = $os.BuildNumber
    CPU = $cpu.Name.Trim()
    Cores = $cpu.NumberOfCores
    LogicalProcessors = $cpu.NumberOfLogicalProcessors
    UsableGiB = [math]::Round($ram/1GB,2)
    Graphics = $display
    PowerPlan = ((powercfg /getactivescheme) -replace '.*\(', '') -replace '\).*', ''
    Supply = $power.PowerLineStatus.ToString()
    ChargePercent = [math]::Round($power.BatteryLifePercent*100)
    Nvidia = (nvidia-smi --query-gpu=name,driver_version,memory.total --format=csv,noheader)
} | ConvertTo-Json -Depth 4
