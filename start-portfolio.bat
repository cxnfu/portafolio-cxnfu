@echo off
cd /d "F:\pruebas\IA¨S\portafolio\portafolio-cxnfu"

echo === Iniciando Portafolio Personal ===
echo.

echo 1. Instalando dependencias...
npm install
if errorlevel 1 (
    echo.
    echo ❌ Error al instalar dependencias
    echo Intenta ejecutar: npm install manualmente
    pause
    exit /b 1
)

echo.
echo 2. Construyendo aplicación...
npm run build
if errorlevel 1 (
    echo.
    echo ❌ Error al construir
    echo Revisa los errores arriba
    pause
    exit /b 1
)

echo.
echo 3. Iniciando servidor de desarrollo...
echo.
echo === URL de acceso ===
echo Local:      http://localhost:3000
echo Network:    http://192.168.56.1:3000
echo.

npx next dev

echo.
echo === Servidor detenido ===