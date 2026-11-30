# Nexor Time Guard

Quiero que construyas una aplicación web completa llamada Nexor Control Horario, con estética moderna, oscura y estilo Nexor (negro absoluto + verde fluorescente neon). Usa como referencia visual el logo que subiré, con un estilo:

Fondo negro total (#000000)

Verde fluorescente (#9dff00 aprox.) con glow

Contornos neon, sombras suaves tipo “cyberpunk”

Tipografía moderna, bold, redondeada

Botones con hover glow verde

Tarjetas con borde neon suave

Iconografía minimalista

Toda la interfaz debe sentirse tech | clean | elegante | futurista.

La aplicación debe incluir 5 módulos principales, accesibles desde un sidebar fijo a la izquierda con el estilo neon verde:

Dashboard

Control Horario

Ausencias

Reportes

Administración

También crea una top bar con el nombre del usuario, estado laboral (Trabajando / Inactivo), y un pequeño indicador verde fluorescente animado cuando el usuario está en una sesión activa.

📌 FUNCIONALIDAD GENERAL (IMPORTANTE)

Esta app debe recibir dos parámetros vía URL:

locationId
userId


Ejemplo:

https://miapp.lovable.app?locationId=xxx&userId=yyy


Cuando la app carga:

Debe identificar al empleado mediante userId + locationId.

Consultar en Supabase si el empleado existe:

Si existe → cargar sus datos.

Si NO existe → crear automáticamente el empleado en la tabla employees.

Todos los registros deben guardarse usando SIEMPRE el campo location_id para aislar tenants.

📌 BASE DE DATOS (SUPABASE)

Conéctate a Supabase y crea CRUD completo para:

employees

id (uuid)

gh_user_id

location_id

name

email

role (employee/admin)

vacation_days (default 30)

sessions

id

employee_id

location_id

start_time

end_time

total_seconds

status (active/completed)

attendance

id

session_id

action (entry/exit)

timestamp

ip_address

absences

id

employee_id

location_id

type (vacation/permit/other)

start_date

end_date

days

status (pending/approved/rejected)

reason

settings

id

location_id

workday_limit (default 8)

vacation_days_default (default 30)

La app debe soportar completamente:

INSERT

UPDATE

DELETE

SELECT

🟩 MÓDULO 1: DASHBOARD

Crea una página visual moderna con tarjetas neon verde mostrando:

Horas trabajadas hoy

Días de vacaciones disponibles

Solicitudes pendientes de ausencia

Estado actual (Trabajando o Inactivo)

Reloj digital grande estilo futurista

Resumen semanal:

Total horas semana

Días trabajados

Promedio diario

Usa gráficos simples o barras si Lovable lo permite.

🟩 MÓDULO 2: CONTROL HORARIO

Elementos:

Reloj digital neon grande

Botón “Entrar” (verde fluorescente con glow)

Botón “Salir” (rojo neon suave)

Mensaje:

“Trabajando desde: HH:mm:ss”

“Tiempo transcurrido: Xh Ym Zs”

Acciones backend:

Entrar

Crear registro en sessions con start_time = now(), status active

Crear registro en attendance con action entry

Salir

Cerrar sesión activa:

end_time = now()

calcular total_seconds

status = completed

Crear registro en attendance action = exit

Tabla de historial

Fecha

Hora entrada

Hora salida

Tiempo total

Estado

🟩 MÓDULO 3: AUSENCIAS

Crea:

Botón “Nueva solicitud”

Formulario:

tipo (vacation, permit, other)

fecha inicio

fecha fin

motivo

Tarjetas resumen:

Pendientes

Aprobadas

Rechazadas

Lista historial

🟩 MÓDULO 4: REPORTES

Filtros:

Fecha inicio

Fecha fin

Resultados:

Total horas trabajadas

Promedio diario

Días completados

Total sesiones

Incluye:

Botón “Exportar CSV”

Tabla detallada de sesiones

🟩 MÓDULO 5: ADMINISTRACIÓN (solo admins)

Funciones:

Ver empleados del tenant

Modificar días de vacaciones

Cambiar roles

Ajustes de empresa (settings):

Límite diario de horas

Días de vacaciones por defecto

🎨 ESTILO VISUAL (muy importante)

Usa este estilo global:

Fondo negro profundo #000000

Verde fluorescente: #9DFF00

Glow neon soft: 0 0 10px #9DFF00

Tarjetas negras con borde verde neon suave

Texto blanco puro (#FFFFFF)

Tipografía futurista / bold

Sidebar negro mate con botones hover neon

Reloj digital estilo “cyberpunk UI”

Iconos minimalistas lineales

Toda la interfaz debe sentirse uniforme y de muy alta calidad visual.

🧠 LOGIC + UI RULES

Todas las queries deben filtrar por location_id y employee_id.

Crear automáticamente al empleado si no existe.

Mostrar correctamente cuando hay una sesión activa.

Actualizar el timer cada segundo.

Todas las acciones deben depender de Supabase (nada local).

📌 PRIORIDADES PARA LOVABLE

Crear toda la estructura visual first.

Conectar las tablas.

Crear acciones → Entrar / Salir / Nuevo permiso.

Asegurar multi-tenant.

Aplicar el estilo dark cyber neon a todo el UI.

🏁 Resultado esperado

Una aplicación web completa, funcional, estética, lista para usarse como módulo privado en GHL, embebida vía iframe con:

?locationId=xxx&userId=yyy

Estilo totalmente alineado a la marca Nexor CRM: futurista, negra, verde fluorescente, moderna, profesional.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://nexor-timeflux.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/9a95f33e-0713-4c29-b433-1b0bbb168752).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
