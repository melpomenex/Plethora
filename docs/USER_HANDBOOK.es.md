# Manual de usuario de Plétora

**Su guía completa para dominar la lectura incremental y la repetición espaciada**

---

## Introducción

### ¿Qué es Plétora?

Plethora es una poderosa aplicación de aprendizaje que combina dos técnicas probadas:

**Lectura incremental**: procese grandes cantidades de información en fragmentos pequeños y manejables a lo largo del tiempo. En lugar de leer artículos de principio a fin, extrae puntos clave y desarrolla gradualmente la comprensión.

**Repetición espaciada**: revise el material a intervalos científicamente optimizados para maximizar la retención. FSRS-7 predice cuándo está a punto de olvidar y programa revisiones justo a tiempo.

### Conceptos clave

- **Documentos**: materiales de origen (PDF, EPUB, artículos, vídeos)
- **Extractos**: puntos o secciones clave que has extraído de los documentos
- **Elementos de aprendizaje**: Tarjetas didácticas o tarjetas de preguntas y respuestas creadas a partir de extractos
- **Cola**: elementos programados para revisión, organizados por prioridad
- **Reseñas**: Sesiones en las que recuerdas y calificas activamente tus conocimientos

---

## Empezando

### Primer lanzamiento

Cuando inicie Plethora por primera vez, verá el **Panel** (**Hoy**) organizado en torno a siete destinos de aprendizaje principales:

1. **Hoy** (`Dashboard`): su resumen de aprendizaje diario, iniciador de sesión personalizado, corredor de sesión activo y tarjetas para continuar leyendo.
2. **Biblioteca** (`Documentos`): sus documentos, extractos, audiolibros, registro de imágenes e importaciones
3. **Aprende** (`Planes de estudio`): planes de estudio estructurados, sesiones de lectura guiada y aprendizaje de idiomas.
4. **Revisión** (`Revisión`): tarjetas didácticas con repetición espaciada, cola de lectura y modo de desplazamiento
5. **Descubrir** (`RSS`): fuentes inteligentes, podcasts, boletines informativos y el navegador web integrado
6. **Conocimiento** ("Esfera de conocimiento"): Atlas de conocimiento, gráfico de red 2D, Preguntas y respuestas sobre documentos y NotebookLM
7. **Insights** ("Learning Insights"): conocimientos de aprendizaje, progreso de competencias y análisis

### Espacio de trabajo actual y sesiones de aprendizaje personalizadas

En el **Panel**, **Comenzar a aprender** clasifica una sesión localmente y abre la primera actividad. Utilice **Personalizar sesión** para elegir Equilibrado, Exploración libre, Retención de memoria, Preparación para exámenes, Estudio profundo o Personalizado. El presupuesto de la sesión cubre toda la sesión. Cada actividad tiene su propia asignación, que puedes ajustar desde **Opciones de sesión**. Si una actividad termina antes, el plan restante puede utilizar el tiempo liberado.

- **Flexible** mantiene los tiempos sugeridos como aviso. Free Exploration utiliza Flexible de forma predeterminada y comienza en su cola de prioridad.
- **Guiado** muestra el tiempo restante. En el límite de una actividad, puede continuar, extender, pausar o pasar a la siguiente actividad.
- **Estricto** guarda el progreso y avanza en el límite de la actividad. Cuando se agota el presupuesto general, Strict guarda la actividad actual y muestra el resumen de la sesión.

Un bloque de revisión cronometrado cuenta las calificaciones que usted confirma. En el límite, una calificación en vuelo puede finalizar y una tarjeta sin respuesta queda pendiente. El siguiente bloque incremental puede contener lecturas, extractos o medios de la cola, según estén disponibles. La lectura y la reproducción se reanudan a través de la posición guardada de la fuente. Inicie la reproducción de podcasts o audiolibros desde el propio reproductor de la sesión para contar la escucha intencional en segundo plano.

El reloj de la sesión cuenta las lecturas y revisiones visibles hasta el umbral de inactividad o la reproducción activa de la sesión. Se excluyen las pausas, los descansos, los tiempos de inactividad y los intervalos de suspensión del sistema. El tiempo de aprendizaje activo también se rastrea a través de superficies de aprendizaje independientes, incluidos lectores de documentos, reproductores de video, podcasts y audiolibros (con cobertura de reproducción de video doble y soporte de audio de fondo), temporizador de enfoque y creación de extractos o tarjetas didácticas, y se atribuye a eventos de aprendizaje unificados sin revisiones de doble conteo realizadas dentro de una sesión guiada. Utilice los controles de sesión compactos en otras pestañas para pausar, regresar o inspeccionar el trabajo próximo.

Cada sesión guiada se controla localmente en SQLite mientras se ejecuta, preservando la instantánea de configuración de la sesión (preestablecido, perfil y política de sincronización) tal como existía cuando se inició la sesión. Si la aplicación se cierra inesperadamente, el Panel detecta la sesión interrumpida y ofrece reanudarla sin contar dos veces la actividad registrada previamente. Cuando finaliza una sesión, el resumen de finalización muestra el tiempo total de aprendizaje activo, la duración del descanso, el recuento de actividades completadas, las tarjetas revisadas y los resultados por actividad (como *Material completado*, *Tiempo de actividad alcanzado*, *Tiempo de sesión alcanzado*, *Finalizado por el alumno* o *Omitido*), junto con las acciones **Ver detalles de la sesión** y **Ver análisis**. Descartar el resumen nunca elimina la sesión de su historial.

Encuentre la duración predeterminada, la inactividad y el tiempo por perfil en **Configuración → Aprendizaje → Sesiones de aprendizaje guiadas**. Utilice **¿Por qué veo esto?** en el Panel para inspeccionar la recomendación local. Los objetivos de aprendizaje y los proveedores de IA son opcionales.

### Configuración inicial

1. **Elija un tema** - Vaya a Configuración → Apariencia → Tema
   - 147 temas integrados disponibles (26 modernos, 121 heredados)
   - Pruebe "Modern Dark" o "Material You" para una apariencia moderna

2. **Configurar ajustes de revisión** - Ajustes → Aprendizaje → Algoritmo
   - **Algoritmo**: FSRS-7 (programador de producción)
   - **Retención deseada**: 90% (predeterminado): apunta a qué tan bien quieres recordar
   - **Aprender por día**: 20-50 elementos recomendados para principiantes

3. **Configurar categorías** - Configuración → Categorías
   - Crear categorías para diferentes temas (por ejemplo, "Programación", "Ciencias", "Idiomas")
   - Las categorías ayudan a organizar y filtrar sus materiales de aprendizaje.

### Tu primer documento

Importemos su primer documento:

1. Haga clic en **Documentos** en la barra lateral.
2. Haga clic en el botón **Importar** (arriba a la derecha)
3. Elija su método de importación:
   - **Archivo local**: seleccione un archivo PDF, EPUB o de texto
   - **URL**: pega cualquier URL web
   - **Arxiv**: pegue el ID o la URL de un trabajo de investigación
4. Espere el procesamiento
   - Si la segmentación automática está habilitada en Configuración, el documento se dividirá automáticamente en extractos después de la importación.

---

### Novedades del lector y de escritorio

- **Lee desde la cola.** Con la nueva programación de documentos activa, los atajos por defecto son **Alt+1** Continuar más tarde, **Alt+2** Omitir por ahora, **Alt+3** Terminar lectura, **Alt+4** Disponible ahora y **Alt+5** Cambiar fecha. Se pueden cambiar en **Configuración → Atajos**. La vista de programación se actualiza después de la acción; omitir no crea ninguna cita. Las tarjetas conservan su propia escala de valoración.
- **Escucha con Kokoro.** En las versiones de escritorio compatibles, selecciona **Kokoro-82M (Local)** en **Configuración → Texto a voz**. El catálogo v1.0 tiene 54 voces. Escucha una muestra antes de elegir y después inicia la lectura en voz alta en el lector. Plethora utiliza la voz guardada cuando empieza a leer, no al abrir el documento.
- **Usa la edición web cuando te convenga.** La edición de navegador y la de escritorio no tienen las mismas funciones. Si no aparece la opción de abrir o compartir desde el sistema, usa el selector del navegador para abrir el archivo local. Si el navegador no puede recuperar una página, prueba a importar una copia local. Las funciones experimentales y las herramientas nativas no están disponibles en todas las versiones.

---

## Gestión de documentos

### Importar formatos

| Formato | Descripción | Caso de uso |
|--------|-------------|----------|
| **PDF** | Formato de documento portátil | Trabajos de investigación, libros electrónicos, documentación |
| **EPUB** | Publicación Electrónica | Libros, artículos con texto ajustable |
| **Rebaja** | Archivos `.md` | Documentación técnica, notas |
| **HTML** | Paginas web | Artículos, publicaciones de blogs |
| **Anki (.apkg)** | Paquete de mazo Anki | Migrar desde Anki |
| Aplicaciones de aprendizaje heredadas | Exportaciones ZIP | Migrar desde colecciones compatibles de aprendizaje incremental |
| **JSON (.json)** | Archivos de mazos de tarjetas didácticas | Importar mazos con datos de programación |
| **URL** | Cualquier enlace web | Artículos en línea, blogs |
| **Arxiv** | Trabajos académicos | Literatura de investigación |
| **Captura de pantalla** | Captura de pantalla | Capturas rápidas desde cualquier aplicación |

### Importación de documentos

#### Método 1: archivos locales

1. Haga clic en **Documentos** → **Importar**
2. Seleccione **Archivo local**
3. Navegue hasta su archivo y selecciónelo.
4. Plétora:
   - Extraer contenido de texto
   - Calcular el tiempo de lectura y el recuento de palabras.
   - Extraer metadatos (título, autor, etc.)
   - Si la segmentación automática está habilitada (Configuración → Documentos → Proceso automático al importar), divida automáticamente el documento en extractos

#### Método 2: Importación de URL

1. Copie cualquier URL web
2. Haga clic en **Documentos** → **Importar** → **URL**
3. Pega la URL
4. Haga clic en **Importar**
5. Plethora busca y procesa el contenido.

**Sitios compatibles:**
- Artículos de noticias (la mayoría de los sitios principales)
- Publicaciones de blogs
- Páginas de documentación
- Medio, Substack, etc.

#### Método 3: Documentos Arxiv

1. Busque un artículo de Arxiv (por ejemplo, `https://arxiv.org/abs/2301.07041`)
2. Copie la URL o la identificación del documento (`2301.07041`)
3. Haga clic en **Documentos** → **Importar** → **Arxiv**
4. Pegue la URL o ID
5. Plétoras descargas:
   - PDF completo
   - Resumen
   - Autores
   - Fecha de publicación
   - Referencias

#### Método 4: Importación de plataforma JSON

Importe mazos de tarjetas desde archivos JSON que incluyan datos de programación (intervalos, factores de facilidad, historial de revisión).

**Importación a través del Selector de archivos:**

1. Haga clic en **Documentos** → **Importar** → **JSON**
2. Seleccione su archivo de mazo `.json`
3. Plethora crea un documento de mazo e importa todas las cartas, conservando:
   - Programación (intervalos, factores de facilidad, fechas de vencimiento)
   - Revisar el historial (repeticiones, lapsos, tasa de retención)
   - Estados de la tarjeta (nueva, en revisión o suspendida)

**Importación mediante arrastrar y soltar:**

Arrastre un archivo `.json` directamente a la ventana de la aplicación. Si el archivo coincide con el formato de plataforma esperado, se importa automáticamente.

**Formato de cubierta JSON:**

El archivo debe ser un objeto plano que asigne el texto de la pregunta a los datos de la tarjeta:

```json
{
  "¿Cuál es el motor de la célula?": {
    "respuesta": "Las mitocondrias.",
    "asunto": "Biología",
    "deck_name": "Biología celular",
    "factor_facilidad": 2.6,
    "intervalo_días": 7,
    "repeticiones": 3,
    "due_at": "2026-04-20T12:00:00Z"
  }
}
```

**Notas:**
- Cada archivo `.json` crea un mazo. El nombre del mazo proviene del campo `deck_name`.
- Las tarjetas importadas utilizan el algoritmo Plethora Classic de forma predeterminada. Puede cambiar algoritmos después de la importación.
- Dejar caer el mismo archivo dos veces no creará duplicados: se omitirán las tarjetas existentes.
- Las tarjetas marcadas como `known_pile: true` se importan como suspendidas.

#### Esclusa de aire de ingestión y fragmentación previa del capítulo/H2

Al preparar clips entrantes del navegador o documentos largos en **Necesita revisión**, haga clic en **Airlock Triage** para enrutar el material antes de que inunde su cola activa:
- **`[1]` Curso activo de alta prioridad (`P10`)**: Hace cola inmediatamente para estudio urgente.
- **`[2]` Evergreen de baja prioridad (`P65`)**: Programa una ingesta incremental normal.
- **`[3]` Bóveda de solo referencia (`P95`, archivado)**: almacena para referencia/búsqueda sin ingresar a la cola SRS correspondiente.
- **`[C]` Fragmento previo por capítulo/encabezados H2**: divide documentos Markdown (`## ` / `# `) o HTML (`<h2>` / `<h1>`) en secciones secundarias ordenadas que heredan la prioridad de nivel elegida.

**Ejemplo:** Importar un artículo de Markdown de 3 secciones (`## Conceptos básicos del consenso`, `## Elección de líder`, `## Replicación de registros`) con **Pre-fragmento por capítulo/Encabezados H2** habilitado y presionar `1` crea 3 secciones tituladas con Prioridad 10.

### Visor de documentos

Una vez importado, abra cualquier documento para acceder:

**Características del visor:**
- **Navegación de página**: desplazarse por páginas/secciones
- **Zoom**: ajusta el tamaño del texto
- **Pantalla completa**: lectura sin distracciones
- **Buscar**: busque texto dentro del documento
- **Tabla de contenido**: saltar a las secciones (si están disponibles)

**Herramientas de anotación:**
1. **Texto resaltado**: Seleccione texto → Elija color de resaltado
   - Amarillo: Conceptos importantes
   - Verde: Ejemplos
   - Azul: Definiciones
   - Rojo: Puntos críticos
   - Púrpura: Temas relacionados

2. **Crear extracto**: seleccione texto → Haga clic en el botón "Extraer"
   - El extracto aparece en la pestaña Extractos
   - Se puede convertir a tarjeta flash más tarde.

3. **Agregar nota**: seleccione texto → Haga clic en el botón "Nota"
   - Adjunte sus pensamientos/notas
   - Las notas aparecen con extractos.

4. **Preguntas y respuestas divididas acopladas/Creador Cloze (`Ctrl/Cmd + Shift + Q`)**:
   - Abre la creación de preguntas y respuestas o Cloze al lado del lector en lugar de bloquear el pasaje.
   - Utilice **Insertar selección en pregunta** o **Insertar selección en respuesta** para colocar el texto resaltado directamente en el campo activo.

5. **Chip de herencia prioritario y cloze encadenado (`C`)**:
   - La barra de selección muestra la prioridad heredada del documento (`P<N>`). Mantenga presionada la tecla "Shift" y desplácese sobre el chip ("Shift+Wheel") para cambiar la prioridad ±5%.
   - Después de crear un extracto en línea, `ArrowUp`/`ArrowDown` ajusta su prioridad durante 4 segundos.
   - Haga clic en **[C] Cloze** para generar una tarjeta cloze encadenada con una sola pulsación de tecla sin salir del lector.

6. **Margen socrático anclado en la selección (`Ctrl/Cmd + J`) y elegantes respaldos de IA**:
   - Resalte un pasaje y presione `Ctrl/Cmd + J` (o haga clic en **⌘J Socratic**) para abrir un hilo de IA en línea anclado a su cita.
   - Haga clic en **Convertir explicación en extracto** o **Convertir en tarjeta didáctica** para guardar cualquier explicación de IA con un solo clic.
   - Si su LLM local o remoto está fuera de línea o se agota el tiempo de espera, **Graceful AI Fallback** conserva su cotización y aviso y ofrece **Retroceso al extracto manual** o **Reintentar con un contexto más pequeño (50%)**.

7. **Vista desglosada de tablas, matemáticas y códigos**:
   - Pase el cursor sobre cualquier `<table>`, ecuación `.katex-display` o bloque `<pre><code>` amplio (en Markdown, EPUB o Extracts) y haga clic en **Vista de grupos** para abrir un modal aislado de panorámica y zoom `0.5x–3.0x` (`+`, `-`, `0` para restablecer, `Esc` para cerrar).

8. **Minimapa del metro**:
   - Active **Mapa del metro** en la barra lateral de Extractos para ver secciones del documento y extractos codificados por colores según el estado de dominio.

### Organización del documento

**Categorías:**
- Asignar cada documento a una categoría.
- Filtrar documentos por categoría
- Las categorías heredan extractos y tarjetas.

**Etiquetas:**
- Agregar etiquetas personalizadas a los documentos
- Utilice etiquetas para organización entre categorías
- Ejemplos: `#urgente`, `#investigación`, `#tutorial`

**Buscar:**
- Búsqueda de texto completo en todos los documentos.
- Filtrar por categoría, etiquetas, rango de fechas
- Ordenar por título, fecha, recuento de palabras

---

## El sistema de aprendizaje

### Entendiendo FSRS-7

**FSRS-7** (Programador de repetición espaciada libre, versión 7) es el programador de tarjetas didácticas de producción de Plethora. Amplía versiones anteriores de FSRS con un modelo de memoria de **rastreo dual**:

1. **Estado de memoria de doble traza**: Cada tarjeta rastrea dos trazas de estabilidad: una **raza lenta** (`stability`) para la retención a largo plazo y una **raza rápida** (`stability_fast`) para la dinámica de recuperación a corto plazo. La **Recuperabilidad** se calcula a partir de una combinación de ambos rastros, no de un único valor de estabilidad por sí solo.
2. **Tiempo transcurrido fraccional**: los intervalos entre revisiones del mismo día y de días parciales se modelan con precisión (no se redondean a días completos), por lo que los intervalos después de intervalos cortos son más precisos.
3. **modelo de 34 parámetros**: utiliza el vector de peso FSRS-7; el optimizador personal puede ajustarlos a su historial de revisiones cuando tenga suficientes datos.
4. **Clasificaciones de cuatro botones**: Nuevamente / Difícil / Bueno / Fácil (calificaciones 1 a 4) con intervalos de vista previa para cada opción.

**Métricas clave:**
- **Estabilidad** (trazo lento): intensidad de la memoria de horizonte largo (mayor = más estable)
- **Estabilidad (rápida)** (rastreo rápido): dinámica de recuperación de horizonte corto combinada con el rastreo lento
- **Dificultad**: qué tan difícil es el elemento para ti (escala de 1 a 10)
- **Recuperabilidad**: probabilidad actual de recuperación (0–100%), derivada del modelo de doble seguimiento

### Entendiendo SM-18

**SM-18** es el programador de la generación anterior de la familia. Representa una evolución significativa con respecto a SM-2, al introducir el modelado de estabilidad de la memoria y un enfoque basado en datos para el cálculo de intervalos.

SM-18:

1. **Modelos que olvidan exponencialmente**: utiliza la fórmula `R = 0,9^(t/S)` para calcular la recuperabilidad: la probabilidad de que recuerdes un elemento en el momento `t` dada su estabilidad `S`
2. **Seguimiento de la dificultad de forma independiente**: mantiene un valor de dificultad `D ∈ [0, 1]` para cada elemento, actualizado mediante una fórmula de promedio final que responde mejor con cada repetición.
3. **Utiliza una matriz SInc 3D**: busca el factor de aumento de estabilidad en una matriz de 21 × 21 × 21 indexada por dificultad, estabilidad y recuperabilidad agrupadas; este es el núcleo de la inteligencia del SM-18.
4. **Maneja los lapsos con gracia**: en caso de falla, reduce la estabilidad en un factor de 0,87 (dividido por los lapsos acumulados) y reinicia el contador de repeticiones, pero conserva la estimación de dificultad.
5. **Calcula intervalos a partir de la estabilidad**: deriva el siguiente intervalo de revisión a partir del objetivo de retención deseado: `intervalo = S × ln(1-FI) / ln(0,9)`

**Métricas clave:**
- **Estabilidad (S)**: cuánto tiempo persiste un recuerdo antes de descomponerse (medido en días)
- **Dificultad (D)**: un valor de 0 (más fácil) a 1 (más difícil), actualizado mediante una combinación de promedio final después de cada revisión.
- **Recuperabilidad (R)**: probabilidad de recuperación actual, calculada como `0,9^(transcurrido/S)`
- **SInc**: El factor de aumento de estabilidad se obtuvo de la matriz de 9261 entradas: cuánto crece la estabilidad después de cada revisión exitosa.
- **Lapsos**: Recuento de fallos, que penalizan la estabilidad futura en lapsos posteriores

### Entendiendo SM-20 y el campo de los algoritmos

La opción **SM-20** de Plethora es un **Algorithm Arena**: una implementación de conjunto independiente que ejecuta **cinco** algoritmos de repetición espaciada en paralelo en cada tarjeta didáctica y combina sus predicciones en un solo programa (a diferencia del modo SM-20 de un solo núcleo puro). Los cinco competidores, con los pesos de mezcla predeterminados con los que comienzan:

| Ranura | Modelo | Peso predeterminado | ¿Aprende cómo? |
|------|-------|---------------:|-------------|
| 1 | **SM-2** | 6% | Fijo |
| 2 | **SM-15** | 14% | Continuamente, en cada revisión |
| 3 | **SM-19** | 45% | Continuamente, en cada revisión |
| 4 | **SM-20** (el kernel de curva de olvido "M4" de 35 parámetros) | 25% | Bajo demanda, a través del botón Optimizar |
| 5 | **FSRS** | 10% | Bajo demanda, a través del botón Optimizar |

**Cómo funciona la combinación.** Cada modelo produce de forma independiente una estimación de estabilidad para la tarjeta; la Arena toma un promedio ponderado y deriva el siguiente intervalo a partir de ahí. Los pesos no son fijos: se **adaptan a ti**. Cada vez que revisas una tarjeta cuya revisión anterior fue hace al menos un día, Arena califica la predicción *anterior* de cada modelo en comparación con lo que realmente sucedió (recordaste u olvidaste) y empuja los pesos hacia los modelos que te han estado prediciendo mejor. Ningún modelo se elimina por completo, por lo que un modelo que arranca lentamente puede recuperarse.

**Dos formas de aprender:**

1. **Automáticamente, en cada revisión**: el optimizador SM-15 y las matrices SM-19 se actualizan inmediatamente y los pesos de combinación cambian. Esto comienza con su primera revisión. Puedes verlo en Configuración → Aprendizaje: el panel **Pesos de Arena** muestra el porcentaje actual de cada modelo y, una vez que tengas suficientes reseñas puntuadas, una **Métrica R** (cuánto mejor es la predicción combinada que SM-19 solo).
2. **Bajo demanda, al hacer clic en Optimizar**: dos de los cinco competidores (el kernel SM-20 y FSRS) se pueden incluir en su historial de reseñas personal. Estos ajustes están respaldados por una cantidad mínima de datos (aproximadamente varios cientos de revisiones espaciadas por días) y una verificación de validación retenida: un ajuste solo se acepta si realmente supera los valores predeterminados enviados en las revisiones que el ajuste no ha visto. Hasta entonces, los botones Optimizar informan "Aún no hay suficiente historial de revisión" y esos dos modelos siguen usando sus parámetros predeterminados.

**Por qué puede decir que no ha comenzado a entrenar.** Solo las revisiones espaciadas al menos **con un día de diferencia** transmiten la señal: las primeras revisiones y las nuevas revisiones el mismo día no le dicen nada a la Arena (cada modelo predice correctamente lo que recordarás), por lo que no cuentan para el total de puntos. Si solo tienes un puñado de cartas, espera que los pesos de la Arena permanezcan cerca de sus valores predeterminados y que la Métrica R permanezca oculta hasta que esas cartas comiencen a aparecer en intervalos de escala de días. Esto es lo esperado, no un error.

