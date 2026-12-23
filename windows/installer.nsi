; CrabServer Windows installer, independent wrapper by phariqueee.
; Original installer/tray produced with Claude. CrabServer core by Sheinices.
Unicode True
!include "MUI2.nsh"
!include "LogicLib.nsh"
!include "Sections.nsh"
!include "x64.nsh"

!define VERSION "0.4.0"
!define SETUP_VERSION "0.4.0.1"
!define RUN_KEY "Software\Microsoft\Windows\CurrentVersion\Run"
!define UNINSTALL_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\CrabServer"
Name "CrabServer"
OutFile "CrabServer-Setup.exe"
InstallDir "$LOCALAPPDATA\Programs\CrabServer"
RequestExecutionLevel user
SetCompressor /SOLID lzma
SetOverwrite on
AllowSkipFiles off
BrandingText "CrabServer 0.4.0 · phariqueee / Sheinices"
VIProductVersion "${SETUP_VERSION}"
VIAddVersionKey "ProductName" "CrabServer Windows Setup"
VIAddVersionKey "FileDescription" "Unofficial CrabServer Windows installer"
VIAddVersionKey "CompanyName" "phariqueee"
VIAddVersionKey "FileVersion" "${SETUP_VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" "CrabServer: Sheinices; installer: phariqueee, Claude"

!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TEXT "CrabServer ${VERSION} — оригинальное ядро Sheinices и независимая оболочка установки phariqueee. Установка для текущего пользователя без прав администратора. Данные существующего сервера сохраняются."
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\CrabServerTray.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Запустить CrabServer"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Russian"

Section "CrabServer — сервер и значок в трее" Core
  SectionIn RO
  SetShellVarContext current
  SetOutPath "$INSTDIR"
  ; Close only our tray. Never taskkill unrelated processes.
  IfFileExists "$INSTDIR\CrabServerTray.exe" 0 copy_files
  ExecWait '"$INSTDIR\CrabServerTray.exe" --quit' $0
  ${If} $0 != 0
    MessageBox MB_OK|MB_ICONSTOP "Не удалось остановить текущий CrabServer. Закройте его вручную и запустите установщик снова."
    Abort
  ${EndIf}
  Sleep 1000
copy_files:
  ClearErrors
  File /r "payload\*.*"
  File "CrabServerTray.exe"
  IfErrors failed_install
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  IfErrors failed_install
  CreateShortCut "$SMPROGRAMS\CrabServer.lnk" "$INSTDIR\CrabServerTray.exe"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayName" "CrabServer (phariqueee)"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayIcon" "$INSTDIR\CrabServerTray.exe"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "Publisher" "phariqueee (неофициальная оболочка)"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "URLInfoAbout" "https://github.com/phariqueee/lampa-plugins/tree/main/windows"
  WriteRegDWORD HKCU "${UNINSTALL_KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINSTALL_KEY}" "NoRepair" 1
  Goto core_done
failed_install:
  SetErrorLevel 1
  MessageBox MB_OK|MB_ICONSTOP "Не удалось записать файлы. Установка не завершена. Закройте CrabServer и повторите."
  Abort
core_done:
SectionEnd

Section /o "Автозапуск при входе в Windows" Autostart
  WriteRegStr HKCU "${RUN_KEY}" "CrabServer" '"$INSTDIR\CrabServerTray.exe" --autostart'
SectionEnd

Section /o "Ярлык на рабочем столе" Desktop
  CreateShortCut "$DESKTOP\CrabServer.lnk" "$INSTDIR\CrabServerTray.exe"
SectionEnd

Section "-Remove own autorun if deselected"
  SectionGetFlags ${Autostart} $0
  IntOp $0 $0 & ${SF_SELECTED}
  ${If} $0 == 0
    ReadRegStr $1 HKCU "${RUN_KEY}" "CrabServer"
    ${If} $1 == '"$INSTDIR\CrabServerTray.exe" --autostart'
      DeleteRegValue HKCU "${RUN_KEY}" "CrabServer"
    ${EndIf}
  ${EndIf}
SectionEnd

Function .onInit
  ; x64 package: x64 Windows; ARM64 emulation is not certified.
  ${IfNot} ${RunningX64}
    MessageBox MB_OK|MB_ICONSTOP "Требуется 64-битная Windows."
    Abort
  ${EndIf}
  SetShellVarContext current
  ReadRegStr $1 HKCU "${RUN_KEY}" "CrabServer"
  ${If} $1 == '"$INSTDIR\CrabServerTray.exe" --autostart'
    !insertmacro SelectSection ${Autostart}
  ${EndIf}
FunctionEnd

Section "Uninstall"
  SetShellVarContext current
  IfFileExists "$INSTDIR\CrabServerTray.exe" 0 skip_stop
  ExecWait '"$INSTDIR\CrabServerTray.exe" --quit' $0
  ${If} $0 != 0
    MessageBox MB_OK|MB_ICONSTOP "Закройте CrabServer вручную, затем повторите удаление."
    Abort
  ${EndIf}
  Sleep 1000
skip_stop:
  ReadRegStr $1 HKCU "${RUN_KEY}" "CrabServer"
  ${If} $1 == '"$INSTDIR\CrabServerTray.exe" --autostart'
    DeleteRegValue HKCU "${RUN_KEY}" "CrabServer"
  ${EndIf}
  Delete "$DESKTOP\CrabServer.lnk"
  Delete "$SMPROGRAMS\CrabServer.lnk"
  Delete "$INSTDIR\CrabServer.exe"
  Delete "$INSTDIR\CrabServerTray.exe"
  Delete "$INSTDIR\crabserver-gst.exe"
  Delete "$INSTDIR\LICENSE"
  Delete "$INSTDIR\LICENSE-APACHE"
  Delete "$INSTDIR\NOTICE"
  Delete "$INSTDIR\README.md"
  Delete "$INSTDIR\THIRD_PARTY.txt"
  RMDir /r "$INSTDIR\docs"
  RMDir /r "$INSTDIR\vendor"
  RMDir /r "$INSTDIR\web"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
  DeleteRegKey HKCU "${UNINSTALL_KEY}"
  ; Never delete %LOCALAPPDATA%\CrabServer — server settings and data.
SectionEnd
