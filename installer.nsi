Unicode true
Name "SISPLAN FORESTAL"
OutFile "../Instalar-SISPLAN.exe"
RequestExecutionLevel user
InstallDir "$LOCALAPPDATA\SISPLAN"
Page directory
Page instfiles
Section
 SetOutPath "$INSTDIR"
 File "../SISPLAN.exe"
 WriteUninstaller "$INSTDIR\Desinstalar.exe"
 CreateShortcut "$DESKTOP\SISPLAN FORESTAL.lnk" "$INSTDIR\SISPLAN.exe"
 CreateShortcut "$SMPROGRAMS\SISPLAN FORESTAL.lnk" "$INSTDIR\SISPLAN.exe"
SectionEnd
Section "Uninstall"
 Delete "$DESKTOP\SISPLAN FORESTAL.lnk"
 Delete "$SMPROGRAMS\SISPLAN FORESTAL.lnk"
 Delete "$INSTDIR\SISPLAN.exe"
 Delete "$INSTDIR\Desinstalar.exe"
 RMDir "$INSTDIR"
SectionEnd