**Métricas clave:**
- **Estabilidad (S)**: la estimación de cada modelo de cuánto tiempo persiste la memoria (días); la Arena combina estos.
- **Dificultad (D)**: estimación de la dificultad del ítem de cada modelo.
- **Pesos de arena**: los porcentajes de combinación en vivo por modelo, que se muestran en la configuración de aprendizaje.
- **R-Metric**: mejora relativa de la mezcla con respecto a SM-19 solo, calculada sobre una ventana decreciente de sus revisiones.

**En qué se diferencia SM-20 (Algorithm Arena) de FSRS-7:**
- FSRS-7 es el programador de producción único y la única opción que se muestra en la configuración de Aprendizaje.
- SM-20 (Algorithm Arena) es un conjunto experimental heredado que enfrenta cinco algoritmos entre sí y permite que sus propios datos elijan la combinación (mientras que el modo Pure SM-20 ejecuta solo el kernel M4 directamente). Permanece en el código base para la investigación, pero está oculto al selector del programador.

#### Elección de un horizonte de memoria después de una revisión del SM-20

En **Configuración → Aprendizaje → Campo de algoritmos → Después de cada calificación**, elija cuántos detalles de programación desea:

- **Mantener el flujo (recomendado)** confirma la selección ponderada de Arena inmediatamente y pasa a la siguiente carta. Este es el valor predeterminado.
- **Mostrar la Arena** hace una pausa después de una calificación elegible y abre **Memory Horizon**, con tu respuesta aún visible mientras los cinco modelos muestran dónde colocarían la siguiente revisión.

La misma opción compacta aparece debajo de los seis controles de calificación SM-20, por lo que la siguiente calificación puede usar un modo diferente sin salir de la revisión. Ambos modos ejecutan y entrenan los mismos cinco modelos de colección; esta configuración cambia sólo si realiza la elección final del intervalo. El paso de decisión sigue limitado a revisiones normales de tarjetas didácticas SM-20; la lectura de documentos, el modo intensivo, otros algoritmos y el **Modo SM-20 puro** mantienen su flujo de programación directa existente.

- **Arena Pick** está seleccionado de forma predeterminada. Es la recomendación ponderada y suele ser la mejor opción cuando quieres que la Arena decida.
- **SM-2, SM-15, SM-19, SM-20 y FSRS** te permiten seguir deliberadamente la propuesta exacta de un modelo para esta revisión. Elegir uno no le da a ese modelo un peso de votación adicional; Las ponderaciones futuras continúan aprendiendo solo de la precisión de la predicción.
- **Personalizado** acepta una cantidad y una unidad o una posición en la lente de tiempo logarítmica. Los límites mostrados protegen contra programaciones no válidas y la fecha de vencimiento exacta se actualiza antes de que usted confirme.
- **Por qué este intervalo** amplía las propuestas, los pesos actuales y el rango de Arena. El rango es el intervalo del más antiguo al más reciente propuesto por los cinco modelos, no un intervalo de incertidumbre o de confianza.

No se confirma nada hasta que presiona **Programar para...**. Si la vista previa se vuelve obsoleta o falla al guardar, la tarjeta permanece en su lugar y se conservan su calificación y selección para que pueda volver a intentarlo de manera segura. **Volver a calificación** descarta la calificación pendiente y te permite elegir nuevamente.

Controles del teclado mientras Memory Horizon está abierto:

| Clave | Acción |
|-----|--------|
| `←` / `→` | Explora propuestas en orden temporal |
| `1`–`5` | Seleccione SM-2, SM-15, SM-19, SM-20 o FSRS |
| `A` | Seleccionar Arena Elegir |
| `M` | Seleccione Personalizado |
| `Entrar` o `Espacio` | Confirmar el horario mostrado |
| `Escape` | Volver a la calificación |

En la revisión de audio manos libres, Plethora confirma automáticamente Arena Pick para que la reproducción pueda continuar, incluso cuando se selecciona **Mostrar la Arena** para revisiones visuales. La revisión sigue siendo recuperable si esa confirmación automática falla.

### Programa de lectura de documentos (lectura incremental)

La continuación de lectura programa cuándo un documento completo es elegible para regresar a la cola de lectura. Es una política de calendario y prioridades, no un modelo de memoria. El programador de aprendizaje que haya elegido aún maneja tarjetas didácticas y extractos calificados de forma independiente. No hay calificación de recuperación de documentos, actualización de estabilidad de FSRS ni evento de capacitación con tarjetas didácticas cuando deja de leer.

Si el botón de actualización está disponible, abra **Cola → Cola de lectura** y elija **Actualizar la programación de documentos**. Confirme la copia de seguridad local y luego abra una nueva sesión de lectura. Es posible que las bibliotecas que no se hayan actualizado aún muestren las clasificaciones de documentos anteriores. Una vez actualizado, abra **Cola → Programación** para ver las fechas de lectura guardadas. No es necesario reiniciar después de una decisión de lectura.

#### Qué hacen las acciones del lector

- **Continuar más tarde**: Guarda tu posición si el lector puede capturarla y marca el documento para reanudarlo. Si ya tiene una fecha de lectura futura, la conserva. Si no, se programa para el comienzo de mañana en la zona horaria actual. Se usa el día del calendario, no 24 horas desde el clic, y repetir la acción no alarga el intervalo automáticamente.
- **Omitir por ahora**: Conserva la fecha y la prioridad guardadas. Quita la marca de reanudación y bloquea las sugerencias automáticas hasta el comienzo de mañana. Hasta el comienzo del séptimo día después de la acción, el documento pierde precedencia al elegir por prioridad, aunque puede aparecer antes en el turno equitativo. Omitirlo no añade una fecha a la programación.
- **Cambiar fecha**: Reemplaza la fecha existente, borra la omisión y la despriorización y crea una invitación para reanudar. Elija hoy, mañana, con tres o siete días de anticipación, o una fecha personalizada cuando se le ofrezca. Hoy elimina inmediatamente una retención futura. No se aceptan fechas pasadas.
- **Terminar lectura** / **Restaurar lectura**: Mantenga el documento en su biblioteca, pero exclúyalo de las ofertas de lectura automática. Restaurar la lectura borra el indicador de hecho sin borrar la fecha existente ni el estado de reanudación.

#### Elegibilidad, zonas horarias y prioridad

Un documento debe estar activo, en alcance, disponible y pasado tanto su fecha programada como cualquier retención temporal antes de que pueda ofrecerse automáticamente. Se excluye el material realizado, archivado, descartado, suspendido o eliminado. Tener la prioridad más alta no mueve un documento futuro a una cola de solo vencimiento. Abrir un elemento de su biblioteca no es lo mismo que aceptar una sugerencia de cola automática.

Una fecha programada tiene tres partes: el día calendario elegido, su zona horaria y el instante exacto en el que el artículo se vuelve elegible. El programador utiliza el primer instante válido de ese día civil, incluidas las transiciones de horario de verano. El calendario muestra la fecha guardada, no la retención temporal. Se rechaza una fecha manual que no existe en la zona horaria elegida.

#### Cómo se ordenan las sugerencias de cola automáticas

En modo adaptativo, las sugerencias automáticas de documentos alternan Reanudar, Turno equitativo y Prioridad. Son turnos del planificador de documentos; en una sesión mixta, no implican que uno de cada tres elementos sea un documento.

- **Reanudar:** Prefiere una marca de reanudación pendiente de un documento disponible que no esté relegado. Gana la fecha de disponibilidad más temprana y, en caso de empate, la marca más antigua. Si no hay ninguna, se intenta Prioridad y después Turno equitativo.
- **Turno equitativo:** Elige el documento disponible con el turno de rotación más antiguo, sin tener en cuenta la prioridad ni la relegación de siete días. Así también se ofrecen documentos de baja prioridad.
- **Prioridad:** Elige el documento disponible con la mayor prioridad guardada, de 0 a 100. Los empates se resuelven por el turno de rotación más antiguo y luego por el identificador del documento. Los documentos relegados temporalmente no compiten aquí. Si no hay ninguno, se usa el Turno equitativo.

El turno de rotación registra el lugar del documento. Previsualizar candidatos, precargar el lector o intentar abrir un archivo sin éxito no consume un turno. Si el documento sugerido se abre en el lector activo, se renueva su turno y avanza la rotación. La marca de reanudación sin usar se consume, con independencia del grupo que haya elegido el documento.

**Strict Manual** ordena los elementos disponibles por su prioridad guardada, de 0 a 100, sin alternar Reanudar, Turno equitativo y Prioridad. Los empates se ordenan por fecha de vencimiento, tipo de elemento e identificador. Se siguen aplicando los filtros y los límites de fecha. El modo no cambia el cálculo de la fecha de lectura ni del intervalo de las tarjetas.

#### Deshacer y un ejemplo trabajado

Deshacer restaura el campo de programación afectado si no se ha modificado desde entonces. No rebobina la posición del lector ni borra un giro que ya fue grabado.

Ejemplo: el lunes, **Continuar más tarde** normalmente programa el martes. Si ya habías elegido el viernes, se conserva el viernes. **Omitir por ahora** no sustituye el viernes por el martes; bloquea las sugerencias automáticas el resto del lunes y relega el documento temporalmente. Para adelantarlo, usa **Cambiar fecha** y elige hoy.

#### La matemática de la programación

Para un documento, sea `p_i` su prioridad guardada, `g_i` su instante de lanzamiento programado, `s_i` su retención de omisión temporal, `q_i` su exclusión temporal de la selección basada en prioridad, `T_i` su ticket de rotación y `r_i` su marcador no utilizado para regresar a un documento. Utilice infinito negativo para un tiempo ausente. El ticket de rotación y el marcador se clasifican lexicográficamente por reloj lógico, identificador de dispositivo y luego número de secuencia. No son marcas de tiempo de relojes de pared.

Sea `B_Z(d)` el primer instante del día civil `d` en la zona horaria `Z`. Para una acción en el día local `d_0`, Continuar mantiene `g_i` si es en el futuro; de lo contrario, configura `g_i` al inicio del día siguiente. Omitir deja el `g_i` y la prioridad sin cambios, borra el marcador y establece la retención y la exclusión de la siguiente manera. Cambiar fecha establece `g_i` en el día seleccionado. Continuar y Cambiar fecha eliminan ambas restricciones temporales y crean un nuevo marcador.

$$\mathrm{Continue}:\ g_i^{\prime}=\begin{cases}g_i & g_i>t\\ B_Z(d_0+1) & g_i\le t\end{cases}$$

$$\mathrm{Skip}:\ (s_i^{\prime},q_i^{\prime})=(B_Z(d_0+1),B_Z(d_0+7))$$

En el momento `t`, deje que `a_i(t)` sea verdadero si el documento está activo, activo, permitido en este alcance de cola, no tiene ninguna reparación sin resolver y no se ha visto ni marcado como fallido para esta ejecución. La elegibilidad es la expresión booleana siguiente. Llegar a una fecha no suma puntos de prioridad.

$$E_i(t)=a_i(t)\ \land\ \bigl[t\ge\max(g_i,s_i)\bigr]$$

$$P_i(t)=E_i(t)\ \land\ [t\ge q_i]$$

Elija el primer grupo elegible no vacío que se muestra para la fase actual. Dentro de ese grupo, tome la tupla más pequeña en orden lexicográfico: compare el primer elemento, luego el segundo si está empatado, y así sucesivamente. `i` es el ID del documento, el desempate final.

| Grupo | Condición | Clave de orden, ascendente |
| --- | --- | --- |
| Reanudar | Disponible, no relegado, marca sin usar | `(g_i, r_i, i)` |
| Turno equitativo | Disponible | `(T_i, i)` |
| Prioridad | Disponible, no relegado | `(-p_i, T_i, i)` |

| Fase | Primer grupo no vacío |
| --- | --- |
| R | Reanudar → Prioridad → Turno equitativo |
| F | Turno equitativo |
| P | Prioridad → Turno equitativo |

$$R\to F\to P\to R$$

Una activación correcta en el lector visible avanza la fase una sola vez, asigna un turno nuevo y registra el documento como visto en ese recorrido. Consume su marca de reanudación pendiente incluso si fue elegido en el turno equitativo o por prioridad. La fase corresponde al ámbito de la cola. La vista previa simula pasos sin guardarlos. Una activación fallida u obsoleta no consume ningún turno. Un ámbito nuevo empieza en R; un recorrido nuevo en el mismo ámbito no reinicia la fase. Repetir exactamente una solicitud ya aplicada no vuelve a avanzar la fase.

#### Reproducir una pasada por la cola

Ejemplo: ahora es martes a las 09:00. A tiene un marcador pendiente, B se saltó el lunes, C y D empatan en 85, y E no vence hasta el jueves. Para facilitar la lectura, la columna del ticket muestra sólo el reloj lógico; los demás componentes no afectan este ejemplo.

| Documento | Prioridad | Turno | Disponibilidad programada | Fin de la pausa | Excluido de prioridad hasta | Marca de reanudación sin usar |
| --- | --- | --- | --- | --- | --- | --- |
| A | 20 | 40 | lun. 00:00 | — | — | sí |
| B | 10 | 5 | — | mar. 00:00 | próx. lun. 00:00 | no |
| C | 85 | 30 | — | — | — | no |
| D | 85 | 20 | — | — | — | no |
| E | 100 | 1 | jue. 00:00 | — | — | no |

Desde R, el orden es **A → B → D → C**. A gana en Reanudar. El martes B vuelve a estar disponible y tiene el turno más antiguo de los restantes: se elige en el turno equitativo aunque aún no compite por prioridad. D y C empatan, pero D tiene el turno más antiguo y gana en P. En la siguiente R no quedan marcas de reanudación sin usar, por lo que se elige C por prioridad. E todavía no está disponible.

En **Strict Manual**, compare la siguiente tupla en lugar de etapas cíclicas. El signo menos clasifica primero las prioridades más altas. Una fecha faltante es infinito positivo para este tipo, por lo que se clasifica en último lugar entre prioridades iguales. Esto no pasa por alto la elegibilidad ni los filtros.

$$\bigl(-p_i,\operatorname{due}_i,\operatorname{type}_i,i\bigr)$$

### Sistema de calificación

During reviews, rate each item based on your recall:

| Calificación | Etiqueta | Descripción | Intervalo típico |
|--------|-------|-------------|------------------|
| **1** | Otra vez | Apagón completo | ~10 minutos |
| **2** | Duro | Recordado con importante esfuerzo | 1-2 días |
| **3** | Bueno | Recordado con un poco de pensamiento | 5-7 días |
| **4** | Fácil | La recuperación fue fácil | 10-14 días |

**Intervalos de vista previa:**
Before rating, Plethora shows you exactly when each card will appear next for all four rating options. ¡Utiliza esto para optimizar tu agenda!

### Tipos de tarjetas

#### 1. Tarjetas didácticas básicas
Tarjetas anverso/reverso simples

**Anverso:** ¿Cuál es la capital de Francia?
**Volver:** París

**Ideal para:** Hechos, definiciones, vocabulario

#### 2. Eliminación de cloze
Estilo para rellenar espacios en blanco

**Texto:** La capital de {{Francia}} es París.

**Se muestra como:** La capital de _____ es París.

**Ideal para:** Aprendizaje contextual, relaciones

#### 3. Tarjetas de preguntas y respuestas
Parejas de preguntas y respuestas

**P:** Explique la diferencia entre TCP y UDP.
**R:** TCP está orientado a la conexión con entrega garantizada; UDP no tiene conexión y no tiene garantías.

**Ideal para:** Conceptos, explicaciones

#### 4. Oclusión de imagen
Ocultar partes de una imagen (diagramas, tablas)

**Mejor para:** Anatomía, mapas, diagramas

**Autoría manual:** Pase el cursor sobre una imagen en cualquier documento y haga clic en **Crear tarjeta de oclusión de imagen** para abrir el editor de oclusión. Dibuje una región arrastrándola por la imagen, luego muévala arrastrándola dentro de la región, cambie su tamaño mediante los controladores de las esquinas, vuelva a etiquetarla en el panel de región o elimínela (botón o tecla Eliminar). Debe tener al menos una región para guardar; de lo contrario, se rechazará el guardado.

**Las propuestas de IA se pueden corregir:** Cuando la IA propone regiones de oclusión, el editor abre las opciones precargadas. Ajuste, agregue o elimine regiones antes de guardar; Si el modelo devuelve regiones inutilizables, se fijan a la imagen y se abre el editor para que puedas dibujarlas manualmente; una tarjeta sin regiones utilizables nunca se guarda en silencio.

### Creando tarjetas

#### De extractos

1. Mientras lee, seleccione texto importante
2. Haga clic en **Extraer** para crear un extracto.
3. En la pestaña **Extractos**, revisa tus extractos.
4. Haga clic en **Crear tarjeta** en cualquier extracto.
5. Elija el tipo de tarjeta (Flashcard, Cloze, Q&A)
6. Edite el contenido de la tarjeta.
7. Haga clic en **Guardar**

¡La tarjeta ya está programada para revisión!

#### Creación manual

1. Haga clic en **Cola** → **Agregar elemento**
2. Elige el tipo de tarjeta
3. Ingrese el contenido del anverso/reverso
4. Seleccione categoría
5. Haga clic en **Crear**

#### Generación impulsada por IA

Si tienes IA configurada:

1. Seleccione un extracto o sección del documento.
2. Haga clic en **Generar Tarjetas**
3. La IA creará varias tarjetas automáticamente
4. Revise y edite según sea necesario
5. Guarda los mejores

---

## Gerente de cubierta

**Deck Manager** es una vista de pantalla completa para explorar, inspeccionar y editar tus mazos de tarjetas didácticas y sus tarjetas. Ábralo desde el botón **Deck Manager** en la página de inicio de Revisar.

### Plataformas de navegación

- La barra lateral izquierda enumera todos tus mazos con recuentos de cartas e indicadores de vencimiento hoy.
- Haga clic en un mazo para expandirlo; solo se expande un mazo a la vez.
- Los filtros de etiquetas para cada mazo se muestran como pequeñas píldoras debajo del nombre del mazo.

### Lista de tarjetas

Cuando se expande un mazo, sus cartas aparecen en una lista desplazable virtualizada. Cada fila de tarjetas muestra:

- **Insignia estatal**: codificado por colores: azul (Nuevo), naranja (Aprendizaje), verde (Revisión), rojo (Reaprendizaje)
- **Vista previa de la pregunta**: hasta 80 caracteres
- **Fecha de vencimiento** — etiqueta relativa (Hoy, Mañana, 5 días, vencido)
- **Dificultad** — 1–10 mini barra de progreso
- **Intervalo**: intervalo de revisión actual en días
- **Recuento de reseñas**: cuántas veces se revisó la tarjeta
- **Indicador de sanguijuela**: ícono de advertencia amarillo para tarjetas con más de 5 lapsos

### Clasificación y filtrado

**Ordenar** tarjetas por fecha de vencimiento, estado, dificultad, intervalo, recuento de revisiones o lapsos. Haga clic en un botón de clasificación nuevamente para alternar entre ascendente y descendente.

**Filtrar** por:
- **Estado**: nuevo, aprendizaje, revisión, reaprendizaje
- **Estado de vencimiento**: Vencimiento hoy, Vencido, No vencido

**Busca** por texto de pregunta o nombre de etiqueta usando la barra de búsqueda en la parte superior.

### Editor de tarjetas en línea

Haga clic en cualquier fila de tarjeta para expandir un editor en línea debajo de ella:

- Edite **pregunta**, **respuesta** y **etiquetas** directamente; no se necesita modal.
- **Tarjetas de cierre** muestran el texto de cierre con rangos de eliminación resaltados.
- **Tipos de tarjetas complejos** (opción múltiple, oclusión de imagen) muestran una vista previa de solo lectura con un enlace "Editar en Studio".
- Alternar **Suspender/Reanudar** con un solo clic.
- Los cambios se guardan con **actualizaciones optimistas**: la interfaz de usuario se actualiza instantáneamente y se revierte si falla el guardado.

### Panel de estadísticas de mazo

La barra lateral derecha muestra estadísticas del mazo ampliado:

- **Vence hoy** — recuento de tarjetas vencidas ahora
- **Tasa de retención**: estimación basada en el índice de retraso
- **Dificultad media** — en todas las cartas del mazo
- **Recuento de sanguijuelas**: tarjetas con más de 5 lapsos (haz clic para filtrar solo por sanguijuelas)
- **Desglose de madurez**: barra apilada que muestra la distribución de tarjetas Nuevo/Aprendizaje/Joven/Maduro
- **Previsión de 7 días**: minigráfico que muestra los recuentos vencidos proyectados para la próxima semana
- **Estado de la memoria FSRS**: estabilidad y dificultad promedio con un indicador de estado codificado por colores

### Operaciones masivas

Seleccione varias tarjetas usando las casillas de verificación, luego use la barra de herramientas de acciones masivas:

- **Suspender/Reanudar** — suspensión de alternancia por lotes
- **Eliminar**: elimina las tarjetas seleccionadas (con confirmación)
- **Volver a etiquetar**: agregue o elimine etiquetas en todas las tarjetas seleccionadas a la vez

### Atajos de teclado

| Clave | Acción |
|-----|--------|
| `Escape` | Contraer el editor en línea o contraer la plataforma expandida |

---

## Proceso de revisión

### Iniciar una sesión de revisión

1. Haga clic en **Revisar** en la barra lateral.
2. Ver las tarjetas que vencen hoy (y las próximas)
3. Haga clic en **Iniciar revisión** para comenzar.

### Revisar interfaz

**Visualización de tarjeta:**
- Se muestra el frente de la tarjeta (pregunta o mensaje)
- Presione **Espacio** o haga clic para revelar la respuesta
- La respuesta aparece a continuación.

**Sesiones de Repaso Mixtas (Tarjetas + Documentos):**
- Las sesiones de revisión pueden incluir **elementos de aprendizaje** y **documentos** que deben leerse.
- Cuando aparece un documento, puedes abrirlo directamente desde la tarjeta de sesión.
- En una biblioteca actualizada, utilice los controles de lectura para documentos completos, no los botones de clasificación de tarjetas didácticas. Las fechas de lectura se rastrean por separado y no entrenan el programador de tarjetas.

**Interfaz de calificación:**
Después de revelar la respuesta, aparecen cuatro botones de calificación:

```
[Otra vez] [Difícil] [Bueno] [Fácil]
  ~10m ~2d ~7d ~14d
```

Cada botón muestra la **próxima fecha de revisión**: ¡esta es la función **Intervalo de vista previa**!

**Acciones de recuperación (Revisar inspector de cola):**
Úselos cuando el cronograma de un elemento de aprendizaje necesite un empujón rápido:

- **Comprimir intervalos**: acerca la siguiente revisión (intervalo más corto).
- **Reprogramar inteligentemente**: mueva el elemento a "vencimiento ahora".
- **Frecuencia de degradación**: elimina la siguiente revisión (intervalo más largo).

Estas acciones se aplican a **elementos de aprendizaje únicamente** y actualizan el cronograma inmediatamente.

### Atajos de teclado (modo de revisión)

| Clave | Acción |
|-----|--------|
| `Espacio` | Mostrar respuesta |
| `1` | Califica "Otra vez" |
| `2` | Califica "Difícil" |
| `3` | Califica "Bueno" (predeterminado recomendado) |
| `4` | Califica "Fácil" |
| `Ctrl+Entrar` | Mostrar respuesta |
| `Ctrl+1/2/3/4` | Calificar sin mostrar respuesta |
| `Esc` | Pausar/finalizar sesión |
| `Ctrl+E` | Editar tarjeta actual (aún no implementada) |
| `Ctrl+D` | Eliminar tarjeta actual (también se usa globalmente para "Ir al panel") |

