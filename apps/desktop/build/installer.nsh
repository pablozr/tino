# O instalador e o desinstalador seguem o idioma do Windows. Para o ensaio no CI dos dois idiomas,
# TINO_INSTALLER_LANG=pt-BR ou en-US fixa o idioma do NSIS sem mexer no Windows do runner.
!macro preInit
  ReadEnvStr $R0 "TINO_INSTALLER_LANG"
  StrCmp $R0 "pt-BR" 0 +2
    StrCpy $LANGUAGE 1046
  StrCmp $R0 "en-US" 0 +2
    StrCpy $LANGUAGE 1033
!macroend
