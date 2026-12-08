# CEBE Safety Launcher

Cliente de escritorio Windows x64 inspirado en la biblioteca de Steam y la portada de Riot Client. Electron 45, React, TypeScript, Mantine.

## Desarrollo
Con Node.js 24 y npm, desde Windows:
```powershell
npm install
npm test
npm run build
npm run dev
```
La última orden compila el renderer y abre Electron. No se utiliza un servidor remoto para la interfaz. Usa la cuenta ya creada en FastAPI Render. Registro sujeto a AUTH_PUBLIC_REGISTRATION. No se guardan contraseñas ni JWT en disco; la sesión expira según el backend. El historial muestra solo la cuenta actual.

En Configuración > Compilación local, selecciona el .exe de una build Unity de confianza (debe tener UnityPlayer.dll y la carpeta <nombre>_Data al lado). Vuelve a Biblioteca y presiona JUGAR. Usa únicamente una build de Unity de confianza que incluya feature/launcher-auth; al jugar recibe un token restringido a telemetría, no la sesión administrativa. Esta función no existe en el instalador empaquetado.

## Catálogo y descargas
El proceso principal consulta exclusivamente el release-manifest.json de main de este repositorio por HTTPS. Inicialmente pc y vr son null: las descargas quedan deshabilitadas. No publicar un paquete que incluya la clave de entrenamiento antigua. La distribución se habilitará tras adaptar Unity a tokens de cuenta, validar PC/VR y decidir el flujo de autenticación durante la simulación.

Cada modalidad publicada debe tener authProtocol: 1 y un objeto version (x.y.z), url (asset ZIP HTTPS de GitHub Releases de este repositorio), bytes (tamaño exacto), sha256 (64 hex), executable (nombre .exe en raíz del ZIP). Solo builds Windows x64; VR autónoma APK no se instala con este flujo. El ZIP debe contener el ejecutable, UnityPlayer.dll y su carpeta _Data directamente en raíz. El hash se verifica antes de extraer. El manifiesto se confía al repositorio de GitHub; todavía no hay firma independiente. La reinstalación descarga el paquete completo, no es reparación diferencial. Cancelación elimina temporales; no hay reanudación parcial ni actualización del launcher. Las versiones se comparan al refrescar catálogo y requieren confirmación. Instalación fija en userData/games; el directorio del instalador NSIS es seleccionable.

## Empaquetar
```powershell
npm run dist:win
```
Salida release/CEBE-Safety-Setup-0.1.0.exe. El instalador de prueba no tiene firma Authenticode. No publicar a usuarios finales hasta comprobarlo y completar la integración segura con Unity. JUGAR requiere el endpoint /auth/game-token desplegado y una instalación marcada authProtocol:1. No se incluyen claves API, tokens ni archivos .env.

## Seguridad
El renderer solo usa una interfaz preload con operaciones específicas; el proceso principal conserva las credenciales en memoria y valida el emisor IPC. Context isolation, sandbox, CSP, sin Node en renderer y sin navegación externa. La ejecución local en desarrollo requiere una selección explícita por el operador. El catálogo público se debe proteger mediante controles de acceso y revisión de cambios. Revisar autenticación y protección de abuso del backend antes de activar registro público.

## Validación pendiente
Pruebas en Windows, flujo de login real, arranque de Unity con el token restringido, autenticación de telemetría, instalación desde un ZIP oficial, actualización, recuperación ante interrupción, pruebas con VR, firma del instalador y publicación de releases. Generar y guardar package-lock.json antes de fusionar.

## Sesión de entrenamiento
El launcher solicita POST /api/v1/auth/game-token. El proceso de Unity recibe el token de entrenamiento, identificador de participante y alias como variables de entorno solo del proceso hijo. Nunca se escribe el JWT al disco ni se envía al renderer. La sesión vence con la sesión de cuenta (30 minutos por defecto); los entrenamientos pendientes se sincronizan al volver a abrir Unity con la misma cuenta. Si se cambia de usuario no se comparte la cola. Debe habilitarse AUTH_ACCOUNT_EVALUATION en Render para evaluación automática. La sincronización y evaluación requieren comprobación integral antes de distribuir. Las compilaciones antiguas no son compatibles.