### Gestión de sesiones

**Revisar características de la sesión:**
- **Barra de progreso**: muestra las tarjetas restantes
- **Seguimiento del tiempo**: muestra la duración de la sesión
- **Temporizador de descanso**: Opcional rompe cada N cartas
- **Límites de sesión**: establezca tarjetas máximas o tiempo por sesión

**Finalizar una sesión:**
- Haga clic en **Finalizar** cuando haya terminado
- O establecer un límite (Configuración → Revisar → Límites de sesión)
- Las tarjetas sin terminar deben entregarse para la próxima sesión.

### Estrategias de revisión

#### Rutina de revisión diaria

1. **Sesión matutina** (15-30 min)
   - Tarjetas de revisión que deben entregarse al día siguiente
   - Centrarse en elementos más difíciles

2. **Sesión vespertina** (15-30 min)
   - Tarjetas de revisión agregadas durante el día.
   - Crea nuevas tarjetas a partir de la lectura.

#### Gestión del trabajo pendiente

Si tiene muchas tarjetas vencidas (>100):

1. **Céntrese en tarjetas nuevas**: limite la revisión a 20-30 por día
2. **Usa filtros**: revisa por categoría (no abrumes)
3. **Cram Sessions**: sesiones de puesta al día los fines de semana
4. **Ajustar retención**: reducir temporalmente al 85% (menos revisiones)

#### Cómo lidiar con las cartas "Otra vez"

Las tarjetas clasificadas como "Otra vez" reaparecen rápidamente (10 min). Estrategias:

- **Reaprendizaje Inmediato**: Revisar nuevamente las tarjetas dentro de la misma sesión
- **Sesión separada**: revise nuevamente las tarjetas más tarde durante el día
- **Comprensión de problemas**: si hay muchas respuestas en contra, es posible que la tarjeta esté mal escrita

---

## Gestión de colas

### Entendiendo la cola

La **Cola** contiene todos los elementos programados para revisión, organizados por:

- **Fecha de vencimiento**: los artículos que vencen antes aparecen primero
- **Prioridad**: prioridad establecida por el usuario (0-100)
- **Categoría**: Área temática
- **Tipo de tarjeta**: Flashcard, cloze, etc.

### Vistas de cola

#### Vista pendiente
Muestra los artículos vencidos hoy y vencidos, ordenados por hora de vencimiento

#### Vista programada
Muestra todos los elementos programados, incluidas revisiones futuras

#### Nueva vista
Muestra tarjetas recién creadas que aún no se han revisado

#### Posponer automáticamente
En Configuración de aprendizaje, habilite **Posponer automáticamente al inicio de la sesión** para reprogramar elementos vencidos elegibles cuando Plethora inicie una nueva sesión de la aplicación. Se ejecuta una vez por sesión, distribuye elementos durante los siguientes 30 días calendario locales y muestra un resumen sin bloqueo. Se conservan el historial de revisión y el estado de la memoria; manual Posponer Todo permanece disponible.

### Operaciones en cola

**Filtrado:**
- Por categoría (por ejemplo, "Mostrar sólo programación")
- Por tipo de tarjeta (por ejemplo, "Mostrar sólo tarjetas Cloze")
- Por rango de prioridad (por ejemplo, "Mostrar prioridad 80+")

**Clasificación:**
- Fecha de vencimiento (predeterminada)
- Prioridad
- Dificultad
- Aleatorio (para variedad)

**Acciones masivas:**
1. Seleccione varios elementos (casillas de verificación)
2. Elige la acción:
   - **Cambiar categoría**: pasar a una categoría diferente
   - **Establecer prioridad**: prioridad de actualización masiva
   - **Suspender**: Ocultar temporalmente de las reseñas
   - **Eliminar**: Eliminar permanentemente

### Extractos de lectura

Las filas de extracción en la cola abren un **lector de extractos** dedicado: el texto del extracto es el tema, no el documento fuente. Desde el lector podrás:

- Lea el contenido completo del extracto (HTML enriquecido cuando se conserva, texto sin formato en caso contrario)
- **Califíquelo** (Otra vez / Difícil / Bueno / Fácil): la cola se actualiza inmediatamente con el nuevo cronograma, no es necesario recargar
- **Documento de código abierto** para volver al visor de documentos en la tarjeta resaltada del extracto. Si el documento fuente ya no se puede cargar, el botón se desactiva con una explicación.
- **Visita de contexto fantasma (`Alt`-mantener)**: mantenga presionada la tecla `Alt` (o haga clic en el botón de vista contextual) mientras revisa un extracto para obtener una vista previa de los párrafos circundantes del documento principal sin salir de la cola.
- **Barra de clasificación de fin de elemento**: en la parte inferior de un extracto, utilice acciones de clasificación rápidas (`Mantener`, `Posponer`, `Archivar`) para deshacerse de pasajes terminados o de bajo valor.

### Modos de sesión en cola, higiene y ergonomía móvil

