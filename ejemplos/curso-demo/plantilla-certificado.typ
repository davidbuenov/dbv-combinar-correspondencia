// =============================================================================
// DBV Combinar Correspondencia — Plantilla Typst de ejemplo (Informe de Nota)
// Abre este archivo en Paso 2 -> Modo Avanzado (Typst .typ)
// =============================================================================

#let raw_data = sys.inputs.at("data", default: "{}")
#let datos = json(bytes(raw_data))
#let campo(clave, defecto: "") = str(datos.at(clave, default: defecto))

#set page(paper: "a4", margin: 2.4cm)
#set text(font: ("Inter", "Segoe UI", "Liberation Sans"), size: 11pt, lang: "es", fill: rgb("#0f172a"))

#box(
  width: 100%,
  fill: rgb("#eff6ff"),
  stroke: (left: 4pt + rgb("#1d4ed8"), rest: 0.5pt + rgb("#bfdbfe")),
  radius: 6pt,
  inset: 16pt,
)[
  #text(size: 9.5pt, weight: "bold", fill: rgb("#1d4ed8"))[DEPARTAMENTO DE INFORMÁTICA · EXAMEN PARCIAL EER]
  #v(4pt)
  #text(size: 20pt, weight: "bold")[Informe Individual de Calificación]
]

#v(1.2em)

#table(
  columns: (auto, 1fr),
  inset: 9pt,
  stroke: 0.5pt + rgb("#cbd5e1"),
  fill: (x, _) => if x == 0 { rgb("#f8fafc") } else { white },
  [*Expediente*], [#campo("Ref", defecto: "EXP-001")],
  [*Estudiante*], [#campo("Nombre", defecto: "Lucía") #campo("Apellidos", defecto: "Martín Romero")],
  [*Grupo*], [#campo("Grupo", defecto: "Grupo A")],
  [*Calificación*], [*#campo("Nota", defecto: "8,5") / 10*],
  [*Observaciones*], [#campo("Observaciones", defecto: "Excelente modelado de cardinalidades")],
)

#v(1.5em)

Este documento resume la corrección individual correspondiente al primer examen parcial de *Bases de Datos*. Si deseas revisar cualquier apartado en tutoría, responde al correo adjuntando tu número de expediente (`#campo("Ref", defecto: "EXP-001")`).

#v(2em)
#align(right)[
  *Equipo Docente — Curso 2026/2027* \
  #text(size: 9pt, fill: rgb("#64748b"))[Generado con DBV Combinar Correspondencia v3.0]
]
