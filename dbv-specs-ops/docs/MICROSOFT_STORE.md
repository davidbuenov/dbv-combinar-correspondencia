# 🏬 Publicación en Microsoft Store: DBV Combinar Correspondencia

> **Versión base:** `v3.0.0`  
> **Última revisión:** 2026-12-06

Checklist operativo para empaquetar y publicar **DBV Combinar Correspondencia** en la **Microsoft Store** mediante MSIX sin firma comercial (auto-firmado por la Store al pasar la certificación).

## 1. Identidad y configuración

- `src-tauri/gen/windows/bundle.config.json`
  - `identifier`: `davidbuenov.DBVCombinarCorrespondencia` *(confirmar en Partner Center al reservar el nombre; si cambia, actualizar aquí antes de regenerar el MSIX)*
  - `displayName`: `dbv-combinar-correspondencia` *(coincide con `dbv-combinar-correspondencia.exe` generado por Cargo)*
  - `publisher`: `CN=13EE2A5D-F49E-48C9-8873-941069B15D63`
  - `publisherDisplayName`: `davidbuenov`
- `src-tauri/gen/windows/AppxManifest.xml.template`
- `src-tauri/gen/windows/Assets/` (`Square150x150Logo.png`, `Square44x44Logo.png`, `StoreLogo.png`, `Wide310x150Logo.png`)

## 2. Cómo regenerar assets y empaquetar MSIX

```powershell
# 1) Verificar/regenerar assets anti-placeholder
python scripts/generate-store-assets.py

# 2) Compilar y empaquetar MSIX (hereda DBV_MICROSOFT_OAUTH_CLIENT_ID del entorno de usuario)
npm run tauri:windows:build
```

El paquete generado queda en `src-tauri/target/msix/`.

## 3. Ficha de Partner Center

- **Español (España):** [`descripcionStore_es.md`](../../descripcionStore_es.md)
- **Inglés (Estados Unidos):** [`descripcionStore_en.md`](../../descripcionStore_en.md)
- **Capturas (1242×852, ya anonimizadas):** `docs/screenshots/01-paso1-datos.png` .. `10-paso5-envio-vivo.png`
- **Política de privacidad:** `https://davidbuenov.github.io/dbv-combinar-correspondencia/privacidad.html` / `privacy.html`