- **Zen vs. Densidad de arquitecto (`Ctrl/Cmd + \`)**: alterna globalmente entre el modo **Zen** (superficie de lectura/revisión limpia con telemetría de programación oculta) y el modo **Arquitecto** (estabilidad completa de FSRS, dificultad y telemetría de intervalo visibles).
- **Encabezado de sesión unificado y píldora de procedencia**: cambie entre pedidos **Adaptable** y **Manual estricto** directamente desde el encabezado de la sesión y haga clic en la píldora de procedencia para saltar al documento fuente del elemento.
- **Listas de reproducción de Timebox y anillo de finalización**: inicie sesiones limitadas (**15 m**, **45 m** o **10 m de viaje diario**) desde la vista de desplazamiento de cola y realice un seguimiento del progreso con el anillo de finalización del 0 al 100 %.
- **Triaje de barrido de compost**: abra el modo Barrido de compost en la vista de desplazamiento de cola para clasificar rápidamente los elementos pospuestos obsoletos usando `[J]`, `[K]`, `[L]` y `[Retroceso]`.
- **Asistente de refactorización de Leech en línea**: las tarjetas didácticas con lapsos `4+` muestran automáticamente un banner de refactorización que ofrece **Dividir en capas más simples**, **Reescribir mediante IA local** o **Degradar a extracto de lectura**.
- **Ergonomía de la cola móvil**: en diseños de teléfono, use el interruptor **Conmutar cola de audio**, el acoplamiento con una sola mano **Inferior Thumb-Arc** (`Otra vez`/`Difícil`/`Bueno`/`Fácil` y `Aumentar prioridad (-10)`/`Aplazar (+10)`) y **toque dos veces cualquier párrafo de vista previa** para capturarlo directamente en la bandeja de entrada de su escritorio.

### Sistema de prioridades

Cada documento, extracto y tarjeta se encuentra en algún lugar de una **lista clasificada única**: una cola, todos los tipos de elementos juntos. La prioridad es ese ranking. Establecer prioridad en un elemento es decirle a Plethora *a qué parte de su colección pertenece*, sin asignarle una puntuación.

**La prioridad es una posición, no una etiqueta.**

Este es el modelo de cola de prioridad y es la razón por la que los números se comportan como lo hacen. Cuando configuras un artículo al 70 %, se mueve hasta el punto 70 % de tu colección, es decir, por encima de aproximadamente el 70 % de todo lo que posees, por debajo del 30 % superior. No se renumera nada más; el artículo simplemente encaja.

Establezca prioridad 0-100 en cualquier elemento:

- **90-100**: Por encima de casi todo lo demás: las pocas cosas que deseas primero
- **70-80**: Parte superior de la colección
- **50-60**: mitad del paquete (el valor predeterminado para material nuevo)
- **20-40**: parte inferior; léelo eventualmente
- **0-10**: final de la cola: referencia, archivo, algún día

**La calificación de importancia de 1 a 5.** Algunas vistas también muestran una calificación de importancia compacta de **1 a 5** junto a un elemento. Ese número es solo el control deslizante de 0 a 100 % dividido en cinco bandas: **5 es el más alto** (el rango de 81 a 100 %), 1 es el más bajo. Por lo tanto, un documento configurado al 100% que muestra "prioridad 5" muestra la *parte superior* de la escala, no el quinto lugar. La calificación del 1 al 5 no contiene información más allá del control deslizante; el control deslizante en sí (y la lectura en vivo de *Posición X de N*) es siempre la fuente de la verdad.

**Tus porcentajes se mueven por sí solos y eso es correcto.**

Debido a que un porcentaje significa "hasta aquí en la colección *ahora mismo*", cambia a medida que cambia la colección a su alrededor. Importe 500 artículos nuevos y califique altamente la mitad de ellos, y un documento antiguo intacto mostrará un porcentaje más bajo que el de la semana pasada, no porque lo haya degradado, sino porque ahora hay más material encima de él. Su lugar real en su orden de lectura no cambia en relación con todo lo que ya estaba allí.

Un número fijo le mentiría silenciosamente aquí: "70" establecido en una colección de 100 elementos y "70" establecido en una colección de 10,000 elementos afirmarían significar lo mismo pero describirían posiciones completamente diferentes. El porcentaje le dice la verdad sobre su colección tal como está hoy.

**Posición X de N.**

Abra la ventana emergente de prioridad en cualquier elemento y mostrará su clasificación en vivo debajo del control deslizante: *Posición 1* es el elemento más importante de su colección, *Posición N* el menos importante. Vuelva a abrirlo después de una gran importación y verá que la posición se mueve. Esta lectura se busca nueva cada vez que la abre.

**No hay dos elementos que compartan un lugar.**

Establecer varios elementos en el mismo porcentaje no los apila en un punto: cada uno se coloca justo después del último, por lo que la cola mantiene un orden estricto. La configuración masiva de 200 documentos al 60% organiza los 200 en la vecindad del 60%, en orden, en lugar de crear un empate de 200 direcciones, la cola tiene que romperse arbitrariamente más tarde.

**Programación prioritaria:**
Los elementos de mayor prioridad se muestran con más frecuencia en reseñas mixtas. La prioridad gobierna la *importancia*: a qué llegas primero cuando hay más material que tiempo. Es independiente de la programación FSRS, que rige el *timing*: cuándo es el próximo vencimiento de un artículo determinado. Una tarjeta de baja prioridad que esté muy atrasada aún puede aparecer antes que una de alta prioridad que fue revisada ayer.

**Los extractos heredan de su documento.** Un nuevo extracto comienza con la prioridad de su documento de origen, y el cambio de prioridad del documento se traslada a los extractos que aún tienen el valor anterior. Una vez que estableces manualmente la prioridad de un extracto, éste deja de heredar y conserva su propio lugar.

### Comportamiento de ordenamiento y reordenamiento de colas

Comprender cómo la cola ordena los elementos y por qué cambian las posiciones le ayuda a optimizar el flujo de su estudio:

1. **Programación FSRS y puntuación de prioridad dinámica**:
   - Las colas adaptativas pueden utilizar parámetros de memoria como fecha de vencimiento, intervalo, estabilidad y dificultad para recuperar elementos. Los documentos completos actualizados utilizan la continuación de lectura: primero aplique la elegibilidad, luego elija un documento usando la rotación de lectura. **Strict Manual** ordena los artículos elegibles por prioridad guardada.
   - Una revisión de la tarjeta flash puede cambiar sus estimaciones de memoria. Una decisión de lectura de un documento actualiza la intención de lectura o la elegibilidad sin crear una revisión de la memoria.

2. **Aleatorización de selección ponderada**:
   - El motor de revisión aplica un algoritmo sutil de disminución ponderada (`aleatoriedad = 0,3` por defecto) al extraer elementos del backend. Esto mantiene los elementos con prioridades similares cerca de la parte superior al tiempo que introduce una ligera variedad para evitar la fatiga en la cola.

3. **Sincronización de estados**:
   - La realización de acciones de modificación de la cola (como archivar un documento, editar la prioridad en masa o modificar etiquetas) activa una actualización en segundo plano al regresar a la vista de la cola para mantener la lista alineada con el estado de la base de datos backend.
   - Los cambios de vista pasiva o los cambios de pestañas mantienen el orden local estable sin provocar reorganizaciones inesperadas.


### Revisión neuronal ("Vuélvete neuronal")

La revisión neuronal es un modo exploratorio opcional inspirado en el concepto *Learn: Go neural*. En lugar de trabajar en su cola de prioridades en orden, crea una nueva secuencia de revisión **difundiendo la activación** desde un único punto de partida (el elemento que está leyendo actualmente) y mostrando todo lo relacionado con él. Es el modo al que recurrir cuando quieres seguir un hilo a través de tu colección en lugar de esforzarte en lo que corresponde.

**Cómo usarlo.** Mientras lees en modo de desplazamiento, haz clic en **Ir neuronal** en la barra superior. La sesión cambia a una cola de activación de difusión sembrada en el documento, tarjeta o extracto actual; la pastilla de posición se vuelve violeta y dice "Revisión neuronal · N restante". Haga clic en **Salir** para regresar exactamente al lugar donde se encontraba en su lectura: la revisión neuronal nunca altera su cola de prioridades o programación. Cuando la cola se agota, se recarga automáticamente desde el elemento que acaba de terminar.

**Las tarjetas didácticas y los extractos aún requieren una calificación para avanzar**, al igual que en el modo de desplazamiento normal, por lo que una sesión neuronal aún contribuye a la programación. Los documentos avanzan libremente.

**Cómo decide qué está "relacionado".** La activación se propaga desde la semilla a través de cinco tipos de conexiones, en este orden:

1. **Grupos de conceptos (etiquetas).** Los elementos que comparten una etiqueta con la semilla se tratan como pares de conceptos. Por lo tanto, el etiquetado es doblemente útil: agrupa elementos para la búsqueda *y* alimenta la revisión neuronal. Un elemento sin etiquetar no tiene pares conceptuales.
2. **Referencias entre elementos.** Enlaces de referencia cruzada explícitos, cuando estén presentes.
3. **Descendientes**. Los hijos de la semilla en el árbol de conocimiento: los extractos y las tarjetas dentro de un documento, las tarjetas dentro de un extracto.
4. **Similitud semántica.** Cuando haya indexado su colección para RAG (Configuración → Incrustaciones y RAG → Colección de índice), la revisión neuronal también muestra documentos cuyo contenido es similar a la semilla. Más documentos similares aparecerán antes. Si no ha indexado, esta fuente simplemente permanece en silencio; las otras cuatro aún funcionan.
5. **Padre y hermanos.** El padre de la semilla (el documento en el que reside un extracto) y sus hermanos (otros extractos en el mismo documento, otras tarjetas en el mismo extracto, más documentos cercanos).

Las conexiones más cercanas (un hijo directo, un documento casi idéntico, una etiqueta compartida) aparecen más temprano en la cola. Cuando la primera ola produce menos de veinte elementos, la activación se expande hacia afuera a través de los elementos vecinos de los elementos recién alcanzados hasta que la cola se llena o no se puede alcanzar nada más.

**Consejos:**
- Etiquete los elementos que desea explorar juntos: la etiqueta se convierte en un concepto al que seguirá una revisión neuronal del grupo.
- Indexa tu colección para desbloquear el descubrimiento semántico; sin él, la revisión neuronal se basa únicamente en la estructura del árbol y las etiquetas.
- La revisión neuronal es de solo lectura con respecto a su cola normal. Úselo libremente; No cambia nada sobre su orden de prioridad o fechas de vencimiento.


### Colas inteligentes y clasificación adaptativa (DAQE)

Las colas inteligentes en Plethora combinan dos sistemas complementarios: **Colas guardadas** (que filtran *qué* elementos pertenecen a una sesión de estudio) y **Clasificación adaptativa** (impulsada por el motor de cola adaptable dinámico, o **DAQE**, que calcula el *orden* óptimo en el que aparecen los elementos candidatos).

#### Colas guardadas (filtrado y alcance)

Cree colas enfocadas personalizadas filtrando su colección por categoría, tipo de elemento, calificación o rango de prioridad:

**Colas de ejemplo:**
- "Enfoque de hoy": tarjetas vencidas de la categoría principal
- "Revisión rápida": Tarjetas fáciles, prioridad < 50
- "Deep Dive": Tarjetas duras de la categoría de investigación
- "Preparación para el examen": todas las tarjetas de la categoría "Biología"

**Creando una cola guardada:**
1. En la vista **Cola**, haga clic en el menú desplegable **Colas guardadas** en el encabezado (o haga clic en **Colas guardadas** en la barra de herramientas).
2. Haga clic en **Nueva cola...** (o haga clic en **Personalizar sesión** y seleccione **Guardar como nueva cola**).
3. Configure los filtros que desee (categorías, etiquetas, tipos de elementos, umbrales de prioridad, duración de la sesión).
4. Ingrese un nombre y guarde la cola.

**Cambiar y administrar colas guardadas:**
- Cambie instantáneamente entre colas guardadas usando el selector desplegable **Colas guardadas** en el encabezado de la cola, el botón de la barra de herramientas **Colas guardadas** o la paleta de comandos (`Ctrl/Cmd+K` → busque su cola).
- Haga clic en **Administrar colas...** en el menú desplegable para cambiar el nombre de las colas, eliminarlas o configurar su cola predeterminada.

---

Elija **Manual estricto** en **Configuración → Colas inteligentes → Modo de pedido en cola** para ordenar los artículos elegibles según su prioridad guardada de 0 a 100. Las prioridades iguales se ordenan por instante de vencimiento y luego por tipo de elemento e ID. Los filtros de cola guardada y la composición óptima de la sesión aún controlan qué elementos pueden aparecer. La prioridad cero explícita es el valor más bajo. Cuando la recuperación automática está habilitada, Strict Manual mantiene hasta 50 elementos activos pendientes y protege las prioridades de 70 o más, incluso si eso excede la capacidad.

#### Clasificación adaptable (motor de cola adaptable dinámico)

Mientras que los filtros deciden la *membresía* (lo que ingresa a la sesión), el ranking adaptativo decide el *orden* (lo que debes leer ahora mismo).

En lugar de clasificar los elementos únicamente por estado vencido o un número de prioridad estático, Adaptive Ranking evalúa los elementos candidatos en tiempo real en función de la urgencia de la memoria, la alineación con su objetivo de aprendizaje actual, la adecuación de la energía cognitiva, la intercalación de temas y la fricción de lectura pasada.

> [!IMPORTANTE]
> **La clasificación adaptativa rige únicamente el orden, nunca la programación.**
> Las perillas y los ajustes preestablecidos nunca cambian la estabilidad, la dificultad, el intervalo, la capacidad de recuperación o las fechas de vencimiento de FSRS. Los programadores todavía determinan *cuándo* debe devolverse un artículo; La clasificación adaptativa simplemente decide *qué elemento debe aparecer primero* en su sesión actual.

##### La fórmula de puntuación compuesta de 5 términos

En cada reordenación de cola, DAQE calcula una puntuación compuesta determinista $S(i)$ para cada elemento candidato:

$$S(i) = w_{\text{srs}} \cdot R_{\text{srs}}(i) + w_{\text{meta}} \cdot M_{\text{relevancia}}(i) + w_{\text{ajuste}} \cdot M_{\text{energía\_fit}}(i, K_{\text{energía}}) - w_{\text{intercalado}} \cdot P_{\text{intercalado}}(i, H_{\text{reciente}}) - w_{\text{fricción}} \cdot P_{\text{fricción}}(i)$$

Cada término se normaliza al intervalo unitario $[0, 1]$ antes de aplicar su ponderación, evitando que un solo factor domine silenciosamente:

1. **Urgencia de la memoria ($R_{\text{srs}}$)** es $0.8T + 0.2P$, donde $T$ es la urgencia temporal y $P$ es la señal de prioridad adaptativa. Desktop DAQE utiliza la prioridad del elemento en la biblioteca cuando está disponible y puede recurrir a su control deslizante guardado o clasificación heredada. Manual estricto utiliza el valor guardado de 0 a 100 para la presentación.
   - **Rotación de lectura** (documentos y extractos) utiliza la fecha de vencimiento. Los artículos nuevos comienzan con urgencia neutral. Los artículos futuros tienen urgencia temporal cero.
   - **Recordar** (fichas) también considera la recuperabilidad estimada del programador. Para una tarjeta vencida, la urgencia temporal tiene el mayor riesgo de recuperación y preparación vencida.
   - La preparación vencida crece suavemente con el paso de los días. Catorce días es la constante de tiempo de la curva. No hay límite el día 14.
2. **Relevancia del objetivo ($M_{\text{relevancia}}$)**:
   Mide la alineación temática con su **Objetivo de la sesión** activo (por ejemplo, *"Fundamentos de la computación cuántica y pruebas de entrelazamiento"*). Evaluado en tres niveles:
   - *Nivel 1 (medido)*: puntuación continua de 0 a 1 de un modelo de decisión de IA conectado (`evaluateScore`).
   - *Nivel 2 (estimado/predeterminado)*: coincidencia de palabras clave léxicas locales entre el objetivo y el texto del elemento cuando no hay ningún modelo de decisión activo.
   - *Nivel 3 (Afinidad de etiquetas)*: combinación de relevancia basada en etiquetas cuando no se especifica ningún objetivo.
   - También absorbe *impulsos de promoción de grupos* obtenidos cuando interactúa activamente con material relacionado en el mismo grupo de conocimientos. Si no existe ningún objetivo o señal, el término informa claramente *No medido* (0,0).
3. **Ajuste energético ($M_{\text{energy\_fit}}$)**:
   Mide la proximidad entre la complejidad cognitiva de un elemento y su nivel de energía objetivo $K_{\text{energía}}$ ($1\text{--}5$):
   $$M_{\text{energía\_fit}} = 1 - \frac{|\text{ItemComplexity}(i) - K_{\text{energía}}|}{4}$$
   La complejidad del elemento se clasifica según el modelo de decisión (*Surface Skim* = 1, *Medium Analysis* = 3, *Deep Foundational* = 5) o se clasifica por defecto de forma determinista por tipo de elemento (Documento = 4, Extracto = 3, Flashcard = 2).
   *Descenso de fatiga*: si su velocidad de lectura durante los últimos 30 días cae por debajo del 40% del valor inicial (más de $\ge 5$ sesiones), DAQE cambia automáticamente el objetivo de energía efectiva hacia abajo a material más liviano para prevenir el agotamiento cognitivo.
4. **Penalización por variedad de tema ($P_{\text{interleave}}$)**:
   Calcula el tema y la similitud semántica con respecto a la ventana del historial de revisiones recientes ($H_{\text{recent}}$). Una mayor "diversidad intercalada" penaliza los elementos que comparten etiquetas o conceptos con elementos que acaba de revisar, lo que fomenta la práctica intercalada. Los elementos sin superposición de temas no tienen penalización.
5. **Penalización por resistencia ($P_{\text{fricción}}$)**:
   Acumula puntos de resistencia por interacciones registradas:
   - Aplazamientos repetidos (+0,10 cada uno, con un límite de 4)
   - Saltos rápidos (+0,10 cada uno, con un límite de 4)
   - Reseñas abandonadas (+0,15 cada una, con un límite de 3)
   - Dominio inactivo (permanencia inactiva superior al 50% del tiempo total sin interacción, contribuyendo hasta +0,35)
   Los elementos que evitas repetidamente se degradan suavemente, lo que genera oportunidades de conservar o dividir. Los artículos no medidos incurren en penalización cero.

---

##### Las seis perillas de clasificación

Puede ajustar cada dimensión de la fórmula de clasificación en **Configuración → Colas inteligentes** o mediante el modo **Personalizar sesión**:

| Perilla | Gama | Predeterminado | Propósito |
|---|---|---|---|
| **Urgencia de la memoria** (`srsDecayWeight`) | `0,00`–`1,00` | `0,40` | Con qué fuerza se llevan a la cima los artículos vencidos y en riesgo. |
| **Relevancia del objetivo** (`relevancia del objetivo`) | `0,00`–`1,00` | `0,30` | Con qué fuerza se impulsan los elementos que coinciden con el objetivo de su sesión activa. |
| **Objetivo energético** (`energyTarget`) | `1`–`5` (entero) | `3` | Su profundidad cognitiva objetivo (1 = lecturas superficiales ligeras, 5 = fuentes primarias densas). |
| **Variedad de temas** (`interleavingDiversity`) | `0,00`–`1,00` | `0,20` | Con qué fuerza se reprimen los temas repetitivos para promover la variedad. |
| **Poda** (`podaAgresividad`) | `0,00`–`1,00` | `0,10` | Qué tan agresivamente se penalizan los elementos omitidos y pospuestos. |
| **Tiempo de espera de ausencia** (`afkIdleTimeoutMs`) | `15`–`120` s | `45`s | Umbral de inactividad antes de que el seguimiento de permanencia se detenga y marque el tiempo como inactivo. |

Cada ajuste del control deslizante entra en vigor inmediatamente sin necesidad de presionar el botón "Aplicar".

---

##### Ajustes preestablecidos seleccionados

Los ajustes preestablecidos son vectores preconfigurados de los seis mandos. Puede cambiar los ajustes preestablecidos desde el menú desplegable de la barra de herramientas Cola o en Configuración:

- **Sprint de trabajo profundo**: Objetivo de energía `4`, Relevancia del objetivo `0,50`, Variedad de tema `0,10`. Diseñado para un estudio enfocado de fuentes primarias densas con un mínimo cambio de tema.
- **Desplazamiento cansado/móvil**: objetivo de energía "2", urgencia de memoria "0,20", variedad de tema "0,40". Muestra artículos cortos, de baja fricción y temas variados para lecturas de viaje o sesiones de baja energía.
- **Triaje despiadado**: Poda `0.60`, Urgencia de memoria `0.40`. Trae al frente los elementos evitados y pospuestos, lo que obliga a tomar una decisión clara: conservar, dividir en extractos más pequeños o eliminar.
- **Descubrimiento equilibrado**: Urgencia de la memoria `0,35`, Relevancia del objetivo `0,25`, Variedad de tema `0,25`, Poda `0,15`, Objetivo energético `3`. Un valor predeterminado imparcial que equilibra la retención, los objetivos y la variedad.

*Honestidad en la atribución*: la interfaz de usuario muestra el nombre preestablecido solo cuando sus perillas coinciden exactamente con su definición. Si empuja un control deslizante, la insignia cambia suavemente para indicar configuraciones personalizadas.

---

##### Modelos de decisión y privacidad local primero

Elige un servicio de decisión en **Configuración → Colas inteligentes**. La cola se ordena primero en el dispositivo. El servicio puede ajustar la estimación del esfuerzo de lectura en una lista limitada. No sustituye la coincidencia local con el objetivo salvo que habilites el contexto documental para ese servicio y modelo concretos durante la sesión actual.

Con ese permiso, Plethora envía el objetivo de la sesión, el título y unos pocos pasajes acotados del documento original, incluidos fragmentos relacionados con el objetivo. No envía el archivo, resaltados, notas ni el contenido de las tarjetas. Se omiten los documentos excluidos de la IA. Los documentos solo locales permanecen en el dispositivo. Los servicios externos requieren un permiso adicional y HTTPS. Si no hay pasajes útiles o el modelo se abstiene, se conserva la puntuación local. Cambia el orden, no las fechas.

Elige **Laya Vega (long context)** y pulsa **Download & start** para configurarlo. La primera vez se descargan unos 1,84 GB de pesos y, si hace falta, el entorno de ejecución. Los archivos se verifican y reutilizan. Activa el contexto documental por separado. El servidor funciona en este dispositivo y se detiene al cerrar Plethora.

Para el modelo lector de Laya 0.5, elige **My local model server**, usa un servidor Laya en tu dispositivo con los pesos de Vega y del lector instalados e introduce `vega` como ID de modelo. El perfil gestionado de Laya sigue usando el modelo clásico más pequeño.

---

##### Telemetría permanente y el circuito de aprendizaje adaptativo

Plétora rastrea la **permanencia activa** en lugar del tiempo de pantalla pasivo:
- La inactividad más allá del tiempo de espera configurado (por ejemplo, 45 segundos) hace que el seguimiento pase a "inactivo" y cierra retroactivamente el bloque inactivo, evitando que las ventanas accidentales inflen sus métricas de lectura.
- Acumula evidencia de interacción, como extractos creados, profundidad de recorrido de desplazamiento y acciones de salida (*extraer-creado*, *siguiente elemento*, *posponer*, *descartar*, *volver a priorizar*).

El bucle de aprendizaje en segundo plano utiliza esta telemetría para adaptarse sin necesidad de ajustar el modelo:
- **Promoción de grupo**: Dedicar tiempo activo sostenido ($\ge 1$ min) a crear extractos o aspectos destacados promueve la colección del elemento y el grupo de temas semánticos, haciendo emerger el conocimiento relacionado antes.
- **Recomendaciones de resistencia**: un elemento omitido $\ge 3$ veces recibe una sugerencia de **Candidato dividido** (que le solicita que lo desglose). Un elemento con $>50\%$ de tiempo de inactividad y sin interacción recibe una recomendación de **Degradación automática**. Ambas son sugerencias orientadas al usuario; Tampoco altera tus artículos automáticamente.

---

##### Desglose de puntuación explicable

Ninguna puntuación en Plethora es una caja negra. En la lista de cola o lector:
- Haga clic en los detalles de la clasificación o en la insignia de posición en cualquier elemento (o toque el menú de la fila en el dispositivo móvil) para ver **Por qué esta posición**.
- Muestra la puntuación compuesta $S(i)$ junto con cada uno de los 5 términos y sus pesos con signo.
- Cada término muestra una insignia de estado honesto:
  - **MEDIDO**: Calculado directamente a partir de telemetría en vivo o evaluación del modelo de decisión.
  - **ESTIMADO**: Derivado de heurísticas deterministas (como la complejidad del tipo de elemento).
  - **NO MEDIDO**: Señal de entrada no disponible; contribuyó limpiamente con 0 sin distorsionar la cola.
- Si se ha producido una reducción de fatiga, la lectura muestra explícitamente su objetivo de energía efectiva junto con el objetivo que estableció originalmente.

---

##### Gestión de objetivos de sesión

Para establecer un objetivo de aprendizaje temporal para un bloque de estudio:
1. Abra la **Cola** y haga clic en **Personalizar sesión** (o el ícono de controles deslizantes).
2. Ingrese su objetivo en la entrada **Objetivo de la sesión** (hasta 200 caracteres, por ejemplo, *"Fisiología y hemodinámica cardiovascular"*).
3. Alternativamente, haga clic en uno de sus chips **Objetivos recientes** para volver a aplicar un objetivo anterior.
4. La cola se reordena instantáneamente para extraer documentos, extractos y tarjetas didácticas de actualidad.

### Programación basada en etiquetas (TAS)

La programación basada en etiquetas agrega inteligencia semántica a la cola de revisión.
Cuando está habilitado en Configuración, TAS aplica dos pases de posprocesamiento
sus artículos vencidos sin cambiar los intervalos subyacentes SM-20/FSRS:

- **Requisito previo de acceso**: bloquea elementos cuyos requisitos previos de etiqueta no tienen.
  alcanzado el umbral de madurez configurado.  El material fundamental es
  estabilizado antes de que aparezcan temas avanzados.
- **Interferencia Jitter**: separa elementos que comparten etiquetas de alta coherencia
  por una ventana de tiempo mínima, reduciendo la interferencia semántica durante la revisión.

TAS es **opt-in** y **no destructivo**; desactívelo en cualquier momento
para volver al orden de cola predeterminado.  Los elementos bloqueados o retrasados se mantienen
sus fechas e intervalos de vencimiento originales.

#### Habilitación de TAS

1. Abra **Configuración → Programación basada en etiquetas**.
2. Active **Habilitar TAS**.
3. Opcionalmente, habilite/deshabilite **Interferencia** y **Requisitos previos**
   subsistemas de forma independiente.
4. Ajuste cada control deslizante según sus preferencias.

| Configuración | Gama | Predeterminado | Descripción |
|---|---|---|---|
| Separación mínima | 0–24 h | 4 horas | Horas entre elementos que comparten una etiqueta de alta coherencia |
| Umbral de coherencia | 0,50–1,00 | 0,75 | Sólo se separan las etiquetas con coherencia ≥ esto |
| Ratio de madurez | 0,50–1,00 | 0,70 | Fracción de elementos en una etiqueta de requisito previo que deben estar maduros |

#### Configuración de requisitos previos

Los requisitos previos de las etiquetas le permiten controlar el orden en que aparecen los temas:

1. Abra **Administración de etiquetas** (desde el panel multimedia o la barra de herramientas de la biblioteca).
2. Haga clic en el botón **Requisitos previos** en la parte superior.
3. Haga clic en el nombre de una etiqueta para seleccionarla y editarla.
4. En el panel del editor, marque las etiquetas que se deben aprender **antes**
   Los elementos de esta etiqueta pueden aparecer en la cola.
5. Haga clic en **Guardar requisitos previos**.

El **gráfico de dependencia** de la derecha visualiza las relaciones: flechas
punto desde el requisito previo hasta la etiqueta dependiente.  Las dependencias circulares son
detectado y rechazado en el momento de guardar.

> **Nota**: Las etiquetas se sincronizan automáticamente desde tus elementos existentes.
> Si no aparece una etiqueta, etiquete algunos elementos primero y luego vuelva a abrir Etiqueta
> Gestión: TAS los detectará y registrará.

#### Leyendo la cola

Cuando TAS está activo, el encabezado de la cola muestra una insignia **TAS activo**
con recuentos de elementos listos y bloqueados.

| Insignia | Medios |
|---|---|
| 🟡 "Esperando el vencimiento de la `etiqueta` (45%)" | Bloqueado: una etiqueta de requisito previo tiene solo un 45 % de madurez |
| 🔵 "Retrasado para evitar interferencias con la `etiqueta`" | Retrasado: recientemente se programó un elemento que compartía una etiqueta de alta coherencia |

#### Forzar elementos

Puede anular TAS para artículos individuales:

- Haga clic en el enlace **Forzar presentación** junto a cualquier elemento bloqueado o retrasado.
  para agregarlo inmediatamente a la sesión de revisión actual.
- La anulación es solo de sesión: el elemento se vuelve a evaluar con respecto al TAS
  reglas en la próxima sesión.

#### Cómo se calcula la coherencia

La coherencia mide qué tan semánticamente estrictos son los elementos de una etiqueta:

1. Utilice **Calcular gráfico semántico** desde la vista de cola.  Esto requiere
   un proveedor de incrustación configurado (OpenAI, Ollama, Cohere, OpenRouter).
2. El título, el contenido y las etiquetas de cada elemento se envían al LLM elegido.
   proveedor y se almacena un vector de incrustación.
3. Después de incrustar, TAS calcula automáticamente el **centroide** de cada etiqueta.
   (vector medio de todos los elementos con esa etiqueta) y **coherencia** (promedio
   similitud de coseno por pares de esos elementos).
4. Los valores de coherencia aparecen en Administración de etiquetas junto a cada etiqueta.

Las etiquetas que aún no están incrustadas se tratan como coherencia = 0 - no
Se aplica fluctuación de interferencia para esas etiquetas.

#### Madurez de la etiqueta

Una etiqueta es **madura** para un artículo cuando la estabilidad SM-20/FSRS de ese artículo
cumple o excede el `maturityThreshold` de la etiqueta (predeterminado 0.8).  el
El índice de madurez general es `matureCount / itemCount`.

- Las barras de progreso en el Editor de requisitos previos muestran la situación actual de cada etiqueta.
  relación de madurez.
- La activación de requisitos previos utiliza el `maturityRatio` configurado para decidir
  si una etiqueta de requisito previo está lo suficientemente "satisfecha" para desbloquear dependientes
  etiquetas para revisión.

#### Consejos

- **Comience solo con requisitos previos**. Mantenga la fluctuación de interferencia apagada hasta que
  Ha ejecutado el proceso de incrustación y tiene valores de coherencia.
- **Utilice etiquetas granulares**. `calculus.limits` → `calculus.derivatives` es
  más eficaz que una etiqueta amplia de "cálculo".
- **Mira la tasa de bloqueo**. Si muchos elementos permanecen bloqueados, reduzca el vencimiento.
  relación o simplificar el gráfico de requisitos previos.
- **Force-show es tu válvula de seguridad**. Si TAS es demasiado agresivo para un
  elemento en particular, muéstrelo a la fuerza: no se daña ningún dato de programación subyacente.

---

## Aprendizaje de idiomas

Utilice Plethora para aprender un idioma mientras lee, mira y revisa. Las funciones de idioma funcionan en documentos, videos, colas y planes de estudio: usted crea un **perfil de idioma**, echa un vistazo a las palabras a medida que las encuentra, pide ayuda a un **tutor de IA**, practica con **el seguimiento, el dictado, la pronunciación y la escritura** y deja que la **evidencia del alumno** sugiera en qué trabajar a continuación.

### Activando el aprendizaje de idiomas

1. Abra **Configuración → Aprendizaje de idiomas** y habilite **Aprendizaje de idiomas**.
2. Abra la pestaña **Aprendizaje de idiomas** y cree un **perfil de idioma**: elija su idioma de destino, su idioma base y un dominio estimado.
3. Configure un proveedor de IA en Configuración (en la nube o local): los modos de tutor, traducción y escritura necesitan uno. Los modos de voz (sombreado, dictado, pronunciación) también necesitan un proveedor de reconocimiento de voz (por ejemplo, Groq) y permiso de micrófono.

Los perfiles controlan todo lo siguiente: el tutor de IA se adapta a su vocabulario y el vistazo al diccionario rastrea su estado de conocimiento por palabra.

### Vistazo al diccionario

Seleccione cualquier palabra o frase en un documento, transcripción o video:

- La ventana emergente **Language Peek** muestra la definición, la traducción, la pronunciación y (cuando esté disponible) un ejemplo de oración.
- **Memorizar** envía la palabra a **Flashcard Studio** como borrador de idioma.
- **Extracto** lo guarda como un extracto de estudio; **Reproducir** reproduce el audio original cuando existe una grabación alineada.

### Tutor de IA

El tutor es un asistente conversacional que entiende tu nivel y el texto que estás estudiando.

**Iniciando una sesión de tutoría:**
- En un documento: seleccione una oración, luego elija **Tutor** (o **Explicar**) en el menú de selección.
- Desde el vistazo del diccionario: toque **Explicar** en la palabra.
- En un vídeo: utiliza el botón **Tutor** en la frase actual.
- En la cola: los clips de extractos de vídeo muestran un chip **Preguntar al tutor**.

**Modos:** Explicar, Juego de roles, Reescribir, Gramática, Pronunciación, Colocación, Traducir, Pareja mínima, Conversación, Corrección y Práctica. Cada respuesta indica cómo se produjo (**fundamentada** (a partir de su material fuente), **generada** o **general**) y qué ruta de privacidad utilizó (local o en la nube; el análisis en la nube requiere su consentimiento).

**Historial de sesiones:** las respuestas completadas del tutor se guardan en un panel local de **Historial del tutor** (las 50 más recientes). Desde allí puedes **eliminar** una sesión individual, **borrar todo** o **exportar** el historial como un archivo JSON. Eliminar o exportar solo afecta su historial local: los datos del proveedor nunca se modifican.

**Cancelar y volver a intentar:** detener una respuesta en vuelo con **Cancelar**; Vuelva a ejecutar la misma solicitud con **Reintentar**.

### Modos de práctica

El área **Práctica** (pestaña Aprendizaje de idiomas) ofrece:

- **Sombreado**: repetir después del audio nativo. La sesión utiliza el clip de audio original del texto o video que estaba estudiando cuando hay uno disponible y, de lo contrario, recurre a la conversión de texto a voz.
- **Dictado**: escucha y escribe lo que escuchas, usando el mismo rango de audio original.
- **Pronunciación**: compara tu grabación con la pronunciación objetivo.
- **Escritura**: escribe respuestas y obtén correcciones.
- **Conversación de voz**: chatea en voz alta con el tutor.

Los intentos aparecen en **Intentos recientes** en el centro de práctica.

### Alineación de vídeo y medios

En un vídeo, cada frase tiene su propia fila de control: **Reproducir**, **Bucle**, **Pausa automática**, **Traducir**, **Mío**, **Tutor** y **Práctica**. La reproducción prefiere el **audio original** en la posición exacta de la oración; Si la grabación falta, está obsoleta, es ambigua o tiene poca confianza, se recurre a la conversión de texto a voz. **El mío** crea un borrador de tarjeta didáctica que mantiene el **rango de medios** del clip, para que la tarjeta recuerde exactamente de qué parte del video proviene. Los lanzamientos de práctica reutilizan el mismo rango, por lo que el seguimiento y el dictado reproducen el clip correcto.

### Estudio de tarjetas flash

Los borradores de idiomas llegan a Flashcard Studio desde **Memorize** (vistazo al diccionario), **Mine** (video) y práctica del idioma. Los borradores conservan su **procedencia** (el documento o vídeo de origen, el rango exacto de medios y el perfil de idioma) para que siempre puedas rastrear una tarjeta hasta el lugar donde la encontraste.

### Planes de estudio

Los planes de estudio van de la mano con el aprendizaje de idiomas:

1. Al crear o editar un plan, vincule un **perfil de idioma** (y, opcionalmente, establezca un dominio objetivo y un enfoque en el idioma).
2. Abra el plan y busque el panel **Evidencia del alumno**. Compara los objetivos del plan con sus datos de aprendizaje reales y recomienda los siguientes pasos:
   - **Cobertura de vocabulario**: cuando los términos de un objetivo apenas se superponen con su vocabulario conocido.
   - **Actualización de práctica**: cuando tengas pocos intentos de práctica aceptados en las últimas dos semanas.
   - **Extracción de tarjetas didácticas**: cuando su colección de tarjetas didácticas vinculadas al idioma aún es pequeña.
3. Cada recomendación tiene un botón **Abrir aprendizaje de idiomas** que salta directamente a la pestaña Aprendizaje de idiomas.

---

## Planes de estudio y rutas de lectura guiadas

Convierta sus libros, artículos y expedientes académicos en un plan de estudios estructurado y basado en objetivos con **Planes de estudio** y **Rutas de lectura guiadas**.

### Vistas de cola de estudio, lista y gráfico

Dentro de la pestaña **Esquema del plan de estudios** de cualquier plan de estudio, cambie entre tres vistas complementarias:

- **Cola**: Su **Cola de estudio** paso a paso, destacando la siguiente tarea de lectura recomendada ("Continuar aprendiendo"), el tiempo de lectura estimado, las próximas tareas, los requisitos previos bloqueados y los elementos completados.
- **Lista**: explore y edite nodos del plan de estudios, objetivos de aprendizaje y pasajes de lectura vinculados.
- **Gráfico**: visualiza las dependencias de requisitos previos entre temas en un gráfico curricular interactivo.

### Generación y personalización de una ruta de estudio

1. Abra un plan de estudio y seleccione la vista **Cola** en **Esquema del plan de estudios**.
2. Haga clic en **Generar ruta de estudio** (o **Reconstruir ruta de estudio** después de editar fuentes u objetivos).
3. Plethora analiza la estructura de los documentos fuente seleccionados (filtrando automáticamente tablas de contenido, bibliografías y menciones incidentales) y combina cada objetivo de aprendizaje con segmentos de lectura coherentes y ordenados según requisitos previos.
4. Haga clic en **Vista previa y edición de ruta** para inspeccionar la procedencia del segmento, intercambiar pasajes alternativos, ajustar el orden manual, diferir elementos o informar coincidencias irrelevantes.

### Modo de lectura guiada

Al hacer clic en **Iniciar lectura guiada** se abre el pasaje asignado directamente en el Visor de documentos con una barra lateral dedicada **Modo de lectura guiada**:

- **Límites y contexto asignados**: muestra los marcadores de la sección de inicio/final, la duración estimada y por qué se seleccionó este segmento para el objetivo de aprendizaje.
- **Seguimiento de progreso**: realiza un seguimiento de su progreso de lectura dentro del rango asignado (puede continuar leyendo más allá de los límites en cualquier momento).
- **Navegación en cola (`Anterior` / `Siguiente`)**: muévase directamente entre las tareas de lectura en su plan de estudio usando los controles **Anterior** / **Siguiente** (o **Siguiente: \<Tema\>**) sin regresar a la pestaña Planes de estudio.
- **Notas, extractos y tutor socrático**: captura notas/extractos o abre el panel persistente **Asistente** (cuyas conversaciones se guardan por documento y video) mientras lees.

### Comprobaciones de comprensión de opción múltiple

Después de terminar una tarea de lectura, haga clic en **Finalizar lectura → Verificar comprensión** para abrir una **Verificación de comprensión (formativa)** de bajo riesgo:

- **Opción múltiple de forma predeterminada**: presenta una pregunta de opción múltiple de 4 opciones (`A`–`D`) basada en el pasaje que acaba de leer (generada por IA cuando se configura un proveedor, con un respaldo determinista fuera de línea/seguro para la privacidad).
- **Ángulos de preguntas flexibles**: cambie entre *Explicar con sus propias palabras*, *Aplicar a un nuevo ejemplo*, *Distinguir ideas relacionadas*, *Rastrear el argumento*, *Detectar un concepto erróneo* y *Síntesis basada en fuentes*, o haga clic en **Nueva pregunta**.
- **Modo escrito opcional**: haga clic en **Escribir mi propia respuesta** en cualquier momento si prefiere escribir una explicación en formato libre.
- **Comentarios inmediatos y siguiente tarea**: verificar su respuesta resalta la opción correcta, explica el razonamiento y proporciona un botón **Siguiente: \<Tema\>** para avanzar directamente a la siguiente tarea de lectura. Las comprobaciones formativas nunca modifican las calificaciones de sus exámenes formales ni los intervalos de las tarjetas didácticas de FSRS.

### Elegibilidad de evaluación y remediación dirigida

- **Remediación dirigida**: las brechas de aprendizaje no satisfechas aparecen automáticamente como elementos de remediación en su cola de estudio, vinculándose a conceptos de requisitos previos o al pasaje relevante.
- **Elegibilidad de evaluación**: realice un seguimiento de la preparación para las evaluaciones formales del plan de estudio según las políticas **guiadas**, **abiertas** o **de prueba**.

### Lecciones y punto de partida

Abre un plan en borrador o publicado, elige un tema y selecciona **Start lesson** (iniciar lección). La lección se abre en un espacio amplio. Si hay material vinculado, puedes abrirlo con **View source** o fijarlo con **Pin source**. Escribe tu razonamiento o elige **Practice with choices** cuando esté disponible. Las preguntas se adaptan al tema y al objetivo. **Check starting point** es opcional: evalúa un requisito previo si lo hay, o el tema actual. Si detecta una laguna en tu razonamiento, el tutor explica la idea y te propone otro problema sin pistas. Acertar por azar no demuestra comprensión. Las comprobaciones pendientes y las evidencias quedan en este dispositivo y pueden orientar futuras prácticas, sin cambiar notas oficiales ni marcar el tema como completado. Si la comprobación no se abre, revisa el modelo configurado y la fuente vinculada. Vuelve a intentarlo o elige **Keep studying**. Si el modelo no responde a tiempo, espera a que esté libre o prueba otro modelo configurado.


Después de la explicación, elige **Try a variation** para aplicar la idea a una situación nueva y sin pistas. Si aún hay una laguna, elige **Practice this prerequisite** o **Practice this idea**. Si tu razonamiento demuestra comprensión, Plethora propone el siguiente requisito vinculado o **Continue to the lesson** para volver a la pregunta original. No hace falta abrir el tutor contextual.
Para la tutoría de texto en los planes de estudio, Plethora recuerda tu autorización en este dispositivo si no cambian el modelo, el punto de conexión ni el presupuesto de la solicitud. Esto incluye los pasajes permitidos y el razonamiento que envíes para recibir comentarios. Si cambias de modelo o punto de conexión, tendrás que autorizarlo una vez. Puedes borrar la autorización en **Check starting point → Forget saved lesson model approvals**.

**Repaso mixto.** Las comprobaciones del punto de partida añaden ideas a la cola local del plan. Una idea no resuelta vuelve al día siguiente; demostrar que la recuerdas amplía el intervalo. Inicia el repaso desde la página de inicio del plan o el editor cuando haya temas pendientes. El problema nuevo pide una respuesta razonada sin nombrar el concepto. El modelo solo se usa al solicitar un problema o enviar tu respuesta. Puedes retomar un problema generado o aplazarlo hasta mañana. El repaso no cambia las notas ni los límites de privacidad.

**Requisitos previos personales.** En el plan, abre **Esquema curricular → Gráfico**, selecciona un tema y despliega **Requisitos previos personales**. Pide sugerencias, revisa la justificación y el pasaje de apoyo, y guarda o descarta cada enlace. Los enlaces guardados aparecen en el gráfico y orientan las comprobaciones iniciales junto con la evidencia de otras lecciones del mismo plan. Puedes quitarlos en ese panel. El currículo, las calificaciones y otros dispositivos no cambian. Los planes basados en la biblioteca requieren fuentes vigentes; las sugerencias basadas solo en el modelo se marcan como no verificadas. Las sugerencias tienen su propia autorización en la nube porque incluyen títulos de otros temas. Las comprobaciones iniciales y los repasos mixtos comparten autorización cuando coinciden el modelo, el destino y el presupuesto.

**Empezar desde un objetivo.** Describe lo que quieres entender y abre una lección que coincida en el plan. El objetivo no se envía ni se guarda. En la comprobación inicial puedes elegir un enfoque cuando haya varios requisitos. Si detecta una carencia que las fuentes pueden aclarar, la lección puede ofrecer una comprobación breve y opcional antes de probar otra variante.

**Razonamiento de lecciones anteriores.** Tras superar una variante basada en fuentes, guarda la afirmación, tus pasos de razonamiento y el pasaje de apoyo. En una lección posterior, revisa la nota o solicita conectarla con el tema actual. Si lo permites, se puede usar en otros planes con la misma fuente verificada. Se conserva en este dispositivo y no cambia las calificaciones.

**Práctica independiente y preguntas secundarias.** Selecciona un tema en el gráfico para resolver problemas abiertos sin alterar las notas ni el calendario de repaso mixto. Puedes revisar lo dictado antes de enviarlo y señalar tu confianza de forma opcional. Cada paso tiene una conversación separada; no se envían las claves de respuesta. Las preguntas secundarias en la nube necesitan su propia autorización.

**Aprender desde un objetivo libre.** Abre una sesión de aprendizaje libre en Planes de estudio y describe lo que quieres aprender. Puedes pegar material. Revisa o modifica la ruta antes de seguirla. La sesión no modifica planes ni calificaciones. El conocimiento generado no equivale a una fuente de la biblioteca verificada.

**Ampliar el gráfico de razonamiento.** Si lo activas, las comprobaciones acertadas y respaldadas por fuentes amplían un gráfico local que vincula el razonamiento, las afirmaciones y los pasajes. No se hacen llamadas adicionales al modelo por guardar estos vínculos. Puedes revisar o eliminar notas y decidir si se reutilizan con la misma fuente verificada en otros planes.

**Dictado en Linux.** El AppImage usa la captura de PipeWire y un modelo Whisper local instalado. Conecta un micrófono y selecciónalo como entrada del sistema. Si faltan las herramientas de audio o un modelo local, el dictado no estará disponible. El audio permanece en el dispositivo y puedes revisar el texto antes de enviarlo.

### Practicar un pasaje

Selecciona el texto en el lector, elige **Practice this passage** (o **Practice** en la barra compacta) y luego **Generate practice**. Haz una predicción, lee la explicación y prueba una variante. Si el PDF incluye texto ajeno en la selección, reduce el fragmento. Si el modelo no puede respaldar el ejercicio, selecciona un pasaje más largo y pertinente. Si se solicita permiso para usar la nube, revisa los datos y el presupuesto de ejecución. Puedes recordar el permiso para ese modelo y ese servidor en este dispositivo, o retirarlo con **Forget saved model approval**. Este permiso no cubre el envío de tu razonamiento escrito opcional para recibir comentarios. Pulsa **Esc** o haz clic fuera del cuadro para volver al lector.

### Diagramas en respuestas y figuras de PDF

Haz una pregunta normal en **Assistant**, **Preguntar** o un tutor compatible de un plan. El modelo puede añadir un diagrama sin que lo pidas. **Expand diagram** abre una vista ampliada. Se admiten secuencias, gráficos de relaciones, diagramas de fuerzas en planos inclinados, gráficas cuadráticas y estructuras moleculares en 2D. Prueba «¿Cómo es la molécula de aspirina?» y selecciona **Look up structure**. Plethora solo envía a PubChem el nombre del compuesto, no tu chat ni tu documento, y muestra el registro de origen junto a la estructura. Plethora dibuja la estructura verificada como SVG escalable cuando es posible; si no, identifica la imagen de referencia de PubChem. Si hay varias coincidencias, elige la correcta. Algunas estructuras comunes están disponibles sin conexión; las demás necesitan conexión y un registro de PubChem utilizable. Si no hay coincidencia, la app no inventa ninguna estructura. Comprueba las figuras y ecuaciones generadas con la fuente.

Para explicar una figura original de un PDF, selecciona **Explain figure** en la barra del PDF y encierra la figura en un rectángulo dentro de una página. Revisa el recorte, elige un modelo activado que acepte imágenes y solicita la explicación. Las flechas numeradas son opcionales. Un modelo de visión compatible de Ollama en este dispositivo mantiene el recorte aquí. El modelo en la nube solo recibe el recorte de la vista previa al pulsar **Send crop and explain**. Los modelos de solo texto no aparecen en la lista. Si Ollama está cargando o está ocupado, cancela y reintenta cuando esté libre. Los documentos excluidos de la IA están bloqueados; las reglas de uso solo local impiden recurrir a la nube.

**SVG: diagramas que puedes leer y exportar.** En **Preguntar**, **Assistant** o un tutor compatible de un plan de estudio, prueba «Dibuja cómo se reduce el intervalo en la búsqueda binaria». El diagrama 2D aparece dentro de la respuesta, sin pulsar **Muéstrame**. Usa **Expand** para ampliarlo. Si están disponibles, **SVG** exporta un archivo vectorial y **PNG**, una imagen de mapa de bits.

**3D interactivo: cambia el punto de vista.** Prueba «Muestra dos moléculas tetraédricas especulares con H, F, Cl y Br. Déjame girar cada una para entender por qué no se superponen». Si hay una escena, pulsa **Muéstrame** junto al texto correspondiente. Arrastra para girar la vista, acerca la imagen y prueba los controles de la escena. Si la profundidad o el movimiento no aportan nada, la respuesta puede incluir un diagrama 2D o solo texto.

**Visualiza lo que estás leyendo.** Selecciona un pasaje, haz clic con el botón derecho y elige **Visualize (3D / Diagram)**. Prueba con un párrafo que explique cómo la inclinación terrestre cambia la luz solar a lo largo del año. Pulsa **Esc** para volver al texto. Esto crea una ilustración nueva; **Explain figure**, en la barra del PDF, explica una figura que ya está en la página.

**Elige el modelo una vez.** En **Configuración → IA** → **Default AI model**, selecciona un proveedor y modelo configurados para Preguntar y el chat del asistente. Los pasos de **Interactive 3D** suelen heredar ese modelo con **Use default**. Cambia solo el paso que necesite otro modelo. La revisión de imágenes requiere un modelo compatible y algunas otras herramientas de IA tienen su propia configuración.

**Qué comprueba Plethora.** Puede revisar el diagrama localmente y, si lo permiten tus ajustes y tu autorización, pedir a un modelo visual que lo revise e intentar corregirlo. La revisión estricta puede ocultar el diagrama si no se puede revisar o no pasa la comprobación. La explicación puede seguir disponible. La revisión en línea puede enviar la imagen renderizada y el texto pertinente al proveedor y consumir cuota. No garantiza la exactitud científica.

**Recortes de PDF y límites de uso.** En el escritorio, un modelo con visión de tu plan de ChatGPT puede explicar el recorte sin otra clave API. Comprueba la vista previa: solo se envía la imagen recortada, no todo el PDF ni el texto circundante. Si ChatGPT indica que alcanzaste un límite, el recorte sigue visible. Usa **Manage ChatGPT usage**; Plethora no cambia de proveedor automáticamente.

### Perfiles de idioma opcionales

Si el aprendizaje de idiomas está activado, los controles del perfil están plegados en el plan. Elige **None** y guarda para desvincular el perfil. Para ocultar estos controles en todos los planes, desactiva **Show language-learning tools in readers** en **Configuración → Aprendizaje de idiomas**.

---

## Análisis y seguimiento del progreso

### Descripción general del panel

La pestaña **Análisis** unifica sesiones de aprendizaje guiado, revisiones de repetición espaciada, lectura incremental, reproducción multimedia, sesiones de Focus Timer y planes de estudio en un único espacio de trabajo de análisis local. Utilice la barra de filtro superior para cambiar entre siete secciones: **Resumen**, **Sesiones de aprendizaje**, **Memoria y reseñas**, **Lectura y medios**, **Planes de estudio** y **Hábitos y objetivos**, además de **Información de aprendizaje**, y divida cualquier vista por fecha preestablecida (**Hoy**, **Ayer**, **Últimos 7 días**, **Últimos 30 días**, **Últimos 90 días**, **Este año**, **Todo el tiempo** o **Personalizado**).

**Puente Horizonte y Planes de Estudio de hoy:**
- **Hitos de arriba hacia abajo**: muestra planes de estudio activos, próximos temas del plan de estudios y evaluaciones pendientes con un iniciador de **Reanudar hitos** con 1 clic.
- **Descubrimiento orgánico ascendente**: muestra revisiones pendientes de FSRS y extractos de alta prioridad con un iniciador de **Iniciar sesión de cola** de 1 clic.
- **Inyectar conceptos débiles en la cola**: en cualquier tarjeta de brecha de conocimiento, haga clic en **Inyectar conceptos débiles en la cola** para generar un extracto de alta urgencia (`Prioridad 8`) y una tarjeta didáctica vinculada del pasaje fuente subyacente.

**Métricas clave y procedencia de las métricas:**
- **Tiempo de aprendizaje activo**: duración del estudio activo monotónico, superpuesto y fusionado en sesiones guiadas y superficies independientes (excluidos el tiempo de inactividad, los descansos y los intervalos de sueño)
- **Tarjetas vencidas hoy**: número en espera de revisión
- **Total de tarjetas**: todas las tarjetas del sistema
- **Tasa de recuperación/retención**: porcentaje recordado (cuando no existen reseñas calificadas en el rango seleccionado, Plethora muestra *No disponible* en lugar de fabricar "0%`)
- **Racha de estudios**: días consecutivos de actividad
- **Tarjetas aprendidas**: Total de tarjetas creadas

