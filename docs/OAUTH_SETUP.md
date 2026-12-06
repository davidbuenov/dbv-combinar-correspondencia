# 🔐 Guía paso a paso: Conexión de cuentas (Microsoft Entra ID y Gmail)

> **Política del repositorio:**
> - **Microsoft 365 / Outlook:** el **Client ID de Entra ID** **no se guarda en el repositorio**; se inyecta mediante la variable de entorno `DBV_MICROSOFT_OAUTH_CLIENT_ID` (en local o como *Repository Secret* en GitHub Actions). Cuando está presente, la caja del Client ID se oculta automáticamente y el usuario solo pulsa **«Conectar con Microsoft 365 en el navegador»**.
> - **Gmail:** usa por defecto **Contraseña de aplicación de 16 letras** (`smtp.gmail.com:587`, STARTTLS) para evitar el coste de auditorías CASA Tier 2 de Google Cloud. OAuth2 de Google sigue disponible en modo *Avanzado* para quien desee registrar su propio cliente.

---

## 1. Google Cloud Console (Gmail API — OAuth2 PKCE)

1. Entra en **[Google Cloud Console](https://console.cloud.google.com/)**.
2. Arriba a la izquierda, crea un proyecto nuevo: **`DBV Combinar Correspondencia`**.
3. En el menú lateral: **API y servicios → Biblioteca** → busca **`Gmail API`** → pulsa **Habilitar**.
4. Ve a **Google Auth Platform → Público objetivo / Pantalla de consentimiento OAuth**:
   - **Nombre de la aplicación:** `DBV Combinar Correspondencia`
   - **Correo de asistencia:** tu correo
   - **Tipo de usuario:** **Externo** (para que sirva con cualquier `@gmail.com` o Google Workspace)
   - En **Acceso a datos (Scopes)** → añade:
     - `https://www.googleapis.com/auth/gmail.send`
     - `https://www.googleapis.com/auth/gmail.compose`
   - En **Usuarios de prueba** → añade tu(s) correo(s) de Gmail para poder probar inmediatamente mientras está en modo *Pruebas*.
5. Ve a **Clientes (Credenciales) → + Crear cliente de OAuth**:
   - **Tipo de aplicación:** **`Aplicación de escritorio`** (*Desktop app*)
   - **Nombre:** `DBV Combinar Correspondencia Desktop`
   - Pulsa **Crear** y copia el **ID de cliente** (`xxxxxxxx.apps.googleusercontent.com`).
   - *(No necesitas copiar ni guardar ningún Client Secret: nuestra app usa PKCE S256 según RFC 8252).*

---

## 2. Microsoft Entra ID / Azure (Microsoft Graph — Outlook / Microsoft 365)

1. Entra en **[Microsoft Entra Admin Center](https://entra.microsoft.com/)** (o [Azure Portal](https://portal.azure.com/)).
2. Ve a **Identidad → Aplicaciones → Registros de aplicaciones → + Nuevo registro**.
3. Rellena:
   - **Nombre:** `DBV Combinar Correspondencia`
   - **Tipos de cuenta admitidos:** **`Cuentas en cualquier directorio organizativo (cualquier inquilino de Microsoft Entra ID: multiinquilino) y cuentas personales de Microsoft (por ejemplo, Skype, Xbox)`**
   - **URI de redirección (opcional):** selecciona **`Cliente público/nativo (móvil y escritorio)`** y escribe **`http://localhost`**
4. Pulsa **Registrar**.
5. En la página *Información general* copia el **Id. de aplicación (cliente)** (formato UUID `xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx`).
6. Ve a **Permisos de API → + Agregar un permiso → Microsoft Graph → Permisos delegados** y marca:
   - `User.Read`
   - `Mail.Send`
   - `Mail.ReadWrite`
   - `offline_access`
7. En **Autenticación**, verifica que **Permitir flujos de cliente público** esté en **Sí** (opcional pero recomendable para apps nativas).
---

## 3. Cómo pasarlos a la aplicación (sin tocar código fuente)

> **Recordatorio de mantenimiento (otros equipos / CI):** el valor de `DBV_MICROSOFT_OAUTH_CLIENT_ID` **no está en el repositorio**; está guardado en **KeePass**. Al configurar un equipo de desarrollo nuevo o crear el repositorio en GitHub, cópialo desde KeePass siguiendo los pasos de abajo.

### En tu equipo local (Windows — permanente para tu usuario)
Ejecuta una sola vez en PowerShell (y reinicia la terminal / IDE):
```powershell
[System.Environment]::SetEnvironmentVariable("DBV_MICROSOFT_OAUTH_CLIENT_ID", "PEGAR_UUID_DESDE_KEEPASS", "User")
```

O temporalmente solo para la sesión actual:
```powershell
$env:DBV_MICROSOFT_OAUTH_CLIENT_ID = "PEGAR_UUID_DESDE_KEEPASS"
npm run tauri dev
```

### En GitHub Actions (para los instaladores Windows / macOS / Linux)
En tu repositorio de GitHub → **Settings → Secrets and variables → Actions → New repository secret**:
- `DBV_MICROSOFT_OAUTH_CLIENT_ID` *(valor guardado en KeePass)*

Los workflows `.github/workflows/release-{windows,macos,linux}.yml` ya están preparados para leer `${{ secrets.DBV_MICROSOFT_OAUTH_CLIENT_ID }}`.

En cuanto la app detecta `DBV_MICROSOFT_OAUTH_CLIENT_ID` (en compilación o en el entorno local), **oculta automáticamente la caja de Client ID** y el usuario final solo ve el botón directo **«🌐 Conectar con Microsoft 365 en el navegador»**.
