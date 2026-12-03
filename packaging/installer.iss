; Inno Setup script for the SimLink FPV installer. packaging/build_windows.py passes /DVersion, /DName and /DPublisher
#ifndef Name
  #define Name "SimLink FPV"
#endif
#ifndef Publisher
  #define Publisher "SimLink FPV"
#endif
#ifndef Version
  #define Version "0.0.0"
#endif

[Setup]
AppId={{426D5B29-90DE-4E4B-B2DA-0DB7378E4903}
AppName={#Name}
AppVersion={#Version}
AppPublisher={#Publisher}
; installs for the current user, so no administrator prompt
PrivilegesRequired=lowest
DefaultDirName={localappdata}\Programs\{#Name}
DefaultGroupName={#Name}
DisableProgramGroupPage=yes
LicenseFile=..\LICENSE
OutputDir=..\dist
OutputBaseFilename={#StringChange(Name, ' ', '')}-{#Version}-Setup
SetupIconFile=goggles-bridge.ico
UninstallDisplayIcon={app}\{#Name}.exe
WizardStyle=modern
Compression=lzma2
SolidCompression=yes
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible

[Languages]
Name: "ptbr"; MessagesFile: "compiler:Languages\BrazilianPortuguese.isl"

[Tasks]
Name: "desktopicon"; Description: "Criar atalho na área de trabalho"

[Files]
Source: "..\dist\{#Name}\*"; DestDir: "{app}"; Flags: recursesubdirs ignoreversion

[Icons]
Name: "{group}\{#Name}"; Filename: "{app}\{#Name}.exe"
Name: "{autodesktop}\{#Name}"; Filename: "{app}\{#Name}.exe"; Tasks: desktopicon

[Run]
Filename: "{app}\{#Name}.exe"; Description: "Abrir o {#Name}"; Flags: nowait postinstall skipifsilent
; an update started from the app installs silently, so reopen the app afterward
Filename: "{app}\{#Name}.exe"; Flags: nowait; Check: WizardSilent