### Sesiones de aprendizaje e historia

La sección **Sesiones de aprendizaje** almacena un historial permanente y con capacidad de búsqueda de sus sesiones de aprendizaje guiado:

- **Lista de sesiones y filtrado**: filtre sesiones históricas por rango de fechas, valor preestablecido, estado del ciclo de vida (completado, finalizado anticipadamente, interrumpido o salido) o consulta de búsqueda.
- **Desglose de detalles de la sesión**: haga clic en cualquier sesión (o elija **Ver detalles de la sesión** en un resumen de finalización de la sesión) para inspeccionar las duraciones planificadas versus activas, pausadas y de pausa, el ajuste preestablecido congelado y la instantánea de la política de tiempo, los motivos y el progreso de finalización de cada actividad, enlaces directos a documentos o presentaciones subyacentes y una comparación con sus sesiones históricas.

### Gráficos de actividades y lectura/medios

**Resumen y gráficos de actividad:**
- **Mapa de calor de revisión y actividad de 30 días**: gráfico de barras y mapa de calor de calendario que muestra revisiones diarias y tiempo de aprendizaje activo, codificados por colores según calificación (Otra vez/Difícil/Bueno/Fácil)
- **Curva de aprendizaje**: gráfico de líneas que muestra el total de tarjetas y el crecimiento de la base de conocimientos a lo largo del tiempo.
- **Lectura y medios**: agrega tiempo activo y progreso de finalización en documentos, extractos, reproductores de video, podcasts, audiolibros y sesiones de Focus Timer.
- **Planes de estudio**: realiza un seguimiento de la finalización de los hitos del plan de estudios, las puntuaciones de las evaluaciones y el progreso de la lectura guiada.

### Estadísticas de memoria y reseñas

**Revisar estadísticas:**
- Total de revisiones completadas y distribución de calificaciones (Otra vez / Difícil / Bueno / Fácil)
- Reseñas por día, semana o mes.
- Contabilidad deduplicada: las revisiones completadas dentro de una sesión guiada cuentan tanto para el resumen de esa sesión como para su historial de revisiones general sin conteo doble

**Estadísticas de la tarjeta:**
- Total de tarjetas por categoría y tipo (Flashcard, Cloze, Q&A, Image Occlusion)
- Tarjetas nuevas versus tarjetas maduras, Knowledge Health y **Leech Dashboard**

**Métricas de algoritmo compatible con el programador (FSRS / SM-20):**
- Estabilidad y dificultad media.
- Curva de recuperación y olvido prevista.
- **Simulador de pronóstico**: próxima carga de trabajo de revisión del proyecto

### Desglose de categorías

Ver desempeño por área temática:

- Tarjetas por categoría
- Tasa de retención por categoría
- Nivel de actividad por categoría
- Identificar áreas fuertes/débiles.

### Hábitos, metas y rachas

**Establecer objetivos versionados:**
1. Abra **Análisis** → **Hábitos y objetivos**
2. Establezca objetivos diarios/semanales de tarjetas para revisar, minutos de estudio activo o sesiones completadas.
3. El logro histórico de objetivos respeta la versión objetivo activa en cada fecha anterior, por lo que cambiar un objetivo hoy no reescribe el cumplimiento anterior.
4. Realice un seguimiento de los indicadores de progreso y las rachas de coherencia.

**Rachas de estudio:**
- Días consecutivos con actividad de aprendizaje calificada.
- Las rachas actuales y más largas se muestran en el tablero.

### Información de aprendizaje personalizada

La sección **Learning Insights** genera observaciones deterministas sin conexión a partir de su historial de aprendizaje local sin enviar datos a servidores externos:

- **Seis categorías alternables**: filtre información entre **Progreso**, **Memoria**, **Hábitos**, **Equilibrio**, **Planes de estudio** y **Metas**.
- **Tamaño de muestra y selección de validez**: las estadísticas muestran niveles de confianza y recuentos de muestras (`n=...`) y se suprimen automáticamente cuando el historial es demasiado pequeño (por ejemplo, menos de 5 sesiones guiadas o 20 revisiones calificadas) para evitar conclusiones engañosas.
- **Descarte y preferencias**: descarte información individual o desactive categorías enteras en cualquier momento. (Las correlaciones opcionales del sueño y los ritmos circadianos permanecen aisladas en la Bóveda de salud separada en **Seguimiento del sueño e información sobre el aprendizaje**).

### Propiedad, exportación y privacidad de datos

Todos los análisis de aprendizaje se ejecutan localmente y sin conexión. Desde **Analytics** → **Descripción general** (**Propiedad de datos, exportación y privacidad**) o **Analytics** → **Exportar**, puede:

1. **Exportar JSON** o **Exportar CSV**: descargue un paquete de análisis completo para el rango de fechas activo y los filtros (o exporte informes resumidos **PDF** imprimibles).
2. **Borrar historial de sesión**: elimine la sesión guiada almacenada y los registros de intervalo de tiempo activo sin afectar los `review_results` de repetición espaciada o el estado del programador.

---

## Seguimiento del sueño e información sobre el aprendizaje

Conecte su historial de sueño, ritmos circadianos y telemetría fisiológica directamente con su rendimiento de aprendizaje en la pestaña **Learning Insights** (accesible a través del ícono HeartPulse en la barra de herramientas del escritorio o en la navegación móvil).

Inspirándose en el clásico SleepChart del Dr. Piotr Woźniak en SuperMemo, Plethora moderniza el sueño y el seguimiento circadiano al combinar observaciones objetivas del sueño con retención de memoria de repeticiones espaciadas (FSRS-7), sesiones de lectura y dominio del plan de estudio.

### Panel de control y gráfico interactivo del sueño

El **Tabla de sueño** visualiza tu historial de sueño y estudio en una línea de tiempo interactiva unificada de varios meses:

- **Anclaje biológico de la fecha de vigilia**: los episodios de sueño están anclados a la fecha biológica de vigilia (zona horaria y horario de verano seguro), lo que garantiza que el sueño nocturno y las siestas diurnas se atribuyan al día cognitivo correcto.
- **Etapas del sueño y siestas**: muestra las etapas del sueño detalladas (profundo, REM, ligero y despierto) junto con las siestas diurnas y las interrupciones del sueño.
- **Superposiciones de sesiones de estudio**: superpone sesiones de revisión de tarjetas didácticas, sesiones de lectura e intentos de evaluación directamente en la línea de tiempo, mostrando exactamente cuándo estudió en relación con sus bloques de sueño y su fase circadiana.
- **Inspección de fechas y resolución de conflictos**: haga clic en cualquier día para inspeccionar métricas detalladas, desglose de las etapas del sueño, procedencia de la fuente y cualquier discrepancia entre dispositivos múltiples.

### Inteligencia circadiana y del sueño

Plethora analiza la calidad y el momento del sueño sin necesidad de equipo clínico:

- **Índice de regularidad del sueño (SRI)**: Mide la consistencia de tu horario de sueño día a día (calculando la probabilidad de que estés en el mismo estado (dormido o despierto) con 24 horas de diferencia). Una mayor regularidad se correlaciona fuertemente con un rendimiento cognitivo estable.
- **Modelo de dos procesos de Borbély**: muestra una simulación de estado de alerta exploratoria y no clínica que combina la presión homeostática del sueño (Proceso S) y el estado de alerta circadiano (Proceso C) para resaltar sus ventanas de aprendizaje pico naturales y sus caídas circadianas.
- **Duración y deuda del sueño**: realiza un seguimiento de los totales de sueño en comparación con su línea de base para monitorear la privación aguda del sueño y la recuperación.
- **Recuperación fisiológica**: visualiza la variabilidad de la frecuencia cardíaca durante la noche (HRV con seguimiento RMSSD y SDNN separado) y la frecuencia cardíaca en reposo (RHR) para reflejar la recuperación y preparación autónoma.

### Rendimiento del aprendizaje y correlación de la memoria

En lugar de asumir que la correlación es igual a la causalidad, Plethora aplica métodos estadísticos conservadores para evaluar cómo el sueño afecta la retención de la memoria:

- **Residuos de recuperación de FSRS-7**: para cada revisión de tarjetas didácticas, Plethora calcula `recuperación_observada - capacidad_de_recuperación predicha` cronológicamente antes de la calificación. Esto aísla el efecto fisiológico del sueño de la edad de la tarjeta y de la dificultad inherente.
- **Latencia de respuesta**: analiza la latencia de registro winsorizada para medir la velocidad de recuperación y el esfuerzo de recuperación en diferentes estados de sueño.
- **Análisis ajustado por factores de confusión**: controles para los ritmos circadianos de la hora del día (`sin`/`cos`), dificultad de la tarjeta y carga de trabajo del estudio previo de 24 horas mediante regresión múltiple intrapersonal.
- **Inspector de evidencia**: haga clic en **Inspeccionar evidencia** en cualquier patrón personal para inspeccionar los tamaños de muestra, los intervalos de confianza de arranque de bloques agrupados por días y el control de la tasa de descubrimiento falso (FDR) de Benjamini-Hochberg. Plethora marca explícitamente asociaciones donde los datos son insuficientes en lugar de presentar conclusiones prematuras.
- **Tarjeta de información sobre la salud del plan de estudio**: aparecen resúmenes de salud integrados en las vistas de Progreso del plan de estudio y Inicio, que muestran cómo la regularidad y duración del sueño se alinean con los hitos del plan de estudios y el desempeño en los exámenes.

### Fuentes de datos y conexiones portátiles

Plethora admite una gama completa de opciones de recopilación de datos, desde seguimiento manual sin dispositivos portátiles hasta ecosistemas portátiles de múltiples dispositivos:

- **Se requiere cero dispositivo portátil (registro manual)**: haga clic en **Registrar sueño** para registrar el sueño manualmente (hora de acostarse, hora de despertarse, clasificación de calidad y etapas opcionales).
- **Datos de muestra interactivos**: haga clic en **Datos de muestra** para explorar el conjunto completo de funciones utilizando un conjunto de datos sintético temporal cargado en una bóveda en memoria sin modificar sus registros reales.
- **Importación y exportación de archivos**: importe registros de salud y sueño desde hojas de cálculo Apple Health (`export.xml`), Plethora Health JSON o CSV. Exporte sus datos como JSON/CSV estándar o como un paquete cifrado protegido con frase de contraseña (`.plethora-health.enc` usando PBKDF2 y AES-256-GCM).
- **Puentes móviles nativos**: en iOS, conecte **Apple HealthKit**; en Android, conecte **Android Health Connect** para una sincronización en segundo plano incremental y automatizada.
- **Proveedores de dispositivos portátiles en la nube**: conectores directos OAuth 2.0 PKCE para **Oura Ring** (Cloud API v2), **WHOOP** (Developer API v2) y **Google Health** (v4, que cubre Pixel Watch y Fitbit).
- **Prioridad de fuente**: cuando varios dispositivos registran la misma ventana de suspensión (por ejemplo, Apple Watch y Oura Ring), Plethora deduplica los registros según la prioridad de su proveedor preferido configurada en Configuración.

### Arquitectura de privacidad local primero

Los datos de salud son confidenciales y están sujetos a un estricto aislamiento local:

- **Bóveda de salud dedicada**: almacenada en una base de datos SQLite separada en el dispositivo (`<app_data_dir>/health/health.db`), aislada físicamente de la base de datos de la biblioteca principal (`plethora.db`).
- **Nube cero y salida de IA**: los registros de salud nunca se incluyen en las copias de seguridad de Plethora, la indexación de fragmentos semánticos o los contextos de avisos de AI/LLM.
- **Eliminación segura de la bóveda**: elimine entradas individuales o realice una limpieza completa de la bóveda con compactación de la base de datos en **Configuración → Integraciones → Salud y dispositivos portátiles**.

---

## Configuración y personalización

### Configuración de apariencia

#### Temas
- **147 temas integrados**: 26 temas seleccionados modernos y 121 temas heredados (claros y oscuros)
- **Vista previa en vivo**: vea los cambios de tema al instante
- **Temas personalizados**: crea tus propios esquemas de color

**Opciones de tema:**
- Oscuro moderno (oscuro predeterminado)
- Material usted (Diseño de materiales 3)
- Luz de aurora
- Azul hielo
- Nocturne Dark, Snow, Cartographer, Focus y muchos más...

#### Creación de temas personalizados

1. Configuración → Apariencia → Personalizar tema
2. Ajustar colores:
   - color primario
   - Color de fondo
   - Color del texto
   - Colores de acento
3. Guardar como tema personalizado
4. Exportar/importar temas para compartir

