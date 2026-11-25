; Custom Electron Builder NSIS hooks for VEXORA Studio by TRGVC
; - Adds Start Menu shortcut for Configure Gemini API Key
; - Initializes local .env from .env.example on fresh install while preserving existing .env on upgrades

!macro customInstall
  CreateDirectory "$SMPROGRAMS\VEXORA Studio by TRGVC"
  IfFileExists "$INSTDIR\resources\windows\configure-api-key-silent.vbs" 0 +2
    CreateShortCut "$SMPROGRAMS\VEXORA Studio by TRGVC\Configure Gemini API Key.lnk" \
      "$SYSDIR\wscript.exe" \
      '"$INSTDIR\resources\windows\configure-api-key-silent.vbs"' \
      "$INSTDIR\resources\windows\vexora-studio-by-trgvc.ico" 0 \
      SW_SHOWNORMAL "" "Add, update, or remove your Gemini API key for AI Studio features"

  ; Preserve any existing .env on upgrade; create clean empty template on first install
  IfFileExists "$INSTDIR\.env" skipEnvInit 0
    IfFileExists "$INSTDIR\resources\.env.example" 0 skipEnvInit
      CopyFiles /SILENT "$INSTDIR\resources\.env.example" "$INSTDIR\.env"
  skipEnvInit:
!macroend

!macro customUnInstall
  Delete "$SMPROGRAMS\VEXORA Studio by TRGVC\Configure Gemini API Key.lnk"
!macroend
