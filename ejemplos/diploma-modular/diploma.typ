// =============================================================================
// dbv-combinar-correspondencia — Ejemplo de diploma modular (contenido + style.typ)
// Copyright (c) 2026 David Bueno Vallejo · MIT License
// Built with dbv-specs-ops · https://github.com/davidbuenov/dbv-specs-ops
// =============================================================================
//
// Abre este fichero desde Paso 2 → Typst (.typ) → «Abrir .typ…».
// La app resuelve automáticamente `style.typ`, `dbv.typ` y cualquier imagen
// colocada en esta misma carpeta (--root).

#import "style.typ": diploma-layout
#import "dbv.typ": campo

#diploma-layout(
  institucion: "Escuela Técnica Superior de Ingeniería Informática",
  titulo: "DIPLOMA DE PARTICIPACIÓN",
)[
  Se certifica que

  #v(0.7em)
  #text(size: 22pt, weight: "bold")[#campo("Nombre")]
  #v(0.7em)

  ha completado satisfactoriamente el taller con una calificación de *#campo("Nota")*.

  #v(2.2em)
  #text(size: 11pt, fill: rgb("#475569"))[Málaga · Curso académico 2026/2027]
]