#### Opciones de visualización
- **Modo denso**: muestra más contenido por pantalla
- **Familia de fuentes**: elija entre 65 fuentes integradas en 5 categorías:
  - Sans-serif (25): Inter, Poppins, Montserrat, Space Grotesk y más
  - Serif (5): Merriweather, Playfair Display, Lora, Crimson Text, Bitter
  - Monospace (31): JetBrains Mono, Fira Code, Source Code Pro y más
  - Pantalla (2): Comic Neue, pantalla mono principal
  - Sistema (4): Sistema UI, Sistema Serif, Sistema Sans, Sistema Mono
- **Tamaño de fuente**: Ajustar el tamaño del texto
- **Animación de tarjeta**: activar/desactivar animaciones
- **Mostrar intervalos de vista previa**: muestra las próximas fechas de revisión

### Configuración de aprendizaje

#### Selección de algoritmo

Plethora programa revisiones de tarjetas con **FSRS-7**, el algoritmo de repetición espaciada de producción. La configuración de aprendizaje muestra FSRS-7 como el único programador; Los algoritmos heredados (SM-18, SM-20, Plethora Classic) permanecen compilados para investigación y migración, pero están ocultos para el selector.

**FSRS-7 (Producción):**
- Modelo de memoria de doble traza (trazas de estabilidad lentas + rápidas)
- Programación fraccionada de tiempo transcurrido para revisiones el mismo día
- Modelo de 34 parámetros con optimización personal opcional
- Clasificaciones de cuatro botones con intervalos de vista previa

#### Parámetros

**Retención deseada:** 0,70 - 0,95
- **90%** (predeterminado): equilibra la retención de saldos y la carga de revisión
- **85%**: Menos reseñas, ligeramente menos retención
- **95%**: retención máxima, más reseñas

**Aprendizaje por día:** 10 - 100
- **20** (predeterminado): manejable para la mayoría de los usuarios
- **50**: Para periodos de estudio intensivos
- **10**: carga de revisión ligera

**Revisión por día:** 50 - 500
- **200** (predeterminado): límite diario razonable
- **500**: Para eliminar el trabajo atrasado
- **50**: Días de revisión ligeros

#### Configuración de intervalo

**Intervalos de tarjetas nuevas:**
- Intervalo de graduación (buena calificación): 1-10 días
- Intervalo fácil: 3-21 días
- Intervalo mínimo: 1 día

**Intervalo máximo:**
- Limitar los intervalos más largos (365 días por defecto)
- Evita que las tarjetas se programen con demasiada antelación

**Límite de intervalo anterior para contenido largo:**
- El límite de intervalo basado en la duración se aplica al flujo de calificación de documentos más antiguo. No se aplica después de actualizar a Continuación de lectura; Luego, los documentos completos siguen las reglas del calendario descritas en la sección Programación de lectura de documentos.

#### Entrenador de aprendizaje personal y motivación opcional

En **Configuración → Aprendizaje → Entrenador de aprendizaje personal**, configure cómo Plethora muestra proactivamente las sugerencias de estudio:

- **Proactividad del entrenador**:
  - **Desactivado (solo bajo demanda)**: sin empujones proactivos; abrir sugerencias manualmente.
  - **Suave (resumen diario sutil)**: guía diaria ligera (predeterminada).
  - **Equilibrado (empujones de sesión y brecha)**: recomendaciones de sesión y avisos de brecha de conocimiento.
  - **Proactivo (ritmo activo y corrección)**: ritmo activo y sugerencias de corrección específicas.
  - Los empujones proactivos se suprimen automáticamente durante exámenes aislados.
- **Señales de motivación opcionales**: alterna reflexiones de progreso de baja presión e hitos de coherencia (deshabilitados de forma predeterminada).

### Revisar configuración

#### Límites de sesión

**Límites de tiempo:**
- Duración máxima de la sesión (minutos)
- Intervalos de descanso
- Finalización automática después del límite

**Límites de la tarjeta:**
- Tarjetas máximas por sesión
- Límite separado para tarjetas nuevas
- Nuevamente límite de tarjeta

#### Opciones de calificación

**Atajos de calificación:**
- Personalizar atajos de teclado
- Establecer calificación predeterminada (tecla espaciadora)
- Activar/desactivar atajos de calificación

**Avance automático:**
- Pasar automáticamente a la siguiente tarjeta después de calificar
- Retraso antes del avance automático (segundos)

### Configuración general

#### Guardar automáticamente
- Intervalo de guardado (segundos)
- Ahorre en la calificación de la tarjeta
- Guardar al cambiar de pestaña

#### Documentos recientes
- Máximo de artículos recientes (5-50)
- Borrar documentos recientes

#### Categoría predeterminada
- Establecer categoría para nuevos artículos
- Puede anularse por elemento

#### Estadísticas
- Seguimiento del tiempo de revisión
- Seguimiento del recuento de tarjetas
- Intervalo de actualización (en tiempo real versus periódico)

### Copia de seguridad y restauración

Esta edición no sincroniza automáticamente la biblioteca entre dispositivos. Utiliza **Copia de seguridad y restauración** para transferir una copia local de tu biblioteca.

Plethora proporciona un sistema completo de copia de seguridad y restauración para proteger sus datos de aprendizaje y migrar entre dispositivos.

#### Copia de seguridad completa de la aplicación

**Lo que se respalda:**
- **Configuración**: todas las preferencias, temas, parámetros de aprendizaje
- **Documentos**: todos los documentos importados con metadatos
- **Extractos**: todos los aspectos destacados y el contenido extraído
- **Elementos de aprendizaje**: todas las tarjetas didácticas, eliminaciones de cloze, tarjetas de preguntas y respuestas
- **Datos de programación**: estados de memoria del algoritmo (estabilidad, dificultad, intervalos), fechas de vencimiento
- **Colecciones**: todas las colecciones y asignaciones de documentos.
- **Estado de la interfaz de usuario**: estado de la barra lateral, preferencias de tema
- **Opcional**: archivos de documentos reales (PDF, EPUB, etc.)

**Creando una copia de seguridad:**

1. Vaya a **Configuración → Importar/Exportar → Copia de seguridad completa de la aplicación**
2. Haga clic en **Abrir copia de seguridad y restauración**
3. Seleccione **Exportar copia de seguridad**
4. Agregue una etiqueta opcional (por ejemplo, "Antes de formatear la PC")
5. Elija si desea incluir archivos de documentos:
   - **Solo metadatos**: archivo más pequeño (~KB-MB), vuelva a importar archivos por separado
   - **Incluir archivos**: archivo más grande (~MB-GB), copia de seguridad completa e independiente
6. Haga clic en **Exportar copia de seguridad** y guarde el archivo `.incrementum`.

**Formato de archivo:**
- Extensión: `.incrementum`
- Formato: JSON con comentario de encabezado
- Denominación: `incrementum-backup-[etiqueta]-[fecha]-[hora].incrementum`

**Restaurando desde Copia de Seguridad:**

1. Vaya a **Configuración → Importar/Exportar → Copia de seguridad completa de la aplicación**
2. Haga clic en **Abrir copia de seguridad y restauración**
3. Seleccione **Importar copia de seguridad**
4. Elija su archivo `.incrementum`
5. Obtenga una vista previa de lo que hay en la copia de seguridad:
   - Recuento de documentos
   - Recuento de extractos
   - Recuento de elementos de aprendizaje
   - Recuento de colecciones
   - Si se incluyen archivos
6. Configure las opciones de importación (opcional):
   - **Qué importar**: elija tipos de datos específicos
   - **Manejo de duplicados**: omitir, reemplazar o fusionar
   - **Importar archivos**: si se deben restaurar archivos de documentos
7. Haga clic en **Importar copia de seguridad**
8. Espere a que se complete la importación (se muestra el progreso)

**Estrategias de manejo duplicadas:**
- **Omitir**: omitir elementos que ya existen (recomendado para la mayoría de los casos)
- **Reemplazar**: sobrescribe elementos existentes con versiones de respaldo
- **Fusionar**: crea nuevas copias de todos los elementos (puede crear duplicados)

**Casos de uso:**

| Escenario | Enfoque recomendado |
|----------|---------------------|
| **Migrar a una computadora nueva** | Exportar con archivos, importar en una máquina nueva |
| **Copia de seguridad antes de cambios importantes** | Copia de seguridad rápida solo de metadatos |
| **Sincronización entre dispositivos** | Flujo de trabajo de exportación/importación |
| **Compartir colecciones** | Exportar colecciones específicas |
| **Archivar datos antiguos** | Exportar y almacenar a largo plazo |
| **Restaurar después de reformatear** | Importar copia de seguridad completa con archivos |

**Notas importantes:**
- **Preservación de programación**: todos los datos de programación (estabilidad, dificultad, fechas de vencimiento) para todos los tipos de algoritmos se conservan exactamente
- **Rutas de archivos**: al importar sin archivos, deberá volver a importar los documentos originales. Plethora los comparará por hash de contenido y restaurará los metadatos
- **Compatibilidad de versiones**: las copias de seguridad son compatibles con versiones posteriores, pero es posible que no funcionen con versiones anteriores de la aplicación.
- **Almacenamiento**: mantenga las copias de seguridad seguras: contienen sus datos personales de aprendizaje

#### Opciones de copia de seguridad heredadas

**Copias de seguridad automáticas:**
- Frecuencia de respaldo (diaria, semanal)
- Máximo de copias de seguridad para conservar (5-50)
- Ubicación de la copia de seguridad

**Copia de seguridad manual:**
- Configuración → Copia de seguridad → Crear copia de seguridad
- Elige la ubicación
- Incluye todos los datos y configuraciones.

**Restaurar:**
- Configuración → Copia de seguridad → Restaurar
- Seleccionar archivo de copia de seguridad
- Confirmar restauración (reemplaza los datos actuales)

### Atajos de teclado

#### Atajos globales

| Atajo | Acción |
|----------|--------|
| `Ctrl+K` | Abrir paleta de comandos |
| `Ctrl+P` | Abrir paleta de comandos (alternativa) |
| `Ctrl+,` | Abrir configuración |
| `Ctrl+D` | Ir al panel |
| `Ctrl+Q` | Ir a la cola |
| `Ctrl+R` | Iniciar revisión |
| `Ctrl+O` | Abrir documento |
| `Ctrl+N` | Documento de importación (alternativo) |

#### Personalización

1. Configuración → Combinaciones de teclas
2. Seleccione la acción para reasignar
3. Presione nueva combinación de teclas
4. Guardar cambios

**Restablecer los valores predeterminados:** Haga clic en el botón "Restablecer todo".

### Configuración de integración

#### Integración de Anki

**Configuración:**
1. Configuración → Integraciones → Anki
2. Configure la URL de AnkiConnect (predeterminada: `http://localhost:8765`)
3. Prueba de conexión
4. Habilite la sincronización bidireccional

**Opciones de sincronización:**
- Sincronización con Anki al crear la tarjeta
- Intervalos de sincronización de Anki
- Mapeo de mazos (categoría Plethora → mazo Anki)
- Sincronización de etiquetas

#### Integración de obsidiana

**Configuración:**
1. Configuración → Integraciones → Obsidiana
2. Establecer la ruta de la bóveda
3. Configurar plantilla
4. Habilite la sincronización

**Funciones de sincronización:**
- Exportar tarjetas a notas de obsidiana.
- Importar notas como tarjetas.
- Integración de notas diarias.
- Sincronización de etiquetas bidireccional

#### Integración de NotebookLM

Utilice NotebookLM dentro de Plethora para investigar, generar artefactos de estudio y guardar extractos revisables.

**Configuración:**
1. Configuración → Funciones → habilitar **NotebookLM**
2. Configuración → Integraciones → **NotebookLM**
3. Haga clic en **Conectar** y elija el proveedor (`mock` para realizar pruebas, `cli` para NotebookLM en vivo)
4. Seleccione o cree un cuaderno activo

**Creación de cuadernos:**
- Haga clic en **Nuevo cuaderno** (barra lateral o estado vacío) e ingrese un título en el cuadro de diálogo de la aplicación
- El título se envía a NotebookLM con el primer clic; no es necesario un segundo intento
- Mientras se crea un cuaderno, el botón muestra una rueda giratoria y está deshabilitado; Los fracasos surgen como un brindis en lugar de no hacer nada en silencio.
- Al crear desde el estado vacío, se selecciona el nuevo cuaderno automáticamente, por lo que su próxima acción se ejecuta en él

**Qué puedes hacer:**
- Haga preguntas en el chat de NotebookLM directamente desde Plethora
- Ejecutar indicaciones de investigación (investigación en cuaderno asistida por web)
- Generar artefactos:
  - Tarjetas didácticas
  - Prueba
  - Informe (documento informativo)
  - Guía de estudio
  - Mapa mental
  - Tabla de datos
  - Presentación de diapositivas (formato: detallado/presentador, duración: predeterminado/corto)
  - Infografía (orientación, nivel de detalle y opciones de estilo)
  - Descripción general de audio
  - Descripción general del vídeo
- Vista previa de artefactos en la aplicación:
  - Texto/artefactos estructurados (informe, guía de estudio, mapa mental, tabla de datos) renderizados en visores dedicados
  - Las descripciones generales de audio y video se reproducen en línea a través de los reproductores multimedia de la aplicación.
  - Las infografías se muestran como imágenes.
  - Las presentaciones de diapositivas se muestran como archivos PDF
- Sincronizar tarjetas didácticas/elementos de cuestionario generados en la cola de revisión de Plethora

**Acciones de artefactos (en el visor):**
- **Copiar**: copia el contenido del artefacto en el portapapeles.
- **Copiar como Markdown**: copia la exportación de Markdown (texto y artefactos estructurados)
- **Guardar en la biblioteca**: importa el artefacto a la colección actual como un documento; Los artefactos ya guardados informan que en lugar de duplicarse
- **Exportar**: guarda el artefacto como un archivo Markdown a través del cuadro de diálogo de guardado nativo (la exportación JSON/HTML está disponible en los detalles del trabajo de Studio)

**Importando artefactos a la biblioteca:**
- Los informes y guías de estudio se importan como documentos Markdown, listos para la cola y la extracción.
- Los mapas mentales y las tablas de datos se importan como documentos estructurados que mantienen a sus visores interactivos.
- Las resúmenes de audio se importan como elementos de estilo podcast; Resúmenes de vídeo como elementos de vídeo
- Importación de presentaciones de diapositivas como documentos PDF; Las infografías se importan como documentos de imagen y también se agregan al **Registro de imágenes** (desduplicadas por contenido, por lo que volver a guardarlas no crea duplicados)
- Los artefactos importados llegan a la raíz de la biblioteca de la colección y se vuelven elegibles para la cola en los mismos términos que otros artículos de la biblioteca.

**Agregando fuentes:**
- Agregue una **URL**, un enlace de **YouTube**, un **texto** pegado, un **archivo** local o elija un documento de su **Biblioteca**
- Los documentos de la biblioteca se adjuntan a través del mismo canal de ingesta y muestran el estado pendiente hasta que NotebookLM termine de procesarlos.
- Se detectan los documentos ya adjuntos para que no agregues duplicados

**Guardar respuestas de chat como extractos:**
1. Abra el chat del espacio de trabajo de NotebookLM
2. En cualquier respuesta del asistente, haga clic en **Guardar como extracto**
3. Opcional: resalte primero parte de la respuesta para guardar solo el texto seleccionado
4. Plethora crea un extracto vinculado a NotebookLM con metadatos de hilo/fuente
5. Las respuestas guardadas muestran un indicador **ya guardadas** para evitar duplicados

**Preguntas y respuestas sobre el documento + Flujo de trabajo de NotebookLM:**
1. Abrir un documento en Plethora
2. Utilice **Preguntas y respuestas sobre documentos** con el modo de investigación NotebookLM
3. Editar/refinar el texto de respuesta generado en línea
4. Cree extractos de la respuesta refinada.
5. Genere tarjetas didácticas/cloze/elementos de preguntas y respuestas a partir de esos extractos.

**Solución de problemas:**
- Si la vista previa del artefacto indica que los medios no están disponibles, espere a que finalice la generación de NotebookLM y vuelva a abrir el artefacto.
- Si un video, audio, infografía o diapositivas no se muestran, vuelva a abrir el artefacto: el video/audio y la infografía vuelven a intentarlo a través de una ruta de medios alternativa automáticamente; Las presentaciones de diapositivas ofrecen la opción "Abrir con visor alternativo" cuando no se cargan.
- Si utiliza el proveedor `cli`, asegúrese de que el sidecar/CLI de NotebookLM esté disponible en su compilación.
- Si cambió de proveedor o la autenticación expiró, vuelva a conectarse en Integraciones → NotebookLM.

#### Menciones de sección (`#`)

Escriba `#` en el Asistente (o en Flashcard Studio) para mencionar parte de un documento en su pregunta o mensaje.

- Los documentos con títulos o un esquema PDF/EPUB enumeran sus secciones, como antes.
- Un artículo importado simple y sin encabezados obtiene un **índice de sección derivado**: los párrafos se agrupan en segmentos etiquetados, por lo que la ventana emergente nunca está vacía para un documento que tiene texto legible.
- Si tiene texto **seleccionado** en el documento, su selección aparece como la primera entrada; al elegirla, se adjunta exactamente el texto seleccionado como contexto (truncado al presupuesto de contexto si es necesario, con un aviso).
- Si el documento no tiene texto extraíble, la ventana emergente lo dice explícitamente en lugar de mostrar una lista vacía.

#### Integración de salud y wearables

Administre conexiones portátiles, prioridad de fuentes de datos y almacenamiento en bóveda local:

1. Vaya a **Configuración → Integraciones → Salud y dispositivos portátiles**.
2. **Bóveda de estado local**: revise el tamaño de almacenamiento de la base de datos, el recuento de registros y la fecha de la última optimización.
3. **Conectar proveedores**: conecte plataformas nativas compatibles (Apple HealthKit en iOS, Health Connect en Android) o proveedores de nube (Oura, WHOOP, Google Health).
4. **Prioridad de fuente**: organice el orden de prioridad de sus fuentes conectadas para controlar qué proveedor tiene prioridad cuando se registran datos de sueño superpuestos.
5. **Transferencia de datos**: importe archivos de salud locales o exporte copias de seguridad `.plethora-health.enc` cifradas con contraseña.
6. **Wipe Vault**: borre completamente todos los registros locales de salud y sueño con la compactación automatizada de SQLite.

#### Servidores MCP

**Servidores de protocolo de contexto modelo (MCP):**

Conecte hasta 3 servidores MCP para funciones impulsadas por IA:

1. Configuración → AI → Servidores MCP
2. Agregar la URL del servidor
3. Configurar la autenticación
4. Habilite las funciones:
   - Generación de tarjetas inteligentes
   - Resumen de contenido
   - Asistencia con preguntas y respuestas
   - Etiquetado automático

### Configuración de IA

#### Proveedores de control de calidad

Configure proveedores de IA para la generación de tarjetas:

**Proveedores admitidos:**
-OpenAI (GPT-4, GPT-3.5)
- Antrópico (Claude)
- Ollama (modelos locales como Llama, Mistral, Qwen)
- OpenRouter (acceso a muchos modelos, incluidos niveles gratuitos)
- llama.cpp / vLLM (cualquier modelo GGUF a través de API compatible con OpenAI)
- Puntos finales API personalizados

**Configuraciones por proveedor:**
- Clave API
- Nombre del modelo
- Temperatura (creatividad)
- Fichas máximas
- Aviso del sistema

#### Inteligencia de Apple en el dispositivo (Mac y iPhone)

En dispositivos Apple compatibles, Plethora puede ejecutar muchas funciones de IA utilizando **Apple Foundation Models**, el modelo de lenguaje integrado en el dispositivo de Apple. Esto es independiente de los proveedores de nube (OpenAI, Ollama, etc.) y **no requiere una clave API**.

**Qué es:** Generación de texto en el dispositivo para tareas como etiquetado inteligente, resúmenes, generación de tarjetas didácticas y respuestas de Ask Library.

**Lo que no es:** Apple Foundation Models **no** transcribe videos o audio, **no** lee texto en voz alta (TTS) y **no** analiza fotografías. Utilice la configuración **Transcripción de audio** y **TTS** de Plethora para esos trabajos.

**Requisitos:**
- **Mac:** macOS 26 o posterior, Apple Silicon, Apple Intelligence activados en Configuración del sistema
- **iPhone/iPad:** iOS 26 o posterior, dispositivo compatible con Apple Intelligence habilitado

**Cómo encenderlo:**
1. Abra **Configuración → Configuración del proveedor de IA**
2. Desplázate hasta **IA en el dispositivo**
3. Activa **Preferir IA en el dispositivo**
4. Verifique que **Foundation Models** (o **Apple Intelligence**) muestre **Listo**

Cuando está listo, Plethora utiliza automáticamente la IA de Apple en el dispositivo para las tareas admitidas. No agrega Apple a la lista de proveedores de la nube.

**Qué puedes hacer con la IA de Apple en el dispositivo:**

| Característica | ¿Funciona en el dispositivo? |
|---------|------------------|
| Etiquetado inteligente | Sí |
| Resumir / explicar un pasaje | Sí |
| Pregunta a la Biblioteca (respuestas de tu biblioteca) | Sí |
| Generar tarjetas didácticas a partir de texto | Sí |
| Extraiga puntos clave, preguntas de estudio | Sí |
| Consejos para revisar el estudio | Sí |
| Transcribir vídeos o audiolibros | No: use **Configuración → Transcripción de audio** |
| Leer texto en voz alta (TTS) | No: utilice **Configuración → Texto a voz** |
| Describir imágenes / OCR | No: utilice OCR o funciones de visión |

**Privacidad:**
- El procesamiento permanece **en su dispositivo** de forma predeterminada
- **Permitir respaldo en la nube** está desactivado de forma predeterminada: si la IA en el dispositivo no puede completar una tarea, Plethora **no** enviará silenciosamente su contenido a un proveedor de nube pago.
- Puede habilitar el respaldo de la nube si desea que Plethora vuelva a intentarlo con su proveedor de nube configurado cuando la IA en el dispositivo no esté disponible

**Si el estado no es Listo:**

| Estado | Lo que significa | Qué probar |
|--------|---------------|-------------|
| Listo | La IA en el dispositivo está disponible | Comience a utilizar las funciones de IA con normalidad |
| Descargando… | El modelo del sistema aún se está instalando | Espere y luego toque **Actualizar** en IA en el dispositivo |
| Discapacitado | La inteligencia de Apple está apagada | Habilite Apple Intelligence en la configuración del sistema |
| No elegible | El dispositivo o la región no lo admiten | Utilice una nube o un proveedor local en su lugar |
| SO no compatible | macOS/iOS inferior a la versión 26 | Actualice su sistema o utilice otro proveedor |

**Consejo:** Los documentos largos se manejan automáticamente: Plethora los divide en partes que se ajustan a la ventana contextual del dispositivo y luego combina los resultados. No es necesario configurar esto.

#### IA de Windows en el dispositivo (Windows 11)

En el escritorio de Windows, Plethora puede ejecutar tareas de IA **en su PC** sin enviar el contenido de su biblioteca a OpenAI, Anthropic u otras API en la nube que configure por separado. Windows ofrece dos rutas complementarias en el dispositivo:

1. **IA del sistema en el dispositivo**: API de IA de Windows integradas para tareas de texto y OCR cuando su PC y la versión de Windows las admiten.
2. **Foundry Local**: un servidor local opcional compatible con OpenAI que usted mismo instala (funciona en muchas GPU, incluido el hardware sin una NPU Copilot+)

Estas rutas son independientes de los proveedores de la nube y **no utilice su clave API de OpenAI** a menos que habilite el respaldo de la nube.

**Qué es:** Generación de texto en el dispositivo para etiquetado inteligente, resumen de pasajes, ideas para tarjetas didácticas, respuestas de Ask Library y accesos directos al flujo de trabajo, además de **OCR del sistema de Windows** para archivos PDF e imágenes escaneados cuando está habilitado en **Configuración → Documentos → OCR**.

**Lo que no es:** La IA del sistema en el dispositivo **no** transcribe audio o video (use **Configuración → Transcripción de audio**), **no** lee texto en voz alta (use **Configuración → Texto a voz**) y **no** se ejecuta en todas las PC con Windows. Las funciones de Copilot+ NPU (Phi Silica text AI y Windows System OCR) requieren hardware y las versiones de Windows que muchas PC para juegos no cumplen: **Foundry Local**, **Tesseract** o un proveedor de nube siguen siendo las opciones prácticas allí.

**Requisitos:**
- **Windows 11 versión 24H2 o posterior** (compilación 26100+) para verificaciones de estado de IA en el dispositivo del sistema
- **Identidad del paquete** registrada durante la instalación (el instalador de Windows de Plethora registra automáticamente una identidad MSIX escasa; si el registro falla, la IA del sistema en el dispositivo permanece inactiva)
- **Hardware de clase Copilot+/NPU** para el modelo de lenguaje Phi Silica de Microsoft: muchas GPU discretas (por ejemplo, tarjetas GeForce más antiguas) no pueden usar IA de texto de nivel 1 incluso cuando Foundry Local funciona bien
- **Foundry Local:** cualquier PC con Windows donde instale y habilite el tiempo de ejecución de Foundry Local

**Cómo encenderlo:**
1. Abra **Configuración → Configuración del proveedor de IA**
2. Desplázate hasta **IA en el dispositivo**
3. Activa **Preferir IA en el dispositivo**
4. Revise las filas de estado de **AI en el dispositivo del sistema** y **Foundry Local**

Cuando **Preferir IA en el dispositivo** está activado, Plethora prueba la IA del sistema en el dispositivo primero en Windows, luego Foundry Local si está habilitado, antes que su proveedor de nube configurado, a menos que **Permitir respaldo en la nube** esté desactivado, en cuyo caso las fallas permanecen en el dispositivo.

**Qué puedes hacer:**

| Característica | Sistema de IA en el dispositivo | Local de Fundición |
|---------|---------------------|---------------|
| Etiquetado inteligente | Cuando esté listo | Cuando el tiempo de ejecución + modelo está listo |
| Resumir / explicar un pasaje | Cuando esté listo | Cuando esté listo |
| Pregunte a la Biblioteca | Cuando esté listo | Cuando esté listo |
| Generar tarjetas didácticas a partir de texto | Cuando esté listo | Cuando esté listo |
| OCR al importar / PDF (OCR del sistema Windows) | Cuando esté listo el OCR | No: utilice Tesseract o OCR en la nube |
| Transcribir audio o vídeo | No | No |
| Leer texto en voz alta (TTS) | No | No |

**Documentos → OCR:** Cuando aparezca **OCR del sistema Windows** en **Configuración → Documentos → OCR**, selecciónelo directamente o habilite **Preferir OCR del sistema Windows** para usarlo automáticamente para importar y OCR de PDF cuando esté disponible. Utiliza la misma pila de IA de Windows que la anterior y recurre a Tesseract o al proveedor de OCR elegido cuando no está disponible.

**Privacidad:**
- **Prefiere la IA en el dispositivo** enruta primero las tareas admitidas a los backends en el dispositivo
- **Permitir respaldo en la nube** está desactivado de forma predeterminada: Plethora **no** enviará silenciosamente el contenido de su biblioteca a las API pagas en la nube cuando falle la IA en el dispositivo.
- Foundry Local mantiene la inferencia en su máquina; sólo se contacta con su punto final local configurado

**Si el estado no es Listo:**

| Estado | Lo que significa | Qué probar |
|--------|---------------|-------------|
| Disponible / Listo | La función está lista | Utilice las funciones de IA con normalidad; abra **Diagnóstico** si algo aún falla |
| Descargable / Descargando | El modelo Windows AI aún no está instalado | Espere a que se instale Windows Update o el modelo, luego toque **Actualizar** |
| Falta la identidad del paquete | MSIX disperso no registrado | Reinstale o repare Plethora; verifique las rutas MSIX dispersas en **Diagnóstico** |
| Acceso limitado denegado | Phi Silica necesita un desbloqueo de Microsoft LAF | Sólo configuración avanzada; no requerido para Foundry Local |
| Hardware no compatible | La PC carece de la NPU requerida para esta función de IA de Windows | Habilite **Foundry Local**, use un proveedor de nube o use Tesseract para OCR |
| SO no compatible | Compilación de Windows por debajo de 24H2 | Actualice Windows o use Foundry Local/nube |

Abra **Configuración → IA en el dispositivo → Diagnóstico** en Windows para conocer la identidad del paquete, la disponibilidad del puente, el estado de preparación para OCR y el estado del endpoint local de Foundry.

**Consejo:** En una PC para juegos con una GPU potente pero sin NPU Copilot+, **Foundry Local** suele ser la ruta realista de IA en el dispositivo. El estado de la IA del sistema en el dispositivo sigue siendo útil para ver por qué Phi Silica o el OCR del sistema de Windows no están disponibles en su hardware.

#### Generación automática

**Generación de tarjeta:**
- Habilitar la generación automática a partir de extractos.
- Número de tarjetas por extracto
- Umbral de calidad
- Requerir aprobación manual

**Resumen:**
- Resumir automáticamente extractos largos
- Longitud del resumen (corto, medio, largo)
- Incluir en el contenido de la tarjeta.

#### Ventana de contexto

**Límites de tokens:**
- Máximo de tokens por solicitud (longitud de la respuesta)
- Contexto de tarjetas relacionadas.
- Longitud del fragmento del documento

**Modelos locales (Ollama):**
- **Ventana de contexto** es el tamaño de caché KV en tiempo de ejecución enviado como `num_ctx` (cuánto mensaje + respuesta puede caber). Comience entre 8K y 16K; los valores más altos utilizan más GPU/RAM.
- **Tokens de respuesta máxima** es un límite separado en la longitud generada (`num_predict`). No es la ventana de contexto.
- La resolución automática alcanza un valor práctico entre 4K y 16K, nunca el máximo teórico del modelo.
- Los proveedores de la nube todavía usan solo la configuración de respuesta máxima para la longitud de salida.

---

## Funciones avanzadas

### Gráfico de conocimiento

Visualice las conexiones entre sus conocimientos:

**Vista de gráfico 2D:**
- Nodos: Documentos, extractos, tarjetas.
- Bordes: Relaciones (misma categoría, etiquetas, referencias)
- Diseño dirigido por la fuerza
- Navegación interactiva

**Esfera de conocimiento 3D:**
- Visualización 3D inmersiva
- Girar, hacer zoom, desplazarse
- Codificado por colores por categoría
- Haga clic en los nodos para ver el contenido

**Características:**
- Buscar y filtrar
- Resaltar elementos relacionados
- Exportar como imagen
- Identificar lagunas de conocimiento
- **Modos de mapa de calor**: cambie entre **Predeterminado**, **Recuperabilidad/sanguijuela** (carmesí para sanguijuelas con lapsos de `4+`, ámbar para baja recuperabilidad, esmeralda para una recuperación saludable) y **Densidad de extracto** (coloreado según el recuento de extractos sin procesar).
- **`Shift+Arrastrar` Lazo a cola**: Mantenga presionado `Shift` y arrastre un cuadro de marquesina sobre los nodos en el lienzo 2D para seleccionarlos y **Iniciar Cram** o **Crear evaluación enfocada** desde la barra de acción flotante.
- **Inspector de evidencia de competencias**: vea el dominio del concepto en cinco dimensiones de evidencia (**Exposición**, **Comprensión**, **Retención**, **Aplicación** y **Transferencia**). Los estados "Desconocido" y "Evidencia insuficiente" nunca se presentan como dominio demostrado, las razones de incertidumbre y las insignias solo locales/excluidas de IA se muestran explícitamente, y los niveles autodeclarados permanecen separados de la evidencia verificada.

### Lector RSS

Aprenda de sus feeds favoritos:

#### Directorio de boletines

Descubra y suscríbase a boletines populares directamente en Plethora:

**Acceda al directorio de boletines:**
1. Haga clic en la pestaña **RSS**
2. Haga clic en el **ícono del boletín** (📬) en el encabezado.
3. Busque boletines informativos seleccionados por categoría

**Categorías de boletines:**
- **Tecnología**: noticias tecnológicas, programación, IA
- **Ciencia**: investigaciones, descubrimientos, conocimientos científicos.
- **Finanzas**: inversiones, mercados, finanzas personales
- **Negocios**: Emprendimiento, estrategia, creación de empresas.
- **Salud**: Bienestar, medicina, vida sana
- **Estilo de vida**: cultura, viajes, comida, desarrollo personal.
- **Política**: política, gobernanza, actualidad
- **Arte y literatura**: libros, arte, música, escritura creativa
- **Educación**: aprendizaje, enseñanza, conocimientos académicos
- **Crypto y Web3**: Blockchain, DeFi, noticias sobre criptomonedas

**Suscripción a boletines:**
1. Explore el directorio o busque un boletín
2. Haga clic en **Suscribirse** en cualquier boletín.
3. El feed se agrega automáticamente a tus suscripciones RSS.
4. Aparecerán nuevos números en tu lector de RSS

**Descubrimiento del feed del boletín:**

Plethora puede descubrir automáticamente canales RSS de plataformas de boletines populares:

- **Subpila**: agregue `/feed` a cualquier URL de subpila
  - Ejemplo: `https://author.substack.com` → `https://author.substack.com/feed`
- **Beehiiv**: descubre automáticamente el punto final `/feed`
- **Blogs fantasma**: descubre automáticamente el punto final `/rss/`
- **Botón**: agregue `/feed` a la URL del boletín
- **Genérico**: descubre automáticamente feeds RSS a partir de etiquetas HTML `<link>`

**Suscripción rápida desde URL:**
1. Copie la URL de cualquier boletín
2. Haga clic en **Agregar fuente** en la pestaña RSS.
3. Pega la URL
4. Plethora descubre automáticamente la fuente RSS
5. Haga clic en **Agregar feed** para suscribirse.

**Búsqueda de canales RSS de boletines:**

La mayoría de las plataformas de boletines publican canales RSS:

| Plataforma | Patrón de alimentación RSS | Ejemplo |
|----------|------------------|-----------------|
| Subpila | `https://[autor].substack.com/feed` | `https://stratechery.substack.com/feed` |
| Abeja | `https://[boletín].beehiiv.com/feed` | `https://banklesshq.beehiiv.com/feed` |
| Fantasma | `https://[blog].ghost.io/rss/` | `https://blog.ghost.io/rss/` |
| Abotonado | `https://buttondown.email/[nombre]/feed` | `https://buttondown.email/newsletter/feed` |

**Plataformas compatibles:**
- Substack (la mayoría de los boletines)
- Beehiiv
- Blogs fantasma
- Botón
-ConvertirKit
- revista
- Publicaciones medianas
- Sitios de WordPress (genéricos)

**Importar/Exportar suscripciones a boletines:**
- **Importación OPML**: Importación desde otros lectores RSS
- **Exportación OPML**: haga una copia de seguridad de sus suscripciones al boletín
- Compartir suscripciones entre dispositivos

#### Gestión de feeds

1. Haga clic en la pestaña **RSS**
2. Haga clic en **Agregar fuente**
3. Ingrese la URL del feed
4. Establecer el intervalo de actualización
5. Habilite la importación automática a la cola

**Características del feed:**
- Encuesta automática para nuevos artículos.
- Importar artículos como documentos.
- Extraer puntos clave automáticamente
- Crear tarjetas a partir de feeds.

**Feeds recomendadas:**
- Sitios de noticias (BBC, CNN, etc.)
- Blogs en tu campo.
- Revistas de investigación
- Noticias tecnológicas (Hacker News, Ars Technica)

### Integración de YouTube

**Importación de vídeo:**
1. Copie la URL de YouTube
2. Importar como documento
3. Plétora recupera:
   - Metadatos de vídeo
   - Transcripción (si está disponible)
   - Información del capítulo
   - Comentarios (opcional)

**Características de la transcripción:**
- Transcripción completa con capacidad de búsqueda
- Crear extractos de la transcripción
- Sincronizar transcripción con video
- Crear tarjetas en marcas de tiempo.

**Panel de funciones de vídeo:**
- Abra el botón **Paneles** en el visor de vídeo.
- Pestañas para marcadores, capítulos, transcripción
- Los marcadores guardan marcas de tiempo para saltos rápidos
- Los capítulos se pueden obtener de YouTube.

**Extractos de vídeo:**
1. Abra **Paneles** → **Extractos de vídeo**
2. Haga clic en **Nuevo**
3. Establezca el inicio/fin, un título y un texto de transcripción opcional
4. Elija **Agregar a la cola de revisión** para que el clip sea elegible de inmediato, o elija
   **Comience a revisar** una fecha futura para mantenerlo fuera de la cola hasta entonces
5. Guárdelo para crear un clip reutilizable

Un extracto guardado aparece inmediatamente en el panel Extractos del vídeo fuente y en
pestaña **Extractos** de la barra de herramientas. Su estado muestra **Nuevo**, **Visto · No revisado**,
o **Revisado**, además de si está en la cola. Abrir un elemento de la cola busca
el segmento y lo marca como Visto sólo después de confirmar la reproducción; calificando el
el extracto cambia solo el cronograma de ese extracto. **Eliminar de la cola** mantiene el
clip guardado y su historial de revisión, y **Revisar ahora** realiza una revisión programada para el futuro.
clip elegible inmediatamente.

**Integración de SponsorBlock:**
- Salta automáticamente segmentos patrocinados en videos de YouTube, videos locales y audiolibros.
  utilizando datos enviados por la comunidad desde patrocinador.ajay.app
- Activado de forma predeterminada; un segmento omitido muestra una notificación que nombra su categoría,
  con un **Deshacer** que regresa al inicio del segmento

**Configurando SponsorBlock:** [Configuración] → [Integraciones] → **SponsorBlock**
- **Habilitar SponsorBlock**: cuando está desactivado, no se solicita ningún dato del segmento y
  la reproducción nunca se mueve por sí sola
- **Omitir automáticamente**: cuando está desactivado, los segmentos aún se cargan y se muestran, pero
  la reproducción no se mueve
- **Mostrar notificaciones de omisión**
- **Modo de privacidad**: no envía datos de visualización al servicio
- **Categorías a omitir**: solo las categorías marcadas causan omisión
- **Reutilizar datos de segmentos durante (horas)**: durante cuánto tiempo se reutiliza una lista de segmentos recuperada
  para el mismo vídeo; configúrelo en 0 para volver a buscar en cada jugada

Estas configuraciones se aplican a la reproducción. Los precortes descargados siempre utilizan SponsorBlock
conjunto de categorías predeterminado completo.

**Seguimiento del progreso:**
- Reanudar desde la última posición
- Marcar las secciones vistas
- Ver historial

### Transcripción de vídeo local (aplicación de escritorio)

Genere transcripciones para archivos de video locales en la aplicación de escritorio Tauri.

1. Abre un vídeo local
2. Abra **Paneles** → **Transcripción**
3. Elige modelo e idioma
4. Haga clic en **Generar transcripción**

**Extracción de transcripción del primer fragmento de vídeo:**
- Resalte cualquier intervalo en uno o más segmentos de transcripción en YouTube o transcripciones de video locales para revelar **Capturar segmento de video `[mm:ss - mm:ss]`**, creando un extracto de video con marca de tiempo directamente en su cola.

**Reproducción instantánea de medios locales y transmisión HLS:**
- Los archivos de audio/video locales y las transmisiones HLS comienzan a reproducirse inmediatamente a través de solicitudes de rango de transmisión sin esperar a que se almacene el archivo completo en el búfer.

### TTS PiP persistente y voces de rol (`MiniAudioPlayer`)

- **PiP plegable en la parte inferior derecha**: colapsa la barra de audio en una pastilla flotante compacta mientras lees o revisas.
- **Frog y velocidad de forma de onda (`1.0x–2.5x`)**: haga clic en cualquier lugar de la barra de forma de onda para buscar y alternar la velocidad de reproducción entre `1.0x`, `1.25x`, `1.5x`, `2.0x` y `2.5x`.
- **Voces de rol y timbre de transición**: distingue la narración **Extraer** de las indicaciones de **Preguntas y respuestas/Resumen** con un timbre de transición sutil e identificaciones de voz separadas.
- **`[B]` Marcar los últimos 30 segundos**: presione `B` (fuera de las entradas de texto) o haga clic en **[B] 30 segundos** para capturar los últimos 30 segundos de la transcripción hablada como un fragmento de marcador de audio.

Notas:
- La transcripción se ejecuta localmente en su máquina
- Requiere una ruta de archivo local (no disponible para videos solo web)

### Transcripción de audiolibros (aplicación de escritorio)

Cree transcripciones de audiolibros para permitir la selección y sincronización de texto.

1. Importar un audiolibro
2. Abra el visor de audiolibros.
3. Haga clic en **Iniciar transcripción local**
4. Supervise el progreso y abra el panel de transcripción.

Notas:
- La transcripción se ejecuta localmente en su máquina
- Los modelos se gestionan en **Configuración → Transcripción de audio**

### OCR (reconocimiento óptico de caracteres)

Extraer texto de imágenes:

**Proveedores admitidos:**
- Mirage Vision Engine (Local): indexación visual a través de la ingesta de documentos, oclusión de imágenes, búsqueda FTS5 y clips del navegador.
- GLM-OCR (Local) — OCR multimodal a través de llama.cpp o vLLM
- Teseracto (Local)
- Visión de la nube de Google
- Extracto de texto de AWS
- Visión por computadora Azure
- Marcador (local): PDF a Markdown
- Turrón (Local) — documentos científicos con matemáticas

**Casos de uso:**
- Captura de pantalla
- Documentos escaneados
- Imágenes con texto
- Notas escritas a mano

**Configuración (proveedores de nube):**
1. Configuración → OCR
2. Elija el proveedor (Google, AWS o Azure)
3. Configurar la clave API y las credenciales
4. Seleccione idioma(s)
5. Prueba con imagen de muestra

**Configuración (GLM-OCR con llama.cpp):**

llama.cpp proporciona un servidor LLM local liviano para GLM-OCR sin requerir una GPU. Utiliza la API compatible con OpenAI en el puerto 8080.

1. **Compile llama.cpp** (si aún no está creado):
   ```golpecito
   clon de git https://github.com/ggml-org/llama.cpp.git
   cd llama.cpp
   cmake -B construir
   cmake --build build --config Lanzamiento -j$(nproc)
   ```

2. **Descargar un modelo multimodal** (formato GGUF):
   ```golpecito
   # Qwen2.5-VL (recomendado para OCR)
   huggingface-cli descargar bartowski/Qwen2.5-VL-7B-Instruct-GGUF \
     Qwen2.5-VL-7B-Instruct-Q4_K_M.gguf --modelos de directorio local/
   ```

3. **Inicie el servidor**:
   ```golpecito
   ./build/bin/llama-servidor \
     -m modelos/Qwen2.5-VL-7B-Instruct-Q4_K_M.gguf \
     --puerto 8080 --host 0.0.0.0 -c 16384 -t $(nproc)
   ```

4. **Configurar en Plethora**:
   - Configuración → OCR → Proveedor: **GLM-OCR (Local)**
   - Backend: **vLLM (GPU)** (este es el modo llama.cpp/vLLM; funciona para ambos)
   - Punto final: `http://localhost:8080/v1`
   - Modelo: el nombre de archivo de su modelo (por ejemplo, `Qwen2.5-VL-7B-Instruct-Q4_K_M.gguf`)

**Consejos de rendimiento:**
- Utilice `-c 16384` o superior para documentos largos (el valor predeterminado 4096 es demasiado pequeño para la mayoría de las tareas de OCR)
- Utilice `-t $(nproc)` para utilizar todos los subprocesos de la CPU
- La cuantificación Q4_K_M ofrece la mejor relación calidad/velocidad para la inferencia de la CPU
- Para aceleración de GPU, cree llama.cpp con soporte CUDA, Metal o Vulkan

**Configuración (GLM-OCR con vLLM):**

vLLM proporciona inferencia acelerada por GPU para modelos más grandes. Requiere una GPU NVIDIA con suficiente VRAM.

```golpecito
instalación de pip -U vllm
vllm sirve zai-org/GLM-OCR --allowed-local-media-path / --port 8080
```

Luego configure Plethora de la misma manera (punto final `http://localhost:8080/v1`).

**Configuración (GLM-OCR con Ollama):**

La opción más sencilla para empezar: Ollama gestiona las descargas de modelos y el tiempo de ejecución automáticamente.

1. Configuración → OCR → Proveedor: **GLM-OCR (Local)**
2. Servidor: **Ollama (CPU)**
3. Haga clic en **Descargar Ollama** (si no está instalado)
4. Haga clic en **Iniciar tiempo de ejecución**
5. Establecer modelo (por ejemplo, `llava:7b` o `qwen2-vl:7b`)
6. Haga clic en **Extraer modelo**

**OCR de matemáticas:**
- Manejo especializado de ecuaciones.
- Salida de látex
- Reconocimiento de símbolos
- Ideal para: artículos científicos, libros de texto.

### Paleta de comandos

Acceso rápido a todos los comandos:

**Abrir:** `Ctrl+K` (o `Cmd+K` en Mac)

**Características:**
- Búsqueda difusa
- Navegación por teclado
- Comandos usados recientemente
- Buscar por nombre o acceso directo
- Los resultados de la búsqueda saltan a la ubicación coincidente en los documentos y resaltan la consulta (PDF, EPUB, Importaciones web)
- Las coincidencias de transcripciones de YouTube buscan la marca de tiempo e inician la reproducción.
- Pase el cursor sobre el resultado de un documento para ver coincidencias adicionales del mismo documento

**Comandos comunes:**
- "Documento de importación"
- "Iniciar revisión"
- "Crear tarjeta"
- "Abrir configuración"
- "Exportar datos"
- "Alternar modo de densidad Zen/Arquitecto" (`Ctrl/Cmd + \`)
- "Ordenación de colas: Manual adaptativo / estricto"
- "Abrir creador de preguntas y respuestas acoplado" (`Ctrl/Cmd + Shift + Q`)
- "Cloze encadenado de la selección"
- "Tema del ciclo"

### Modo Vimium

Navegación con teclado estilo Vim para usuarios avanzados:

**Habilitar:** Configuración → Combinaciones de teclas → Habilitar Vimium

**Navegación:**
- `j` / `k`: Desplazarse hacia abajo/arriba
- `h` / `l`: Desplazarse hacia la izquierda/derecha
- `gg`: Ir arriba
- `G`: Ir al final
- `/`: Buscar
- `n` / `N`: resultado de búsqueda siguiente/anterior

**Acciones:**
- `f`: sugerencias de enlaces (elementos en los que se puede hacer clic)
- `i`: ingresa al modo de entrada
- `Escape`: Salir del modo de entrada

**Personalización:**
- Reasignar claves
- Crear comandos personalizados
- Compartir configuraciones de combinación de teclas

### Búsqueda y filtrado

Búsqueda avanzada en todo el contenido:

**Búsqueda de texto completo:**
- Búsqueda de contenido de tarjetas, extractos, documentos.
- Operadores booleanos (Y, O, NO)
- Búsqueda de frases ("frase exacta")
- Comodines (tarjeta*)

**Filtros de búsqueda:**
- `categoría:programación`: Buscar en categoría
- `tag:urgente`: búsqueda por etiqueta
- `type:cloze`: Búsqueda por tipo de tarjeta
- `due:today`: buscar tarjetas de vencimiento
- `rating:again`: búsqueda por calificación

**Búsquedas guardadas:**
1. Realizar búsqueda
2. Haga clic en "Guardar búsqueda".
3. Nombra y guarda
4. Accede desde el menú desplegable de búsqueda

### Extensión del navegador

Conecte Plethora con la navegación web:

**Características:**
- Resaltar páginas web
- Crear extractos de artículos.
- Sincronización con la aplicación de escritorio
- Agregar rápidamente a la cola
- Revisiones basadas en navegador

**Configuración:**
1. Instalar la extensión (Chrome/Firefox)
2. Emparejar con la aplicación de escritorio
3. Conceder permisos
4. ¡Empieza a usar!

**Uso:**
- Seleccionar texto en la página web
- Haga clic en el icono de extensión
- Elija "Agregar a Plethora"
- Se sincroniza automáticamente

---

## Consejos y mejores prácticas

### Creación de tarjetas

**HACER:**
- Hacer tarjetas específicas (un dato por tarjeta)
- Utilice un lenguaje sencillo y claro.
- Incluir contexto en las respuestas.
- Agregar ejemplos relevantes
- Utilice cloze para las relaciones.
- Mantenga las preguntas concisas

**NO HACER:**
- Pon varios datos en una tarjeta.
- Utilizar palabras vagas.
- Hacer las preguntas demasiado fáciles o demasiado difíciles
- Copiar bloques de texto grandes
- Utilizar abreviaturas sin definición.

**Ejemplo: tarjeta incorrecta:**
```
P: ¿Cuál es la función de las mitocondrias y cómo
¿Se relaciona con la producción de ATP en la respiración celular?
R: [Explicación del párrafo]
```

**Ejemplo: Tarjetas buenas:**
```
Tarjeta 1:
P: ¿Cuál es la función principal de las mitocondrias?
A: Producir ATP a través de la respiración celular.

Tarjeta 2:
P: ¿Qué proceso utilizan las mitocondrias para producir ATP?
A: Respiración celular (aeróbica)

Tarjeta 3:
P: ¿Cuál es la moneda energética producida por las mitocondrias?
R: ATP (trifosfato de adenosina)
```

### Rutina de estudio

**Horario diario (20-30 min):**
1. **Mañana**: Revisar las tarjetas de entrega (15 min)
2. **A lo largo del día**: crea extractos de la lectura
3. **Tarde**: crea tarjetas a partir de extractos (10-15 min)

**Horario Semanal:**
- **Lunes a viernes**: revisiones periódicas y creación de tarjetas
- **Sábado**: Sesiones de estudio más largas (1-2 horas)
- **Domingo**: revisar análisis, ajustar objetivos, organizar

**Gestión de grandes volúmenes:**
- Establecer un límite de revisión diario (por ejemplo, 50 tarjetas)
- Priorizar por categoría (centrarse en un tema)
- Utilice colas inteligentes para dividir tareas
- Tomar descansos cada 20-30 minutos.

### Optimización de retención

**Mejorar la tasa de retención:**
- Califica honestamente (no infles las calificaciones)
- Revisar constantemente (lo mejor es diariamente)
- Dormir lo suficiente (la memoria se consolida durante el sueño)
- Recuerdo activo (no mires, piensa primero)
- Revisiones espaciadas (no abarrotes)

**Lidiar con el olvido:**
- Normal olvidar 10-20% (dependiendo de la retención objetivo)
- Las tarjetas "Otra vez" son oportunidades de aprendizaje.
- Si olvida con frecuencia (>30%), considere:
  - Reducir la retención deseada (85-90%)
  - Creación de tarjetas más simples.
  - Agregar más contexto
  - Revisar con más frecuencia

### Organización de categorías

**Mejores prácticas:**
- Empiece de forma amplia y luego subdivida
- Ejemplo: `Programación` → `Programación/Python` → `Programación/Python/Async`
- Utilice nombres consistentes
- No crees demasiados (5-10 es manejable)
- Fusionar categorías no utilizadas

**Ejemplo de estructura de categorías:**
```
├── Programación
│ ├── Pitón
│ ├── Óxido
│ └── Algoritmos
├── Idiomas
│ ├── español
│ └── japonés
├── Ciencia
│ ├── Física
│ └── Biología
└── Profesional
    ├── Gestión de Proyectos
    └── Diseño del sistema
```

### Gestión de prioridades

**Pautas de prioridad:**
- **100 (Crítico)**: preparación de exámenes, proyectos de trabajo urgentes
- **80-90 (Alto)**: cursos actuales, aprendizaje activo
- **60-70 (Medio)**: Intereses continuos, conocimientos generales
- **40-50 (Bajo)**: Es bueno saberlo, complementario
- **0-20 (Archivo)**: solo referencia, rara vez se revisa

**Programación prioritaria:**
- Centrarse en más de 80 prioridades para las revisiones diarias
- Revisar 60-70 cada pocos días
- Revisión 40-50 semanal
- Revisión 0-20 mensual o bajo demanda

### Uso de intervalos de vista previa

La función **Intervalo de vista previa** le muestra exactamente cuándo aparecerá cada tarjeta a continuación para las cuatro clasificaciones.

**Cómo utilizar:**
1. Lee la tarjeta
2. Verifique los intervalos de vista previa debajo de los botones de calificación.
3. Elija la calificación según:
   - Su retiro actual
   - ¿Qué tan pronto quieres volver a verlo?
   - Su horario (por ejemplo, el examen que se acerca)

**Estrategia de ejemplo:**
- Examen en 2 semanas: califique "Fácil" en tarjetas importantes para volver a verlas pronto
- Día ocupado: califique "Bueno" o "Fácil" para espaciar las reseñas
- Quiere dominar: Califique "Difícil" para revisar con más frecuencia

### Manejo del agobio

**¿Demasiadas tarjetas vencidas?**
1. Establecer límite de revisión (Configuración → Revisar → Máximo por día)
2. Centrarse en elementos de alta prioridad
3. Suspender temporalmente las categorías de baja prioridad
4. Considere reducir ligeramente la retención deseada

**¿Demasiado contenido para procesar?**
1. Importar documentos gradualmente
2. Extraiga sólo los puntos clave (no todos)
3. Crea tarjetas de forma selectiva
4. Utilice categorías para organizar

**¿Agotamiento?**
1. Tómate un descanso (¡está bien!)
2. Reducir los límites diarios
3. Suspender categorías no críticas
4. Céntrese en una categoría a la vez

---

## Solución de problemas

### Problemas comunes

#### Tarjetas que no aparecen en la revisión

**Posibles causas:**
- Todas las tarjetas revisadas para hoy.
- Tarjetas suspendidas
- Filtrar tarjetas ocultas activas.

**Soluciones:**
1. Verifique el recuento de "vencimiento" en la pestaña Revisar
2. Cola de revisión → Asegúrese de que las tarjetas no estén suspendidas
3. Limpiar filtros
4. Verifique la fecha de revisión (tal vez tarjetas programadas para el futuro)

#### Baja tasa de retención

**Síntomas:** Olvido de muchas tarjetas, calificaciones frecuentes de "Otra vez"

**Soluciones:**
1. **Revisar la calidad de las tarjetas**: ¿Las tarjetas son claras? ¿Un dato por tarjeta?
2. **Menor retención deseada**: Pruebe con 85 % en lugar de 90 %
3. **Revisar con más frecuencia**: Revisiones diarias, no abarrotar
4. **Agregar contexto**: más información en las respuestas
5. **Simplificar tarjetas**: divida tarjetas complejas en otras más simples

#### Errores de importación

**Síntomas:** La importación de documentos falla o se producen errores

**Soluciones:**
1. **Verifique el formato del archivo**: asegúrese de que el formato sea compatible (PDF, EPUB, etc.)
2. **Verifique el tamaño del archivo**: los archivos muy grandes pueden agotar el tiempo de espera
3. **Verifique la URL**: algunos sitios bloquean el acceso automatizado
4. **Consultar Internet**: la importación de URL requiere conexión
5. **Pruebe una alternativa**: use copiar y pegar para contenido web

#### Problemas de rendimiento

**Síntomas:** Carga lenta, retraso, se congela

**Soluciones:**
1. **Base de datos grande**: Archivar tarjetas antiguas (Configuración → Datos → Archivo)
2. **Muchas imágenes**: las imágenes se cargan más lentamente
3. **Recursos del sistema**: cierra otras aplicaciones
4. **Reconstruir base de datos**: Configuración → Datos → Reconstruir (último recurso)

#### El OCR no funciona

**Síntomas:** El OCR falla o produce malos resultados

**Soluciones:**
1. **Verificar clave API**: Válida y con créditos (proveedores de nube)
2. **Compruebe la calidad de la imagen**: las imágenes claras y de alta resolución funcionan mejor
3. **Verificar idioma**: idioma correcto seleccionado
4. **Pruebe un proveedor alternativo**: algunos funcionan mejor para determinado contenido
5. **OCR local**: use Tesseract si tiene problemas con Internet

#### llama.cpp no responde

**Síntomas:** "Error al llamar a LLM" o conexión rechazada a localhost:8080

**Soluciones:**
1. **Compruebe si el servidor se está ejecutando**: `curl http://localhost:8080/v1/models`
2. **Inicie el servidor**: consulte [Configuración de OCR](#ocr-optical-character-recognition) arriba
3. **Tamaño del contexto demasiado pequeño**: reinicie con `-c 16384` o superior
4. **Puerto en uso**: otro proceso puede estar usando el puerto 8080; consulte con `lsof -i: 8080`
5. **Sin memoria**: utilice una cuantificación más pequeña (Q3_K_M en lugar de Q4_K_M) o un modelo más pequeño

#### Ollama no arranca

**Síntomas:** El tiempo de ejecución de GLM-OCR Ollama no se inicia

**Soluciones:**
1. **Instala Ollama**: usa el botón Descargar en Configuración → OCR, o instálalo desde ollama.com
2. **Verifique la ruta binaria**: configure la ruta binaria de Ollama si no está en la ubicación predeterminada
3. **Permisos de Linux**: Es posible que necesite `sudo` para instalar o ejecutar el servicio Ollama

#### Windows: "La aplicación no pudo iniciarse porque su configuración en paralelo es incorrecta"

**Síntomas:** En Windows, `plethora-tauri.exe` (o `pdf-reflow-diag.exe`) nunca abre una ventana. En su lugar, aparece un cuadro de diálogo que dice que la configuración en paralelo de la aplicación es incorrecta y sugiere "sxstrace.exe". No se escribe nada en los propios registros de Plethora, porque el proceso se detiene **antes de que se ejecute cualquier código de aplicación**.

**Confirmación:** Abra Visor de eventos → Registros de Windows → Aplicación y busque `SideBySide`, ID de evento 62, con un mensaje como:

```
Error al generar el contexto de activación para "...\plethora-tauri.exe".
Error en el archivo de manifiesto o política "...\plethora-tauri.exe" en la línea 1.
Falta el atributo requerido "nombredelpaquete" en el elemento "msix".
```

```powershell
Get-WinEvent -LogName Aplicación -MaxEvents 300 |
  Donde-Objeto { $_.ProviderName -eq 'SideBySide' } |
  Seleccionar objeto: primeras 3 veces creadas, ID, mensaje | Lista de formatos
```

**Causa:** El **manifiesto de aplicación integrado** del ejecutable no se ajusta al esquema del manifiesto, por lo que el generador de contexto de activación en paralelo de Windows rechaza todo el manifiesto en la línea 1 y aborta la creación del proceso. Este es un defecto de embalaje en la versión que instaló, no un problema con su PC. Se solucionó desde Plethora 3.3.1 en adelante para el instalador de Windows.

**Soluciones:**
1. **Instale el Plethora actual para Windows**: descargue el instalador más reciente e instálelo sobre la copia existente. En una instalación defectuosa de 3.3.0, la aplicación no puede iniciarse en absoluto, por lo que no puede actualizarse sola; se requiere el paso de descarga y reinstalación, y su biblioteca y configuración se conservan.
2. **Confirme lo que instaló** (opcional, necesita las herramientas de línea de comandos del SDK de Windows): extraiga el manifiesto y observe el elemento `<msix>`:
   ```
   mt.exe -inputresource:"C:\Ruta\A\plethora-tauri.exe";#1 -out:%TEMP%\plethora.manifest
   ```
   Un manifiesto saludable contiene un único elemento `<msix... />` vacío con los atributos `packageName`, `publisher` y `applicationId`.
3. **No** reinstale Microsoft Visual C++ Redistributable, ejecute `sfc /scannow` ni vuelva a registrar las DLL. El error ocurre antes de que se cargue cualquier DLL y la única dependencia del manifiesto es el ensamblado de controles comunes de Microsoft que forma parte de Windows. Estos pasos no pueden cambiar el resultado y el texto de error no los señala.

**Notas:**
- La identidad del paquete (funciones AI de Windows) solo está disponible cuando se puede registrar el paquete de identidad enviado con el instalador, lo que requiere que esté firmado con un certificado en el que su máquina ya confíe. Si no se puede registrar, Plethora se ejecuta normalmente y solo las funciones de IA de Windows que dependen de las identidades permanecen desactivadas: Configuración → IA en el dispositivo muestra por qué.
- En Windows 10 2004 y posteriores, el mismo elemento manifiesto es lo que otorga esa identidad; en sistemas más antiguos, la aplicación se ejecuta sin él.

### Obteniendo ayuda

**Recursos:**
- **Documentación**: consulte la carpeta `docs/` para obtener guías detalladas
- **Problemas de GitHub**: informar errores y solicitudes de funciones
- **Comunidad**: únete a debates, haz preguntas
- **Atajos de teclado**: presione `?` en la aplicación para una referencia rápida

**Modo de depuración:**
Habilite el registro de depuración (Configuración → Avanzado → Modo de depuración) para solucionar problemas.

**Exportación de datos:**
Exporte sus datos antes de cambios importantes (Configuración → Copia de seguridad → Exportar)

### Recuperación

**Eliminación accidental:**
1. Verifique las copias de seguridad (Configuración → Copia de seguridad)
2. Restaurar desde una copia de seguridad reciente
3. Póngase en contacto con el soporte si no hay una copia de seguridad disponible

**Base de datos corrupta:**
1. Exportar datos inmediatamente
2. Reconstruir la base de datos (Configuración → Datos → Reconstruir)
3. Importar datos exportados
4. Verifique todos los datos presentes

**Progreso perdido:**
1. Verifique Analytics → Exportar para datos históricos
2. Restaurar desde la copia de seguridad si es necesario
3. Sincronizar con el proveedor de la nube si está habilitado

---

## Glosario

**Extracto**: contenido extraído de un documento, posible material de tarjeta.

**Elemento de aprendizaje**: cualquier elemento que deba aprenderse (tarjeta didáctica, cloze, preguntas y respuestas, etc.)

**Cola**: todos los elementos programados para revisión, organizados por prioridad

**Sesión de revisión**: un período de recuperación activa y calificación de tarjetas

**FSRS**: Programador de repetición espaciada libre; FSRS-7 es la versión de producción actual con un modelo de memoria de doble traza (trazas de estabilidad lentas y rápidas)

**Estabilidad (rápida)**: El rastreo rápido en el modelo de rastreo dual de FSRS-7; combinado con estabilidad para la recuperabilidad

**Intervalo**: tiempo entre revisiones (p. ej., 7 días)

**Estabilidad**: cuánto dura una memoria (métrica FSRS)

**Dificultad**: qué tan difícil es un elemento para usted, escala del 1 al 10 (métrica FSRS)

**Recuperabilidad**: Probabilidad actual de recuperación, 0-100 % (métrica FSRS)

**Retención deseada**: Tasa de retención objetivo (normalmente 90 %)

**Intervalo de vista previa**: función que muestra la próxima fecha de revisión para cada opción de calificación

**Cloze**: tipo de tarjeta para rellenar los espacios en blanco

**Suspender**: ocultar temporalmente el artículo de las reseñas

**Categoría**: Área temática para la organización

**Etiqueta**: Etiqueta personalizada para organizaciones de categorías cruzadas

**Prioridad**: Importancia establecida por el usuario (0-100)

---

## Referencia de atajos de teclado

### Atajos globales

| Atajo | Acción |
|----------|--------|
| `Ctrl/Cmd + K` | Abrir paleta de comandos |
| `Ctrl/Cmd + P` | Abrir paleta de comandos (alternativa) |
| `Ctrl/Cmd +,` | Abrir configuración |
| `Ctrl/Cmd + D` | Ir al panel |
| `Ctrl/Cmd + Q` | Ir a la cola |
| `Ctrl/Cmd + R` | Iniciar revisión |
| `Ctrl/Cmd + O` | Abrir documento |
| `Ctrl/Cmd + N` | Documento de importación (alternativo) |
| `Ctrl/Cmd + +` | Aumentar el zoom de la interfaz (escritorio, 70–150%) |
| `Ctrl/Cmd + -` | Disminuir el zoom de la interfaz (escritorio, 70–150%) |
| `Ctrl/Cmd + 0` | Restablecer el zoom de la interfaz al 100% (escritorio) |
| `Ctrl/Cmd + \` | Alternar modo de densidad de interfaz de usuario Zen / Architect |
| `Ctrl/Cmd + /` | Mostrar atajos de teclado |
| `?` | Mostrar atajos de teclado (sin modificador) |

### Atajos del modo de revisión

| Atajo | Acción |
|----------|--------|
| `Espacio` | Mostrar respuesta |
| `1` | Califica "Otra vez" |
| `2` | Califica "Difícil" |
| `3` | Califica "Bueno" |
| `4` | Califica "Fácil" |
| `Ctrl/Cmd + Intro` | Mostrar respuesta (alternativa) |
| `Ctrl/Cmd + 1/2/3/4` | Calificar sin mostrar respuesta |
| `Esc` | Fin de sesión |
| `Ctrl/Cmd + E` | Editar tarjeta actual (aún no implementada) |
| `Ctrl/Cmd + D` | Eliminar tarjeta actual (también se usa globalmente para "Ir al panel") |
| `Ctrl/Cmd + S` | Suspender tarjeta |
| `Ctrl/Cmd + H` | Historial de tarjetas |

### Atajos de cola

| Atajo | Acción |
|----------|--------|
| `Ctrl/Cmd + F` | Búsqueda de enfoque |
| `Ctrl/Cmd + A` | Seleccionar todo |
| `Eliminar` | Eliminar seleccionados |
| `Ctrl/Cmd + Clic` | Selección múltiple |
| `Mayús + clic` | Seleccionar rango |

### Atajos del visor de documentos

| Atajo | Acción |
|----------|--------|
| `Ctrl/Cmd + F` | Buscar en documento |
| `Ctrl/Cmd + C` | Copiar texto seleccionado |
| `Ctrl/Cmd + E` | Crear extracto de la selección |
| `Ctrl/Cmd + H` | Selección destacada |
| `Ctrl/Cmd + Mayús + Q` | Alternar creador de preguntas y respuestas divididas acoplado |
| `Ctrl/Cmd + J` | Alternar hilo de margen socrático anclado a selección |
| `C` | Crear Cloze encadenado con 1 tecla a partir de la selección |
| `B` | Marcar y extraer los últimos 30 de TTS/audio activo (entradas externas) |
| `Alt` (mantener) | Vistazo al contexto fantasma en el interior Extracto de revisión |
| `Mayús + Rueda` | Prioridad de empuje ±5% en el chip de prioridad SelectionActionBar |
| `Mayús + Arrastrar` | Seleccione nodos con lazo en Knowledge Graph 2D |
| `Ctrl/Cmd + Desplazamiento` | Ampliar el documento (los controles de la barra de herramientas también están disponibles) |
| `F11` | Pantalla completa |

---

## Preguntas frecuentes

**P: ¿Cómo agrego boletines a Plethora?**
R: Puedes agregar boletines de dos maneras:
1. **Directorio de boletines**: haga clic en RSS → Icono de boletín (📬) → Explore y suscríbase a boletines seleccionados.
2. **URL directa**: Copie la URL de cualquier boletín (Substack, Beehiiv, etc.) → RSS → Agregar fuente → Pegar URL. Plethora descubrirá automáticamente la fuente RSS.

**P: ¿Por qué no se muestran los videos, audios, infografías o presentaciones de diapositivas de mi NotebookLM?**
R: Los artefactos multimedia necesitan que su archivo se genere y esté listo antes de poder obtener una vista previa. Espere a que finalice la generación, luego vuelva a abrir el artefacto: el video/audio y las infografías vuelven a intentarlo automáticamente a través de una ruta de medios alternativa, y las presentaciones de diapositivas ofrecen la opción "Abrir con un visor alternativo" cuando no se cargan. Si aún falla, vuelva a conectar NotebookLM en Configuración → Integraciones y regenere el artefacto.

**P: ¿Qué plataformas de boletines son compatibles?**
R: Plethora admite fuentes RSS de sitios Substack, Beehiiv, Ghost blogs, Buttondown, ConvertKit, Revue, Medium y WordPress. La mayoría de los boletines publican canales RSS; consulte el sitio web del boletín para obtener un enlace RSS o intente agregar `/feed` a la URL.

**P: ¿Cuántas tarjetas debo revisar por día?**
R: Comience con 20-50 por día. Ajústelo según su horario y objetivos. La consistencia es más importante que el volumen.

**P: ¿Cuántas tarjetas puedo crear por día?**
R: Tantos como quieras, pero céntrate en la calidad sobre la cantidad. 10-20 cartas bien hechas son mejores que 50 malas.

**P: ¿A qué tasa de retención debería apuntar?**
R: 90% es el valor predeterminado recomendado. Ajústelo al 85% si tiene demasiadas reseñas, o al 95% para material crítico.

**P: ¿Puedo usar Plethora para idiomas?**
R: ¡Absolutamente! Consulte la sección [Aprendizaje de idiomas](#language-learning) para conocer el flujo de trabajo completo: perfiles, vistazo al diccionario, el tutor de IA, práctica de seguimiento/dictado/pronunciación/escritura, repetición alineada con los medios y recomendaciones para las brechas en el plan de estudio. También es excelente para tarjetas de vocabulario, gramática y oraciones; use tarjetas cloze para patrones gramaticales.

**P: ¿Cómo manejo las ecuaciones matemáticas?**
R: Utilice la sintaxis LaTeX en las tarjetas. Para OCR, utilice el proveedor Mathpix para obtener mejores resultados con contenido matemático.

**P: ¿Puedo sincronizar con Anki?**
R: ¡Sí! Configure AnkiConnect en Configuración → Integraciones → Anki para sincronización bidireccional.

**P: ¿Cuál es la diferencia entre suspender y eliminar?**
R: La suspensión oculta las cartas temporalmente (se puede reactivar). La eliminación se elimina permanentemente (se puede restaurar desde la copia de seguridad).

**P: ¿Con qué frecuencia debo revisar?**
R: Diariamente es ideal. Si pierde días, las tarjetas se acumularán pero no se "perderán"; simplemente póngase al día cuando pueda.

**P: ¿Puedo usar Plethora en varios dispositivos?**
R: Esta edición no sincroniza automáticamente la biblioteca entre dispositivos. Utiliza **Copia de seguridad y restauración** para transferir una copia local de tu biblioteca.

**P: ¿Mis datos son privados?**
R: Tu biblioteca se guarda en el dispositivo. Los servicios opcionales, como los proveedores de IA configurados o las integraciones de almacenamiento, pueden recibir datos cuando los utilizas.

**P: ¿Cómo exporto mis tarjetas?**
R: Configuración → Copia de seguridad → Exportar, o use Anki sync para exportar al formato .apkg.

---

## Registro de cambios

Consulte [CHANGELOG.md](https://github.com/melpomenex/Plethora/blob/main/CHANGELOG.md) para conocer el historial de versiones y las actualizaciones.

---

**¡Feliz aprendizaje! 🚀**

Construido con ❤️ usando Tauri + React + Rust
